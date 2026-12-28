(() => {
  const labels = document.querySelectorAll('[data-founding-availability]');
  const buttons = document.querySelectorAll('[data-founding-enroll]');
  let request = 0;
  function show(message, open = false) {
    for (const label of labels) label.textContent = message;
    for (const button of buttons) button.hidden = !open;
  }
  async function refresh() {
    const generation = ++request;
    show('Check availability');
    try {
      const response = await fetch('https://app.saasspendtrack.com/api/razorpay/founding-availability',
        {cache:'no-store', credentials:'omit', signal:AbortSignal.timeout(5000)});
      if (!response.ok) return;
      const a = await response.json();
      if (generation !== request || a.pricingVersion !== '2026-12-28' || a.currency !== 'USD' ||
          !Number.isInteger(a.paid) || a.paid < 0 || a.paid > 100) return;
      if (a.state === 'sold_out' && a.paid === 100) show('Founding 100 is full');
      if (a.state === 'reserved') show('Current places are held. Check availability again.');
      if (a.state === 'open' && a.paid < 25 && a.amount === 34900) show('Current first-year price $349', true);
      if (a.state === 'open' && a.paid >= 25 && a.paid < 100 && a.amount === 149900)
        show('First 25 places filled. Current first-year price $1,499', true);
    } catch { /* Keep the schedule and availability fallback. */ }
  }
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
})();
