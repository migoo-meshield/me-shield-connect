// Retired on purpose (security baseline, 2026-12-16).
//
// This endpoint used to send two emails through Brevo: a notice to Miguelson and a confirmation to
// whatever address was typed in. Nothing in this repository calls it any more: the Connect form
// posts to https://meshieldfinancial.com/api/intake, which has the spam check, the lead log and
// the Make.com hand-off. Left public, /api/lead-notify was an open relay: anyone could make ME Shield's
// verified sender mail any address with text of their choice (no Turnstile, no rate limit,
// CORS "*", name and email put into HTML without escaping).
//
// It now answers 410 Gone and sends nothing, and it never reads BREVO_API_KEY. If a caller outside
// this repository still depends on it, move that caller to /api/intake instead of restoring this file.

const HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

export function onRequest() {
  return new Response(
    JSON.stringify({ success: false, message: 'This endpoint was retired. Use https://meshieldfinancial.com/api/intake.' }),
    { status: 410, headers: HEADERS },
  );
}
