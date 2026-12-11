import { readContract, renderPdfPage, MAX_TEXT } from './reader.js';
import { reviewEvidence, reviewFields } from './review-clauses.js';
import { renewalSummary, formatDate } from './review-dates.js';
import { loadPublishedAgreement, salesforceAgreements, salesforceArchiveUrl } from './agreements.js';

const sample = 'SaaS order form\nServices End Date: June 30, 2027\nThe agreement automatically renews unless either party gives at least 60 days prior written notice.\nPayment terms: Net 30.\nEither party may terminate for cause after written notice.';

const byId = id => document.getElementById(id);
const form = byId('contract-check-form');
const labelInput = byId('contract-label');
const fileInput = byId('contract-file');
const textInput = byId('contract-text');
const status = byId('check-status');
const submit = byId('check-submit');
const workspace = byId('document-review');
const results = byId('check-results');
const clauseReview = byId('clause-review');
const sourcePages = byId('source-pages');
const originalLink = byId('open-original');
const agreementFile = byId('agreement-file');
const agreementVersion = byId('agreement-version');
const agreementStatus = byId('agreement-status');
const agreementConfirm = byId('agreement-confirm');

const brief = byId('renewal-brief');
const briefTitle = byId('brief-title');
const briefList = byId('brief-contracts');
const BRIEF_LIMIT = 3;
const briefEntries = [];
const openObjectUrls = new Set();

let review;
let orderRun;
let agreementRun;
let originalUrl;
let currentSource;
let previewRun;

for (const link of document.querySelectorAll('[data-trial-cta]')) updateCampaignLink(link);
byId('agreement-archive').href = salesforceArchiveUrl;
for (const [label] of salesforceAgreements) agreementVersion.append(element('option', label));

function element(tag, text = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function revokeSources() {
  if (originalUrl) URL.revokeObjectURL(originalUrl);
  originalUrl = undefined;
}

function clearReview() {
  orderRun?.abort();
  agreementRun?.abort();
  previewRun?.abort();
  byId('page-canvas').replaceChildren();
  revokeSources();
  review = undefined;
  currentSource = undefined;
  agreementFile.value = '';
  agreementConfirm.checked = false;
  workspace.hidden = true;
  sourcePages.replaceChildren();
  results.replaceChildren();
  clauseReview.replaceChildren();
  status.textContent = '';
  agreementStatus.textContent = '';
  submit.disabled = false;
}

function showSource(which, page) {
  const doc = which === 'agreement' ? review?.agreement : review?.order;
  if (!doc) return;
  const showPreview = currentSource?.preview && /\.pdf$/i.test(doc.file?.name || '');
  currentSource = { doc, number: page || 1, preview: Boolean(showPreview) };
  byId('preview-page').hidden = !/\.pdf$/i.test(doc.file?.name || '');
  byId('show-order').setAttribute('aria-pressed', String(which === 'order'));
  byId('show-agreement').setAttribute('aria-pressed', String(which === 'agreement'));
  sourcePages.replaceChildren();
  revokeSources();
  originalLink.hidden = !doc.file;
  originalLink.removeAttribute('href');
  if (doc.file) {
    if (!doc.url) originalUrl = URL.createObjectURL(doc.file);
    originalLink.href = doc.url || originalUrl;
  }
  const numbers = new Set([...doc.pages, ...doc.issues].map(item => item.number));
  for (const number of [...numbers].sort((left, right) => left - right)) {
    const section = element('section');
    section.className = 'review-page';
    section.id = 'source-page-' + number;
    section.tabIndex = -1;
    section.append(element('h3', 'Page ' + number));
    for (const issue of doc.issues.filter(item => item.number === number)) {
      const note = element('p', issue.message);
      note.className = 'review-issues';
      section.append(note);
    }
    const content = doc.pages.find(item => item.number === number);
    if (content) section.append(element('pre', content.text));
    sourcePages.append(section);
  }
  void showPdfPreview();
  if (page && !currentSource.preview) byId('source-page-' + page)?.focus();
}

async function showPdfPreview() {
  previewRun?.abort();
  if (!currentSource) return;
  const { doc, number, preview } = currentSource;
  const container = byId('page-canvas');
  container.replaceChildren();
  sourcePages.hidden = preview;
  byId('source-preview').hidden = !preview;
  byId('preview-page').textContent = preview ? 'Show extracted text' : 'Preview PDF page';
  if (!preview) return;
  const run = previewRun = new AbortController();
  const canvas = element('canvas');
  canvas.setAttribute('aria-label', 'Original PDF page ' + number);
  canvas.setAttribute('role', 'img');
  byId('preview-status').textContent = 'Opening PDF page ' + number + '…';
  try {
    await renderPdfPage(doc.file, number, canvas, run.signal);
    if (run.signal.aborted) return;
    container.replaceChildren(canvas);
    byId('preview-status').textContent = 'Original PDF · Page ' + number;
  } catch {
    if (!run.signal.aborted) byId('preview-status').textContent = 'Preview unavailable. Use Open original to view the PDF.';
  }
}

byId('preview-page').addEventListener('click', () => {
  currentSource.preview = !currentSource.preview;
  void showPdfPreview();
});

function renderFindings(root, orderEvidence, agreementEvidence, includeControls) {
  for (const { id, label } of reviewFields) {
    const orderMatches = orderEvidence.get(id) || [];
    const agreementMatches = agreementEvidence.get(id) || [];
    const row = element(includeControls ? 'details' : 'section');
    row.className = 'review-clause';
    const heading = element(includeControls ? 'summary' : 'h3', label);
    if (includeControls) {
      const matches = orderMatches.length + agreementMatches.length;
      heading.append(element('span', matches ? `${matches} source ${matches === 1 ? 'match' : 'matches'}` : 'Review needed'));
      row.open = ['renewal', 'notice', 'endDate', 'orderValue'].includes(id) && matches > 0;
    }
    row.append(heading);
    if (!orderMatches.length && !agreementMatches.length) row.append(element('p', 'No matching text identified.'));
    for (const [kind, items] of [['order', orderMatches], ['agreement', agreementMatches]]) {
      for (const { page, snippet } of items) {
        const item = element('div');
        const label = kind === 'order' ? 'Order form' : review.agreement.candidate ? 'Published MSA' : 'Attached MSA';
        item.className = 'review-evidence';
        const citation = element(includeControls ? 'button' : 'p', `${label} · Page ${page}`);
        if (includeControls) {
          citation.type = 'button';
          citation.className = 'conversion-link';
          citation.addEventListener('click', () => showSource(kind, page));
        }
        item.append(citation, element('blockquote', snippet));
        row.append(item);
      }
    }
    root.append(row);
  }
}

function trustedAgreement() {
  return review.agreement && agreementConfirm.checked ? review.agreement : null;
}

function appendSummary(root, summary) {
  const facts = element('dl');
  for (const [key, value] of summary.fields) {
    const row = element('div');
    row.append(element('dt', key), element('dd', value));
    facts.append(row);
  }
  root.append(facts);
}

function renderSummary() {
  const summary = renewalSummary(review.order, trustedAgreement());
  results.replaceChildren(element('h3', 'Your contract check'));
  appendSummary(results, summary);
  if (review.agreement && !agreementConfirm.checked) {
    results.append(element('p', 'The MSA is shown for comparison. Verify it before using its terms in the deadline estimate.'));
  }
  results.append(element('p', 'Verify extracted terms against the signed agreement and any amendments.'));
  const actions = element('div');
  actions.className = 'conversion-actions';
  if (!review.isSample) {
    const add = element('button', 'Add to renewal brief');
    add.type = 'button';
    add.className = 'btn btn-dark-outline';
    add.addEventListener('click', () => {
      if (briefEntries.length === BRIEF_LIMIT) {
        status.textContent = 'Remove a contract from the brief before adding another.';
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
      briefEntries.push({ label, renewalDate: summary.date?.value ?? null, deadline: summary.deadline });
      form.reset();
      clearReview();
      renderBrief();
      status.textContent = 'Contract added to the brief.';
      briefTitle.focus();
    });
    actions.append(add);
  }
  const canSave = summary.deadline !== null && !review.isSample;
  const trial = element('a', canSave ? 'Save this deadline free' : 'Track your renewals for free');
  trial.href = 'https://app.saasspendtrack.com/?mode=trial&offer=first10&src=contract_check';
  trial.className = 'btn btn-primary';
  updateCampaignLink(trial);
  if (canSave) {
    // Only these fields leave the page, and only in the URL fragment, which browsers never send to a server.
    trial.hash = 'import=' + importPayload(summary);
    trial.addEventListener('click', () => window.sstEvent?.('contract_check_saved'));
    results.append(element('p', 'Save this cancel-by date to a free workspace and get reminders at 60, 30 and 7 days. We will load 9 more contracts for you.'));
  }
  actions.append(trial);
  results.append(actions);
  if (!review.isSample) window.sstEvent?.('contract_check_completed');
}

function isoDay(value) {
  return value === null || value === undefined ? undefined : new Date(value).toISOString().slice(0, 10);
}

function importPayload(summary) {
  const payload = {
    v: 1,
    label: labelInput.value.trim().slice(0, 80) || undefined,
    renewal_date: isoDay(summary.date?.value),
    notice_days: Number.isInteger(summary.noticeDays) ? summary.noticeDays : undefined,
    notice_type: Number.isInteger(summary.noticeDays) ? 'calendar' : undefined,
    cancel_by: isoDay(summary.deadline),
    auto_renews: summary.autoRenews || undefined,
  };
  const encode = data => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data))))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  let encoded = encode(payload);
  for (const key of ['label', 'notice_type']) {
    if (encoded.length <= 1500) break;
    delete payload[key];
    encoded = encode(payload);
  }
  return encoded;
}

function renderReview() {
  byId('show-agreement').disabled = !review.agreement;
  byId('agreement-confirm-label').hidden = !review.agreement;
  renderSummary();
  clauseReview.replaceChildren();
  renderFindings(clauseReview, review.order.evidence, review.agreement?.evidence || new Map(), true);
}

function documentWithEvidence(document) {
  return { ...document, evidence: reviewEvidence(document) };
}

function resetAgreement() {
  review.agreement = null;
  agreementConfirm.checked = false;
  showSource('order');
  renderReview();
}

async function loadAgreement(signedFile) {
  if (!review) return;
  agreementRun?.abort();
  const run = agreementRun = new AbortController();
  resetAgreement();
  agreementStatus.textContent = signedFile ? 'Reading the attached agreement…' : 'Loading Salesforce’s published agreement…';
  try {
    const source = signedFile ? { file: signedFile } : await loadPublishedAgreement(agreementVersion.selectedIndex, run.signal);
    const read = await readContract(source.file, { signal: run.signal, progress: line => {
      if (!run.signal.aborted) agreementStatus.textContent = line;
    } });
    if (run.signal.aborted) return;
    review.agreement = documentWithEvidence({ ...read, url: source.url, candidate: !signedFile });
    agreementStatus.textContent = signedFile
      ? 'Attachment loaded. Confirm it governs this order before applying its terms.'
      : 'Published reference loaded. Confirm the version against the signed order before applying its terms.';
    renderReview();
  } catch (error) {
    if (run.signal.aborted) return;
    agreementStatus.textContent = signedFile ? `Could not read the attachment. ${error.message}`
      : 'The published PDF could not be read. Open the vendor archive or attach the signed agreement.';
  }
}

function reportDocument() {
  const root = element('main');
  root.append(element('h1', 'SaaS Spend Track contract review'), element('p', review.label));
  if (review.agreement) {
    const line = element('p', agreementConfirm.checked ? 'Confirmed agreement: ' : 'Reference only: ');
    line.append(element('span', review.agreement.file.name));
    if (review.agreement.url) {
      const link = element('a', ' Vendor source');
      link.href = review.agreement.url;
      line.append(link);
    }
    root.append(line);
  }
  for (const [label, doc] of [['Order form', review.order], ['MSA', review.agreement]]) {
    for (const issue of doc?.issues || []) root.append(element('p', `${label}, page ${issue.number}: ${issue.message}`));
  }
  root.append(element('p', 'Verify extracted terms against the signed agreement and any amendments.'));
  appendSummary(root, renewalSummary(review.order, trustedAgreement()));
  renderFindings(root, review.order.evidence, review.agreement?.evidence || new Map(), false);
  return root;
}

function downloadReport() {
  if (!review) return;
  const doc = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Contract review</title><style>body{font:16px/1.5 system-ui;max-width:760px;margin:32px auto;padding:0 16px;color:#122b22}dt{font-weight:700}dd{margin:0 0 .5rem}section{border-top:1px solid #ccc}blockquote{margin:.25rem 0 .75rem 1rem}p{overflow-wrap:anywhere}@media print{blockquote{break-inside:avoid}}</style><body>' + reportDocument().outerHTML + '</body></html>';
  const url = URL.createObjectURL(new Blob([doc], { type: 'text/html' }));
  openObjectUrls.add(url);
  const link = element('a');
  link.href = url;
  link.download = 'saas-spend-track-contract-review.html';
  link.click();
  setTimeout(() => {
    openObjectUrls.delete(url);
    URL.revokeObjectURL(url);
  }, 60000);
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  clearReview();
  const run = orderRun = new AbortController();
  const file = fileInput.files[0];
  const text = textInput.value.trim();
  if (!file && !text) {
    status.textContent = 'Choose a contract or paste its clauses first.';
    return;
  }
  submit.disabled = true;
  status.textContent = 'Opening the contract…';
  try {
    if (!file && text.length > MAX_TEXT) throw new Error('Paste fewer than 250,000 characters.');
    const read = file ? await readContract(file, { signal: run.signal, progress: line => {
      if (!run.signal.aborted) status.textContent = line;
    } }) : { pages: [{ number: 1, text }], issues: [], ocrCount: 0 };
    if (run.signal.aborted) return;
    const label = labelInput.value.trim() || file?.name || 'Pasted contract';
    review = { order: documentWithEvidence(read), agreement: null, label, isSample: !file && text === sample };
    byId('review-document-name').textContent = label;
    workspace.hidden = false;
    const salesforce = /\b(?:salesforce(?:\.com)?|sfdc)\b/i.test([file?.name || '', ...read.pages.map(page => page.text)].join(' '));
    agreementVersion.selectedIndex = 0;
    byId('published-agreement').hidden = !salesforce;
    showSource('order');
    renderReview();
    byId('review-title').focus();
    status.textContent = read.issues.length ? 'Review ready. Some pages need a manual check.'
      : read.ocrCount ? 'Review ready. Verify OCR text against the original.' : 'Contract review ready.';
    if (salesforce) void loadAgreement();
  } catch (error) {
    if (!run.signal.aborted) status.textContent = error.name === 'PasswordException'
      ? 'This PDF is password protected. Choose an unlocked copy or paste the relevant clauses.'
      : error.message || 'The contract could not be opened.';
  } finally {
    if (!run.signal.aborted) submit.disabled = false;
  }
});

fileInput.addEventListener('change', () => {
  clearReview();
  if (fileInput.files.length) status.textContent = 'File selected. Choose Check contract to review it.';
});
textInput.addEventListener('input', () => {
  fileInput.value = '';
  clearReview();
});
byId('sample-contract').addEventListener('click', () => {
  fileInput.value = '';
  textInput.value = sample;
  form.requestSubmit();
});
byId('clear-contract').addEventListener('click', () => {
  form.reset();
  clearReview();
  fileInput.focus();
});
agreementFile.addEventListener('change', () => {
  if (agreementFile.files[0]) void loadAgreement(agreementFile.files[0]);
});
agreementVersion.addEventListener('change', () => {
  agreementFile.value = '';
  void loadAgreement();
});
agreementConfirm.addEventListener('change', renderSummary);
byId('show-order').addEventListener('click', () => showSource('order'));
byId('show-agreement').addEventListener('click', () => showSource('agreement'));
byId('download-review').addEventListener('click', downloadReport);
byId('print-review').addEventListener('click', () => {
  const closed = [...clauseReview.querySelectorAll('details:not([open])')];
  for (const row of closed) row.open = true;
  document.body.dataset.print = 'review';
  window.print();
  delete document.body.dataset.print;
  for (const row of closed) row.open = false;
});
window.addEventListener('pagehide', () => {
  revokeSources();
  for (const url of openObjectUrls) URL.revokeObjectURL(url);
});
function renderBrief() {
  briefList.replaceChildren();
  const sortedEntries = [...briefEntries].sort((left, right) =>
    (left.deadline ?? Infinity) - (right.deadline ?? Infinity) || 0);
  for (const entry of sortedEntries) {
    const { label } = entry;
    const row = element('li', '');
    const renewalDate = entry.renewalDate === null ? 'Review needed' : formatDate(entry.renewalDate);
    const noticeDate = entry.deadline === null ? 'Review needed' : formatDate(entry.deadline);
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
