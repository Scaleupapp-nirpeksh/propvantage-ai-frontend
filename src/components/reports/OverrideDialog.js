// File: src/components/reports/OverrideDialog.js
import React, { useState, useEffect } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Typography, Box } from '@mui/material';
import { formatValue } from './ReportBlockRenderer';

/**
 * Read what the person typed as a number. Commas, spaces, ₹ and % are ignored.
 * Returns null when it is not a number.
 */
export const readNumber = (text) => {
  const cleaned = String(text ?? '').replace(/[,\s₹%]/g, '');
  if (cleaned === '' || !/^-?\d*\.?\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
};

/**
 * Correct one number in a report that is not approved yet.
 * Sends POST /reports/instances/:id/overrides with fieldPath 'data.value'.
 * Percentages are stored by the server as a fraction (0.23 means 23%), so the person
 * types 23 and 0.23 is saved.
 *
 * @param {{ open, block, onClose, onSave }} props  onSave({ blockId, fieldPath, originalValue, newValue, reason })
 */
const OverrideDialog = ({ open, block, onClose, onSave }) => {
  const original = block?.data?.value ?? '';
  const unit = block?.data?.unit;
  const isPercent = unit === 'percent';
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!open) return;
    const n = Number(original);
    const start = Number.isFinite(n) ? (isPercent ? Number((n * 100).toFixed(2)) : n) : '';
    setTyped(String(start));
    setReason('');
  }, [open, original, isPercent]);

  const number = readNumber(typed);
  const newValue = number === null ? null : (isPercent ? number / 100 : number);
  const unchanged = newValue !== null && newValue === Number(original);
  const numberError = typed.trim() !== '' && number === null;

  const handleSave = () => {
    if (newValue === null) return;
    onSave({
      blockId: block.id,
      fieldPath: 'data.value',
      originalValue: original,
      newValue,
      reason: reason.trim(),
    });
  };

  const label = unit === 'currency' ? 'Correct amount, in rupees' : isPercent ? 'Correct percentage' : 'Correct number';
  let helper = ' ';
  if (numberError) helper = unit === 'currency' ? 'Type the amount in numbers only, for example 12500000.' : 'Type numbers only, for example 42.';
  else if (newValue !== null) helper = `The report will show ${formatValue(newValue, unit)}`;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Correct “{block?.title || 'this number'}”</DialogTitle>
      <DialogContent>
        <Box sx={{ mt: 1 }}>
          <Typography variant="caption" color="text.secondary">The report shows now</Typography>
          <Typography variant="body1" sx={{ mb: 2, fontWeight: 600 }}>{formatValue(original, unit)}</Typography>
          <TextField fullWidth size="small" label={label} value={typed} error={numberError} helperText={helper}
            inputProps={{ inputMode: 'decimal' }}
            onChange={(e) => setTyped(e.target.value)} sx={{ mb: 1.5 }} />
          <TextField fullWidth multiline minRows={2} size="small" label="Why is it being corrected?"
            helperText="Kept with the report, so others can see why the number was changed."
            value={reason} onChange={(e) => setReason(e.target.value)} />
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
            This changes the number in this report only. Your bookings and payments are not changed.
          </Typography>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={newValue === null || unchanged || !reason.trim()}>Save correction</Button>
      </DialogActions>
    </Dialog>
  );
};

export default OverrideDialog;
