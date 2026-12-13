// File: src/pages/settings/leadsources/ActivityList.js
// Everything that arrived through the lead sources: added, already a lead,
// not added (with the reason), tests, and what needs a person — with
// "Make this a lead" for what could not be added by itself.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Box, Paper, Typography, Stack, Chip, Button, List, ListItemButton, ListItemText, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, MenuItem, Alert, Divider, Link,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { Link as RouterLink } from 'react-router-dom';
import { leadSourcesAPI } from '../../../services/api';
import { formatDateTime } from '../../../utils/formatters';
import { errorMessage, STATUS_CHIP, FILTERS, countLabel } from './helpers';

const ItemDialog = ({ itemId, choices, canMakeLead, onClose, onChanged }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [item, setItem] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dupe, setDupe] = useState(null);

  useEffect(() => {
    let live = true;
    leadSourcesAPI.getItem(itemId)
      .then((res) => {
        if (!live) return;
        const it = res.data.data;
        setItem(it);
        setForm({
          firstName: it.details?.firstName || '',
          lastName: it.details?.lastName || '',
          phone: /x{2,}|\*{2,}/i.test(it.phone || '') ? '' : it.phone || '',
          email: it.email || '',
          project: it.project?.id || '',
          assignedTo: '',
          message: it.message || '',
        });
      })
      .catch((err) => live && setError(errorMessage(err, 'We could not open this. Try again.')));
    return () => { live = false; };
  }, [itemId]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const make = async (allowDuplicate = false) => {
    setSaving(true);
    try {
      const body = { ...form, assignedTo: form.assignedTo || undefined, ...(allowDuplicate ? { allowDuplicate: true } : {}) };
      await leadSourcesAPI.makeLead(itemId, body);
      enqueueSnackbar('Made into a lead.', { variant: 'success' });
      onChanged();
      onClose();
    } catch (err) {
      if (err?.response?.status === 409 && err.response.data?.existingLead) {
        setDupe(err.response.data.existingLead);
      } else {
        enqueueSnackbar(errorMessage(err, 'We could not make the lead. Check the details and try again.'), { variant: 'error' });
      }
    } finally {
      setSaving(false);
    }
  };

  const dismiss = async () => {
    setSaving(true);
    try {
      await leadSourcesAPI.dismiss(itemId);
      enqueueSnackbar('Set aside.', { variant: 'success' });
      onChanged();
      onClose();
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'That did not work. Try again.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const fc = item?.forwardingConfirmation;
  return (
    <Dialog open onClose={saving ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>{item ? `${item.channel || item.kindLabel} · ${formatDateTime(item.at)}` : 'Loading…'}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error">{error}</Alert>}
        {item && (
          <Stack spacing={2}>
            <Alert severity={item.status === 'review' ? 'warning' : item.status === 'accepted' ? 'success' : 'info'}>
              <strong>{item.statusLabel}.</strong> {item.reason}
            </Alert>
            {fc && (
              <Alert severity="info">
                {fc.code && <>Code: <strong>{fc.code}</strong>. </>}
                {fc.link && <Link href={fc.link} target="_blank" rel="noopener noreferrer">Open the confirmation link</Link>}
              </Alert>
            )}
            {item.lead && (
              <Typography variant="body2">Lead: <Link component={RouterLink} to={`/leads/${item.lead.id}`}>{item.lead.name || 'Open the lead'}</Link></Typography>
            )}
            {item.duplicateOf && (
              <Typography variant="body2">Already a lead: <Link component={RouterLink} to={`/leads/${item.duplicateOf.id}`}>{item.duplicateOf.name || 'Open the lead'}</Link></Typography>
            )}
            {(item.campaign || item.details?.adName || item.details?.formName) && (
              <Typography variant="body2" color="text.secondary">
                {[item.campaign && `Campaign: ${item.campaign}`, item.details?.adName && `Ad: ${item.details.adName}`, item.details?.formName && `Form: ${item.details.formName}`].filter(Boolean).join(' · ')}
              </Typography>
            )}
            {item.emailSubject && <Typography variant="body2"><strong>Email:</strong> {item.emailSubject} {item.emailFrom && `(from ${item.emailFrom})`}</Typography>}

            {item.canMakeLead && canMakeLead && form && (
              <Box>
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>Make this a lead</Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 1.5 }}>
                  <TextField label="First name" value={form.firstName} onChange={set('firstName')} size="small" fullWidth required />
                  <TextField label="Last name" value={form.lastName} onChange={set('lastName')} size="small" fullWidth />
                </Stack>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 1.5 }}>
                  <TextField label="Mobile number" value={form.phone} onChange={set('phone')} size="small" fullWidth required />
                  <TextField label="Email" value={form.email} onChange={set('email')} size="small" fullWidth />
                </Stack>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 1.5 }}>
                  <TextField select label="Project" value={form.project} onChange={set('project')} size="small" fullWidth required>
                    {(choices.projects || []).map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
                  </TextField>
                  <TextField select label="Give to" value={form.assignedTo} onChange={set('assignedTo')} size="small" fullWidth>
                    <MenuItem value="">As set for this source</MenuItem>
                    {(choices.people || []).map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
                  </TextField>
                </Stack>
                <TextField label="Message" value={form.message} onChange={set('message')} size="small" fullWidth multiline minRows={2} />
                {dupe && (
                  <Alert severity="warning" sx={{ mt: 1.5 }} action={<Button color="inherit" size="small" onClick={() => make(true)}>Add anyway</Button>}>
                    {`${[dupe.firstName, dupe.lastName].filter(Boolean).join(' ')} already has this number. `}
                    <Link component={RouterLink} to={`/leads/${dupe._id}`}>Open that lead</Link>
                  </Alert>
                )}
              </Box>
            )}

            {(item.rawText || item.rawFields) && (
              <Box>
                <Divider sx={{ mb: 1.5 }} />
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>What arrived</Typography>
                <Box
                  component="pre"
                  sx={{ m: 0, p: 1.5, bgcolor: 'grey.50', borderRadius: 1, maxHeight: 280, overflow: 'auto', whiteSpace: 'pre-wrap', fontSize: 13, fontFamily: 'inherit' }}
                >
                  {item.rawText || Object.entries(item.rawFields || {}).map(([k, v]) => `${k}: ${v}`).join('\n')}
                </Box>
              </Box>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {item?.canDismiss && canMakeLead && <Button onClick={dismiss} disabled={saving}>Set aside</Button>}
        <Box sx={{ flexGrow: 1 }} />
        <Button onClick={onClose} disabled={saving}>Close</Button>
        {item?.canMakeLead && canMakeLead && (
          <Button variant="contained" onClick={() => make(false)} disabled={saving || !form?.firstName || !form?.phone || !form?.project}>
            {saving ? 'Making the lead…' : 'Make this a lead'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

const ActivityList = ({ choices, canMakeLead, refreshKey, onCounts }) => {
  const [filter, setFilter] = useState('');
  const [data, setData] = useState({ items: [], counts: {}, hasMore: false, page: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    setError('');
    try {
      const res = await leadSourcesAPI.getActivity({ status: filter || undefined, page, limit: 30 });
      const d = res.data.data;
      setData((prev) => ({ ...d, items: page > 1 ? [...prev.items, ...d.items] : d.items }));
      if (onCounts) onCounts(d.counts || {});
    } catch (err) {
      setError(errorMessage(err, 'We could not load what arrived. Try again.'));
    } finally {
      setLoading(false);
    }
  }, [filter, onCounts]);

  useEffect(() => { load(1); }, [load, refreshKey]);

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Typography variant="h6" fontWeight={700} sx={{ fontSize: '1.05rem', mb: 1.5 }}>What arrived</Typography>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
        {FILTERS.map((f) => (
          <Chip
            key={f.id || 'all'}
            label={countLabel(f.label, f.id ? data.counts?.[f.id] : 0)}
            color={filter === f.id ? 'primary' : 'default'}
            variant={filter === f.id ? 'filled' : 'outlined'}
            onClick={() => setFilter(f.id)}
          />
        ))}
      </Stack>
      {error && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => load(1)}>Try again</Button>}>{error}</Alert>}
      {!error && !loading && data.items.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
          Nothing here yet. Leads appear here the moment they arrive.
        </Typography>
      )}
      <List disablePadding>
        {data.items.map((it) => (
          <ListItemButton key={it.id} divider onClick={() => setOpen(it.id)} sx={{ alignItems: 'flex-start', px: 1 }}>
            <ListItemText
              primary={(
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Typography fontWeight={600}>{it.name || it.phone || it.emailSubject || 'No name'}</Typography>
                  <Chip size="small" label={it.statusLabel} color={STATUS_CHIP[it.status]?.color || 'default'} />
                  <Typography variant="caption" color="text.secondary">{it.channel}{it.campaign ? ` · ${it.campaign}` : ''}</Typography>
                </Stack>
              )}
              secondary={(
                <>
                  <Typography component="span" variant="body2" color="text.secondary" display="block">{it.reason}</Typography>
                  <Typography component="span" variant="caption" color="text.secondary">
                    {formatDateTime(it.at)}{it.project?.name ? ` · ${it.project.name}` : it.projectText ? ` · ${it.projectText}` : ''}
                  </Typography>
                </>
              )}
            />
            {it.canMakeLead && canMakeLead && (
              <Button size="small" variant="outlined" sx={{ ml: 1, mt: 0.5, textTransform: 'none', whiteSpace: 'nowrap' }} onClick={(e) => { e.stopPropagation(); setOpen(it.id); }}>
                Make this a lead
              </Button>
            )}
          </ListItemButton>
        ))}
      </List>
      {data.hasMore && (
        <Box sx={{ textAlign: 'center', mt: 1.5 }}>
          <Button onClick={() => load((data.page || 1) + 1)} disabled={loading}>Show more</Button>
        </Box>
      )}
      {open && (
        <ItemDialog itemId={open} choices={choices} canMakeLead={canMakeLead} onClose={() => setOpen(null)} onChanged={() => load(1)} />
      )}
    </Paper>
  );
};

export default ActivityList;
