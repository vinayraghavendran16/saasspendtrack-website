const salesforceDocuments = 'https://www.salesforce.com/en-us/wp-content/uploads/sites/4/documents/legal/';
const salesforceArchive = salesforceDocuments + 'Master%20Subscription%20Agreement%20Archive/';

// Candidates are published terms. The order form alone may not identify its governing MSA.
export const salesforceAgreements = [
  ['Current published MSA', salesforceDocuments + 'salesforce_MSA.pdf'],
  ['September–October 2026', salesforceArchive + 'salesforce_MSA-09012026-10152026.pdf'],
  ['June–September 2026', salesforceArchive + 'salesforce_MSA_06012026-09012026.pdf'],
  ['September 2025–June 2026', salesforceArchive + 'salesforce_MSA_09152025-06012026.pdf'],
  ['October 2023–September 2025', salesforceArchive + 'Salesforce_MSA_10162023-09152025.pdf'],
  ['September–November 2022', salesforceArchive + 'Salesforce_MSA-091522-111822.pdf'],
];
export const salesforceArchiveUrl = 'https://www.salesforce.com/company/legal/agreement-archive/';

export async function loadPublishedAgreement(index, signal) {
  const entry = salesforceAgreements[index];
  if (!entry) throw new Error('Select a published MSA version.');
  const [label, url] = entry;
  const response = await fetch(url, { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal });
  if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) throw new Error('The vendor PDF is unavailable.');
  const blob = await response.blob();
  return { url, file: new File([blob], `Salesforce · ${label}.pdf`, { type: 'application/pdf' }) };
}
