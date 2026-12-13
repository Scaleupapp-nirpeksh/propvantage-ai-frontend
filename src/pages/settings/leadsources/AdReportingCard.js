// File: src/pages/settings/leadsources/AdReportingCard.js
// "Tell the ads what became a booking": Google Ads fetches a private file of
// conversions; Meta is told through its Conversions API with the company's own
// dataset id and key. Nothing is sent until switched on.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Paper, Typography, Stack, Switch, TextField, Button, Alert, Box, Checkbox, FormControlLabel, Chip, Divider,
  List, ListItem, ListItemText, Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { leadSourcesAPI } from '../../../services/api';
import { formatDateTime } from '../../../utils/formatters';
import { errorMessage, copyText, STAGE_ORDER } from './helpers';
import { AddressBox } from './SourceCard';

const Steps = ({ steps }) => (
  <Box component="ol" sx={{ pl: 2.5, mt: 0, '& li': { mb: 0.75 } }}>
    {(steps || []).map((s) => <li key={s}><Typography variant="body2">{s}</Typography></li>)}
  </Box>
);

const GooglePanel = ({ google, onSaved }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [stages, setStages] = useState(google.stages);
  const [busy, setBusy] = useState('');
  const [confirmNew, setConfirmNew] = useState(false);
  useEffect(() => setStages(google.stages), [google]);

  const setStage = (k, patch) => setStages((s) => ({ ...s, [k]: { ...s[k], ...patch } }));
  const save = async (extra = {}) => {
    setBusy('save');
    try {
      const body = {
        stages: Object.fromEntries(STAGE_ORDER.map((k) => [k, {
          on: stages[k].on, name: stages[k].name, value: stages[k].value === '' ? null : stages[k].value,
          ...(k === 'booked' ? { useBookingValue: stages[k].useBookingValue } : {}),
        }])),
        ...extra,
      };
      const res = await leadSourcesAPI.saveGoogle(body);
      onSaved(res.data.data);
      enqueueSnackbar(extra.enabled === true ? 'Switched on. Give the link below to Google Ads.' : extra.enabled === false ? 'Switched off.' : 'Saved.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'We could not save. Try again.'), { variant: 'error' });
    } finally {
      setBusy('');
    }
  };
  const newLink = async () => {
    setConfirmNew(false);
    try {
      const res = await leadSourcesAPI.newGoogleLink();
      onSaved(res.data.data);
      enqueueSnackbar(res.data.message, { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'That did not work. Try again.'), { variant: 'error' });
    }
  };

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1}>
        <Typography fontWeight={700} sx={{ flexGrow: 1 }}>{google.title}</Typography>
        <Chip size="small" label={google.enabled ? 'On' : 'Off'} color={google.enabled ? 'success' : 'default'} />
        <Switch checked={google.enabled} onChange={(e) => save({ enabled: e.target.checked })} disabled={Boolean(busy)} inputProps={{ 'aria-label': 'Tell Google Ads on or off' }} />
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{google.blurb}</Typography>
      <Steps steps={google.steps} />
      <Stack spacing={1.5} sx={{ mb: 1.5 }}>
        {STAGE_ORDER.map((k) => (
          <Stack key={k} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
            <FormControlLabel
              sx={{ minWidth: 210 }}
              control={<Checkbox checked={Boolean(stages[k]?.on)} onChange={(e) => setStage(k, { on: e.target.checked })} />}
              label={stages[k]?.status === 'Booked' ? 'Booking' : stages[k]?.status}
            />
            <TextField size="small" label="Conversion name in Google Ads" value={stages[k]?.name || ''} onChange={(e) => setStage(k, { name: e.target.value })} fullWidth disabled={!stages[k]?.on} />
            <TextField size="small" label="Value in ₹ (optional)" value={stages[k]?.value ?? ''} onChange={(e) => setStage(k, { value: e.target.value.replace(/[^\d.]/g, '') })} sx={{ width: { sm: 180 } }} disabled={!stages[k]?.on} />
          </Stack>
        ))}
        <FormControlLabel
          control={<Checkbox checked={Boolean(stages.booked?.useBookingValue)} onChange={(e) => setStage('booked', { useBookingValue: e.target.checked })} />}
          label="For a booking, send the booking's sale price as the value (when there is one)"
        />
        <Box><Button variant="outlined" onClick={() => save()} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>{busy === 'save' ? 'Saving…' : 'Save names and values'}</Button></Box>
      </Stack>
      {google.fileAddress ? (
        <Stack spacing={1}>
          <AddressBox
            label="Private link for Google Ads (Uploads → Schedules → HTTPS)"
            value={google.fileAddress}
            onCopy={async () => enqueueSnackbar((await copyText(google.fileAddress)) ? 'Link copied.' : 'Select it and copy it.', { variant: 'success' })}
          />
          <Typography variant="caption" color="text.secondary">
            {google.lastFetchedAt ? `Google Ads last collected it ${formatDateTime(google.lastFetchedAt)} (${google.lastFetchRows} rows).` : 'Google Ads has not collected it yet.'}
          </Typography>
          <Box><Button size="small" color="warning" onClick={() => setConfirmNew(true)} sx={{ textTransform: 'none' }}>Make a new link</Button></Box>
        </Stack>
      ) : (
        <Typography variant="body2" color="text.secondary">Switch this on to get the private link for Google Ads.</Typography>
      )}
      <Dialog open={confirmNew} onClose={() => setConfirmNew(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Make a new link?</DialogTitle>
        <DialogContent><DialogContentText>The old link stops working at once. Paste the new one into the schedule in Google Ads.</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmNew(false)}>Cancel</Button>
          <Button color="warning" variant="contained" onClick={newLink}>Make a new link</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

const MetaPanel = ({ meta, onSaved }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [datasetId, setDatasetId] = useState(meta.datasetId);
  const [key, setKey] = useState('');
  const [testCode, setTestCode] = useState(meta.testEventCode);
  const [stages, setStages] = useState(meta.stages);
  const [busy, setBusy] = useState('');
  const [events, setEvents] = useState(null);
  useEffect(() => { setDatasetId(meta.datasetId); setTestCode(meta.testEventCode); setStages(meta.stages); }, [meta]);

  const loadEvents = useCallback(async () => {
    try {
      const res = await leadSourcesAPI.getAdEvents();
      setEvents(res.data.data || []);
    } catch { setEvents([]); }
  }, []);
  useEffect(() => { loadEvents(); }, [loadEvents]);

  const act = async (what, fn, ok) => {
    setBusy(what);
    try {
      const res = await fn();
      if (res.data.data) onSaved(res.data.data);
      enqueueSnackbar(res.data.message || ok, { variant: 'success' });
      if (what === 'save') setKey('');
    } catch (err) {
      const data = err?.response?.data;
      if (data?.data) onSaved(data.data);
      enqueueSnackbar(errorMessage(err, 'That did not work. Try again.'), { variant: 'error' });
    } finally {
      setBusy('');
    }
  };
  const body = (extra = {}) => ({
    datasetId,
    testEventCode: testCode,
    ...(key.trim() ? { accessToken: key.trim() } : {}),
    stages: Object.fromEntries(STAGE_ORDER.map((k) => [k, { on: stages[k].on, eventName: stages[k].eventName }])),
    ...extra,
  });

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1}>
        <Typography fontWeight={700} sx={{ flexGrow: 1 }}>{meta.title}</Typography>
        <Chip size="small" label={meta.enabled ? 'On' : 'Off'} color={meta.enabled ? 'success' : 'default'} />
        <Switch
          checked={meta.enabled}
          onChange={(e) => act('toggle', () => leadSourcesAPI.saveMeta(body({ enabled: e.target.checked })), e.target.checked ? 'Switched on.' : 'Switched off.')}
          disabled={Boolean(busy)}
          inputProps={{ 'aria-label': 'Tell Meta on or off' }}
        />
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{meta.blurb}</Typography>
      <Steps steps={meta.steps} />
      <Stack spacing={1.5}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <TextField size="small" label="Dataset id" value={datasetId} onChange={(e) => setDatasetId(e.target.value.trim())} fullWidth />
          <TextField
            size="small"
            type="password"
            autoComplete="off"
            label={meta.keySaved ? `Access key (saved, ends in ${meta.keyHint})` : 'Access key from Meta'}
            placeholder={meta.keySaved ? 'Paste a new key only to change it' : ''}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            fullWidth
          />
        </Stack>
        {STAGE_ORDER.map((k) => (
          <Stack key={k} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
            <FormControlLabel
              sx={{ minWidth: 210 }}
              control={<Checkbox checked={Boolean(stages[k]?.on)} onChange={(e) => setStages((s) => ({ ...s, [k]: { ...s[k], on: e.target.checked } }))} />}
              label={stages[k]?.status === 'Booked' ? 'Booking' : stages[k]?.status}
            />
            <TextField size="small" label="Stage name in Meta" value={stages[k]?.eventName || ''} onChange={(e) => setStages((s) => ({ ...s, [k]: { ...s[k], eventName: e.target.value } }))} fullWidth disabled={!stages[k]?.on} />
          </Stack>
        ))}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
          <TextField size="small" label="Test code from Events Manager" value={testCode} onChange={(e) => setTestCode(e.target.value.trim())} sx={{ width: { sm: 260 } }} />
          <Button variant="outlined" onClick={() => act('save', () => leadSourcesAPI.saveMeta(body()), 'Saved.')} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
            {busy === 'save' ? 'Saving…' : 'Save'}
          </Button>
          <Button onClick={() => act('test', () => leadSourcesAPI.sendMetaTest(), 'Sent.')} disabled={Boolean(busy) || !meta.keySaved} sx={{ textTransform: 'none' }}>
            {busy === 'test' ? 'Sending…' : 'Send a test event'}
          </Button>
          {meta.keySaved && (
            <Button color="error" onClick={() => act('forget', () => leadSourcesAPI.forgetMetaKey(), 'Key removed.')} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
              Remove the key
            </Button>
          )}
        </Stack>
        {meta.lastTest && (
          <Alert severity={meta.lastTest.ok ? 'success' : 'warning'}>Last test {formatDateTime(meta.lastTest.at)}: {meta.lastTest.message}</Alert>
        )}
        {meta.lastError && <Alert severity="error">Last problem {formatDateTime(meta.lastErrorAt)}: {meta.lastError}</Alert>}
        <Box>
          <Typography variant="subtitle2" fontWeight={700}>What was told to Meta</Typography>
          {events && events.length === 0 && <Typography variant="body2" color="text.secondary">Nothing yet.</Typography>}
          <List dense disablePadding>
            {(events || []).map((e) => (
              <ListItem
                key={e.id}
                divider
                disableGutters
                secondaryAction={e.canRetry ? (
                  <Button size="small" onClick={async () => { await leadSourcesAPI.retryAdEvent(e.id); enqueueSnackbar('It will be sent again within 15 minutes.', { variant: 'success' }); loadEvents(); }}>Try again</Button>
                ) : null}
              >
                <ListItemText
                  primary={`${e.leadName || 'Lead'} · ${e.eventName} · ${e.statusLabel}`}
                  secondary={[e.sentAt ? `Sent ${formatDateTime(e.sentAt)}` : `Reached ${formatDateTime(e.reachedAt)}`, e.problem].filter(Boolean).join(' · ')}
                />
              </ListItem>
            ))}
          </List>
        </Box>
      </Stack>
    </Box>
  );
};

const AdReportingCard = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const res = await leadSourcesAPI.getAdReporting();
      setData(res.data.data);
    } catch (err) {
      setError(errorMessage(err, 'We could not load this. Try again.'));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Typography variant="h6" fontWeight={700} sx={{ fontSize: '1.05rem' }}>Tell your ads what became a booking</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Your ads learn which leads turned into site visits and bookings, and find more buyers like them. Nothing is sent until you switch it on.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {data && (
        <Stack spacing={3} divider={<Divider />}>
          <GooglePanel google={data.google} onSaved={setData} />
          <MetaPanel meta={data.meta} onSaved={setData} />
        </Stack>
      )}
    </Paper>
  );
};

export default AdReportingCard;
