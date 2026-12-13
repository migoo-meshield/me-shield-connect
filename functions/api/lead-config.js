import { stageConfig, stagePath } from './lead-stage.js';
const websiteOrigin = 'https://meshieldfinancial.com';
const canonicalConnectOrigin = 'https://connect.meshieldfinancial.com';
export function onRequestGet({ request, env }) {
  const actual = new URL(request.url).origin;
  const headers = { 'Cache-Control': 'no-store' };
  if (actual === canonicalConnectOrigin) return Response.json({
    endpoint: websiteOrigin + '/api/lead-intake', script: websiteOrigin + '/lead-challenge.js',
  }, { headers });
  if (stageConfig(request, env)) return Response.json({
    endpoint: stagePath, script: stagePath + '?asset=challenge',
  }, { headers });
  return Response.json({ error: 'lead_intake_unavailable' }, { status: 503, headers });
}
