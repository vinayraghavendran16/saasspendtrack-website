(() => {
  const measurementId = 'G-S1JFMW83CE';
  const preferenceKey = '__Secure-sst-analytics-choice';
  const campaignCookie = '__Secure-sst-campaign';
  const campaignLifetime = 30 * 24 * 60 * 60;
  const touchFields = { source: 'utm_source', medium: 'utm_medium', campaign: 'utm_campaign', content: 'utm_content' };
  const cookieScope = '; Path=/; Domain=saasspendtrack.com; SameSite=Lax; Secure';
  const optedOutKey = 'ga-disable-' + measurementId;
  const adConsent = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
  const campaignKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content', 'utm_term'];
  const localOnly = document.currentScript?.dataset.analytics === 'first-party';
  let providerLoaded = false;

  function readCookie(key) {
    return document.cookie.split('; ').find(cookie => cookie.startsWith(key + '='))?.slice(key.length + 1);
  }

  function readChoice() {
    return readCookie(preferenceKey);
  }

  function hasSafeTrackingUrl(url) {
    if (url.hash) return false;
    return [...url.searchParams].every(([key, value]) =>
      campaignKeys.includes(key) && /^[a-z0-9_-][a-z0-9._-]{0,79}$/i.test(value));
  }

  function measurementContext() {
    const current = new URL(location.href);
    const canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical || !hasSafeTrackingUrl(current)) return null;
    const page = new URL(canonical.href);
    if (page.origin !== current.origin || page.pathname.replace(/\/$/, '') !== current.pathname.replace(/\/$/, '')) {
      return null;
    }
    const referrer = document.referrer ? new URL(document.referrer) : null;
    if (referrer && (!/^https?:$/.test(referrer.protocol) || !hasSafeTrackingUrl(referrer) ||
      (referrer.origin !== current.origin && referrer.pathname !== '/'))) return null;

    page.search = current.search;
    return { page_location: page.href, page_referrer: referrer ? referrer.origin + '/' : '' };
  }

  function cleanTouch(touch) {
    if (!touch || typeof touch !== 'object' || typeof touch.path !== 'string' ||
      !/^\/[a-z0-9/-]{0,159}$/i.test(touch.path)) return null;
    const clean = { path: touch.path };
    for (const field of Object.keys(touchFields)) {
      const value = touch[field];
      if (typeof value === 'string' && /^[a-z0-9_-][a-z0-9._-]{0,79}$/i.test(value)) clean[field] = value;
    }
    if (typeof touch.referrer === 'string' && /^[a-z0-9.-]{1,120}$/i.test(touch.referrer)) {
      clean.referrer = touch.referrer;
    }
    return clean;
  }

  function captureCampaign(context) {
    const page = new URL(context.page_location);
    const referrer = context.page_referrer ? new URL(context.page_referrer) : null;
    const touch = { path: page.pathname };
    for (const [field, param] of Object.entries(touchFields)) {
      const value = page.searchParams.get(param);
      if (value) touch[field] = value;
    }
    if (referrer && referrer.hostname !== 'saasspendtrack.com' &&
      !referrer.hostname.endsWith('.saasspendtrack.com')) touch.referrer = referrer.hostname;

    const current = Math.floor(Date.now() / 1000);
    let saved = null;
    try {
      const stored = JSON.parse(decodeURIComponent(readCookie(campaignCookie) || 'null'));
      if (stored?.v === 1 && Number.isInteger(stored.expiresAt) &&
        stored.expiresAt > current && stored.expiresAt <= current + campaignLifetime) {
        const first = cleanTouch(stored.first);
        if (first) saved = { v: 1, expiresAt: stored.expiresAt, first, last: cleanTouch(stored.last) };
      }
    } catch {}
    const known = Boolean(touch.source || touch.medium || touch.campaign || touch.referrer);
    const updated = saved || { v: 1, expiresAt: current + campaignLifetime, first: touch, last: null };
    const last = updated.last;
    if (known && (!last || [...Object.keys(touchFields), 'referrer'].some(field => touch[field] !== last[field]))) {
      updated.last = touch;
    } else if (saved) {
      return;
    }
    document.cookie = campaignCookie + '=' + encodeURIComponent(JSON.stringify(updated)) +
      '; Max-Age=' + (updated.expiresAt - current) + cookieScope;
  }

  function loadAnalytics() {
    if (providerLoaded || readChoice() !== 'allowed') return;
    const context = measurementContext();
    // The Google tag can inspect the browser URL itself, so block loading on any unsafe URL.
    if (!context) return;
    captureCampaign(context);
    if (localOnly) return;
    providerLoaded = true;
    window[optedOutKey] = false;
    const queue = window.sstAnalyticsLayer ||= [];
    function tag() { queue.push(arguments); }
    tag('consent', 'default', { ...adConsent, analytics_storage: 'denied' });
    tag('consent', 'update', { analytics_storage: 'granted' });
    tag('js', new Date());
    tag('config', measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: 'saasspendtrack.com',
      ...context,
    });
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId + '&l=sstAnalyticsLayer';
    document.head.append(script);
  }

  function stopAnalytics() {
    window[optedOutKey] = true;
    document.cookie = campaignCookie + '=; Max-Age=0' + cookieScope;
    for (const cookie of document.cookie.split('; ')) {
      const name = cookie.split('=')[0];
      if (/^_ga(?:_[a-z0-9]+)?$/i.test(name)) {
        document.cookie = name + '=; Max-Age=0' + cookieScope;
      }
    }
  }

  const banner = document.createElement('section');
  banner.id = 'cookie-banner';
  banner.setAttribute('aria-label', 'Website analytics preferences');
  banner.hidden = true;
  const explanation = localOnly
    ? 'Allow signup attribution and Google Analytics on marketing pages? This contract check stays in your browser.'
    : 'Allow Google Analytics to measure visits and understand which campaigns lead to signups?';
  banner.innerHTML = `
    <div class="cookie-inner">
      <p>${explanation} <a href="/privacy">Privacy policy</a></p>
      <div class="cookie-actions">
        <button type="button" class="btn btn-sm" data-choice="declined">Decline</button>
        <button type="button" class="btn btn-sm btn-primary" data-choice="allowed">Allow</button>
      </div>
    </div>`;
  document.body.append(banner);

  const preferences = document.createElement('button');
  preferences.type = 'button';
  preferences.className = 'visitor-privacy-settings';
  preferences.textContent = 'Cookie settings';
  preferences.setAttribute('aria-controls', banner.id);
  preferences.setAttribute('aria-expanded', 'false');
  (document.querySelector('.site-footer-links') || document.querySelector('footer') || document.body).append(preferences);

  function show(open) {
    banner.hidden = !open;
    preferences.setAttribute('aria-expanded', String(open));
  }
  preferences.addEventListener('click', () => {
    show(banner.hidden);
    if (!banner.hidden) banner.querySelector('button').focus();
  });

  banner.querySelectorAll('[data-choice]').forEach(button => button.addEventListener('click', () => {
    const nextChoice = button.dataset.choice;
    document.cookie = preferenceKey + '=' + nextChoice + '; Max-Age=15552000' + cookieScope;
    show(false);
    preferences.focus();
    if (nextChoice === 'allowed') {
      if (providerLoaded && window[optedOutKey] && readChoice() === 'allowed') {
        location.reload();
      } else {
        loadAnalytics();
      }
    } else {
      stopAnalytics();
      if (providerLoaded) location.reload();
    }
  }));

  function enforceCurrentChoice() {
    if (providerLoaded && readChoice() !== 'allowed') stopAnalytics();
  }

  window.addEventListener('pageshow', enforceCurrentChoice);
  document.addEventListener('visibilitychange', enforceCurrentChoice);
  const choice = readChoice();
  if (choice === 'allowed') loadAnalytics();
  if (choice !== 'allowed' && choice !== 'declined') show(true);
})();
