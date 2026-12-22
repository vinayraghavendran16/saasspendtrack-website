/* Keep campaign context when a visitor goes from the site to the app. */
const websiteCampaignKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content', 'utm_term'];
const isWebsiteCampaignValue = value => /^[a-z0-9_-][a-z0-9._-]{0,79}$/i.test(value);
function updateCampaignLink(link, attribution = {}) {
  const current = new URL(window.location.href);
  const destination = new URL(link.href);
  for (const [key, value] of current.searchParams) {
    if (websiteCampaignKeys.includes(key) && isWebsiteCampaignValue(value)) {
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
  const routes = new Set(['/first-10/', '/get-started/', '/pricing/', '/contract-check/', '/book-demo/', '/demo/', '/renewal-review/',
    '/saas-renewal-tracking/', '/tools/saas-renewal-tracker-template/']);
  const tags = websiteCampaignKeys.flatMap(key => {
    const value = current.searchParams.get(key);
    return value && isWebsiteCampaignValue(value) ? [[key, value]] : [];
  });
  if (!tags.length) return;

  for (const link of document.querySelectorAll('a[href]')) {
    const destination = new URL(link.href);
    const funnelLink = destination.origin === current.origin && routes.has(destination.pathname) &&
      destination.pathname !== current.pathname;
    const trialLink = destination.origin === 'https://app.saasspendtrack.com' &&
      destination.pathname === '/' && link.hasAttribute('data-trial-cta');
    const demoLink = destination.origin === 'https://sst-acme-interactive-demo.pages.dev' &&
      destination.pathname === '/demo/' && link.hasAttribute('data-demo-cta');
    if (!funnelLink && !trialLink && !demoLink) continue;
    for (const [key, value] of tags) {
      if (!destination.searchParams.has(key)) destination.searchParams.set(key, value);
    }
    link.href = destination.href;
  }
})();
