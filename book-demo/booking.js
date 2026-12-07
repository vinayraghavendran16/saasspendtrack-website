(() => {
  const fallback = document.querySelector('#booking-link');
  const container = document.querySelector('#booking-widget');
  const destination = new URL(fallback.href);
  const calendlyOrigin = destination.origin;
  const currentPage = new URL(location.href);
  const campaignParams = currentPage.searchParams;
  const campaignKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  const validTag = value => /^[a-z0-9_-][a-z0-9._-]{0,79}$/i.test(value);
  for (const key of campaignKeys) {
    const value = campaignParams.get(key);
    if (value && validTag(value)) destination.searchParams.set(key, value);
  }
  fallback.href = destination.href;

  // The widget script runs on this page. Use the direct link when the page
  // or referrer has a URL parameter we didn't explicitly approve.
  const hasSafeUrl = url => !url.hash && [...url.searchParams].every(([key, value]) =>
    (campaignKeys.includes(key) || key === 'utm_id') && validTag(value));
  if (!hasSafeUrl(currentPage) || (document.referrer && !hasSafeUrl(new URL(document.referrer)))) return;

  const seen = new Set();
  const bookedPath = /^https:\/\/api\.calendly\.com\/scheduled_events\/([a-z0-9-]{1,80})$/i;
  const inviteePath = /^https:\/\/api\.calendly\.com\/scheduled_events\/([a-z0-9-]{1,80})\/invitees\/([a-z0-9-]{1,80})$/i;

  function analyticsAllowed() {
    const choices = document.cookie.split(';').map(cookie => cookie.trim())
      .filter(cookie => cookie.startsWith('__Secure-sst-analytics-choice='));
    return choices.length === 1 && choices[0] === '__Secure-sst-analytics-choice=allowed' &&
      window['ga-disable-G-S1JFMW83CE'] === false && Array.isArray(window.sstAnalyticsLayer);
  }

  function track() {
    window.sstAnalyticsLayer.push(arguments);
  }

  window.addEventListener('message', ({ origin, source, data }) => {
    if (origin !== calendlyOrigin || source !== container.querySelector('iframe')?.contentWindow ||
      data?.event !== 'calendly.event_scheduled' || !analyticsAllowed()) return;
    const eventUri = data.payload?.event?.uri;
    const inviteeUri = data.payload?.invitee?.uri;
    const scheduled = typeof eventUri === 'string' && bookedPath.exec(eventUri);
    const invitee = typeof inviteeUri === 'string' && inviteePath.exec(inviteeUri);
    if (!invitee || !scheduled || scheduled[1] !== invitee[1]) return;

    const booking = invitee[2];
    if (seen.has(booking)) return;
    seen.add(booking);
    try {
      const key = 'sst-calendly-demo:' + booking;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch (_) {}
    track('event', 'demo_booked', { booking_surface: 'calendly_embed' });
  });

  const script = document.createElement('script');
  script.src = 'https://assets.calendly.com/assets/external/widget.js';
  script.async = true;
  script.addEventListener('load', () => {
    if (!window.Calendly?.initInlineWidget) return;
    window.Calendly.initInlineWidget({ url: destination.href, parentElement: container });
    container.hidden = false;
  }, { once: true });
  document.head.append(script);
})();
