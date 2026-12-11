// File: src/pages/leads/ChangeStageDialog.js
// The one "Change stage" dialog, used by the lead page, the stages board and
// Edit lead. It offers only the moves the server allows (leadStatusMachine)
// and saves through PATCH /leads/:id/status.

import React, { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Alert, Stack,
  Typography, FormControl, InputLabel, Select, MenuItem, TextField, CircularProgress,
} from '@mui/material';
import { useSnackbar } from 'notistack';

import { leadAPI } from '../../services/api';
import { allowedNextStatuses, statusLabel } from '../../utils/leadStatusMachine';
import { serverReason } from '../../utils/plainError';

const ChangeStageDialog = ({ open, lead, onClose, onRefresh }) => {
  const { enqueueSnackbar } = useSnackbar();
  const nextStatuses = allowedNextStatuses(lead?.status);
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Start clean each time the dialog opens.
  useEffect(() => {
    if (open) {
      setStatus('');
      setNote('');
      setSaving(false);
    }
  }, [open]);

  const handleSave = async () => {
    if (!status) return;
    try {
      setSaving(true);
      await leadAPI.changeStatus(lead._id, status, note.trim() || undefined);
      enqueueSnackbar(`Lead moved to "${statusLabel(status)}".`, { variant: 'success' });
      onClose();
      if (onRefresh) onRefresh(status);
    } catch (error) {
      enqueueSnackbar(
        serverReason(error, 'We could not change the stage. Try again.'),
        { variant: 'error' }
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Change stage</DialogTitle>
      <DialogContent>
        {nextStatuses.length === 0 ? (
          <Alert severity="info" sx={{ mt: 1 }}>
            This lead cannot be moved from "{statusLabel(lead?.status)}".
          </Alert>
        ) : (
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Stage now: <strong>{statusLabel(lead?.status)}</strong>
            </Typography>
            <FormControl fullWidth>
              <InputLabel id="change-stage-label">New stage</InputLabel>
              <Select
                labelId="change-stage-label"
                value={status}
                label="New stage"
                onChange={(e) => setStatus(e.target.value)}
              >
                {nextStatuses.map((s) => (
                  <MenuItem key={s} value={s}>{statusLabel(s)}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              fullWidth
              label="Note (optional)"
              placeholder="Why is the stage changing?"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              multiline
              rows={3}
            />
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{nextStatuses.length > 0 ? 'Cancel' : 'Close'}</Button>
        {nextStatuses.length > 0 && (
          <Button
            onClick={handleSave}
            variant="contained"
            disabled={!status || saving}
            startIcon={saving ? <CircularProgress size={16} /> : null}
          >
            Save stage
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default ChangeStageDialog;
