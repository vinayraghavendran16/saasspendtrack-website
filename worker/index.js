// Cookieless first-party event counter for saasspendtrack.com.
// Static files are served by Workers Assets before this code runs, so only /api/* reaches it.
// No IP address, user agent, cookie or identifier is stored: each event is a name, a page path and UTM tags.

const EVENTS = new Set([
  'cta_click', 'first10_view', 'trial_click', 'contract_check_completed', 'contract_check_saved',
  'whatsapp_click', 'whatsapp_opt_in_open', 'demo_click', 'pricing_view',
  'founding100_view', 'founding100_offer_click', 'founding100_join_click', 'founding100_request_email', 'founding100_request_whatsapp', 'founding100_demo_click',
]);
const TAG = /^[a-z0-9_-][a-z0-9._-]{0,79}$/i;
const PATH = /^\/[a-z0-9/_-]{0,120}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const clean = (value, pattern) => (typeof value === 'string' && pattern.test(value) ? value : '');

async function recordEvent(request, env) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > 1024) return new Response(null, { status: 413 });
  const text = await request.text();
  if (text.length > 1024) return new Response(null, { status: 413 });
  let body;
  try { body = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
  const name = clean(body?.n, TAG);
  if (!EVENTS.has(name)) return new Response(null, { status: 400 });
  env.EVENTS?.writeDataPoint({
    blobs: [name, clean(body.p, PATH), clean(body.s, TAG), clean(body.m, TAG), clean(body.c, TAG)],
    doubles: [1],
    indexes: [name],
  });
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}

async function weeklyStats(request, env) {
  const auth = request.headers.get('authorization') || '';
  if (!env.STATS_TOKEN || auth !== 'Bearer ' + env.STATS_TOKEN) return new Response('Unauthorized', { status: 401 });
  if (!env.CF_ACCOUNT_ID || !env.CF_API_TOKEN) return new Response('Stats secrets are not set', { status: 503 });
  const url = new URL(request.url);
  const today = new Date().toISOString().slice(0, 10);
  const from = DAY.test(url.searchParams.get('from') || '') ? url.searchParams.get('from')
    : new Date(Date.now() - 56 * 864e5).toISOString().slice(0, 10);
  const to = DAY.test(url.searchParams.get('to') || '') ? url.searchParams.get('to') : today;
  // Analytics Engine SQL: weekly (Monday-start) counts per event, sampling-aware.
  const sql = `SELECT toStartOfWeek(timestamp, 1) AS week, blob1 AS event, SUM(_sample_interval * double1) AS count
    FROM sst_site_events
    WHERE timestamp >= toDateTime('${from} 00:00:00') AND timestamp < toDateTime('${to} 00:00:00') + INTERVAL '1' DAY
    GROUP BY week, event ORDER BY week DESC, event FORMAT JSON`;
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + env.CF_API_TOKEN }, body: sql,
  });
  if (!response.ok) return new Response('Stats query failed: ' + response.status, { status: 502 });
  const rows = ((await response.json()).data || []).map(row => ({
    week: String(row.week).slice(0, 10), event: row.event, count: Math.round(Number(row.count) || 0),
  }));
  if (url.searchParams.get('format') === 'csv') {
    const csv = ['week,event,count', ...rows.map(r => `${r.week},${r.event},${r.count}`)].join('\n');
    return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  return Response.json({ from, to, rows }, { headers: { 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/e') {
      return request.method === 'POST' ? recordEvent(request, env) : new Response(null, { status: 405, headers: { Allow: 'POST' } });
    }
    if (pathname === '/api/stats' && request.method === 'GET') return weeklyStats(request, env);
    if (pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    return env.ASSETS.fetch(request);
  },
};
