import React, { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, Grid, CircularProgress,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { peopleAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';

const FIELDS = [
  { key: 'salesCount',  label: 'Bookings each month' },
  { key: 'salesValue',  label: 'Booking value (₹)' },
  { key: 'leadsWorked', label: 'Leads worked on' },
  { key: 'conversions', label: 'Leads booked' },
  { key: 'taskSlaRate', label: 'Tasks done on time (%)' },
];

const TargetEditorDialog = ({ open, onClose, userId, onSaved }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [values, setValues] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !userId) return;
    setLoading(true);
    peopleAPI.getTargets(userId)
      .then(r => setValues(r.data?.data?.targets || {}))
      .catch(() => setValues({}))
      .finally(() => setLoading(false));
  }, [open, userId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await peopleAPI.setTargets(userId, values);
      enqueueSnackbar('Targets saved.', { variant: 'success' });
      onSaved?.();
      onClose();
    } catch (e) {
      enqueueSnackbar(serverReason(e, 'We could not save the targets. Check your internet and try again.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Set targets</DialogTitle>
      <DialogContent>
        {loading ? (
          <CircularProgress size={24} sx={{ display: 'block', mx: 'auto', my: 2 }} />
        ) : (
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            {FIELDS.map(({ key, label }) => (
              <Grid item xs={12} sm={6} key={key}>
                <TextField
                  label={label}
                  type="number"
                  fullWidth
                  size="small"
                  value={values[key] ?? ''}
                  onChange={e => setValues(prev => ({ ...prev, [key]: e.target.value === '' ? undefined : Number(e.target.value) }))}
                />
              </Grid>
            ))}
          </Grid>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={handleSave} variant="contained" disabled={saving || loading}>
          {saving ? 'Saving…' : 'Save targets'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default TargetEditorDialog;
