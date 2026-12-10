// File: src/pages/settings/accounting/helpers.js

export const errorMessage = (error, fallback) => {
  const raw = error?.response?.data?.message;
  if (raw) return String(raw);
  return error?.response ? fallback : 'Network error. Please check your connection and try again.';
};

/** Read a value from the mapping by a path such as ['items', 'default']. */
export const getAt = (mapping, path) => path.reduce((node, key) => (node == null ? undefined : node[key]), mapping);

/** Return a copy of the mapping with the value at `path` replaced (or removed when empty). */
export const setAt = (mapping, path, value) => {
  const next = { ...(mapping || {}) };
  if (path.length === 1) {
    next[path[0]] = value || null;
    return next;
  }
  const [group, key] = path;
  const inner = { ...(next[group] || {}) };
  if (value) inner[key] = value;
  else delete inner[key];
  next[group] = inner;
  return next;
};

export const FLOW_LABELS = {
  customers: { title: 'Buyers', description: 'Each buyer with a booked sale becomes a customer.' },
  invoices: { title: 'Invoices', description: 'Finalised invoices. Drafts and cancelled invoices are never sent.' },
  payments: { title: 'Payment receipts', description: 'Money received. Bounced, cancelled and refunded payments are never sent.' },
};

export const toDateInput = (value) => {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
