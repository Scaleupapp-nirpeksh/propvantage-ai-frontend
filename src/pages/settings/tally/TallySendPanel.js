// File: src/pages/settings/tally/TallySendPanel.js
// "Send to Tally": choose a period, see what will go, make the file, download
// it, follow the steps. Below: earlier files, and anything sent that has since
// been cancelled here and must be fixed by hand in Tally.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
  Divider, FormControlLabel, Grid, List, ListItem, ListItemText, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import { Download, Description, PlaylistAddCheck, Replay, TaskAlt } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { tallyAPI } from '../../../services/api';
import { downloadFromApi, blobErrorMessage } from '../../../utils/downloadFile';
import TallyGuide from './TallyGuide';
import { errorMessage, rupees, dayWords, defaultPeriod, countTiles, KIND_WORDS, STATE_WORDS } from './tallyHelpers';

const Tiles = ({ counts }) => {
  const tiles = countTiles(counts);
  if (!tiles.length) return null;
  return (
    <Grid container spacing={1.5}>
      {tiles.map((t) => (
        <Grid item xs={6} md={4} key={t.key}>
          <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, height: '100%' }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>{t.title}</Typography>
            <Typography variant="h6" fontWeight={700}>{t.value}</Typography>
            {t.note && <Typography variant="body2" color="text.secondary">{t.note}</Typography>}
          </Paper>
        </Grid>
      ))}
    </Grid>
  );
};

const FileButtons = ({ file, onDownload, busy }) => (
  <Stack spacing={1}>
    {file.files?.masters && (
      <Button variant="contained" startIcon={<Download />} onClick={() => onDownload(file, 'masters')} disabled={busy}
        sx={{ justifyContent: 'flex-start', textTransform: 'none' }}>
        Step 1 · Buyers file (bring in as Masters)
      </Button>
    )}
    {file.files?.vouchers && (
      <Button variant="contained" startIcon={<Download />} onClick={() => onDownload(file, 'vouchers')} disabled={busy}
        sx={{ justifyContent: 'flex-start', textTransform: 'none' }}>
        {file.files?.masters ? 'Step 2 · ' : ''}Entries file (bring in as Transactions)
      </Button>
    )}
    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
      <Button size="small" variant="outlined" startIcon={<Description />} onClick={() => onDownload(file, 'excel')} disabled={busy} sx={{ textTransform: 'none' }}>
        Excel to check first
      </Button>
      <Button size="small" variant="outlined" startIcon={<Description />} onClick={() => onDownload(file, 'csv')} disabled={busy} sx={{ textTransform: 'none' }}>
        CSV
      </Button>
    </Stack>
  </Stack>
);

const ReasonList = ({ title, rows, severity = 'warning', render }) => {
  if (!rows?.length) return null;
  return (
    <Alert severity={severity} icon={false} sx={{ '& .MuiAlert-message': { width: '100%' } }}>
      <Typography fontWeight={700} gutterBottom>{title}</Typography>
      <List dense disablePadding>
        {rows.map((row, i) => <ListItem key={row.id || `${row.kind}-${row.key}-${i}`} disableGutters>{render(row)}</ListItem>)}
      </List>
    </Alert>
  );
};

const TallySendPanel = ({ data, onOpenNames }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [period, setPeriod] = useState(defaultPeriod());
  const [project, setProject] = useState('');
  const [everything, setEverything] = useState(false);
  const [preview, setPreview] = useState(null);
  const [made, setMade] = useState(null);
  const [files, setFiles] = useState([]);
  const [attention, setAttention] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [confirmAgain, setConfirmAgain] = useState(null);

  const body = { from: period.from, to: period.to, project: project || null, everything };

  const loadHistory = useCallback(async () => {
    try {
      const [list, fix] = await Promise.all([tallyAPI.listFiles(), tallyAPI.getAttention()]);
      setFiles(list.data.data || []);
      setAttention(fix.data.data || []);
    } catch (_) { /* the main action still works; the lists simply stay empty */ }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  // A different period or project needs a fresh look.
  useEffect(() => { setPreview(null); }, [period.from, period.to, project, everything]);

  const look = async () => {
    setBusy('preview');
    setError('');
    setMade(null);
    try {
      const res = await tallyAPI.preview(body);
      setPreview(res.data.data);
    } catch (err) {
      setError(errorMessage(err, 'We could not look at these dates. Try again.'));
    } finally {
      setBusy('');
    }
  };

  const makeFile = async () => {
    setBusy('make');
    setError('');
    try {
      const res = await tallyAPI.makeFile(body);
      setMade(res.data.data);
      setPreview(null);
      setEverything(false);
      enqueueSnackbar(res.data.message || 'Your Tally file is ready.', { variant: 'success' });
      loadHistory();
    } catch (err) {
      setError(errorMessage(err, 'We could not make the file. Try again.'));
    } finally {
      setBusy('');
    }
  };

  const download = async (file, part) => {
    setBusy(`dl-${file.id}-${part}`);
    try {
      await downloadFromApi(tallyAPI.downloadFile(file.id, part), `tally-${file.from}-to-${file.to}-${part}`, null);
    } catch (err) {
      enqueueSnackbar(await blobErrorMessage(err, 'We could not download this file. Try again.'), { variant: 'error' });
    } finally {
      setBusy('');
    }
  };

  const sendAgain = async () => {
    const file = confirmAgain;
    setConfirmAgain(null);
    setBusy(`again-${file.id}`);
    try {
      const res = await tallyAPI.sendAgain(file.id);
      enqueueSnackbar(res.data.message || 'These entries will come again in your next file.', { variant: 'success' });
      if (made?.id === file.id) setMade(null);
      loadHistory();
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'That did not work. Try again.'), { variant: 'error' });
    } finally {
      setBusy('');
    }
  };

  const markFixed = async (item) => {
    setBusy(`fix-${item.id}`);
    try {
      await tallyAPI.markFixed(item.id);
      setAttention((list) => list.filter((a) => a.id !== item.id));
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'That did not work. Try again.'), { variant: 'error' });
    } finally {
      setBusy('');
    }
  };

  const problems = data.problems || [];
  const nothingToSend = preview && preview.counts.masters === 0 && preview.counts.vouchers === 0;

  return (
    <Stack spacing={2}>
      {problems.length > 0 && (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={onOpenNames}>Fill in names</Button>}>
          Before your first file: {problems.join(' ')}
        </Alert>
      )}

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Typography variant="subtitle1" fontWeight={700} gutterBottom>Which dates?</Typography>
        <Grid container spacing={2}>
          <Grid item xs={6} sm={3}>
            <TextField fullWidth size="small" type="date" label="From" InputLabelProps={{ shrink: true }}
              value={period.from} onChange={(e) => setPeriod((p) => ({ ...p, from: e.target.value }))} />
          </Grid>
          <Grid item xs={6} sm={3}>
            <TextField fullWidth size="small" type="date" label="To" InputLabelProps={{ shrink: true }}
              value={period.to} onChange={(e) => setPeriod((p) => ({ ...p, to: e.target.value }))} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField select fullWidth size="small" label="Project" value={project} onChange={(e) => setProject(e.target.value)}>
              <MenuItem value="">All projects</MenuItem>
              {(data.projects || []).map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
            </TextField>
          </Grid>
        </Grid>
        <FormControlLabel
          sx={{ mt: 1 }}
          control={<Checkbox checked={everything} onChange={(e) => setEverything(e.target.checked)} />}
          label="Send everything for these dates again, even what was sent before"
        />
        {everything && (
          <Alert severity="warning" sx={{ mt: 1 }}>
            Only do this when these entries are not in Tally, for example in a new Tally company. Otherwise Tally may show them twice.
          </Alert>
        )}
        <Box sx={{ mt: 2 }}>
          <Button variant="outlined" startIcon={<PlaylistAddCheck />} onClick={look} disabled={Boolean(busy) || problems.length > 0}>
            {busy === 'preview' ? 'Looking…' : 'See what will be sent'}
          </Button>
        </Box>
      </Paper>

      {error && <Alert severity="error">{error}</Alert>}

      {preview && (
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
          <Typography variant="subtitle1" fontWeight={700} gutterBottom>
            {nothingToSend ? 'Nothing new to send' : 'This will go to Tally'}
          </Typography>
          {preview.limitedToYourProjects && (
            <Typography variant="body2" color="text.secondary" gutterBottom>Only the projects you can open are included.</Typography>
          )}
          <Tiles counts={preview.counts} />
          {preview.counts.alreadySent > 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
              {preview.counts.alreadySent} item{preview.counts.alreadySent === 1 ? ' was' : 's were'} sent to Tally before and {preview.counts.alreadySent === 1 ? 'has' : 'have'} not changed, so {preview.counts.alreadySent === 1 ? 'it is' : 'they are'} left out.
            </Typography>
          )}
          {preview.items?.length > 0 && (
            <List dense sx={{ maxHeight: 280, overflow: 'auto', mt: 1, border: 1, borderColor: 'divider', borderRadius: 1 }}>
              {preview.items.map((item) => (
                <ListItem key={`${item.kind}-${item.key}`} secondaryAction={<Chip size="small" label={STATE_WORDS[item.state] || item.state} color={item.state === 'changed' ? 'warning' : 'default'} variant="outlined" />}>
                  <ListItemText
                    primary={item.label}
                    secondary={[KIND_WORDS[item.kind], dayWords(item.date), item.amountPaise ? rupees(item.amountPaise) : ''].filter(Boolean).join(' · ')}
                  />
                </ListItem>
              ))}
              {preview.moreItems > 0 && <ListItem><ListItemText secondary={`and ${preview.moreItems} more`} /></ListItem>}
            </List>
          )}
          <Stack spacing={1.5} sx={{ mt: 2 }}>
            <ReasonList
              title="Left out, with the reason"
              rows={preview.heldBack}
              render={(h) => <ListItemText primary={h.label} secondary={[dayWords(h.date), h.amountPaise ? rupees(h.amountPaise) : '', h.reason].filter(Boolean).join(' · ')} />}
            />
          </Stack>
          {!nothingToSend && (
            <Box sx={{ mt: 2 }}>
              <Button variant="contained" size="large" onClick={makeFile} disabled={Boolean(busy)}>
                {busy === 'make' ? 'Making the file…' : 'Make the Tally file'}
              </Button>
            </Box>
          )}
        </Paper>
      )}

      {made && (
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, borderColor: 'success.main' }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
            <TaskAlt color="success" />
            <Typography variant="subtitle1" fontWeight={700}>Your Tally file is ready</Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            These entries are now marked "sent to Tally" today. If you do not import them, press "Send these again" below so they come in the next file.
          </Typography>
          <FileButtons file={made} onDownload={download} busy={Boolean(busy)} />
        </Paper>
      )}

      <TallyGuide guide={data.guide} />

      <ReasonList
        title="Sent to Tally, then changed here: fix these by hand in Tally"
        rows={attention}
        severity="error"
        render={(a) => (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} sx={{ width: '100%' }}>
            <ListItemText primary={a.todo} secondary={`${a.reason} Sent on ${dayWords(String(a.sentAt || '').slice(0, 10))}.`} />
            <Button size="small" variant="outlined" color="inherit" onClick={() => markFixed(a)} disabled={busy === `fix-${a.id}`} sx={{ flexShrink: 0 }}>
              Fixed in Tally
            </Button>
          </Stack>
        )}
      />

      {files.length > 0 && (
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
          <Typography variant="subtitle1" fontWeight={700} gutterBottom>Files made before</Typography>
          <Stack divider={<Divider flexItem />} spacing={1.5}>
            {files.map((f) => (
              <Stack key={f.id} direction={{ xs: 'column', md: 'row' }} spacing={1.5} justifyContent="space-between">
                <Box>
                  <Typography fontWeight={600}>
                    {dayWords(f.from)} to {dayWords(f.to)}{f.projectName ? ` · ${f.projectName}` : ''}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Made {dayWords(String(f.createdAt || '').slice(0, 10))}{f.createdByName ? ` by ${f.createdByName}` : ''} · {f.counts?.masters || 0} ledgers, {f.counts?.vouchers || 0} entries
                    {f.everything ? ' · everything again' : ''}
                  </Typography>
                  <Chip size="small" sx={{ mt: 0.5 }} label={f.status === 'taken_back' ? 'Put back: will come again' : `Sent to Tally on ${dayWords(String(f.createdAt || '').slice(0, 10))}`}
                    color={f.status === 'taken_back' ? 'default' : 'success'} variant="outlined" />
                </Box>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  {f.files?.masters && <Button size="small" onClick={() => download(f, 'masters')} disabled={Boolean(busy)}>Buyers file</Button>}
                  {f.files?.vouchers && <Button size="small" onClick={() => download(f, 'vouchers')} disabled={Boolean(busy)}>Entries file</Button>}
                  <Button size="small" onClick={() => download(f, 'excel')} disabled={Boolean(busy)}>Excel</Button>
                  {f.status !== 'taken_back' && (
                    <Button size="small" color="warning" startIcon={<Replay />} onClick={() => setConfirmAgain(f)} disabled={Boolean(busy)}>
                      Send these again
                    </Button>
                  )}
                </Stack>
              </Stack>
            ))}
          </Stack>
        </Paper>
      )}

      <Dialog open={Boolean(confirmAgain)} onClose={() => setConfirmAgain(null)}>
        <DialogTitle>Send these entries again?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Use this when the file was never brought into Tally, or the import failed and you restored your backup. Its entries will come again in your next file.
            If they are already in Tally, do not do this.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmAgain(null)}>Cancel</Button>
          <Button variant="contained" color="warning" onClick={sendAgain}>Send again next time</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};

export default TallySendPanel;
