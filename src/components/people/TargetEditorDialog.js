import React, { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, Grid, CircularProgress, Typography, Alert,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { peopleAPI } from '../../services/api';

// The five monthly targets the server keeps for a person. Keys are the server's.
// `percent` marks the one the server stores as a fraction (0.9 = 90%): it is
// shown and typed here as a percentage, and sent back as the fraction.
const FIELDS = [
  { key: 'salesCount',  label: 'Bookings (number)' },
  { key: 'salesValue',  label: 'Booking value (₹)' },
  { key: 'leadsWorked', label: 'Leads worked (number)' },
  { key: 'conversions', label: 'Leads converted to bookings (number)' },
  { key: 'taskSlaRate', label: 'Tasks done on time (%)', percent: true },
];

const round2 = (n) => Math.round(n * 100) / 100;

// Server targets -> what is shown in the boxes.
const toForm = (targets = {}) => Object.fromEntries(
  FIELDS.map(({ key, percent }) => {
    const v = targets?.[key];
    if (typeof v !== 'number' || !Number.isFinite(v)) return [key, ''];
    return [key, String(percent ? round2(v * 100) : v)];
  })
);

// What is in the boxes -> the targets the server expects. An empty box is 0,
// which the server reads as "no target".
const toTargets = (form) => Object.fromEntries(
  FIELDS.map(({ key, percent }) => {
    const n = form[key] === '' ? 0 : Number(form[key]);
    return [key, percent ? round2(n) / 100 : n];
  })
);

const problemWith = (form) => {
  for (const { key, label, percent } of FIELDS) {
    if (form[key] === '') continue;
    const n = Number(form[key]);
    const name = label.replace(/\s*\(.*\)$/, '');
    if (!Number.isFinite(n) || n < 0) return `${name} cannot be less than 0.`;
    if (percent && n > 100) return `${name} cannot be more than 100%.`;
  }
  return null;
};

const monthName = () => new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

const TargetEditorDialog = ({ open, onClose, userId, onSaved }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [form, setForm] = useState(() => toForm());
  const [startingTargets, setStartingTargets] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !userId) return;
    setLoading(true);
    setLoadFailed(false);
    peopleAPI.getTargets(userId)
      .then((r) => {
        const doc = r.data?.data || {};
        setForm(toForm(doc.targets));
        // 'template' = the standard starting targets for the role; nobody has set them yet.
        setStartingTargets(doc.source === 'template');
      })
      .catch(() => {
        setForm(toForm());
        setStartingTargets(false);
        setLoadFailed(true);
      })
      .finally(() => setLoading(false));
  }, [open, userId]);

  const problem = problemWith(form);

  const handleSave = async () => {
    if (problem) return;
    setSaving(true);
    try {
      await peopleAPI.setTargets(userId, toTargets(form));
      enqueueSnackbar('Targets saved.', { variant: 'success' });
      onSaved?.();
      onClose();
    } catch {
      enqueueSnackbar('We could not save the targets. Check your internet and try again.', { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Set targets for {monthName()}</DialogTitle>
      <DialogContent>
        {loading ? (
          <CircularProgress size={24} sx={{ display: 'block', mx: 'auto', my: 2 }} />
        ) : (
          <>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              These are targets for the whole month. Leave a box empty or 0 if there is no target.
            </Typography>
            {loadFailed && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                We could not load the current targets. What you save here will replace them.
              </Alert>
            )}
            {!loadFailed && startingTargets && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Nobody has set targets for this person yet. These are the standard starting targets for their role. Change them to what you expect.
              </Alert>
            )}
            <Grid container spacing={2}>
              {FIELDS.map(({ key, label }) => (
                <Grid item xs={12} sm={6} key={key}>
                  <TextField
                    label={label}
                    type="number"
                    fullWidth
                    size="small"
                    value={form[key]}
                    onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                    inputProps={{ min: 0, inputMode: 'decimal' }}
                  />
                </Grid>
              ))}
            </Grid>
            {problem && (
              <Typography variant="body2" color="error" sx={{ mt: 1.5 }}>{problem}</Typography>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={handleSave} variant="contained" disabled={saving || loading || !!problem}>
          {saving ? 'Saving…' : 'Save targets'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default TargetEditorDialog;
