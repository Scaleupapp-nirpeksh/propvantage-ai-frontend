// File: src/components/esign/WithdrawDialog.js
// "Withdraw this document?" with an optional reason. Used on the list and the detail.
import React, { useEffect, useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';

const WithdrawDialog = ({ open, title, busy, onCancel, onConfirm }) => {
  const [reason, setReason] = useState('');
  useEffect(() => { if (open) setReason(''); }, [open]);
  return (
    <Dialog open={open} onClose={busy ? undefined : onCancel} fullWidth maxWidth="xs">
      <DialogTitle>Withdraw this document?</DialogTitle>
      <DialogContent>
        {title && <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>{title}</Typography>}
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          The signing links stop working at once, and nobody can sign it after this. The reason is kept in its history.
        </Typography>
        <TextField
          autoFocus
          fullWidth
          multiline
          minRows={2}
          label="Reason (optional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          inputProps={{ maxLength: 500 }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={busy}>Keep it</Button>
        <Button variant="contained" color="error" onClick={() => onConfirm(reason.trim())} disabled={busy}>
          {busy ? 'Withdrawing…' : 'Withdraw'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default WithdrawDialog;
