import { extractNoticeCandidates, extractRenewalDates, extractRenewalType } from './clauses.js?v=review-1';

const dayMs = 86400000;
const formatter = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });
export const formatDate = value => formatter.format(value);

export function extractReviewDates(text) {
  const lines = text.split(/\r?\n/);
  const orderDates = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^Services\s*\|\s*Order Start Date\s*\|\s*Order End Date\s*\|\s*Order Term \(months\)\s*\|/i.test(lines[i])) continue;
    while (lines[i + 1]?.includes('|')) {
      const row = lines[++i].split('|').map(cell => cell.trim());
      if (row.length === 7 && /^\d{1,3}$/.test(row[3])) orderDates.push('Order End Date: ' + row[2]);
    }
  }
  return extractRenewalDates([text, ...orderDates].join('\n'));
}

export function renewalSummary(order, agreement) {
  const orderText = order.pages.map(page => page.text).join('\n\n');
  const agreementText = agreement?.pages.map(page => page.text).join('\n\n') || '';
  const text = [orderText, agreementText].filter(Boolean).join('\n\n');
  const { dates, ambiguousDates } = extractReviewDates(orderText);
  const date = dates.length === 1 && !ambiguousDates.length ? dates[0] : null;
  const renewal = extractRenewalType(text);
  const notices = extractNoticeCandidates(text).filter(notice => notice.renewalRelated);
  const notice = notices.length === 1 ? notices[0] : null;
  const deadline = date && notice?.calendarDays && renewal?.value === 'Auto-renew' &&
    !order.issues.length && !agreement?.issues.length
    ? date.value - notice.days * dayMs : null;
  return {
    date, deadline,
    noticeDays: notice?.calendarDays ? notice.days : null,
    autoRenews: renewal?.value === 'Auto-renew',
    fields: [
      ['Renewal type', renewal?.value || 'Review needed'],
      ['Renewal or end date', date ? formatDate(date.value) : ambiguousDates.length ? 'Confirm numeric date format' : dates.length > 1 ? 'Multiple dates found' : 'Review needed'],
      ['Renewal notice', notice?.value || (notices.length > 1 ? 'Multiple notice periods found' : 'Review needed')],
      ['Estimated notice deadline', deadline === null ? 'Review needed' : formatDate(deadline)],
    ],
  };
}
