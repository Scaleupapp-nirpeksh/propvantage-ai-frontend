// File: src/pages/settings/whatsapp/AddMessageDialog.js
// "Add your own message": a title, where it is used, the English text and,
// if wanted, a Hindi version. Server: POST /whatsapp/templates.

import React, { useEffect, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, MenuItem, Stack,
  Switch, FormControlLabel, Alert, CircularProgress, useMediaQuery, useTheme,
} from '@mui/material';
import { whatsappAPI } from '../../../services/whatsappApi';
import { plainError, dataOf } from '../../../components/whatsapp/whatsappHelpers';
import FillInText from './FillInText';

const EMPTY = { title: '', context: '', en: '', hiOn: false, hi: '' };

const AddMessageDialog = ({ open, onClose, onCreated, contexts = [], placeholders = [], sampleValues = {} }) => {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setForm({ ...EMPTY, context: contexts[0]?.key || '' });
      setError('');
    }
    // Only when the dialog opens: typing must not be reset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const save = async () => {
    if (!form.title.trim()) { setError('Give the message a short title, like "Diwali greetings".'); return; }
    if (!form.context) { setError('Choose where the message is used.'); return; }
    if (!form.en.trim()) { setError('Write the English message.'); return; }
    if (form.hiOn && !form.hi.trim()) { setError('Write the Hindi message, or switch the Hindi version off.'); return; }
    const body = { title: form.title.trim(), contexts: [form.context], en: { body: form.en } };
    if (form.hiOn) body.hi = { body: form.hi, enabled: true };
    setSaving(true);
    setError('');
    try {
      const res = await whatsappAPI.createTemplate(body);
      if (onCreated) onCreated(dataOf(res));
    } catch (err) {
      setError(plainError(err, 'We could not add this message. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(open)} onClose={() => !saving && onClose()} fullWidth maxWidth="sm" fullScreen={fullScreen}>
      <DialogTitle>Add your own message</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          <TextField
            label="Title"
            required
            fullWidth
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
            helperText="Only your team sees this, when they pick a message."
            inputProps={{ maxLength: 80 }}
          />
          <TextField
            select
            label="Where it is used"
            required
            fullWidth
            value={form.context}
            onChange={(e) => set({ context: e.target.value })}
          >
            {contexts.map((c) => <MenuItem key={c.key} value={c.key}>{c.label}</MenuItem>)}
          </TextField>
          <FillInText
            label="English message"
            value={form.en}
            onChange={(value) => set({ en: value })}
            words={placeholders}
            allWords={placeholders}
            sampleValues={sampleValues}
            minRows={4}
          />
          <FormControlLabel
            control={<Switch checked={form.hiOn} onChange={(e) => set({ hiOn: e.target.checked })} />}
            label="Add a Hindi version"
          />
          {form.hiOn && (
            <FillInText
              label="Hindi message"
              value={form.hi}
              onChange={(value) => set({ hi: value })}
              words={placeholders}
              allWords={placeholders}
              sampleValues={sampleValues}
              minRows={4}
            />
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button
          variant="contained"
          onClick={save}
          disabled={saving}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : null}
        >
          Add message
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AddMessageDialog;
