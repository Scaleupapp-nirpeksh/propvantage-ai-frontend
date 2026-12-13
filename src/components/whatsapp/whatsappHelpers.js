// File: src/components/whatsapp/whatsappHelpers.js
// Small shared pieces for the WhatsApp screens: the wa.me address, filling a
// message with sample words, plain error text and who may message whom.

import { useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';

export const WHATSAPP_GREEN = '#25D366';
// Darker WhatsApp green: white text on it stays readable.
export const WHATSAPP_DARK = '#128C7E';
export const WHATSAPP_DARKER = '#075E54';
export const BUBBLE_GREEN = '#DCF8C6';

export const PREPARED_MESSAGE = 'WhatsApp message prepared — it is on the timeline.';

/** Where a message is used, grouped the way people think about the work. */
export const GROUPS = [
  { key: 'leads', title: 'Leads', contexts: ['lead'] },
  { key: 'bookings', title: 'Bookings', contexts: ['sale'] },
  { key: 'payments', title: 'Payments', contexts: ['installment', 'transaction', 'invoice'] },
  { key: 'partners', title: 'Channel partners', contexts: ['cp_registration', 'channel_partner', 'commission_invoice'] },
];

export const groupOf = (template) => {
  const first = (template?.contexts || [])[0];
  return (GROUPS.find((g) => g.contexts.includes(first)) || GROUPS[0]).key;
};

/** Which view permission each record needs (the server checks it again). */
export const TYPE_PERMISSION = {
  lead: 'leads:view',
  sale: 'sales:view',
  installment: 'payments:view',
  transaction: 'payments:view',
  invoice: 'invoices:view',
  cp_registration: 'leads:view',
  channel_partner: 'channel_partners:view',
  commission_invoice: 'commission_invoices:view',
};

export const MANAGE_PERMISSION = 'messages:manage_templates';

/**
 * Returns can(type): true when the person may see records of this type.
 * People on the older role setup (no permission list) are left to the page
 * and the server, which already decided they can see the record.
 */
export const useCanMessage = () => {
  const auth = useAuth() || {};
  const { checkPerm, permissions, isOwner } = auth;
  return useCallback((type) => {
    if (isOwner) return true;
    if (typeof checkPerm !== 'function') return true;
    if (!Array.isArray(permissions) || permissions.length === 0) return true;
    const needed = TYPE_PERMISSION[type];
    return needed ? checkPerm(needed) : false;
  }, [checkPerm, permissions, isOwner]);
};

/** wa.me address with the text the person will send (edited text, never the first draft). */
export const buildWaUrl = (phone, text) => {
  const digits = phone ? String(phone).replace(/\D/g, '') : '';
  const query = `text=${encodeURIComponent(text || '')}`;
  return digits ? `https://wa.me/${digits}?${query}` : `https://wa.me/?${query}`;
};

/** Opens WhatsApp in a new tab. Called straight from the click so the browser allows it. */
export const openWhatsApp = (url) => {
  if (typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
};

/** Replace each {word} with the sample value, so people see how it will read. */
export const fillSample = (body, sampleValues = {}) =>
  String(body || '').replace(/\{([a-z0-9_]+)\}/gi, (match, key) =>
    (sampleValues[key] !== undefined && sampleValues[key] !== null && sampleValues[key] !== '' ? String(sampleValues[key]) : match));

/** Insert text at the cursor (or over the selection). Returns { value, caret }. */
export const insertAt = (value, insert, start, end) => {
  const text = String(value || '');
  const from = Number.isInteger(start) ? Math.max(0, Math.min(start, text.length)) : text.length;
  const to = Number.isInteger(end) ? Math.max(from, Math.min(end, text.length)) : from;
  return { value: text.slice(0, from) + insert + text.slice(to), caret: from + insert.length };
};

const TECHNICAL = /Cast to|ObjectId|E11000|duplicate key|Internal Server|\bat \w+\.|undefined|TypeError|ReferenceError|stack/i;

/** The server's own plain sentence when it gives one, otherwise ours. */
export const plainError = (error, fallback) => {
  const status = error?.response?.status;
  const message = error?.response?.data?.message;
  if (status >= 400 && status < 500 && status !== 401 && typeof message === 'string') {
    const text = message.trim();
    if (text.length >= 6 && text.length <= 300 && !TECHNICAL.test(text)) return text;
  }
  if (!error?.response) return 'We could not reach the server. Check your internet and try again.';
  return fallback;
};

/** "12 Jan 2027" */
export const formatDay = (value) => {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

/** "12 Jan, 3:40 pm" */
export const formatWhen = (value) => {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

export const openedText = (count) => {
  const n = Number(count) || 0;
  if (n === 0) return 'Not opened yet';
  return n === 1 ? 'Opened 1 time' : `Opened ${n} times`;
};

export const linkStateText = (link) => {
  if (!link) return '';
  if (link.active === false) {
    const expired = link.expiresAt && new Date(link.expiresAt) < new Date();
    return expired ? `Stopped working on ${formatDay(link.expiresAt)}` : 'Switched off';
  }
  return link.expiresAt ? `Works until ${formatDay(link.expiresAt)}` : 'Working';
};

/** Unwraps { success, data } answers. */
export const dataOf = (res) => (res && res.data && 'data' in res.data ? res.data.data : res?.data);
