// Renewal and notice rules used by the production Contract terms reader.
const WORD_NUMS = { one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, twenty:20, thirty:30, sixty:60, ninety:90 };
function wordToNum(s) { if (!s) return null; s = s.toLowerCase(); return WORD_NUMS[s] ?? (isNaN(+s) ? null : +s); }

function findMatch(text, patterns) {
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m;
  }
  return null;
}
function snippetAround(text, matchIndex, matchLen, radius = 90) {
  const start = Math.max(0, matchIndex - radius);
  const end = Math.min(text.length, matchIndex + matchLen + radius);
  let s = text.slice(start, end).replace(/\s+/g, ' ').trim();
  if (start > 0) s = '…' + s;
  if (end < text.length) s = s + '…';
  return s;
}

export function extractRenewalType(text) {
  const negative = [
    /\b(shall|will|does)\s+not\s+(automatically\s+)?renew\b/i,
    /\brenewal\s+(?:type|method)\s*[:–-]\s*manual\b/i,
    /\bno\s+auto(matic)?[-\s]?renewal\b/i,
    /\bauto(matic)?[-\s]?renew(?:al)?\s*(?:[:–-]\s*(?:no|off|disabled)|(?:does\s+not\s+apply|is\s+disabled))\b/i,
    /\brenewal\s+(only\s+)?upon\s+(mutual\s+)?(written\s+)?(consent|agreement)\b/i,
    /\brequires\s+(mutual\s+)?(written\s+)?(consent|agreement)\s+to\s+renew\b/i,
  ];
  const positive = [
    /\bautomatically\s+renew(s|ed|al)?\b/i,
    /\brenewal\s+(?:type|method)\s*[:–-]\s*(?:automatic|auto[- ]renew(?:al)?)\b/i,
    /\bauto[-\s]?renew(s|ed)?\b/i,
    /\b(shall|will)\s+renew\s+for\s+(successive|additional)\b/i,
    /\b(?:is|shall be|becomes)\s+(?:an?\s+)?evergreen\b/i,
    /\bauto(matic)?[-\s]?renew(?:al)?\s*[:–-]\s*(?:yes|on|enabled)\b/i,
  ];
  const nm = findMatch(text, negative);
  const positiveText = nm ? negative.reduce((remaining, pattern) =>
    remaining.replace(new RegExp(pattern.source, 'gi'), match => ' '.repeat(match.length)), text) : text;
  const pm = findMatch(positiveText, positive);
  const manualSnippet = nm && snippetAround(text, nm.index, nm[0].length);
  const autoSnippet = pm && snippetAround(text, pm.index, pm[0].length);
  if (nm && pm) return { value: 'Conflicting renewal terms', snippets: [manualSnippet, autoSnippet] };
  if (nm) return { value: 'Manual renewal', snippets: [manualSnippet] };
  if (pm) return { value: 'Auto-renew', snippets: [autoSnippet] };
  return null;
}

export function extractNoticeCandidates(text) {
  // Prefer parenthetical number: "sixty (60) days"
  const patterns = [
    /\b(?:non[- ]renewal|renewal|cancellation)\s+notice(?:\s+period)?\s*[:=–-]\s*(\d{1,3})\s*(?:calendar\s+)?(day|week|month)s?\b/i,
    /\bnotice\s+of\s+non[- ]renewal\b[^.;]{0,100}?\b(\d{1,3})\s+(?:calendar\s+)?(day|week|month)s?\s+(?:prior\s+to|before)\b/i,
    /\b(\d{1,3})\s+calendar\s+(day)s?['’]?\s+(?:prior\s+|advance\s+)?(?:written\s+)?notice\b/i,
    /\((\d{1,3})\)\s*(day|week|month)s?['’]?\s+(prior\s+|advance\s+)?(written\s+)?notice/i,
    /(?:at\s+least\s+|no\s+less\s+than\s+|minimum\s+of\s+|not\s+less\s+than\s+)?(\d{1,3})\s+(day|week|month)s?['’]?\s+(prior\s+|advance\s+)?(written\s+)?notice/i,
    /(?:at\s+least\s+|no\s+less\s+than\s+)?(thirty|sixty|ninety|forty[-\s]five|one\s+hundred(?:\s+twenty)?)\s+(day|week|month)s?['’]?\s+(prior\s+|advance\s+)?(written\s+)?notice/i,
    /notice\s+of\s+(?:at\s+least\s+|no\s+less\s+than\s+)?(?:\w+\s+)?\((\d{1,3})\)\s*(day|week|month)s?/i,
    /notice\s+of\s+(?:at\s+least\s+|no\s+less\s+than\s+)?(\d{1,3}|thirty|sixty|ninety)\s+(day|week|month)s?/i,
    /(\d{1,3})\s+(day|week|month)s?\s+before\s+(the\s+)?(end|expiration|renewal)/i,
    /(?:at\s+least\s+|no\s+less\s+than\s+)?\((\d{1,3})\)\s*(day|week|month)s?\s+(?:prior\s+to|before)\s+(?:the\s+)?(?:end|expiration|renewal|commencement)/i,
    /(?:at\s+least\s+|no\s+less\s+than\s+)?(\d{1,3})\s+(day|week|month)s?\s+(?:prior\s+to|before)\s+(?:the\s+)?(?:end|expiration|renewal|commencement)/i,
    /notice\s+(?:period\s*[:=]?\s*|of\s+non[- ]renewal[^.]{0,110}?)(\d{1,3})\s*(day|week|month)s?\b/i,
  ];
  const candidates = new Map();
  for (const pattern of patterns) {
    for (const match of text.matchAll(new RegExp(pattern.source, 'gi'))) {
      const raw = match[1].replace(/[-\s]+/g, ' ').trim();
      let count = wordToNum(raw);
      if (count === null) {
        count = ({ 'forty five': 45, 'one hundred twenty': 120, 'one hundred': 100 })[raw.toLowerCase()];
      }
      if (!count) continue;
      const unit = match[2].toLowerCase();
      const days = count * (unit === 'day' ? 1 : unit === 'week' ? 7 : 30);
      const key = `${count}:${unit}`;
      if (!candidates.has(key)) candidates.set(key, {
        value: `${count} ${unit}${count === 1 ? '' : 's'} (~${days} days)`,
        days,
        snippet: snippetAround(text, match.index, match[0].length),
      });
    }
  }
  return [...candidates.values()];
}

