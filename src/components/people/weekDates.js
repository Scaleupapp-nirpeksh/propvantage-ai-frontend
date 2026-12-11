// Turns the server's week code ("2026-W50") into dates people read
// ("7 to 13 Dec"). The week code itself is never shown on screen.
// Weeks run Monday to Sunday, counted in UTC, the same way the server counts.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Monday of the week, from the week code. null when the code cannot be read.
export const weekStartFromCode = (isoWeek) => {
  const m = /^(\d{4})-W(\d{1,2})$/.exec(isoWeek || '');
  if (!m) return null;
  const jan4 = new Date(Date.UTC(Number(m[1]), 0, 4));
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7) + (Number(m[2]) - 1) * 7);
  return monday;
};

// Monday of the week for a weekly note or summary the server sent.
const startOf = ({ weekStart, isoWeek } = {}) => {
  if (weekStart) {
    const d = new Date(weekStart);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return weekStartFromCode(isoWeek);
};

// The last moment of the week (Sunday night, UTC). After this the server
// no longer accepts the note for that week.
export const weekEndOf = (week) => {
  const start = startOf(week);
  if (!start) return null;
  return new Date(start.getTime() + 7 * 86400000 - 1);
};

// "7 to 13 Dec", "30 Nov to 6 Dec", and with the year "7 to 13 Dec 2026".
export const weekRange = (week, { withYear = false } = {}) => {
  const start = startOf(week);
  if (!start) return null;
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  const sameMonth = start.getUTCMonth() === end.getUTCMonth();
  const from = sameMonth ? `${start.getUTCDate()}` : `${start.getUTCDate()} ${MONTHS[start.getUTCMonth()]}`;
  const to = `${end.getUTCDate()} ${MONTHS[end.getUTCMonth()]}${withYear ? ` ${end.getUTCFullYear()}` : ''}`;
  return `${from} to ${to}`;
};

// "Sunday, 13 Dec" — the last day the note for that week can be sent.
export const lastDayLabel = (week) => {
  const end = weekEndOf(week);
  if (!end) return null;
  return `${DAYS[end.getUTCDay()]}, ${end.getUTCDate()} ${MONTHS[end.getUTCMonth()]}`;
};
