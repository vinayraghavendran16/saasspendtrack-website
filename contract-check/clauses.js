// Renewal rules for the browser-only contract checker.
const WORD_NUMS = { one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, twenty:20, thirty:30, sixty:60, ninety:90 };
export function wordToNum(s) { if (!s) return null; s = s.toLowerCase(); return WORD_NUMS[s] ?? (isNaN(+s) ? null : +s); }

export function findMatch(text, patterns) {
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m;
  }
  return null;
}
export function snippetAround(text, matchIndex, matchLen, radius = 90) {
  const start = Math.max(0, matchIndex - radius);
  const end = Math.min(text.length, matchIndex + matchLen + radius);
  let s = text.slice(start, end).replace(/\s+/g, ' ').trim();
  if (start > 0) s = '…' + s;
  if (end < text.length) s = s + '…';
  return s;
}

export function extractRenewalType(text) {
  const negative = [
    /\b(shall|will|does)\s+not\s+(automatically\s+)?renew(?:\s+automatically)?\b/i,
    /\brenewal\s+(?:type|method)\s*[:–-]\s*manual\b/i,
    /\bno\s+auto(matic)?[-\s]?renewal\b/i,
    /\bauto(matic)?[-\s]?renew(?:al)?\s*(?:[:–-]\s*(?:no|off|disabled)|(?:does\s+not\s+apply|is\s+disabled))\b/i,
    /\brenewal\s+(only\s+)?upon\s+(mutual\s+)?(written\s+)?(consent|agreement)\b/i,
    /\brequires\s+(mutual\s+)?(written\s+)?(consent|agreement)\s+to\s+renew\b/i,
  ];
  const positive = [
    /\brenewal\s+(?:type|method)\s*[:–-]\s*(?:automatic|auto[- ]renew(?:al)?)\b/i,
    /\bautomatically\s+renew(s|ed|al)?\b|\brenew(?:s|ed)?\s+automatically\b/i,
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
    /\b(?:non[- ]renewal|renewal)\s+notice(?:\s+period)?\s*[:=–-]\s*(\d{1,3})\s*((?:(?:calendar|business)\s+)?days?|weeks?|months?)\b/i,
    /\((\d{1,3})\)\s*((?:(?:calendar|business)\s+)?days?|weeks?|months?)['’]?\s+(prior\s+|advance\s+)?(written\s+)?notice/i,
    /(?:at\s+least\s+|no\s+less\s+than\s+|minimum\s+of\s+|not\s+less\s+than\s+)?(\d{1,3})\s+((?:(?:calendar|business)\s+)?days?|weeks?|months?)['’]?\s+(prior\s+|advance\s+)?(written\s+)?notice/i,
    /(?:at\s+least\s+|no\s+less\s+than\s+)?(thirty|sixty|ninety|forty[-\s]five|one\s+hundred(?:\s+twenty)?)\s+((?:(?:calendar|business)\s+)?days?|weeks?|months?)['’]?\s+(prior\s+|advance\s+)?(written\s+)?notice/i,
    /notice\s+of\s+(?:at\s+least\s+|no\s+less\s+than\s+)?(?:\w+\s+)?\((\d{1,3})\)\s*((?:(?:calendar|business)\s+)?days?|weeks?|months?)/i,
    /notice\s+of\s+(?:at\s+least\s+|no\s+less\s+than\s+)?(\d{1,3}|thirty|sixty|ninety)\s+((?:(?:calendar|business)\s+)?days?|weeks?|months?)/i,
    /(\d{1,3})\s+((?:(?:calendar|business)\s+)?days?|weeks?|months?)\s+before\s+(the\s+)?(end|expiration|renewal)/i,
    /(?:at\s+least\s+|no\s+less\s+than\s+)?\((\d{1,3})\)\s*((?:(?:calendar|business)\s+)?days?|weeks?|months?)\s+(?:prior\s+to|before)\s+(?:the\s+)?(?:end|expir(?:ation|y)|renewal|commencement|(?:current|then-current|relevant)\s+(?:subscription\s+)?term\s+ends?)/i,
    /(?:at\s+least\s+|no\s+less\s+than\s+)?(\d{1,3})\s+((?:(?:calendar|business)\s+)?days?|weeks?|months?)\s+(?:prior\s+to|before)\s+(?:the\s+)?(?:end|expir(?:ation|y)|renewal|commencement|(?:current|then-current|relevant)\s+(?:subscription\s+)?term\s+ends?)/i,
    /notice\s+(?:period\s*[:=]?\s*|of\s+non[- ]renewal[^.]{0,110}?)(\d{1,3})\s*((?:(?:calendar|business)\s+)?days?|weeks?|months?)\b/i,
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
      const unit = match[2].toLowerCase().replace(/\s+/g, ' ').replace(/s$/, '');
      const calendarDays = unit === 'day' || unit === 'calendar day';
      const key = count + ':' + (calendarDays ? 'day' : unit);
      const before = text.slice(Math.max(0, match.index - 240), match.index).split(/[.!?\r\n]/).at(-1);
      const end = match.index + match[0].length;
      const after = text.slice(end, end + 240).split(/[.!?\r\n]/)[0];
      const renewalRelated = /\b(?:renew\w*|expir\w*|end\s+of\s+(?:the\s+)?(?:\w+[ -]){0,4}term)\b/i
        .test(before + match[0] + after);
      if (!candidates.has(key) || (renewalRelated && !candidates.get(key).renewalRelated)) candidates.set(key, {
        value: count + ' ' + unit + (count === 1 ? '' : 's'),
        days: calendarDays ? count : null,
        calendarDays,
        renewalRelated,
        snippet: snippetAround(text, match.index, match[0].length),
      });
    }
  }
  return [...candidates.values()];
}


export function extractRenewalDates(text) {
  const dates = new Map();
  const ambiguousDates = new Set();
  const months = 'january february march april may june july august september october november december'.split(' ');
  const labels = /\b(?:renewal date|(?:(?:subscription|services?|order(?: form)?|term|contract) )?(?:end|expiration|expiry) date|(?:subscription|service|order) term end|(?:subscription|services?|order(?: form)?|term|contract) (?:end|ends on|expires on))\s*[:–—-]?\s*/gi;
  const datePattern = /^(?:(?<isoYear>\d{4})-(?<isoMonth>\d{2})-(?<isoDay>\d{2})|(?<first>\d{1,2})[/-](?<second>\d{1,2})[/-](?<numericYear>\d{4})|(?<monthFirst>[A-Za-z]{3,9})\.?\s+(?<daySecond>\d{1,2}),?\s+(?<yearLast>\d{4})|(?<dayFirst>\d{1,2})[ -]+(?<monthSecond>[A-Za-z]{3,9})\.?[ ,-]+(?<yearEnd>\d{4}))\b/;
  const normalized = text.replace(/[^\S\r\n]+/g, ' ');
  for (const label of normalized.matchAll(labels)) {
    const match = datePattern.exec(normalized.slice(label.index + label[0].length));
    if (!match) continue;
    const clause = (label[0] + match[0]).replace(/\s+/g, ' ');
    const groups = match.groups;
    const year = Number(groups.isoYear || groups.numericYear || groups.yearLast || groups.yearEnd);
    let day = Number(groups.isoDay || groups.dayFirst || groups.daySecond);
    const monthName = (groups.monthFirst || groups.monthSecond || '').toLowerCase();
    let month = groups.isoMonth ? Number(groups.isoMonth) : months.findIndex(name =>
      name === monthName || name.slice(0, 3) === monthName) + 1;

    if (groups.numericYear) {
      const first = Number(groups.first);
      const second = Number(groups.second);
      if (first < 1 || second < 1 || Math.max(first, second) > 31) continue;
      if (first <= 12 && second <= 12 && first !== second) {
        ambiguousDates.add(clause);
        continue;
      }
      [month, day] = first > 12 ? [second, first] : [first, second];
    }

    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) {
      dates.set(date.valueOf(), clause);
    }
  }
  return { dates: [...dates].map(([value, clause]) => ({ value, clause })), ambiguousDates: [...ambiguousDates] };
}
