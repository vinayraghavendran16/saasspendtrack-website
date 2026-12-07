/* Keep campaign context when a visitor goes from the site to the app. */
function updateCampaignLink(link, attribution = {}) {
  const current = new URL(window.location.href);
  const destination = new URL(link.href);
  for (const [key, value] of current.searchParams) {
    if (/^utm_[a-z_]+$/.test(key) || key === 'hero_hook' || key === 'hero_assignment') {
      destination.searchParams.set(key, value);
    }
  }
  for (const [key, value] of Object.entries(attribution)) {
    destination.searchParams.set(key, value);
  }
  link.href = destination.href;
}

// Preserve inbound tags between the public pages in the trial and demo paths.
(() => {
  const current = new URL(location.href);
  const routes = new Set(['/get-started/', '/pricing/', '/contract-check/', '/book-demo/', '/demo/', '/renewal-review/']);
  const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content', 'utm_term'];
  const tags = keys.flatMap(key => {
    const value = current.searchParams.get(key);
    return value && /^[a-z0-9_-][a-z0-9._-]{0,79}$/i.test(value) ? [[key, value]] : [];
  });
  if (!tags.length) return;

  for (const link of document.querySelectorAll('a[href]')) {
    const destination = new URL(link.href);
    if (destination.origin !== current.origin || !routes.has(destination.pathname) ||
        destination.pathname === current.pathname) continue;
    for (const [key, value] of tags) {
      if (!destination.searchParams.has(key)) destination.searchParams.set(key, value);
    }
    link.href = destination.href;
  }
})();
