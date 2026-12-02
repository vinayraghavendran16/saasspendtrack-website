const FOUNDING_CUSTOMER_CAP = 25;
for (const label of document.querySelectorAll('[data-founding-availability]')) {
  label.textContent = 'Founding is limited to the first ' + FOUNDING_CUSTOMER_CAP + ' customers. Sign in to check availability.';
}
