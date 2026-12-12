const websiteOrigin = 'https://meshieldfinancial.com';
const canonicalConnectOrigin = 'https://connect.meshieldfinancial.com';
export function onRequestGet({ request, env }) {
  const actual = new URL(request.url).origin;
  const headers = { 'Cache-Control': 'no-store' };
  if (actual === canonicalConnectOrigin) return Response.json({ origin: websiteOrigin }, { headers });
  const stageWebsite = env.LEAD_STAGE_WEBSITE_ORIGIN;
  const stageConnect = env.LEAD_STAGE_CONNECT_ORIGIN;
  if (env.LEAD_STAGE_ENABLED === 'true' && actual === stageConnect &&
      /^https:\/\/[a-z0-9-]+\.me-shield-connect\.pages\.dev$/.test(stageConnect) &&
      /^https:\/\/[a-z0-9-]+\.meshieldfinancial-site\.pages\.dev$/.test(stageWebsite || '')) {
    return Response.json({ origin: stageWebsite }, { headers });
  }
  return Response.json({ error: 'lead_intake_unavailable' }, { status: 503, headers });
}
