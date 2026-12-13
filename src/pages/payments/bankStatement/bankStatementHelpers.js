// src/pages/payments/bankStatement/bankStatementHelpers.js
// Small pieces shared by the "Match a bank statement" screens: money and date
// words, the confidence chips, and the checks on the "Which column is which?" step.
import { serverReason } from '../../../utils/plainError';

export const PERM_USE = 'payments:bank_statement';
export const PERM_RECORD = 'payments:record';
export const NO_RECORD_WORDS = "You can review, but recording a payment needs the 'Record payments' permission.";
export const DEFAULT_PDF_NOTE =
  'PDF statements cannot be read. In your net banking, download the statement as Excel (XLS or XLSX) or CSV and upload that.';

/** What this person may do here. The owner passes every check. */
export const accessFor = (auth = {}) => {
  const has = (perm) => Boolean(auth.isOwner) || Boolean(auth.checkPerm && auth.checkPerm(perm));
  const canUse = has(PERM_USE);
  return { canUse, canRecord: canUse && has(PERM_RECORD) };
};

/** ₹12,34,567 (paise shown only when there are any). */
export const rupees = (value) => {
  const n = Number(value) || 0;
  const hasPaise = Math.round(n * 100) % 100 !== 0;
  return `₹${n.toLocaleString('en-IN', {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A calendar day from the bank ("2026-12-01T00:00:00.000Z" → "1 Dec 2026"), never shifted by time zone. */
export const dayText = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

/** A moment something happened here (an upload, a confirm), in the person's own time. */
export const whenText = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

export const periodText = (statement) => {
  const from = dayText(statement?.periodFrom);
  const to = dayText(statement?.periodTo);
  if (from && to) return from === to ? from : `${from} to ${to}`;
  return from || to || '—';
};

export const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** "34 · ₹98,50,000" */
export const countAndMoney = (part) => `${Number(part?.count) || 0} · ${rupees(part?.total)}`;

export const TOTALS = [
  { key: 'credits', label: 'Credits found' },
  { key: 'matched', label: 'Matched' },
  { key: 'recorded', label: 'Recorded' },
  { key: 'leftOver', label: 'Left over' },
];

export const CONFIDENCE = {
  sure: { label: 'Sure', color: 'success', variant: 'filled' },
  likely: { label: 'Likely', color: 'warning', variant: 'filled' },
  possible: { label: 'Possible', color: 'default', variant: 'filled' },
  chosen: { label: 'Chosen by you', color: 'info', variant: 'filled' },
  none: { label: 'No match', color: 'default', variant: 'outlined' },
};

export const STATE_WORDS = {
  recorded: { label: 'Recorded', color: 'success' },
  already_recorded: { label: 'Already recorded', color: 'default' },
  not_buyer: { label: 'Not a buyer payment', color: 'default' },
  failed: { label: 'Could not record', color: 'error' },
};

export const TABS = [
  { value: 'to_review', label: 'To review' },
  { value: 'sure', label: 'Sure' },
  { value: 'recorded', label: 'Recorded' },
  { value: 'left_over', label: 'Left over' },
  { value: 'all', label: 'All' },
];

/** "Goes to instalment 3 — ₹5,00,000" or the usual oldest-first rule. */
export const allocationText = (allocation) => {
  if (!Array.isArray(allocation) || allocation.length === 0) return 'Oldest unpaid instalments first';
  return `Goes to ${allocation
    .map((a) => `instalment ${a.installmentNumber} — ${rupees(a.amount)}`)
    .join(', ')}`;
};

/** The server's own words when it gives a reason the person can act on. */
export const reasonFrom = (err, fallback) => serverReason(err, fallback);

// ---- "Which column is which?" -------------------------------------------------

/** Start the column choices from what the server suggested (blank = not in this file). */
export const initialColumns = (ask) => {
  const out = {};
  (ask?.fields || []).forEach((f) => {
    const v = ask?.suggested?.[f.key];
    out[f.key] = Number.isInteger(v) ? String(v) : '';
  });
  return out;
};

/** The mapping the server expects: 0-based column numbers, null where not chosen. */
export const buildMapping = (ask, columns) => {
  const out = {};
  (ask?.fields || []).forEach((f) => {
    const v = columns[f.key];
    out[f.key] = v === '' || v === undefined ? null : Number(v);
  });
  return { headerRow: ask?.headerRow ?? 0, columns: out };
};

/** What is still missing before the file can be read again ('' when it is ready). */
export const mappingProblem = (columns) => {
  const has = (k) => columns[k] !== '' && columns[k] !== undefined;
  if (!has('date')) return 'Choose the column with the date.';
  if (!has('narration')) return 'Choose the column with the narration / description.';
  if (!has('credit') && !(has('amount') && has('type'))) {
    return 'Choose the money-in column, or the amount column together with its Cr / Dr column.';
  }
  return '';
};

// ---- Picking a file -------------------------------------------------------------

const extOf = (name = '') => {
  const i = String(name).lastIndexOf('.');
  return i >= 0 ? String(name).slice(i + 1).toLowerCase() : '';
};

/** Why a chosen file cannot be sent ('' when it can). */
export const fileProblem = (file, { fileTypes, maxFileMB, pdfNote } = {}) => {
  if (!file) return 'Choose your statement file.';
  const ext = extOf(file.name);
  if (ext === 'pdf' || file.type === 'application/pdf') return pdfNote || DEFAULT_PDF_NOTE;
  const allowed = (fileTypes && fileTypes.length ? fileTypes : ['csv', 'xls', 'xlsx']).map((t) => String(t).toLowerCase());
  if (!allowed.includes(ext)) {
    return `This file type cannot be read. Download the statement as ${allowed.map((t) => t.toUpperCase()).join(', ')} and choose that.`;
  }
  const limit = Number(maxFileMB) || 10;
  if (file.size > limit * 1024 * 1024) return `This file is bigger than ${limit} MB. Download a shorter period and try again.`;
  return '';
};
