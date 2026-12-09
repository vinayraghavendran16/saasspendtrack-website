/* Shows the homepage proof line only once the tracked count is worth showing. Edit /proof.json to update it. */
(() => {
  const line = document.querySelector('[data-proof]');
  if (!line) return;
  fetch('/proof.json', { cache: 'no-cache' })
    .then(response => (response.ok ? response.json() : null))
    .then(data => {
      const count = Number(data?.cancel_by_dates_tracked);
      if (!Number.isFinite(count) || count < 100) return;
      line.querySelector('[data-proof-count]').textContent = count.toLocaleString('en-US');
      line.hidden = false;
    })
    .catch(() => {});
})();
