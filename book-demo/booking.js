(() => {
  const fallback = document.querySelector('#booking-link');
  const container = document.querySelector('#booking-widget');
  const trigger = document.querySelector('#booking-embed');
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

  const seen = new Set();
  const bookedPath = /^https:\/\/api\.calendly\.com\/scheduled_events\/([a-z0-9-]{1,80})$/i;
  const inviteePath = /^https:\/\/api\.calendly\.com\/scheduled_events\/([a-z0-9-]{1,80})\/invitees\/([a-z0-9-]{1,80})$/i;

  function analyticsAllowed() {
    const choices = document.cookie.split(';').map(cookie => cookie.trim())
      .filter(cookie => cookie.startsWith('__Host-sst-analytics-v2='));
    return choices.length === 1 && choices[0] === '__Host-sst-analytics-v2=allowed' &&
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
    track('event', 'demo_booked', { booking_surface: 'calendly_embed' });
  });

  trigger.hidden = false;
  trigger.addEventListener('click', () => {
    const calendar = document.createElement('iframe');
    const embed = new URL(destination.href);
    embed.searchParams.set('embed_domain', location.hostname);
    embed.searchParams.set('embed_type', 'Inline');
    calendar.title = container.dataset.title;
    calendar.referrerPolicy = 'no-referrer';
    calendar.src = embed.href;
    container.append(calendar);
    container.hidden = false;
    calendar.focus();
    trigger.hidden = true;
  }, { once: true });
})();
