// File: src/pages/payments/whoOwesData.js
// Late instalments and instalments due today, turned into one row per customer
// booking. Used by the Who owes screen and the Payments overview.
//
// GET /payments/reports/overdue    -> data: { totalOverdueAmount, totalOverdueCustomers,
//                                             customerGroups: [{ customer, project, installments, ... }] }
// GET /payments/reports/due-today  -> data: [instalment]
// Each instalment carries customer { firstName, lastName, email, phone },
// project { name } and the booking id in `sale`.

import { paymentAPI } from '../../services/api';

const DAY_MS = 24 * 60 * 60 * 1000;
const KEEP_MS = 20000;

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const idOf = (ref) => {
  if (!ref) return '';
  if (typeof ref === 'string') return ref;
  return ref._id ? String(ref._id) : '';
};

export const amountLeft = (inst) =>
  inst?.pendingAmount === undefined || inst?.pendingAmount === null
    ? Math.max(0, num(inst?.currentAmount) - num(inst?.paidAmount))
    : Math.max(0, num(inst.pendingAmount));

export const buyerName = (customer) =>
  [customer?.firstName, customer?.lastName].filter(Boolean).join(' ').trim() || 'Name not set';

export const daysLate = (dueDate) => {
  if (!dueDate) return 0;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return 0;
  const today = new Date();
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startDue = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  return Math.max(0, Math.round((startToday - startDue) / DAY_MS));
};

/**
 * One row per customer booking.
 * @param {object[]} installments
 */
export const groupByBooking = (installments) => {
  const rows = new Map();
  (Array.isArray(installments) ? installments : []).forEach((inst) => {
    const left = amountLeft(inst);
    if (left <= 0) return;
    const saleId = idOf(inst.sale);
    const key = saleId || idOf(inst.customer) || idOf(inst);
    if (!rows.has(key)) {
      rows.set(key, {
        key,
        saleId,
        name: buyerName(inst.customer),
        phone: inst.customer?.phone || '',
        email: inst.customer?.email || '',
        project: inst.project?.name || '',
        flat: inst.unit?.unitNumber || '',
        installments: [],
        amount: 0,
        oldestDue: inst.currentDueDate,
      });
    }
    const row = rows.get(key);
    row.installments.push(inst);
    row.amount += left;
    if (inst.currentDueDate && new Date(inst.currentDueDate) < new Date(row.oldestDue)) {
      row.oldestDue = inst.currentDueDate;
    }
  });
  return [...rows.values()].map((row) => ({ ...row, daysLate: daysLate(row.oldestDue) }));
};

export const totalOf = (rows) => rows.reduce((sum, row) => sum + row.amount, 0);

const settle = (result, pick) => {
  if (result.status === 'fulfilled') {
    return { ok: true, denied: false, rows: groupByBooking(pick(result.value.data?.data)) };
  }
  console.error('Error loading payments owed:', result.reason);
  return { ok: false, denied: result.reason?.response?.status === 403, rows: [] };
};

let held = null;

// Call after a payment is saved so the lists are read again.
export const clearWhoOwes = () => {
  held = null;
};

/**
 * @returns {Promise<{ late: { ok, denied, rows }, today: { ok, denied, rows } }>}
 * Late rows: longest late first. Due today rows: biggest amount first.
 * The answer is kept for a few seconds so moving between the two tabs is quick.
 */
export const loadWhoOwes = () => {
  const key = localStorage.getItem('token') || '';
  if (held && held.key === key && Date.now() - held.at < KEEP_MS) return held.promise;

  const promise = Promise.allSettled([
    paymentAPI.getOverduePayments(),
    paymentAPI.getPaymentsDueToday(),
  ]).then(([lateResult, todayResult]) => {
    const late = settle(lateResult, (data) =>
      (Array.isArray(data?.customerGroups) ? data.customerGroups : []).flatMap((group) =>
        Array.isArray(group.installments) ? group.installments : []
      )
    );
    const today = settle(todayResult, (data) => (Array.isArray(data) ? data : []));
    late.rows.sort((a, b) => b.daysLate - a.daysLate || b.amount - a.amount);
    today.rows.sort((a, b) => b.amount - a.amount);
    return { late, today };
  });

  const mine = { key, at: Date.now(), promise };
  held = mine;
  promise.then((answer) => {
    if (!answer.late.ok || !answer.today.ok) {
      if (held === mine) held = null;
    }
  });
  return promise;
};
