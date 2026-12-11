// The Connect form uses the qualified intake endpoint on meshieldfinancial.com.
// This retired endpoint cannot send transactional email outside that workflow.
export function onRequest() {
  return new Response(null, { status: 410, headers: { 'Cache-Control': 'no-store' } });
}
