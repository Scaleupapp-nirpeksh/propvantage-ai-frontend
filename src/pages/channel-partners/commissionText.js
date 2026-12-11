// File: src/pages/channel-partners/commissionText.js
// Description: Small shared wording and formatting helpers for the Commission
//   and Brokers screens.

export const inr = (n) =>
  n === null || n === undefined || Number.isNaN(Number(n))
    ? '—'
    : `₹${Math.round(Number(n)).toLocaleString('en-IN')}`;

export const fmtDate = (d) => {
  if (!d) return '';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

// The four moments the server knows for paying commission.
export const TRIGGERS = [
  { value: 'on_booking', label: 'On booking' },
  { value: 'on_agreement', label: 'On agreement' },
  { value: 'on_registration', label: 'On registration' },
  { value: 'on_possession', label: 'On possession' },
];

export const TRIGGER_LABEL = TRIGGERS.reduce((map, t) => ({ ...map, [t.value]: t.label }), {});

export const personName = (p) =>
  p && typeof p === 'object' ? [p.firstName, p.lastName].filter(Boolean).join(' ').trim() : '';
