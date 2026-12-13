// File: src/pages/settings/tally/tallyHelpers.js
// Small pure helpers for the Tally screen.

export const TALLY_PERMISSION = 'accounting:tally';

export const errorMessage = (error, fallback) => {
  const raw = error?.response?.data?.message;
  if (raw) return String(raw);
  return error?.response ? fallback : 'No internet right now. Check your connection and try again.';
};

/** Paise to "₹1,23,456" (paise shown only when there are some). */
export const rupees = (paise) => {
  const p = Math.round(Number(paise) || 0);
  const abs = Math.abs(p);
  const whole = Math.floor(abs / 100).toLocaleString('en-IN');
  const frac = abs % 100;
  return `${p < 0 ? '-' : ''}₹${whole}${frac ? `.${String(frac).padStart(2, '0')}` : ''}`;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 'YYYY-MM-DD' or 'YYYYMMDD' to "5 Dec 2024". */
export const dayWords = (value) => {
  const s = String(value || '').replace(/-/g, '');
  if (!/^\d{8}$/.test(s)) return '';
  return `${Number(s.slice(6, 8))} ${MONTHS[Number(s.slice(4, 6)) - 1]} ${s.slice(0, 4)}`;
};

const pad = (n) => String(n).padStart(2, '0');
export const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The default period: the first of this month to today. */
export const defaultPeriod = (now = new Date()) => ({
  from: isoDay(new Date(now.getFullYear(), now.getMonth(), 1)),
  to: isoDay(now),
});

export const STATE_WORDS = {
  new: 'New',
  changed: 'Changed since sent',
  again: 'Sending again',
};

export const KIND_WORDS = {
  buyer: 'Buyer ledger',
  partner: 'Channel partner ledger',
  sale: 'Invoice',
  receipt: 'Payment received',
  commission: 'Commission',
  commission_payment: 'Commission paid',
};

/** The summary tiles of a preview or a made file, in the order people read them. */
export const countTiles = (counts = {}) => {
  const tile = (key, title, amount = true) => {
    const c = counts[key] || {};
    if (!c.total) return null;
    const parts = [];
    if (c.new) parts.push(`${c.new} new`);
    if (c.changed) parts.push(`${c.changed} changed`);
    if (c.again) parts.push(`${c.again} again`);
    return { key, title, value: String(c.total), note: [parts.join(', '), amount && c.amountPaise ? rupees(c.amountPaise) : ''].filter(Boolean).join(' · ') };
  };
  return [
    tile('buyers', 'Buyers', false),
    tile('partners', 'Channel partners', false),
    tile('sales', 'Invoices'),
    tile('receipts', 'Payments received'),
    tile('commission', 'Commission'),
    tile('commissionPayments', 'Commission paid'),
  ].filter(Boolean);
};

export const COMPARE_STATUS = {
  amount_differs: { label: 'Amount differs', color: 'error' },
  only_pv: { label: 'Not in Tally', color: 'warning' },
  only_tally: { label: 'Not in PropVantage', color: 'warning' },
  date_differs: { label: 'Date differs', color: 'info' },
  matched: { label: 'Matches', color: 'success' },
};

/** Set one value in the settings object; `path` like ['voucherTypes', 'receipt']. */
export const setIn = (settings, path, value) => {
  if (path.length === 1) return { ...settings, [path[0]]: value };
  const [group, key] = path;
  return { ...settings, [group]: { ...(settings[group] || {}), [key]: value } };
};

/** Each project's own bank ledger, as a map for editing. */
export const projectBankMap = (settings) =>
  Object.fromEntries((settings?.projectBankLedgers || []).map((r) => [r.project, r.ledger]));

export const withProjectBank = (settings, projectId, ledger) => {
  const map = { ...projectBankMap(settings), [projectId]: ledger };
  return {
    ...settings,
    projectBankLedgers: Object.entries(map).filter(([, l]) => l && l.trim()).map(([project, l]) => ({ project, ledger: l })),
  };
};
