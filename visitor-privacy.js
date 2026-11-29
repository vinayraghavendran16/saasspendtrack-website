(() => {
  const preferenceKey = 'sst-visitor-identification-choice';
  const providerKey = '9NMMZHXZ35NW';
  let choice;
  let providerLoaded = false;
  try { choice = localStorage.getItem(preferenceKey); } catch {}

  function loadVisitorIdentification() {
    if (providerLoaded || window.reb2b) return;
    providerLoaded = true;
    window.reb2b = { loaded: true };
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://ddwl4m2hdecbv.cloudfront.net/b/' + providerKey + '/' + providerKey + '.js.gz';
    document.head.append(script);
  }

  const banner = document.createElement('section');
  banner.id = 'cookie-banner';
  banner.setAttribute('aria-label', 'Visitor identification preferences');
  banner.hidden = true;
  banner.innerHTML = `
    <div class="cookie-inner">
      <p>Allow optional visitor identification by RB2B? The site works with either choice. <a href="/privacy">Privacy policy</a></p>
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
    let saved = false;
    try {
      localStorage.setItem(preferenceKey, nextChoice);
      saved = true;
    } catch {}
    choice = nextChoice;
    show(false);
    preferences.focus();
    if (choice === 'allowed' && saved) loadVisitorIdentification();
    if (choice === 'declined' && providerLoaded && saved) location.reload();
  }));

  if (choice === 'allowed') loadVisitorIdentification();
  if (choice !== 'allowed' && choice !== 'declined') show(true);
})();
