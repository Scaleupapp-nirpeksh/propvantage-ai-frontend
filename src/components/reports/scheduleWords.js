// File: src/components/reports/scheduleWords.js
// Pure helpers that turn a report schedule into plain words, and back into exactly
// what the server stores. No I/O.
//
// What the server stores (models/reportTemplateModel.js, `schedule`):
//   enabled   Boolean
//   frequency 'weekly' | 'monthly' | 'quarterly'      (there is no daily)
//   dayOfWeek 0..6, Sunday = 0                        (weekly only)
//   dayOfMonth 1..28                                  (monthly only; the server clamps to 28)
//   time      'HH:mm', 24-hour
//   timezone  IANA name, e.g. 'Asia/Kolkata'
// The server checks for due reports once an hour, on the hour, so only whole hours are offered.

export const FREQUENCIES = ['weekly', 'monthly', 'quarterly'];

export const FREQUENCY_LABELS = {
  weekly: 'Every week',
  monthly: 'Every month',
  quarterly: 'Every 3 months',
};

// Index = the server's dayOfWeek value.
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Shown Monday first, the way a working week reads.
export const DAY_OPTIONS = [1, 2, 3, 4, 5, 6, 0].map((value) => ({ value, label: DAY_NAMES[value] }));

export const DEFAULT_TIME = '09:00';
export const DEFAULT_ZONE = 'Asia/Kolkata';

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** '09:00' -> '9:00 am', '13:30' -> '1:30 pm'. */
export const timeLabel = (time) => {
  const match = TIME_RE.exec(String(time || ''));
  const h = match ? Number(match[1]) : 9;
  const m = match ? match[2] : '00';
  const suffix = h < 12 ? 'am' : 'pm';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m} ${suffix}`;
};

const pad = (n) => String(n).padStart(2, '0');

/** Whole hours from 6:00 am to 10:00 pm. A saved time outside this list is kept as an extra choice. */
export const timeOptions = (current) => {
  const list = [];
  for (let h = 6; h <= 22; h += 1) list.push(`${pad(h)}:00`);
  if (current && TIME_RE.test(current) && !list.includes(current)) list.push(current);
  return list.sort().map((value) => ({ value, label: timeLabel(value) }));
};

/** 1 -> '1st', 2 -> '2nd', 11 -> '11th', 23 -> '23rd'. */
export const ordinal = (n) => {
  const v = Number(n) || 0;
  const tens = v % 100;
  if (tens >= 11 && tens <= 13) return `${v}th`;
  const last = v % 10;
  if (last === 1) return `${v}st`;
  if (last === 2) return `${v}nd`;
  if (last === 3) return `${v}rd`;
  return `${v}th`;
};

export const DATE_OPTIONS = Array.from({ length: 28 }, (_, i) => ({ value: i + 1, label: ordinal(i + 1) }));

// A short list. The value is what the server stores.
export const ZONES = [
  { value: 'Asia/Kolkata', label: 'India time (IST)' },
  { value: 'Asia/Dubai', label: 'Gulf time (Dubai)' },
  { value: 'Asia/Singapore', label: 'Singapore time' },
  { value: 'Europe/London', label: 'UK time (London)' },
  { value: 'America/New_York', label: 'US Eastern time (New York)' },
];

// Older browsers still report India under its old name.
const ZONE_ALIASES = { 'Asia/Calcutta': 'Asia/Kolkata' };

export const normalizeZone = (zone) => {
  const z = typeof zone === 'string' ? zone.trim() : '';
  if (!z) return DEFAULT_ZONE;
  return ZONE_ALIASES[z] || z;
};

/** 'Asia/Kolkata' -> 'India time (IST)'; an unlisted zone -> 'Hong Kong time'. */
export const zoneLabel = (zone) => {
  const z = normalizeZone(zone);
  const known = ZONES.find((o) => o.value === z);
  if (known) return known.label;
  if (z === 'UTC' || z === 'Etc/UTC') return 'UTC';
  return `${z.split('/').pop().replace(/_/g, ' ')} time`;
};

/** The zone this browser is set to, or India time if the browser will not say. */
export const browserZone = () => {
  try {
    return normalizeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch (_e) {
    return DEFAULT_ZONE;
  }
};

/** Pick list: the short list, plus the browser's zone and the saved zone when they are not on it. */
export const zoneOptions = (current, browser = browserZone()) => {
  const list = [...ZONES];
  [browser, current].forEach((zone) => {
    if (!zone) return;
    const z = normalizeZone(zone);
    if (!list.some((o) => o.value === z)) list.push({ value: z, label: zoneLabel(z) });
  });
  return list;
};

const clampInt = (value, min, max, fallback) => {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
};

/**
 * Turn whatever the form holds into exactly the fields the server stores.
 * Never sends nextRunAt: the server works that out itself on every save.
 */
export const toServerSchedule = (schedule = {}) => ({
  enabled: Boolean(schedule.enabled),
  frequency: FREQUENCIES.includes(schedule.frequency) ? schedule.frequency : 'weekly',
  dayOfWeek: clampInt(schedule.dayOfWeek, 0, 6, 1),
  dayOfMonth: clampInt(schedule.dayOfMonth, 1, 28, 1),
  time: TIME_RE.test(String(schedule.time || '')) ? schedule.time : DEFAULT_TIME,
  timezone: normalizeZone(schedule.timezone),
});

/**
 * 'Every Monday at 9:00 am'. Returns null when the report is not sent regularly.
 * @param {object} schedule
 * @param {{ withZone?: boolean }} [opts] - add ', India time (IST)'
 */
export const scheduleToWords = (schedule, { withZone = false } = {}) => {
  if (!schedule || !schedule.enabled) return null;
  const s = toServerSchedule(schedule);
  const at = `at ${timeLabel(s.time)}`;
  let words;
  if (schedule.frequency === 'weekly') words = `Every ${DAY_NAMES[s.dayOfWeek]} ${at}`;
  else if (schedule.frequency === 'monthly') words = `Every month on the ${ordinal(s.dayOfMonth)} ${at}`;
  else if (schedule.frequency === 'quarterly') words = `Every 3 months, on 1 Jan, 1 Apr, 1 Jul and 1 Oct, ${at}`;
  else return null; // a frequency the server would never run
  return withZone ? `${words}, ${zoneLabel(s.timezone)}` : words;
};

const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/;

export const isEmail = (text) => EMAIL_RE.test(String(text || '').trim());

/**
 * Add what was typed to the list of people. Accepts several emails split by commas, spaces or semicolons.
 * @returns {{ recipients: Array, error: string|null }}
 */
export const addRecipients = (recipients = [], typed = '') => {
  const parts = String(typed).split(/[\s,;]+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return { recipients, error: null };
  const next = [...recipients];
  const have = new Set(next.map((r) => String(r.email || '').toLowerCase()));
  for (const part of parts) {
    if (!isEmail(part)) {
      return { recipients, error: `"${part}" is not a full email address. It should look like name@company.com.` };
    }
    const key = part.toLowerCase();
    if (!have.has(key)) {
      have.add(key);
      next.push({ email: part });
    }
  }
  return { recipients: next, error: null };
};

/** '1 person' / '3 people'. */
export const peopleCount = (n) => (n === 1 ? '1 person' : `${n} people`);
