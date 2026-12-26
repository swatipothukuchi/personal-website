/* Finds dates and times in plain writing: "Dec 19 at 3pm", "next Friday 2-4pm", "12/20", "tomorrow at noon". */

const MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const ORD = "(?:st|nd|rd|th)?";
// a day after a dash, but not a time ("Dec 19 - 3pm")
const TO_DAY = `(?:\\s*(?:-|–|—|to|through|thru)\\s*(\\d{1,2})${ORD}(?![\\d:]|\\s*[ap]\\.?m\\b))?`;

const DATE_RES = [
  // Dec 19, December 19th, Dec 19-21, Dec 19, 2026
  { re: new RegExp(`\\b${MON}\\s+(\\d{1,2})${ORD}\\b${TO_DAY}(?:,?\\s+(\\d{4}))?`, "gi"), get: (m) => ({ mo: monthOf(m[1]), d: +m[2], d2: m[3] && +m[3], y: m[4] && +m[4] }) },
  // 19 December, 19th of Dec
  { re: new RegExp(`\\b(?:the\\s+)?(\\d{1,2})${ORD}\\s+(?:of\\s+)?${MON}(?:,?\\s+(\\d{4}))?\\b`, "gi"), get: (m) => ({ mo: monthOf(m[2]), d: +m[1], y: m[3] && +m[3] }) },
  // 2026-12-19
  { re: /\b(\d{4})-(\d{2})-(\d{2})\b/g, get: (m) => ({ y: +m[1], mo: +m[2] - 1, d: +m[3] }) },
  // 12/19, 12/19/26 (not "1/2 cup" or "1 1/2")
  { re: /(?<![\d/.]\s?)\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\b(?!\s*(?:cups?|c\b|tsp|tbsp|tablespoons?|teaspoons?|lbs?|oz|ounces?|inch|in\b|of\b|%|\/))/g,
    get: (m) => ({ mo: +m[1] - 1, d: +m[2], y: m[3] && (m[3].length === 2 ? 2000 + +m[3] : +m[3]) }) },
  // next Friday, this Saturday, on Monday, Friday
  { re: /\b(?:(next|this|on|coming)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/gi, get: (m) => ({ wd: WEEKDAYS.indexOf(m[2].toLowerCase()), next: m[1]?.toLowerCase() === "next" }), soft: true },
  { re: /\b(tomorrow|tmrw|tmr)\b/gi, get: () => ({ rel: 1 }), soft: true },
  // only with a time: "today at 4", "tonight at 8"
  { re: /\b(today|tonight)\b/gi, get: (m) => ({ rel: 0, pm: m[1].toLowerCase() === "tonight" }), soft: true, needsTime: true },
];

const T = "(noon|midnight|(\\d{1,2})(?::(\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?|a|p)?)";
const RANGE = `(?:\\s*(?:-|–|—|to|until|till)\\s*(noon|midnight|(\\d{1,2})(?::(\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?)?))?`;
const TIME_AFTER = new RegExp(`^(\\s*[,–—-]?\\s*(?:(at|@|from|by|around)\\s*)?)${T}${RANGE}(?![\\w/])`, "i");
const TIME_BEFORE = new RegExp(`(?<![\\w:])((?:at|@|from)\\s*)?${T}${RANGE}(\\s*,?\\s*(?:on\\s+)?)$`, "i");

const monthOf = (s) => MONTHS.indexOf(s.slice(0, 3).toLowerCase());
const pad = (n) => String(n).padStart(2, "0");
export const isoOf = (y, mo, d) => `${y}-${pad(mo + 1)}-${pad(d)}`;
const valid = (y, mo, d) => { const x = new Date(y, mo, d); return mo >= 0 && x.getFullYear() === y && x.getMonth() === mo && x.getDate() === d; };
const plus = (base, n) => { const x = new Date(base); x.setDate(x.getDate() + n); return x; };
const isoDate = (x) => isoOf(x.getFullYear(), x.getMonth(), x.getDate());

/** "3:00 PM" from minutes after midnight. */
export const clockOf = (m) => { const h = Math.floor(m / 60) % 24; return `${((h + 11) % 12) + 1}:${pad(m % 60)} ${h < 12 ? "AM" : "PM"}`; };

function minutes(word, h, mm, ap, hinted) {
  if (word) return word.toLowerCase() === "noon" ? 720 : 0;
  let hr = +h;
  if (hr > 23 || +(mm || 0) > 59) return null;
  const a = (ap || "").toLowerCase()[0];
  if (a === "p" && hr < 12) hr += 12;
  else if (a === "a" && hr === 12) hr = 0;
  else if (!a && hr >= 1 && hr <= 7 && !hinted) hr += 12; // "at 3" means the afternoon
  return hr * 60 + +(mm || 0);
}

/** Reads a time that was found next to a date. Returns { start, end } in minutes, or null. */
function readTime(m, o, forcePm) {
  const g = m.slice(o, o + 8);
  const named = (x) => (/^(noon|midnight)$/i.test(x || "") ? x : null);
  const word = named(g[0]), h = g[1], mm = g[2], ap = g[3], word2 = named(g[4]), h2 = g[5], mm2 = g[6], ap2 = g[7];
  const lead = !!m[o - 1];
  // a lone number isn't a time unless it has am/pm, minutes, "at" in front, or an end time after it
  if (!word && !ap && !mm && !lead && !(h2 || word2)) return null;
  let end = (h2 || word2) ? minutes(word2, h2, mm2, ap2) : null;
  let apStart = ap;
  if (!apStart && ap2 && h && h2 && +h <= +h2) apStart = ap2; // "2-4pm"
  let start = minutes(word, h, mm, apStart || (forcePm ? "pm" : ""), false);
  if (start == null) return null;
  if (end != null && end <= start && !ap2 && end + 720 > start) end += 720; // "11-1"
  if (end != null && end <= start) end = null;
  return { start, end };
}

/**
 * Every date in the text, as { start, end, date, endDate, time, timeEnd, explicit, text }.
 * explicit: written as a real date (Dec 19, 12/19) or with a time, so worth asking about.
 */
export function findDates(text, today = new Date()) {
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let found = [];
  DATE_RES.forEach((r) => {
    r.re.lastIndex = 0;
    let m;
    while ((m = r.re.exec(text))) found.push({ start: m.index, end: m.index + m[0].length, p: r.get(m), soft: !!r.soft, needsTime: !!r.needsTime });
  });
  // keep the longest where they overlap
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  found = found.filter((f, i) => !found.some((g, j) => j !== i && g.start <= f.start && g.end >= f.end && (g.end - g.start > f.end - f.start || j < i)));
  // "Friday, Dec 19": one date
  for (let i = 0; i < found.length - 1; i++) {
    const a = found[i], b = found[i + 1];
    if (a.p.wd != null && !b.soft && /^,?\s*(the\s+)?$/i.test(text.slice(a.end, b.start))) { b.start = a.start; found.splice(i, 1); i--; }
  }

  const out = [];
  for (const f of found) {
    const { p } = f;
    let y, mo, d;
    if (p.wd != null) {
      let ahead = (p.wd - base.getDay() + 7) % 7;
      if (p.next) {
        if (ahead === 0) ahead = 7;
        const daysToSunday = (7 - base.getDay()) % 7;
        if (ahead <= daysToSunday) ahead += 7; // "next Friday" said on a Monday: the Friday after this one
      }
      const x = plus(base, ahead); y = x.getFullYear(); mo = x.getMonth(); d = x.getDate();
    } else if (p.rel != null) {
      const x = plus(base, p.rel); y = x.getFullYear(); mo = x.getMonth(); d = x.getDate();
    } else {
      mo = p.mo; d = p.d; y = p.y;
      if (!y) {
        y = base.getFullYear();
        // no year and long past: they mean next year
        if (valid(y, mo, d) && new Date(y, mo, d) < plus(base, -60)) y += 1;
      }
    }
    if (!valid(y, mo, d)) continue;
    let endDate = "";
    if (p.d2 && p.d2 > d && valid(y, mo, p.d2)) endDate = isoOf(y, mo, p.d2);

    // a time right after ("at 3pm", ", 2-4pm") or right before ("3pm on Friday")
    let start = f.start, end = f.end, t = null;
    const after = text.slice(f.end, f.end + 40).match(TIME_AFTER);
    if (after) { t = readTime(after, 3, p.pm); if (t) end = f.end + after[0].length; }
    if (!t) {
      const before = text.slice(Math.max(0, f.start - 40), f.start).match(TIME_BEFORE);
      if (before) { t = readTime(before, 2, p.pm); if (t) start = f.start - before[0].length; }
    }
    if (f.needsTime && !t) continue;
    out.push({
      start, end, date: isoOf(y, mo, d), endDate,
      time: t ? clockOf(t.start) : "", timeEnd: t && t.end != null ? clockOf(t.end) : "",
      explicit: !f.soft || !!t, text: text.slice(start, end),
    });
  }
  return out.sort((a, b) => a.start - b.start).filter((x, i, arr) => !i || x.start >= arr[i - 1].end);
}

/** A title for the event from the line it was written in, without the date and time. */
export function titleFrom(line, hit, fallback = "") {
  const before = line.slice(0, hit.start), after = line.slice(hit.end);
  let t = `${before} ${after}`
    .replace(/\s+/g, " ")
    .replace(/\b(on|at|from|by|for|this|next)(\s+the)?\s*([,.;:!?-]|$)/gi, "$3")
    .replace(/^[\s,.;:–—-]+|[\s,.;:–—(-]+$/g, "")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim();
  if (t.length > 80) t = `${t.slice(0, 77).replace(/\s+\S*$/, "")}…`;
  return t || fallback;
}

export const todayIso = () => isoDate(new Date());
