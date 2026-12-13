// File: src/pages/settings/leadsources/SourceCard.js
// One lead source: its private address (Copy / Share), switch on/off, settings
// (default project, who gets new leads), how to connect, the website form code,
// "Send a test" and "Make a new address".
import React, { useState } from 'react';
import {
  Box, Paper, Typography, Button, Stack, Chip, Switch, TextField, Collapse, Dialog, DialogTitle, DialogContent,
  DialogContentText, DialogActions, MenuItem, Autocomplete, RadioGroup, Radio, FormControlLabel, Tabs, Tab,
  Table, TableBody, TableRow, TableCell, Tooltip, IconButton,
} from '@mui/material';
import { ContentCopy, Share, ExpandMore, ExpandLess, Code, Tune, Send, Autorenew } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { leadSourcesAPI } from '../../../services/api';
import { formatDateTime } from '../../../utils/formatters';
import { errorMessage, copyText, shareText } from './helpers';

const CodeBox = ({ code }) => (
  <Box
    component="pre"
    sx={{
      p: 1.5, m: 0, maxHeight: 320, overflow: 'auto', bgcolor: 'grey.50', border: 1, borderColor: 'divider',
      borderRadius: 1, fontSize: 12, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', whiteSpace: 'pre',
    }}
  >
    {code}
  </Box>
);

export const AddressBox = ({ label, value, onCopy, onShare, mono = true }) => (
  <Box>
    <Typography variant="caption" color="text.secondary" fontWeight={600}>{label}</Typography>
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} sx={{ mt: 0.5 }}>
      <TextField
        value={value || ''}
        size="small"
        fullWidth
        InputProps={{ readOnly: true, sx: mono ? { fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 13 } : undefined }}
        inputProps={{ 'aria-label': label }}
        onFocus={(e) => e.target.select()}
      />
      <Stack direction="row" spacing={1}>
        <Button size="small" variant="outlined" startIcon={<ContentCopy />} onClick={onCopy} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>Copy</Button>
        {onShare && <Button size="small" variant="outlined" startIcon={<Share />} onClick={onShare} sx={{ textTransform: 'none' }}>Share</Button>}
      </Stack>
    </Stack>
  </Box>
);

const SettingsDialog = ({ open, source, choices, onClose, onSaved }) => {
  const { enqueueSnackbar } = useSnackbar();
  const people = choices.people || [];
  const [project, setProject] = useState(source.defaultProject || '');
  const [chosen, setChosen] = useState(() => (source.assignment?.users || []).map((id) => people.find((p) => p.id === id)).filter(Boolean));
  const [mode, setMode] = useState(source.assignment?.mode || 'one');
  const [sites, setSites] = useState((source.allowedSites || []).join(', '));
  const [thanks, setThanks] = useState(source.thankYouUrl || '');
  const [key, setKey] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!chosen.length) {
      enqueueSnackbar('Choose at least one person to give new leads to.', { variant: 'warning' });
      return;
    }
    setSaving(true);
    try {
      const body = { defaultProject: project || null, assignment: { mode: chosen.length > 1 ? mode : 'one', users: chosen.map((p) => p.id) } };
      if (source.kind === 'website') { body.allowedSites = sites; body.thankYouUrl = thanks; }
      if (source.kind === 'google_ads' && key.trim()) body.googleKey = key.trim();
      const res = await leadSourcesAPI.saveSource(source.kind, body);
      onSaved(res.data.data);
      enqueueSnackbar('Saved.', { variant: 'success' });
      onClose();
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'We could not save. Try again.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{source.title}: settings</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ mt: 1 }}>
          <TextField
            select
            label="Project, when the enquiry does not say"
            value={project}
            onChange={(e) => setProject(e.target.value)}
            helperText="If the enquiry names one of your projects, that project is used."
          >
            <MenuItem value="">Decide from the enquiry (or ask me)</MenuItem>
            {(choices.projects || []).map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
          </TextField>
          <Autocomplete
            multiple
            options={people}
            value={chosen}
            onChange={(_, v) => setChosen(v)}
            getOptionLabel={(p) => (p.role ? `${p.name} · ${p.role}` : p.name)}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            renderInput={(params) => <TextField {...params} label="Who gets new leads" helperText="They are told the moment a lead arrives." />}
          />
          {chosen.length > 1 && (
            <RadioGroup value={mode} onChange={(e) => setMode(e.target.value)}>
              <FormControlLabel value="turns" control={<Radio />} label="Share new leads among them in turn" />
              <FormControlLabel value="one" control={<Radio />} label={`Give every new lead to ${chosen[0].name}`} />
            </RadioGroup>
          )}
          {source.kind === 'website' && (
            <>
              <TextField
                label="Take enquiries only from these websites (optional)"
                placeholder="skyline-homes.in"
                value={sites}
                onChange={(e) => setSites(e.target.value)}
                helperText="Separate with commas. Leave empty to accept from anywhere."
              />
              <TextField
                label="Thank-you page on your website (optional)"
                placeholder="https://www.skyline-homes.in/thank-you"
                value={thanks}
                onChange={(e) => setThanks(e.target.value)}
                helperText="Where visitors go after sending the form. Leave empty for a simple thank-you message."
              />
            </>
          )}
          {source.kind === 'google_ads' && (
            <TextField
              label="Use your own key instead (optional)"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              helperText="Only if you already typed a key into Google Ads. Letters, numbers and dashes, no spaces."
            />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </DialogActions>
    </Dialog>
  );
};

const SnippetDialog = ({ open, onClose }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [tab, setTab] = useState(0);
  const [snippet, setSnippet] = useState(null);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (!open) return;
    setError('');
    leadSourcesAPI.getSnippet()
      .then((res) => setSnippet(res.data.data))
      .catch((err) => setError(errorMessage(err, 'We could not make the form code. Try again.')));
  }, [open]);

  const code = snippet ? (tab === 0 ? snippet.html : snippet.script) : '';
  const copy = async () => {
    enqueueSnackbar((await copyText(code)) ? 'Code copied. Paste it into your website.' : 'Select the code and copy it.', { variant: 'success' });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Form code for your website</DialogTitle>
      <DialogContent>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 1.5 }}>
          <Tab label="Ready-made form" sx={{ textTransform: 'none' }} />
          <Tab label="For your own form" sx={{ textTransform: 'none' }} />
        </Tabs>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          {tab === 0
            ? 'Paste this where the enquiry form should be. It already lists your projects and remembers which ad the visitor came from.'
            : 'If your website already has a form, add this and call pvSendLead(...) when the form is sent. Your web designer will know where.'}
        </Typography>
        {error ? <Typography color="error">{error}</Typography> : snippet ? <CodeBox code={code} /> : <Typography>Loading…</Typography>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
        <Button variant="contained" startIcon={<ContentCopy />} onClick={copy} disabled={!snippet}>Copy code</Button>
      </DialogActions>
    </Dialog>
  );
};

const SourceCard = ({ source, choices, canManage, onChange, onTested }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [showSteps, setShowSteps] = useState(!source.setUp);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [snippetOpen, setSnippetOpen] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [busy, setBusy] = useState('');

  const run = async (what, fn, ok) => {
    setBusy(what);
    try {
      const res = await fn();
      if (res?.data?.data && what !== 'test') onChange(res.data.data);
      if (ok) enqueueSnackbar(res?.data?.message || ok, { variant: 'success' });
      return res;
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'That did not work. Try again.'), { variant: 'error' });
      return null;
    } finally {
      setBusy('');
    }
  };

  const setUp = () => run('setup', () => leadSourcesAPI.saveSource(source.kind, {}), 'Set up. Your private address is ready.');
  const toggle = (on) => run('toggle', () => leadSourcesAPI.saveSource(source.kind, { enabled: on }), on ? 'Switched on.' : 'Switched off. Nothing new is added until you switch it on again.');
  const test = async () => {
    const res = await run('test', () => leadSourcesAPI.sendTest(source.kind), 'A test was sent through. See it in the list below.');
    if (res) onTested();
  };
  const makeNew = async () => {
    setConfirmNew(false);
    await run('new', () => leadSourcesAPI.newAddress(source.kind), 'New address made. The old one no longer works.');
  };
  const copy = async (text, what = 'Address') => {
    enqueueSnackbar((await copyText(text)) ? `${what} copied.` : 'Select it and copy it.', { variant: 'success' });
  };
  const share = async () => {
    const result = await shareText(source.title, source.shareText || source.address);
    if (result === 'copied') enqueueSnackbar('The address and how to connect were copied. Paste them into an email or WhatsApp.', { variant: 'success' });
    if (result === 'failed') enqueueSnackbar('We could not share this. Use Copy instead.', { variant: 'warning' });
  };

  const chip = !source.setUp
    ? { label: 'Not set up', color: 'default' }
    : source.enabled ? { label: 'On', color: 'success' } : { label: 'Off', color: 'default' };

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }} data-testid={`source-${source.kind}`}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
        <Typography variant="h6" fontWeight={700} sx={{ flexGrow: 1, fontSize: '1.05rem' }}>{source.title}</Typography>
        <Chip size="small" label={chip.label} color={chip.color} />
        {source.setUp && canManage && (
          <Tooltip title={source.enabled ? 'Switch off' : 'Switch on'}>
            <Switch checked={source.enabled} onChange={(e) => toggle(e.target.checked)} disabled={Boolean(busy)} inputProps={{ 'aria-label': `Switch ${source.title} on or off` }} />
          </Tooltip>
        )}
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{source.blurb}</Typography>

      {!source.setUp ? (
        canManage
          ? <Button variant="contained" onClick={setUp} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>{busy === 'setup' ? 'Setting up…' : 'Set up'}</Button>
          : <Typography variant="body2" color="text.secondary">Not set up yet. Ask the person who looks after lead sources.</Typography>
      ) : (
        <Stack spacing={2}>
          <AddressBox label={source.addressLabel} value={source.address} onCopy={() => copy(source.address)} onShare={share} />
          {source.kind === 'google_ads' && source.googleKey && (
            <AddressBox label="Key to paste into Google Ads" value={source.googleKey} onCopy={() => copy(source.googleKey, 'Key')} />
          )}
          <Typography variant="caption" color="text.secondary">
            {source.receivedCount
              ? `${source.receivedCount} received so far · last one ${formatDateTime(source.lastReceivedAt)}`
              : 'Nothing has arrived yet.'}
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button size="small" startIcon={showSteps ? <ExpandLess /> : <ExpandMore />} onClick={() => setShowSteps((s) => !s)} sx={{ textTransform: 'none' }}>
              How to connect
            </Button>
            {source.kind === 'website' && (
              <Button size="small" startIcon={<Code />} onClick={() => setSnippetOpen(true)} sx={{ textTransform: 'none' }}>Get the form code</Button>
            )}
            {canManage && (
              <>
                <Button size="small" startIcon={<Tune />} onClick={() => setSettingsOpen(true)} sx={{ textTransform: 'none' }}>Settings</Button>
                <Button size="small" startIcon={<Send />} onClick={test} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
                  {busy === 'test' ? 'Sending…' : 'Send a test'}
                </Button>
                <Button size="small" color="warning" startIcon={<Autorenew />} onClick={() => setConfirmNew(true)} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
                  Make a new address
                </Button>
              </>
            )}
          </Stack>
        </Stack>
      )}

      <Collapse in={showSteps} unmountOnExit>
        <Box component="ol" sx={{ pl: 2.5, mt: 2, mb: 0, '& li': { mb: 1 } }}>
          {(source.steps || []).map((s) => <li key={s}><Typography variant="body2">{s}</Typography></li>)}
        </Box>
        {source.fieldGuide?.length > 0 && (
          <Box sx={{ mt: 1 }}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>Field names to send</Typography>
            <Table size="small">
              <TableBody>
                {source.fieldGuide.map((f) => (
                  <TableRow key={f.field}>
                    <TableCell sx={{ fontFamily: 'ui-monospace, Menlo, monospace', whiteSpace: 'nowrap', width: '35%' }}>
                      {f.field}
                      <IconButton size="small" aria-label={`Copy ${f.field}`} onClick={() => copy(f.field, 'Field name')}><ContentCopy sx={{ fontSize: 14 }} /></IconButton>
                    </TableCell>
                    <TableCell>{f.meaning}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Collapse>

      {settingsOpen && (
        <SettingsDialog open source={source} choices={choices} onClose={() => setSettingsOpen(false)} onSaved={onChange} />
      )}
      <SnippetDialog open={snippetOpen} onClose={() => setSnippetOpen(false)} />
      <Dialog open={confirmNew} onClose={() => setConfirmNew(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Make a new address?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            The old address stops working at once. Anything still sending to it ({source.kind === 'portal_email' ? 'your email forwarding' : 'your website, Google Ads or lead tool'}) must be changed to the new address.
            Do this if the address got into the wrong hands.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmNew(false)}>Cancel</Button>
          <Button color="warning" variant="contained" onClick={makeNew}>Make a new address</Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
};

export default SourceCard;
