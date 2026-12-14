// Recording a payment can answer 409 with code POSSIBLE_DUPLICATE_PAYMENT when
// the same payment seems to have been recorded a few minutes ago:
//   { code, message, duplicateOf: { transactionNumber, amount, paymentDate, paymentMethod, recordedAt } }
// The person is asked once; on yes the same body is sent again with
// allowDuplicate: true.
import { formatCurrency, formatDate } from '../../utils/formatters';

/** The earlier payment from a duplicate answer, or null for any other error. */
export const duplicateOfError = (err) => {
  const res = err?.response;
  if (res?.status !== 409 || res?.data?.code !== 'POSSIBLE_DUPLICATE_PAYMENT') return null;
  return res.data.duplicateOf || {};
};

/** "This looks like a payment already recorded (₹X on <date>, receipt <no>). Record it again?" */
export const duplicatePaymentQuestion = (dup = {}) => {
  const parts = [];
  if (dup.amount != null) parts.push(formatCurrency(dup.amount));
  const when = dup.paymentDate || dup.recordedAt;
  const first = parts.length && when ? `${parts[0]} on ${formatDate(when)}` : (parts[0] || (when ? `on ${formatDate(when)}` : ''));
  const details = [first, dup.transactionNumber ? `receipt ${dup.transactionNumber}` : ''].filter(Boolean).join(', ');
  return `This looks like a payment already recorded${details ? ` (${details})` : ''}. Record it again?`;
};

/**
 * Send `body` with `send(body)`. If the server says it may be a duplicate, ask
 * with `confirm(question)` (resolves true / false); on yes, send it again with
 * allowDuplicate: true. Resolves to the response, or null when the person said no.
 */
export const recordPaymentConfirmingDuplicates = async (send, body, confirm) => {
  try {
    return await send(body);
  } catch (err) {
    const dup = duplicateOfError(err);
    if (!dup) throw err;
    const yes = await confirm(duplicatePaymentQuestion(dup));
    if (!yes) return null;
    return send({ ...body, allowDuplicate: true });
  }
};
