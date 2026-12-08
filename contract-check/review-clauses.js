// The clause catalog and deterministic extractors used by the app review.
import { extractNoticeCandidates, extractRenewalType, findMatch, snippetAround, wordToNum } from './clauses.js?v=review-1';
import { extractReviewDates } from './review-dates.js';

const CLAUSE_LIBRARY = [
  // --- commercial / financial
  { id: 'renewal',     label: 'Renewal type',        dim: 'financial',   weight: 2, extractor: 'renewalType',  critical: true },
  { id: 'notice',      label: 'Notice period',       dim: 'financial',   weight: 2, extractor: 'noticePeriod', critical: true },
  { id: 'term',        label: 'Term length',         dim: 'financial',   weight: 1, extractor: 'termLength' },
  { id: 'priceCap',    label: 'Price escalation cap',dim: 'financial',   weight: 2, extractor: 'priceCap',     critical: true },
  { id: 'paymentDays', label: 'Payment terms',       dim: 'financial',   weight: 1, extractor: 'paymentDays' },
  { id: 'lateFee',     label: 'Late payment penalty',dim: 'financial',   weight: 1, extractor: 'lateFee' },
  // --- legal
  { id: 'governingLaw',label: 'Governing law',       dim: 'legal',       weight: 1, extractor: 'governingLaw', critical: true },
  { id: 'disputes',    label: 'Dispute resolution',  dim: 'legal',       weight: 1, extractor: 'disputes' },
  { id: 'indemnity',   label: 'Indemnification',     dim: 'legal',       weight: 2, extractor: 'indemnity' },
  { id: 'liabilityCap',label: 'Limitation of liability', dim: 'legal',   weight: 2, extractor: 'liabilityCap', critical: true },
  { id: 'warranty',    label: 'Warranty / disclaimer', dim: 'legal',     weight: 1, extractor: 'warranty' },
  { id: 'assignment',  label: 'Assignment / change of control', dim: 'legal', weight: 1, extractor: 'assignment' },
  // --- operational / functional
  { id: 'sla',         label: 'Service level (SLA)', dim: 'operational', weight: 2, extractor: 'sla',          critical: true },
  { id: 'support',     label: 'Support tier',        dim: 'functional',  weight: 1, extractor: 'support' },
  { id: 'termination', label: 'Termination rights',  dim: 'operational', weight: 2, extractor: 'termination' },
  // --- data / security / compliance
  { id: 'dpa',         label: 'Data processing / DPA',dim: 'data',       weight: 2, extractor: 'dpa',          critical: true },
  { id: 'security',    label: 'Security certifications', dim: 'data',    weight: 2, extractor: 'security' },
  { id: 'audit',       label: 'Right to audit',      dim: 'compliance',  weight: 1, extractor: 'audit' },
];

function _find(text, patterns, radius = 90) {
  for (const re of patterns) { const m = text.match(re); if (m) return { m, snippet: snippetAround(text, m.index, m[0].length, radius) }; }
  return null;
}
function _re(text, pats) {
  const r = _find(text, pats); if (!r) return null;
  return { value: r.m[0].replace(/\s+/g, ' ').trim().slice(0, 140), snippet: r.snippet };
}

function extractPaymentDays(text) {
  const p = _find(text, [
    /\bnet\s+(\d{1,3})\s+days?\b/i,
    /\bnet[\s-]+(\d{1,3})\b/i,                 // order-form shorthand "Net 30"
    /payment\s+terms?\s*:?\s*net\s+(\d{1,3})\b/i,
    /\bpayment.{0,40}?within\s+(\d{1,3})\s+days?\b/i,
    /\bdue\s+(?:and\s+payable\s+)?within\s+(\d{1,3})\s+days?\b/i,
    /\b(\d{1,3})\s+days?\s+from\s+(?:the\s+)?invoice\s+date\b/i,
  ]);
  if (!p) return null;
  const days = parseInt(p.m[1], 10);
  return { value: `Net ${days}`, days, snippet: p.snippet };
}
function extractLateFee(text) {
  return _re(text, [
    /late\s+(?:payment\s+)?(?:fee|charge|interest)[^.]{0,120}?\d+(?:\.\d+)?\s*%/i,
    /interest\s+at\s+(?:the\s+)?rate\s+of\s+\d+(?:\.\d+)?\s*%[^.]{0,80}?per\s+(?:month|annum)/i,
  ]);
}
function extractGoverningLaw(text) {
  const r = _find(text, [
    /governed\s+by\s+(?:and\s+construed\s+in\s+accordance\s+with\s+)?the\s+laws\s+of\s+(?:the\s+)?([A-Z][A-Za-z\s,]{2,40}?)(?:[.,]|\s+without)/i,
    /laws\s+of\s+(?:the\s+)?([A-Z][A-Za-z\s,]{2,40}?)\s+shall\s+govern/i,
    /jurisdiction\s+of\s+(?:the\s+courts\s+of\s+)?([A-Z][A-Za-z\s,]{2,40})/i,
  ]);
  if (!r) return null;
  return { value: r.m[1].trim(), snippet: r.snippet };
}
function extractDisputes(text) {
  return _re(text, [
    /\bbinding\s+arbitration\b[^.]{0,120}/i,
    /\barbitration\s+(?:under|in\s+accordance\s+with|administered\s+by)[^.]{0,120}/i,
    /\bexclusive\s+jurisdiction\s+of\s+(?:the\s+)?courts[^.]{0,80}/i,
    /\bmediation\s+(?:prior\s+to|before)[^.]{0,80}/i,
  ]);
}
function extractIndemnity(text) {
  return _re(text, [
    /\b(?:mutual|one[-\s]way)\s+indemnifi(?:cation|es)[^.]{0,120}/i,
    /\bshall\s+indemnify[^.]{0,160}/i,
    /\bindemnification\s+(?:cap|limit)[^.]{0,80}/i,
  ]);
}
function extractLiabilityCap(text) {
  const r = _find(text, [
    /(?:limitation|limit)\s+of\s+liability[^.]{0,180}/i,
    /(?:aggregate\s+)?liability[^.]{0,80}?(?:not\s+exceed|shall\s+not\s+exceed|capped?\s+at|limited\s+to)[^.]{0,80}/i,
    /\btotal\s+liability[^.]{0,120}?(?:12|twelve)\s+months['’]?\s+(?:fees|charges)/i,
  ]);
  if (!r) return null;
  const txt = r.m[0];
  let cap = null;
  const mult = txt.match(/(\d+(?:\.\d+)?)\s*(?:x|times)\s+(?:the\s+)?(?:annual\s+)?fees/i);
  const months = txt.match(/(\d{1,2}|six|twelve|eighteen|twenty[-\s]four)\s+months['’]?\s+(?:fees|charges)/i);
  if (mult) cap = `${mult[1]}x annual fees`;
  else if (months) cap = `${wordToNum(months[1]) || months[1]} months' fees`;
  else cap = txt.replace(/\s+/g, ' ').trim().slice(0, 140);
  return { value: cap, snippet: r.snippet };
}
function extractWarranty(text) {
  return _re(text, [
    /\bAS[-\s]?IS\b[^.]{0,80}/i,
    /\bwithout\s+warranty\s+of\s+any\s+kind\b[^.]{0,80}/i,
    /\bdisclaim(?:s|er)[^.]{0,80}?warranties[^.]{0,80}/i,
    /\blimited\s+warranty[^.]{0,120}/i,
  ]);
}
function extractAssignment(text) {
  return _re(text, [
    /\bchange\s+of\s+control[^.]{0,140}/i,
    /\bassignment[^.]{0,80}?(?:prior\s+written\s+consent|not\s+assigned)[^.]{0,80}/i,
    /\bmay\s+not\s+assign\b[^.]{0,80}/i,
  ]);
}
function extractSla(text) {
  const r = _find(text, [
    /(?:uptime|availability)[^.]{0,80}?(\d{2,3}(?:\.\d+)?)\s*%/i,
    /service\s+level[^.]{0,80}?(\d{2,3}(?:\.\d+)?)\s*%/i,
  ]);
  if (!r) return null;
  const pct = parseFloat(r.m[1]);
  return { value: `${pct}% uptime`, pct, snippet: r.snippet };
}
function extractSupport(text) {
  return _re(text, [
    /\b(24\s*[x\/]\s*7|business\s+hours|9\s*[x\/]\s*5)[^.]{0,80}?support/i,
    /support\s+(?:is\s+)?(?:available|provided)[^.]{0,80}/i,
    /response\s+time[^.]{0,80}/i,
  ]);
}
function extractTermination(text) {
  return _re(text, [
    /terminat(?:e|ion)\s+for\s+convenience[^.]{0,120}/i,
    /terminat(?:e|ion)\s+for\s+cause[^.]{0,120}/i,
    /right\s+to\s+terminat(?:e|ion)[^.]{0,120}/i,
    /(?:either|customer)\s+party\s+may\s+terminate[^.]{0,120}/i,
  ]);
}
function extractDpa(text) {
  return _re(text, [
    /data\s+processing\s+(?:addendum|agreement|annex)[^.]{0,80}/i,
    /\bDPA\b[^.]{0,80}/i,
    /processor\s+shall[^.]{0,120}?personal\s+data/i,
    /(?:GDPR|DPDP(?:\s+Act)?|CCPA|HIPAA|PCI[-\s]?DSS)\b[^.]{0,120}/i,
  ]);
}
function extractSecurity(text) {
  return _re(text, [
    /\bSOC\s*2\s*(?:Type\s*(?:I|II|1|2))?\b[^.]{0,80}/i,
    /\bISO\s*27001\b[^.]{0,80}/i,
    /\bHIPAA\s+(?:compliant|covered)\b[^.]{0,80}/i,
    /\bPCI[-\s]?DSS\b[^.]{0,80}/i,
    /\bencryption\s+(?:at\s+rest|in\s+transit)\b[^.]{0,80}/i,
  ]);
}
function extractAudit(text) {
  return _re(text, [
    /right\s+to\s+audit[^.]{0,120}/i,
    /customer\s+shall\s+have\s+the\s+right\s+to\s+audit[^.]{0,120}/i,
    /audit\s+(?:once|not\s+more\s+than\s+once|annually)[^.]{0,80}/i,
  ]);
}

function extractTermLength(text) {
  // Prefer parenthetical form: "two (2) years"
  const patterns = [
    /initial\s+term[^.]{0,80}?\((\d+)\)\s*(month|year)s?/i,
    /initial\s+term[^.]{0,80}?(one|two|three|four|five|six|seven|eight|nine|ten)\s+(month|year)s?/i,
    /initial\s+term[^.]{0,80}?(\d+)\s+(month|year)s?/i,
    /(?:subscription|service)\s+term\s+of\s+\(?(\d+)\)?\s*(month|year)s?/i,
    /(?:subscription|service)\s+term\s+of\s+(one|two|three|four|five)\s+(month|year)s?/i,
    /term\s+of\s+\(?(\d+)\)?\s*(month|year)s?/i,
    /(\d+|one|two|three|four|five)[-\s](year|month)\s+(initial\s+)?term/i,
  ];
  const m = findMatch(text, patterns);
  if (!m) return null;
  const num = wordToNum(m[1]);
  if (num === null) return null;
  const unit = m[2].toLowerCase();
  return { value: `${num} ${unit}${num === 1 ? '' : 's'}`, months: unit === 'year' ? num * 12 : num, snippet: snippetAround(text, m.index, m[0].length) };
}

function extractPriceCap(text) {
  const patterns = [
    /(?:price|fee|rate|charges?)\s+(?:increase[s]?|escalation|adjustment)[^.]{0,160}?(?:not\s+(?:to\s+)?exceed|shall\s+not\s+exceed|capped\s+at|limited\s+to|no\s+more\s+than)[^.]{0,40}?\((\d+(?:\.\d+)?)\s*%\)/i,
    /(?:price|fee|rate|charges?)\s+(?:increase[s]?|escalation|adjustment)[^.]{0,160}?(?:not\s+(?:to\s+)?exceed|shall\s+not\s+exceed|capped\s+at|limited\s+to|no\s+more\s+than)[^.]{0,40}?(\d+(?:\.\d+)?)\s*%/i,
    /(?:annual\s+)?(?:increase|escalation)[^.]{0,120}?(?:capped\s+at|limited\s+to|not\s+(?:to\s+)?exceed)[^.]{0,20}?(\d+(?:\.\d+)?)\s*%/i,
    /(\d+(?:\.\d+)?)\s*%\s+(?:annual\s+)?(?:cap|maximum)\s+on\s+(?:price|fee|rate)/i,
    /(?:price|fee|rate)[^.]{0,60}(?:will\s+not|shall\s+not)\s+increase[^.]{0,60}?(\d+(?:\.\d+)?)\s*%/i,
  ];
  const m = findMatch(text, patterns);
  if (!m) return null;
  return { value: `${m[1]}%`, pct: parseFloat(m[1]), snippet: snippetAround(text, m.index, m[0].length) };
}

const supplementalClausePatterns = {
  support: /\b(?:support\s+(?:plan|tier|entitlement)\s*:\s*[\w-]+|(?<!not\s)(?:includes?|entitled\s+to|provides?)\s+(?:the\s+)?(?:standard|premium|enterprise|priority|platinum|enhanced)\s+support|(?:standard|premium|enterprise|priority|platinum|enhanced)\s+support\s+is\s+included)\b/i,
  renewalType: /\b(?:(?:shall|will)\s+(?:automatically\s+)?renew\s+automatically|automatically\s+renews?|(?:will|shall|does)\s+not\s+(?:automatically\s+renew|renew\s+automatically)|(?:renewal|renewing)\s+requires\s+(?:a\s+)?(?:new\s+order|written\s+agreement))\b/i,
  slaTargets: /\b(?:\d+(?:\.\d+)?\s*%\s+(?:(?:monthly|annual)\s+)?(?:uptime|availability)|(?:monthly\s+)?(?:uptime|availability)\s+(?:of\s+|of\s+at\s+least\s+|target\s+of\s+|commitment\s+of\s+)?\d+(?:\.\d+)?\s*%)/i,
  remedies: /\b(?:exclusive remedies?|sole remed(?:y|ies)|(?:eligible\s+for|entitled\s+to|will\s+receive|may\s+claim)\s+(?:a\s+)?service\s+credits?|service\s+credits?\s+(?:of\s+\d|equal\s+to|are\s+calculated|may\s+be\s+claimed|must\s+be\s+requested))/i,
  disclaimer:/\b(?:disclaims?(?: all)? warranties|implied warrant(?:y|ies)|provided as[- ]is)\b/i,
  documentPrecedence:/order of precedence|takes precedence over|in the event of (?:a )?conflict|supersedes/i,
  noticeMethod: /\b(?:notices?\s+(?:must|shall|should|will)\s+be\s+(?:in writing|(?:sent|given|delivered|served)\s+(?:by|via|through|using|in writing))|notices?\s+(?:are|will be|shall be)\s+(?:deemed\s+)?(?:received|effective|given)\s+(?:on|upon|when)|manner of giving notice)\b/i,
  noticeRecipient: /\b(?:notices?\s+(?:should|must|shall|will)\s+be\s+(?:addressed\s+to|sent\s+to|delivered\s+to)|notice\s+(?:recipient|address)\s*:|(?:address|recipient)\s+to\s+which\s+.{0,55}\s+direct\s+notices)\s*[A-Za-z0-9]/i,
  renewalNotice: /\b(?:(?:notice\s+of\s+non[- ]?renewal|non[- ]?renewal\s+notice|(?:elects|intends)\s+not\s+to\s+renew).{0,200}?(?:\d{1,3}|thirty|sixty|ninety)\)?\s+(?:calendar\s+|business\s+)?days?|(?:automatically\s+renew|renew\s+automatically).{0,240}?(?:written\s+notice|non[- ]?renewal))\b/i,
  renewalPricing:/renewal pric(?:e|es|ing)|pricing (?:for|at|upon) (?:the )?renewal|renewal fees?|renewal of promotional|re.pricing at renewal/i,
  usageOverage:/overage charges?|contractual usage limits?|fees? for excess usage|true[- ]up/i,
  terminationRefund:/refund.{0,75}(?:termination|prepaid)|(?:termination|terminate).{0,75}refund/i,
  dataExit:/return or delet(?:e|ion) of (?:the |customer )?data|data export|(?:delet|export)\w* data (?:after|upon) termination/i,
  acceptance:/deemed (?:to have )?accept|acceptance (?:criteria|period|procedure)|reject (?:a|the) deliverable/i,
  changeOrders:/change orders?|change requests?/i,
  deliverables:/(?:deliverables|milestones).{0,95}(?:statement of work|order form|schedule|fees)/i,
  servicesFees:/time.and.materials|fixed.fee basis|professional services fees/i,
  ownership:/ownership of (?:deliverables|work product|contract property)|license for contract property/i
};

const extractors = {
  termLength: extractTermLength, priceCap: extractPriceCap,
  paymentDays: extractPaymentDays, lateFee: extractLateFee, governingLaw: extractGoverningLaw,
  disputes: extractDisputes, indemnity: extractIndemnity, liabilityCap: extractLiabilityCap, warranty: extractWarranty,
  assignment: extractAssignment, sla: extractSla, support: extractSupport, termination: extractTermination,
  dpa: extractDpa, security: extractSecurity, audit: extractAudit,
};

const extraFields = [
  ['endDate', 'Renewal or end date'], ['orderValue', 'Order value'],
  ['slaTargets', 'SLA targets and credits'], ['remedies', 'Remedies and credits'],
  ['disclaimer', 'Warranty disclaimer'], ['documentPrecedence', 'Document precedence'],
  ['noticeMethod', 'Notice delivery method'], ['noticeRecipient', 'Notice recipient'],
  ['renewalPricing', 'Renewal pricing'], ['usageOverage', 'Usage limits and overage'],
  ['terminationRefund', 'Termination refunds'], ['dataExit', 'Data export and deletion'],
  ['deliverables', 'Deliverables'], ['acceptance', 'Acceptance criteria'],
  ['changeOrders', 'Change orders'], ['servicesFees', 'Services fee basis'], ['ownership', 'Deliverable ownership'],
];
export const reviewFields = [
  ...CLAUSE_LIBRARY.map(({ id, label }) => ({ id, label })),
  ...extraFields.map(([id, label]) => ({ id, label })),
];

function evidence(id, text) {
  if (id === 'renewal') {
    const match = extractRenewalType(text);
    return match?.snippets.map(snippet => ({ value: match.value, snippet })) || [];
  }
  if (id === 'notice') return extractNoticeCandidates(text).filter(item => item.renewalRelated);
  if (id === 'endDate') {
    const { dates, ambiguousDates } = extractReviewDates(text);
    return [
      ...dates.map(item => ({ value: item.clause, snippet: item.clause })),
      ...ambiguousDates.map(clause => ({ value: 'Confirm date format', snippet: clause })),
    ];
  }
  const field = CLAUSE_LIBRARY.find(clause => clause.id === id);
  const match = extractors[field?.extractor]?.(text);
  const pattern = id === 'orderValue'
    ? /\b(?:order total|grand total|total contract value)\s*[:=]?\s*(?:[A-Z]{3}\s*|[$€£₹])\s*[\d.,]+/i
    : supplementalClausePatterns[id];
  return [
    ...(match ? [match] : []),
    ...(pattern ? [...text.matchAll(new RegExp(pattern.source, 'gi'))].map(m => ({
      value: m[0].replace(/\s+/g, ' ').trim(),
      snippet: snippetAround(text, m.index, m[0].length, 120),
    })) : []),
  ];
}

export function reviewEvidence(document) {
  const result = new Map(reviewFields.map(field => [field.id, []]));
  for (const { number, text } of document?.pages || []) {
    const compact = text.replace(/[^\S\r\n]+/g, ' ');
    for (const { id } of reviewFields) {
      const matches = evidence(id, id === 'endDate' ? compact : compact.replace(/[\r\n]+/g, ' '));
      const unique = new Map(matches.map(item => [item.snippet, { ...item, page: number }]));
      result.get(id).push(...unique.values());
    }
  }
  return result;
}
