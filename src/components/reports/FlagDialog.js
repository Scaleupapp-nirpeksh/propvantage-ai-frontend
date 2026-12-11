// File: src/components/reports/FlagDialog.js
import React, { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, MenuItem, Collapse,
} from '@mui/material';
import { ExpandMore, ExpandLess } from '@mui/icons-material';
import { SEVERITY_LABELS } from './reportWords';

const SEVERITIES = ['info', 'warn', 'critical'];

const personName = (u) => [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || 'Team member';

/**
 * Mark one section of a report as wrong and, if wanted, name who should fix it.
 * Sends POST /reports/instances/:id/flags. The server needs the note; the rest is optional.
 * @param {{ open, block, users, onClose, onSave }} props
 *   users = [{ _id, firstName, lastName }]; onSave({ blockId, note, severity, assignedTo })
 */
const FlagDialog = ({ open, block, users = [], onClose, onSave }) => {
  const [note, setNote] = useState('');
  const [severity, setSeverity] = useState('warn');
  const [assignedTo, setAssignedTo] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => { if (open) { setNote(''); setSeverity('warn'); setAssignedTo(''); setMoreOpen(false); } }, [open]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Mark “{block?.title || 'this section'}” as wrong</DialogTitle>
      <DialogContent>
        <TextField fullWidth multiline minRows={2} size="small" label="What is wrong?" value={note}
          placeholder="For example: collections for Tower B look too low"
          onChange={(e) => setNote(e.target.value)} sx={{ mt: 1, mb: 2 }} />
        {users.length > 0 && (
          <TextField select fullWidth size="small" label="Who should fix it" value={assignedTo}
            helperText={assignedTo ? 'They will get a notification.' : 'Leave empty if you are not sure.'}
            onChange={(e) => setAssignedTo(e.target.value)}>
            <MenuItem value="">Nobody yet</MenuItem>
            {users.map((u) => <MenuItem key={u._id} value={u._id}>{personName(u)}</MenuItem>)}
          </TextField>
        )}
        <Button size="small" color="inherit" onClick={() => setMoreOpen((v) => !v)}
          endIcon={moreOpen ? <ExpandLess /> : <ExpandMore />} sx={{ mt: 1, color: 'text.secondary' }}>
          More options
        </Button>
        <Collapse in={moreOpen} unmountOnExit>
          <TextField select fullWidth size="small" label="How serious" value={severity}
            onChange={(e) => setSeverity(e.target.value)} sx={{ mt: 1.5 }}>
            {SEVERITIES.map((s) => <MenuItem key={s} value={s}>{SEVERITY_LABELS[s]}</MenuItem>)}
          </TextField>
        </Collapse>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" color="warning" disabled={!note.trim()}
          onClick={() => onSave({ blockId: block.id, note: note.trim(), severity, assignedTo: assignedTo || undefined })}>
          Mark as wrong
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default FlagDialog;
