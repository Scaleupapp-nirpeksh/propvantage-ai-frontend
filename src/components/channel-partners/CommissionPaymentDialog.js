// File: src/components/channel-partners/CommissionPaymentDialog.js
// Description: The one small form for entering commission money that moved:
//   a commission payment (direct or on an invoice) or commission recovered
//   after a cancelled booking. Asks for amount, date, mode and reference.
//   The amount starts at what is still outstanding; a smaller amount is a
//   part payment. The server refuses more than what is outstanding.

import React, { useEffect, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField,
  MenuItem, Stack, Alert, Typography, InputAdornment,
} from '@mui/material';
import { serverReason } from '../../utils/plainError';

// Values the server accepts for how money was paid.
export const PAY_METHODS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
];

export const PAY_METHOD_LABEL = PAY_METHODS.reduce((map, m) => ({ ...map, [m.value]: m.label }), {});

// Today as the date field wants it (the person's own date, not UTC).
export const todayForDateField = () => {
  const d = new Date();
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};

const rupees = (n) => `₹${(Math.round(Number(n) * 100) / 100).toLocaleString('en-IN')}`;
const toNumber = (text) => Number(String(text).replace(/[,\s₹]/g, ''));

/**
 * @param {object} props
 * @param {boolean} props.open
 * @param {string} props.title
 * @param {React.ReactNode} [props.intro]       a line or two above the fields
 * @param {number} props.outstanding            what is still unpaid; the amount starts here
 * @param {string} [props.amountLabel]
 * @param {string} [props.dateLabel]
 * @param {string} [props.saveLabel]
 * @param {string} [props.fallbackError]        shown when the server gives no usable reason
 * @param {(values: { amount: number, date: string, method: string, reference: string }) => Promise} props.onSave
 * @param {Function} props.onClose
 */
const CommissionPaymentDialog = ({
  open, title, intro, outstanding,
  amountLabel = 'Amount paid',
  dateLabel = 'Payment date',
  saveLabel = 'Save payment',
  fallbackError = 'We could not save this payment. Check your internet and try again.',
  onSave, onClose,
}) => {
  const due = Math.max(0, Math.round((Number(outstanding) || 0) * 100) / 100);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [method, setMethod] = useState('bank_transfer');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // A fresh form each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setAmount(due > 0 ? String(due) : '');
    setDate(todayForDateField());
    setMethod('bank_transfer');
    setReference('');
    setError('');
    setSaving(false);
  }, [open, due]);

  const save = async () => {
    const value = toNumber(amount);
    if (!String(amount).trim() || !Number.isFinite(value) || value <= 0) {
      setError('Enter the amount. It must be more than zero.');
      return;
    }
    if (due > 0 && value > due + 0.005) {
      setError(`The amount cannot be more than what is outstanding. Outstanding is ${rupees(due)}.`);
      return;
    }
    if (!date) {
      setError('Choose the date.');
      return;
    }
    if (date > todayForDateField()) {
      setError('The date cannot be in the future.');
      return;
    }
    const ref = reference.trim();
    if (!ref) {
      setError('Enter the reference: the UTR, cheque number or receipt number.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({ amount: Math.round(value * 100) / 100, date, method, reference: ref });
    } catch (e) {
      setError(serverReason(e, fallbackError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !saving && onClose()} fullWidth maxWidth="xs">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {intro && <Typography variant="body2" color="text.secondary">{intro}</Typography>}
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            fullWidth
            required
            label={amountLabel}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputProps={{ inputMode: 'decimal' }}
            InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
            helperText={due > 0
              ? `Outstanding is ${rupees(due)}. Enter a smaller amount if only part of it was paid.`
              : undefined}
          />
          <TextField
            fullWidth
            required
            type="date"
            label={dateLabel}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            InputLabelProps={{ shrink: true }}
            inputProps={{ max: todayForDateField() }}
          />
          <TextField
            select
            fullWidth
            required
            label="Mode of payment"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            {PAY_METHODS.map((m) => (
              <MenuItem key={m.value} value={m.value}>{m.label}</MenuItem>
            ))}
          </TextField>
          <TextField
            fullWidth
            required
            label="UTR or cheque number"
            helperText="The reference for this payment: UTR, cheque number or receipt number."
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : saveLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default CommissionPaymentDialog;
