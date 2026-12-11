import React, { useState } from 'react';
import { Box, TextField, Button, Typography, CircularProgress } from '@mui/material';
import { CheckCircle } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { peopleAPI } from '../../services/api';

// The server keeps at most this many letters of the manager's note.
const NOTE_MAX = 2000;

// Lets a manager tell a team member "I have read your weekly note",
// with a short reply if they want.
const ManagerAck = ({ reflectionId, existingAck, onAcked }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [note, setNote] = useState(existingAck?.note || '');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(!!existingAck?.by);

  const handleAck = async () => {
    setSaving(true);
    try {
      await peopleAPI.ackReflection(reflectionId, note);
      setDone(true);
      enqueueSnackbar('Marked as read.', { variant: 'success' });
      onAcked?.();
    } catch {
      enqueueSnackbar('We could not mark this as read. Check your internet and try again.', { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <Box sx={{ mt: 1.5, p: 1.5, bgcolor: 'action.hover', borderRadius: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <CheckCircle sx={{ color: 'success.main', fontSize: 18 }} />
          <Typography variant="body2" color="success.main">Marked as read.</Typography>
        </Box>
        {note.trim() && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>
            Manager's note: {note.trim()}
          </Typography>
        )}
      </Box>
    );
  }

  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Tell them you have read it</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        They will see that you read it, and your note if you write one.
      </Typography>
      <TextField
        multiline
        minRows={2}
        fullWidth
        size="small"
        label="Your reply (optional)"
        value={note}
        onChange={e => setNote(e.target.value)}
        inputProps={{ maxLength: NOTE_MAX }}
        sx={{ mb: 1 }}
      />
      <Button
        variant="outlined"
        size="small"
        startIcon={saving ? <CircularProgress size={14} /> : <CheckCircle />}
        disabled={saving}
        onClick={handleAck}
        sx={{ textTransform: 'none' }}
      >
        {saving ? 'Saving…' : 'Mark as read'}
      </Button>
    </Box>
  );
};

export default ManagerAck;
