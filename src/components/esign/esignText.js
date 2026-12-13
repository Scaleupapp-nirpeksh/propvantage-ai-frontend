// File: src/components/esign/esignText.js
// Words and small helpers shared by the "Sign documents" screens.
// Plain words only: "code" (not OTP), "private web address", "fingerprint".

export const REQUEST_STATUS = {
  in_progress: { label: 'Waiting for signatures', color: 'warning' },
  completed: { label: 'Signed', color: 'success' },
  declined: { label: 'Declined', color: 'error' },
  cancelled: { label: 'Withdrawn', color: 'default' },
  expired: { label: 'Expired', color: 'default' },
  failed: { label: 'Needs attention', color: 'error' },
};

// Order of the status tabs on the list.
export const REQUEST_STATUS_ORDER = ['in_progress', 'completed', 'declined', 'expired', 'cancelled', 'failed'];

export const SIGNER_STATUS = {
  waiting: { label: 'Waits for their turn', color: 'default' },
  sent: { label: 'Sent', color: 'info' },
  opened: { label: 'Opened', color: 'warning' },
  signed: { label: 'Signed', color: 'success' },
  declined: { label: 'Declined', color: 'error' },
  expired: { label: 'Expired', color: 'default' },
  cancelled: { label: 'Withdrawn', color: 'default' },
};

export const requestStatus = (s) => REQUEST_STATUS[s] || { label: 'Waiting for signatures', color: 'default' };
export const signerStatus = (s) => SIGNER_STATUS[s] || { label: 'Sent', color: 'default' };

export const DOCUMENT_KIND_LABELS = {
  cost_sheet: 'Cost sheet acceptance',
  booking_form: 'Booking form',
  allotment_letter: 'Allotment letter',
  payment_schedule: 'Payment schedule',
  demand_letter: 'Demand letter acknowledgement',
  cp_agreement: 'Channel partner agreement',
  brokerage_invoice: 'Brokerage invoice acceptance',
  other: 'Other document',
};

export const SIGN_METHOD_LABELS = {
  aadhaar: 'Aadhaar e-sign',
  dsc: 'Digital signature (DSC)',
  virtual: 'Electronic signature',
};

// For the e-stamp state picker. The stamp value itself is always the company's own figure.
export const STAMP_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
  'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
];

export const PROVIDER_UPDATE_OUTCOME = {
  received: { label: 'Received', color: 'info' },
  accepted: { label: 'Accepted', color: 'success' },
  duplicate: { label: 'Already received', color: 'default' },
  rejected: { label: 'Turned away', color: 'error' },
};

export const EVENT_LABELS = {
  created: 'Sent for signing',
  sent: 'Link sent',
  opened: 'Opened the link',
  viewed: 'Opened the document',
  code_sent: 'Code sent',
  code_failed: 'Wrong code entered',
  locked: 'Link locked after 5 wrong codes',
  signed: 'Signed',
  declined: 'Declined',
  reminded: 'Reminder sent',
  cancelled: 'Withdrawn',
  expired: 'Expired',
  completed: 'Everyone signed',
  link_renewed: 'New link made',
  in_person: 'Signing in person',
  provider_update: 'Update from the provider',
  failed: 'Problem',
};

export const VERIFY_PATH = '/verify-document';

const has = (auth, permission) => {
  if (!auth) return false;
  if (auth.isOwner) return true;
  if (typeof auth.checkPerm === 'function') return Boolean(auth.checkPerm(permission));
  return Array.isArray(auth.permissions) && auth.permissions.includes(permission);
};

/** Send, list, remind, withdraw: esign:send (owners always). */
export const canSendForSigning = (auth) => has(auth, 'esign:send');

/** Connect the company's own Leegality / Digio account: esign:manage_provider (owner). */
export const canManageSigningProvider = (auth) => has(auth, 'esign:manage_provider');

/** Channel partner firms see their list inside the partner area. */
export const signingBasePath = (auth) => (auth?.isChannelPartnerOrg ? '/partner/signing' : '/documents/signing');

export const progressText = (progress) => `${progress?.signed || 0} of ${progress?.total || 0} signed`;

const IN = 'en-IN';
const valid = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** "13 Dec 2026, 6:42 pm" in India time. */
export const whenIST = (value) => {
  const d = valid(value);
  if (!d) return '—';
  return d.toLocaleString(IN, {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
  });
};

/** "13 Dec 2026" in India time. */
export const dayIST = (value) => {
  const d = valid(value);
  if (!d) return '';
  return d.toLocaleDateString(IN, { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' });
};

export const shortFingerprint = (hash) => (hash ? `${hash.slice(0, 12)}…${hash.slice(-6)}` : '—');

/** The server's plain reason when it gave one, else our own sentence. Never technical text. */
export const reasonFrom = (error, fallback) => {
  const msg = error?.response?.data?.message;
  if (typeof msg === 'string') {
    const text = msg.trim();
    if (text.length >= 6 && text.length <= 240 && !/[{}<>$]|Error:|ObjectId|undefined|Cast to|E11000/.test(text)) return text;
  }
  if (!error?.response && error?.message === 'Network Error') return 'You seem to be offline. Please check your internet and try again.';
  return fallback;
};

/** The server's short code for a refusal ("code_wrong", "locked", …). */
export const codeOf = (error) => error?.response?.data?.code || '';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
