for (const link of document.querySelectorAll('[data-trial-cta]')) {
  updateCampaignLink(link);
  link.addEventListener('click', () => {
    (window.dataLayer ||= []).push({ event: 'sst_trial_click', placement: 'homepage' });
  });
}
