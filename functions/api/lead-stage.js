// This route exists only for the exact opt-in Connect preview. It does not
// forward client headers, incoming credentials or arbitrary paths.
export const stagePath = '/api/lead-stage';
const MAX_REQUEST_BYTES = 16384;
const BLOCK_CLIENTS = ['GET', 'POST'];
export function stageConfig(request, env) {
  const actual = new URL(request.url).origin;
  const website = env.LEAD_STAGE_WEBSITE_ORIGIN;
  const connect = env.LEAD_STAGE_CONNECT_ORIGIN;
  const clientId = env.LEAD_STAGE_ACCESS_CLIENT_ID;
  const clientSecret = env.LEAD_STAGE_ACCESS_CLIENT_SECRET;
  if (env.LEAD_STAGE_ENABLED !== 'true' || actual !== connect ||
      !/^https:\/\/[a-z0-9-]+\.me-shield-connect\.pages\.dev$/.test(connect || '') ||
      !/^https:\/\/[a-z0-9-]+\.meshieldfinancial-site\.pages\.dev$/.test(website || '') ||
      typeof clientId !== 'string' || !clientId || typeof clientSecret !== 'string' || !clientSecret) return null;
  return { website, connect, clientId, clientSecret };
}
function error(status, diagnostic) {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  // Only fixed categories and numeric edge codes on the authenticated stage route.
  // Never return upstream bodies, URLs, cookies, credentials or exception text.
  if (diagnostic) headers['X-Lead-Stage-Diagnostic'] = diagnostic;
  return Response.json({ ok: false, error: 'stage_intake_unavailable', ...(diagnostic ? { diagnostic } : {}) }, { status, headers });
}
async function limitedBody(request) {
  if (Number(request.headers.get('content-length')) > MAX_REQUEST_BYTES || !request.body) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_REQUEST_BYTES) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength; }
  return output;
}
export async function onRequest({ request, env }) {
  const route = stageConfig(request, env);
  if (!route) return error(503);
  const url = new URL(request.url);
  if (url.pathname !== stagePath || !BLOCK_CLIENTS.includes(request.method)) return error(405);
  const origin = request.headers.get('Origin');
  if (origin && origin !== route.connect) return error(403);
  const script = request.method === 'GET' && url.search === '?asset=challenge';
  const challenge = request.method === 'GET' && url.search === '?challenge=1';
  const submission = request.method === 'POST' && !url.search;
  if (!script && !challenge && !submission) return error(404);
  const target = new URL(script ? '/lead-challenge.js' : challenge ? '/api/lead-intake?challenge=1' : '/api/lead-intake', route.website);
  const headers = new Headers({
    'Accept': script ? 'application/javascript, text/javascript' : 'application/json',
    'Origin': route.connect,
    'CF-Access-Client-Id': route.clientId,
    'CF-Access-Client-Secret': route.clientSecret,
  });
  let body;
  try {
    if (submission) {
      if (origin !== route.connect) return error(403);
      if (!/^application\/json\s*(;|$)/i.test(request.headers.get('Content-Type') || '')) return error(415);
      body = await limitedBody(request);
      if (!body) return error(413);
      headers.set('Content-Type', 'application/json');
    }
    const upstream = await fetch(target.href, {
      method: request.method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(7000),
    });
    if (upstream.status >= 300 && upstream.status < 400) return error(502, 'upstream_redirect_' + upstream.status);
    if (upstream.headers.get('CF-Mitigated') === 'challenge') return error(502, 'upstream_verification_required');
    const edgeError = upstream.headers.get('CF-Error-Type') || '';
    if (/^[0-9]{3,4}$/.test(edgeError)) return error(502, 'cloudflare_error_' + edgeError);
    const contentType = upstream.headers.get('Content-Type') || '';
    const expected = script ? /^(application|text)\/javascript\b/i : /^application\/json\b/i;
    if (!expected.test(contentType)) return error(502, 'unexpected_upstream_content_' + upstream.status);
    return new Response(upstream.body, { status: upstream.status,
      headers: { 'Content-Type': contentType, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch (err) {
    return error(502, err?.name === 'TimeoutError' || err?.name === 'AbortError' ? 'upstream_timeout' : 'upstream_fetch_failed');
  }
}
