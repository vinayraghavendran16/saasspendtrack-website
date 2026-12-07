import { extractRenewalType, extractNoticeCandidates } from './clauses.js';

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PAGES = 40;
const MAX_TEXT = 250000;
const BRIEF_LIMIT = 3;
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
const dateFormatter = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });
const sample = 'SaaS order form\nServices End Date: June 30, 2027\nThe agreement automatically renews unless either party gives at least 60 days prior written notice.';

const form = document.querySelector('#contract-check-form');
const labelInput = document.querySelector('#contract-label');
const brief = document.querySelector('#renewal-brief');
const briefTitle = document.querySelector('#brief-title');
const briefList = document.querySelector('#brief-contracts');
const briefEntries = [];
const fileInput = document.querySelector('#contract-file');
const textInput = document.querySelector('#contract-text');
const status = document.querySelector('#check-status');
const results = document.querySelector('#check-results');
const submit = document.querySelector('#check-submit');
const sampleButton = document.querySelector('#sample-contract');
let checkNumber = 0;
let pdfTask;

for (const link of document.querySelectorAll('[data-trial-cta]')) updateCampaignLink(link);

function parseRenewalDates(text) {
  const dates = new Map();
  const months = 'january february march april may june july august september october november december'.split(' ');
  const expression = /\b(?:renewal\s+date|(?:(?:initial\s+)?term|services?|subscription(?:\s+term)?|contract|order\s+form|order)\s+(?:end(?:s\s+on|\s+date)?|expir(?:ation(?:\s+date)?|y(?:\s+date)?|es\s+on))|(?:expiration|expiry|end)\s+date)\s*[:–—-]?\s*(?:(\d{4})-(\d{2})-(\d{2})|([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})|(\d{1,2})\s+([A-Za-z]{3,9})\.?[,]?\s+(\d{4})|(\d{1,2})\/(\d{1,2})\/(\d{4}))\b/gi;
  const ambiguousDates = [];
  for (const match of text.matchAll(expression)) {
    const [, isoYear, isoMonth, isoDay, monthFirst, dayAfterMonth, yearAfterMonth,
      dayBeforeMonth, monthSecond, yearAfterDay, firstNumber, secondNumber, numericYear] = match;
    const clause = match[0].replace(/\s+/g, ' ');
    const year = Number(isoYear || yearAfterMonth || yearAfterDay || numericYear);
    const word = (monthFirst || monthSecond || '').toLowerCase();
    let day = Number(isoDay || dayAfterMonth || dayBeforeMonth);
    let month = isoMonth ? Number(isoMonth) - 1 :
      months.findIndex(name => name === word || name.slice(0, 3) === word);
    if (numericYear) {
      const first = Number(firstNumber);
      const second = Number(secondNumber);
      if (first > 0 && second > 0 && first <= 12 && second <= 12 && first !== second) {
        ambiguousDates.push(clause);
        continue;
      }
      day = first > 12 ? first : second;
      month = (first > 12 ? second : first) - 1;
    }
    const date = new Date(Date.UTC(year, month, day));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month && date.getUTCDate() === day) {
      dates.set(date.valueOf(), clause);
    }
  }
  return { dates: [...dates].map(([value, clause]) => ({ value, clause })), ambiguousDates };
}

async function readDocument(file, run) {
  if (file.size > MAX_BYTES) throw new Error('Choose a file under 10 MB or paste the relevant clauses.');
  if (/\.txt$/i.test(file.name)) return file.text();
  if (!/\.pdf$/i.test(file.name)) throw new Error('Choose a PDF or TXT file, or paste the relevant clauses.');
  const pdfjs = await import(PDFJS + 'pdf.min.mjs');
  const bytes = await file.arrayBuffer();
  if (run !== checkNumber) return '';
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false, stopAtErrors: true });
  pdfTask = task;
  try {
    const doc = await task.promise;
    if (doc.numPages > MAX_PAGES) throw new Error('This preview reads up to 40 pages. Paste the renewal clauses or use the workspace for a larger contract.');
    let text = '';
    let unreadable = 0;
    for (let i = 1; i <= doc.numPages; i++) {
      if (run !== checkNumber) return '';
      status.textContent = `Reading page ${i} of ${doc.numPages}…`;
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items.map(item => item.str ?? '').join(' ');
      if (!/\p{L}/u.test(pageText)) unreadable++;
      text += pageText + '\n\n';
      if (text.length > MAX_TEXT) throw new Error('There’s too much text to check here. Paste the renewal clauses or open the workspace.');
    }
    // A blank or scanned page can contain an amendment we cannot compare.
    if (unreadable) throw new Error(`${unreadable} of ${doc.numPages} pages had no readable text. Paste the relevant clauses or open the workspace for OCR.`);
    return text;
  } finally {
    if (pdfTask === task) {
      pdfTask = undefined;
      await task.destroy();
    }
  }
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function render(text) {
  const renewal = extractRenewalType(text);
  const notices = extractNoticeCandidates(text);
  const { dates, ambiguousDates } = parseRenewalDates(text);
  const renewalDate = dates.length === 1 && !ambiguousDates.length ? dates[0] : null;
  const agreement = /\b(?:master\s+(?:subscription|services?|license)\s+agreement|(?:incorporated\s+by\s+reference|governed\s+by|subject\s+to)\s+(?:the\s+)?(?:applicable\s+)?(?:agreement|terms(?:\s+and\s+conditions)?|MSA))\b/i.exec(text);
  const notice = notices.length === 1 ? notices[0] : null;
  const deadline = renewalDate && notice && /^\d+ days? \(/.test(notice.value) &&
    renewal?.value === 'Auto-renew' && !/\bbusiness days?\b/i.test(text)
    ? renewalDate.value - notice.days * 86400000 : null;
  const fields = [
    ['Renewal type', renewal?.value || 'Could not identify'],
    ['Renewal or end date', renewalDate ? dateFormatter.format(renewalDate.value) : ambiguousDates.length ? 'Numeric date format needs confirmation' : dates.length > 1 ? 'Multiple dates found' : 'Could not identify'],
    ['Notice period', notice?.value || (notices.length > 1 ? 'Multiple terms found' : 'Could not identify')],
    ['Estimated notice date', deadline === null ? 'Review the contract before relying on a date' : dateFormatter.format(deadline)],
  ];
  const list = document.createElement('dl');
  for (const [key, value] of fields) {
    const row = document.createElement('div');
    row.append(element('dt', key), element('dd', value));
    list.append(row);
  }
  results.replaceChildren(element('h3', 'Your contract check'), list);
  const excerpts = [
    ...dates.map(date => date.clause),
    ...ambiguousDates,
    ...(renewal?.snippets ?? []),
    ...notices.map(candidate => candidate.snippet),
  ].filter(Boolean);
  if (excerpts.length) {
    results.append(element('h4', 'Source text'));
    for (const excerpt of new Set(excerpts)) results.append(element('blockquote', excerpt));
  }
  if (ambiguousDates.length) {
    results.append(element('p', 'Confirm the numeric date in the agreement and paste it with the month spelled out.'));
  }
  if (deadline === null) {
    results.append(element('p', agreement
      ? 'This document mentions separate agreement terms. Check the signed master agreement and amendments. Paste the relevant renewal and notice clauses here together with the order form’s end date.'
      : 'If the order form omits renewal or notice terms, check the master agreement and any amendments. Paste the relevant clauses together with the order form’s end date.'));
  }
  results.append(element('p', 'Check these terms against the signed agreement and any amendments.'));

  if (text !== sample) {
    const addButton = element('button', 'Add to renewal brief');
    addButton.type = 'button';
    addButton.className = 'btn btn-dark-outline';
    addButton.addEventListener('click', () => {
      if (briefEntries.length === BRIEF_LIMIT) {
        status.textContent = 'The brief holds three contracts. Remove an entry to add another.';
        briefTitle.focus();
        return;
      }
      const hasLabel = label => briefEntries.some(entry => entry.label.toLowerCase() === label.toLowerCase());
      const label = labelInput.value.trim() || ['Contract 1', 'Contract 2', 'Contract 3'].find(name => !hasLabel(name));
      if (hasLabel(label)) {
        status.textContent = 'This label is already in the brief. Choose a different label or remove the earlier entry.';
        labelInput.focus();
        return;
      }
      briefEntries.push({ label, renewalDate: renewalDate?.value ?? null, deadline });
      form.reset();
      reset();
      renderBrief();
      status.textContent = 'Contract added to the brief.';
      briefTitle.focus();
    });
    results.append(addButton);
  }

  const trackOneRenewal = deadline !== null && text !== sample;
  const trialLink = element('a', trackOneRenewal ? 'Track this renewal for free' : 'Track your renewals for free');
  trialLink.href = 'https://app.saasspendtrack.com/?mode=trial';
  trialLink.className = 'btn btn-primary';
  updateCampaignLink(trialLink);
  results.append(trialLink, element('p', 'Add your contract in the workspace to save its details.'));
  results.hidden = false;
  results.focus();
  return Boolean(renewal || notices.length || dates.length || ambiguousDates.length);
}

function renderBrief() {
  briefList.replaceChildren();
  const sortedEntries = [...briefEntries].sort((left, right) =>
    (left.deadline ?? Infinity) - (right.deadline ?? Infinity) || 0);
  for (const entry of sortedEntries) {
    const { label } = entry;
    const row = element('li', '');
    const renewalDate = entry.renewalDate === null ? 'Review needed' : dateFormatter.format(entry.renewalDate);
    const noticeDate = entry.deadline === null ? 'Review needed' : dateFormatter.format(entry.deadline);
    const remove = element('button', 'Remove');
    remove.className = 'conversion-link';
    remove.type = 'button';
    remove.setAttribute('aria-label', `Remove ${label}`);
    remove.addEventListener('click', () => {
      briefEntries.splice(briefEntries.indexOf(entry), 1);
      renderBrief();
      if (brief.hidden) labelInput.focus();
      else briefTitle.focus();
    });
    row.append(
      element('h3', label),
      element('p', `Renewal or end date: ${renewalDate}`),
      element('p', `Estimated notice deadline: ${noticeDate}`),
      remove,
    );
    briefList.append(row);
  }
  brief.hidden = briefEntries.length === 0;
  document.querySelector('#check-another').hidden = briefEntries.length === BRIEF_LIMIT;
}

document.querySelector('#check-another').addEventListener('click', () => labelInput.focus());
document.querySelector('#print-brief').addEventListener('click', () => window.print());
document.querySelector('#clear-brief').addEventListener('click', () => {
  briefEntries.length = 0;
  renderBrief();
  labelInput.focus();
});

function reset() {
  checkNumber++;
  if (pdfTask) {
    pdfTask.destroy().catch(() => {});
    pdfTask = undefined;
  }
  results.replaceChildren();
  results.hidden = true;
  status.textContent = '';
  submit.disabled = false;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  reset();
  const run = checkNumber;
  const file = fileInput.files[0];
  submit.disabled = true;
  try {
    const text = file ? await readDocument(file, run) : textInput.value;
    if (run !== checkNumber) return;
    if (!text.trim()) throw new Error('Choose a contract or paste its renewal clauses first.');
    if (text.length > MAX_TEXT) throw new Error('Paste fewer than 250,000 characters.');
    status.textContent = render(text)
      ? 'Contract check complete.'
      : 'No renewal date or notice terms were identified in the text provided.';
  } catch (error) {
    if (run === checkNumber) {
      status.textContent = error.name === 'PasswordException'
        ? 'This PDF is password-protected. Paste the relevant clauses instead.'
        : error.message || 'Could not read the file. Try pasting the relevant clauses.';
    }
  } finally {
    if (run === checkNumber) submit.disabled = false;
  }
});

fileInput.addEventListener('change', () => {
  reset();
  if (fileInput.files.length) form.requestSubmit();
});
textInput.addEventListener('input', () => {
  fileInput.value = '';
  reset();
});
sampleButton.addEventListener('click', () => {
  fileInput.value = '';
  textInput.value = sample;
  form.requestSubmit();
});
document.querySelector('#clear-contract').addEventListener('click', () => {
  form.reset();
  reset();
  fileInput.focus();
});
