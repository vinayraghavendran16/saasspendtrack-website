/* Cookieless first-party event counts. Sends an event name, the page path and any UTM tags; nothing else. */
(() => {
  const keys = { utm_source: 's', utm_medium: 'm', utm_campaign: 'c' };
  const tag = /^[a-z0-9_-][a-z0-9._-]{0,79}$/i;
  const params = new URL(location.href).searchParams;
  const base = { p: location.pathname.slice(0, 120) };
  for (const [key, short] of Object.entries(keys)) {
    const value = params.get(key);
    if (value && tag.test(value)) base[short] = value;
  }

  function send(name) {
    const body = JSON.stringify({ ...base, n: name });
    try {
      if (navigator.sendBeacon?.('/api/e', new Blob([body], { type: 'application/json' }))) return;
      fetch('/api/e', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
    } catch { /* Counting must never break the page. */ }
  }
  window.sstEvent = send;

  // Also send to GA4, but only when the visitor has allowed analytics (the existing consent gate decides).
  const ga = name => { if (typeof window.sstTrack === 'function') window.sstTrack(name); };

  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    let url;
    try { url = new URL(link.href); } catch { return; }
    let name = link.dataset.event || '';
    if (!name && url.hostname === 'wa.me') name = 'whatsapp_click';
    else if (!name && url.origin === 'https://app.saasspendtrack.com' && link.hasAttribute('data-trial-cta')) name = 'trial_click';
    else if (!name && url.origin === location.origin && url.pathname === '/book-demo/') name = 'demo_click';
    if (!name) return;
    send(name);
    ga(name);
  }, { capture: true });

  const views = { '/first-10/': 'first10_view', '/pricing/': 'pricing_view', '/founding-100/': 'founding100_view' };
  if (views[location.pathname]) send(views[location.pathname]);
})();
