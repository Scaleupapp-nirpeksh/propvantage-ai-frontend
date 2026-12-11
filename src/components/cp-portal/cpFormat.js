// File: src/components/cp-portal/cpFormat.js
// Shared words and number formats for the channel partner portal, so every
// portal page names a status the same way. Only labels live here — the values
// sent to and compared with the server are never changed.

import { useMediaQuery, useTheme } from '@mui/material';

// ─── Money, dates ───────────────────────────────────────────────────────────

// Short Indian format for totals: ₹1.25 Cr, ₹4.50 L, ₹85,000.
export const fmtMoneyIN = (v) => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(2)} L`;
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
};

// Full amount, for a single payment or invoice.
export const fmtMoney = (n, ccy = 'INR') => {
  if (n === undefined || n === null || n === '' || !Number.isFinite(Number(n))) return '—';
  const amount = Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return ccy === 'INR' || !ccy ? `₹${amount}` : `${ccy} ${amount}`;
};

export const fmtPct = (frac) => (typeof frac === 'number' && Number.isFinite(frac) ? `${Math.round(frac * 100)}%` : '—');

export const fmtDate = (d) => (d
  ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  : '—');

export const fmtDateTime = (d) => (d
  ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  : '—');

export const fmtRelative = (d) => {
  if (!d) return '—';
  const date = new Date(d);
  const sec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return day === 1 ? 'yesterday' : `${day} days ago`;
  return fmtDate(date);
};

export const fullName = (p) => `${p?.firstName || ''} ${p?.lastName || ''}`.trim();

// ─── Prospect status ────────────────────────────────────────────────────────
// The status values the server stores (models/prospectModel.js) are already
// the product's default names, so they are shown as they are.
export const PROSPECT_STATUSES = [
  'New', 'Contacted', 'Qualified', 'Site Visit Scheduled',
  'Site Visit Completed', 'Negotiating', 'Booked', 'Lost', 'Unqualified',
];
// Statuses after which a prospect is no longer being worked.
export const CLOSED_STATUSES = ['Booked', 'Lost', 'Unqualified'];

// 'pending' only exists on the developer's side, before they accept the lead.
export const statusLabel = (s) => {
  if (!s) return '—';
  if (s === 'pending') return 'Pending review';
  return s;
};

export const STATUS_COLOR = {
  New: 'default',
  Contacted: 'info',
  Qualified: 'info',
  'Site Visit Scheduled': 'info',
  'Site Visit Completed': 'primary',
  Negotiating: 'warning',
  Booked: 'success',
  Lost: 'error',
  Unqualified: 'default',
  pending: 'warning',
};

export const PRIORITIES = ['Low', 'Medium', 'High'];

// Where the developer is: on PropVantage, or kept only in your own list.
export const CONTEXT_LABEL = { platform: 'On PropVantage', external: 'Off-platform' };

// ─── Commission ─────────────────────────────────────────────────────────────
export const COMMISSION_STATUS_LABEL = {
  pending: 'Pending', partially_paid: 'Partially paid', paid: 'Paid', written_off: 'Written off',
};
export const COMMISSION_STATUS_COLOR = {
  pending: 'default', partially_paid: 'warning', paid: 'success', written_off: 'error',
};

export const INVOICE_STATUS_LABEL = {
  draft: 'Draft', submitted: 'Submitted', approved: 'Approved',
  rejected: 'Rejected', paid: 'Paid', cancelled: 'Cancelled',
};
export const INVOICE_STATUS_COLOR = {
  draft: 'default', submitted: 'info', approved: 'success',
  rejected: 'error', paid: 'success', cancelled: 'default',
};
// What each invoice status means for you, in one line.
export const INVOICE_STATUS_HINT = {
  draft: 'Not sent yet. Check it and send it to the developer.',
  submitted: 'Sent. Waiting for the developer to approve.',
  approved: 'Approved. Waiting for the developer to pay.',
  rejected: 'The developer rejected it. Correct it and send it again.',
  paid: 'Paid by the developer.',
  cancelled: 'Cancelled.',
};

export const PAYMENT_METHODS = ['bank_transfer', 'cheque', 'cash', 'upi', 'other'];
export const METHOD_LABEL = {
  bank_transfer: 'Bank transfer', cheque: 'Cheque', cash: 'Cash', upi: 'UPI', other: 'Other',
};

// ─── Reconciliation ─────────────────────────────────────────────────────────
export const RECON_LABEL = {
  matched: 'Matched',
  mismatched: 'Mismatched',
  cp_only: 'Only in your records',
  dev_only: 'Only in developer’s records',
  pending_trigger: 'Not booked yet',
  no_record: 'No commission recorded',
};
export const RECON_COLOR = {
  matched: 'success', mismatched: 'error', cp_only: 'warning', dev_only: 'info',
  pending_trigger: 'default', no_record: 'default',
};
export const RECON_EXPLAIN = {
  matched: 'Your commission figures and the developer’s figures agree.',
  mismatched: 'Your figures and the developer’s figures are different. Check the agreed commission and the payments on both sides.',
  cp_only: 'You have recorded commission for this booking, but the developer has not recorded any yet. Follow up with the developer.',
  dev_only: 'The developer has recorded commission, but you have not set the agreed commission for this prospect.',
  pending_trigger: 'The developer records commission once the unit is booked. Nothing to compare yet.',
  no_record: 'Neither you nor the developer has recorded commission for this prospect yet.',
};

// Totals from the developer's commission records, worked out the same way the
// server does when it compares the two sides.
export const devTotals = (records) => {
  const list = Array.isArray(records) ? records : [];
  const expected = list.reduce((s, r) => s + (Number(r.grossAmount) || 0), 0);
  const paid = list.reduce(
    (s, r) => s + (r.payouts || [])
      .filter((p) => p.status === 'paid')
      .reduce((q, p) => q + (Number(p.amount) || 0), 0),
    0,
  );
  return { expected, paid, count: list.length };
};

// ─── Who is signed in ───────────────────────────────────────────────────────
// The server limits a CP Agent to their own prospects; owners and managers see
// the whole firm (services/prospectService.js).
export const isCpManagerOrOwner = (user, roleRef, isOwner) => {
  if (isOwner) return true;
  if (roleRef?.name || roleRef?.slug) {
    return !(roleRef.name === 'CP Agent' || roleRef.slug === 'cp-agent');
  }
  const role = user?.role || '';
  return role === 'Channel Partner Manager' || role === 'Business Head';
};

// ─── Layout ─────────────────────────────────────────────────────────────────
// True on a phone-width screen, where tables become stacked rows.
export const useIsPhone = () => {
  const theme = useTheme();
  return useMediaQuery(theme.breakpoints.down('sm'));
};
