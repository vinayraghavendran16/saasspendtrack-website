const form = document.querySelector('#demo-request');
form.addEventListener('submit', event => {
  event.preventDefault();
  const email = form.querySelector('#demo-email').value.trim();
  const preference = form.querySelector('#demo-time').value.trim();
  const body = [
    'Hi Vinay,',
    '',
    'I’d like a 20-minute SaaS Spend Track demo.',
    '',
    'Work email: ' + email,
    ...(preference ? ['Preferred time and time zone: ' + preference] : []),
  ].join('\n');
  location.href = 'mailto:vinay@saasspendtrack.com?subject=' +
    encodeURIComponent('SaaS Spend Track demo request') + '&body=' + encodeURIComponent(body);
});
