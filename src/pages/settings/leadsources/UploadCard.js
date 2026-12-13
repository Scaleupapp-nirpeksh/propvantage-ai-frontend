// File: src/pages/settings/leadsources/UploadCard.js
// Upload a lead file: the file Meta lets you download from Facebook / Instagram
// lead ads, or a portal's export of responses. Check it first, then bring the
// leads in.
import React, { useRef, useState } from 'react';
import {
  Paper, Typography, Stack, Button, TextField, MenuItem, Alert, Table, TableBody, TableRow, TableCell, TableHead, Box,
} from '@mui/material';
import { UploadFile } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { leadSourcesAPI } from '../../../services/api';
import { errorMessage, PORTALS } from './helpers';

const UploadCard = ({ choices, onDone }) => {
  const { enqueueSnackbar } = useSnackbar();
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [kind, setKind] = useState('meta');
  const [portal, setPortal] = useState(PORTALS[0]);
  const [project, setProject] = useState('');
  const [assignTo, setAssignTo] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState('');

  const send = async (dryRun) => {
    if (!file) return;
    setBusy(dryRun ? 'check' : 'bring');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('dryRun', dryRun ? 'true' : 'false');
      if (kind === 'portal') form.append('portal', portal);
      if (project) form.append('project', project);
      if (assignTo) form.append('assignTo', assignTo);
      const res = await leadSourcesAPI.upload(form);
      setResult(res.data.data);
      if (!dryRun) {
        enqueueSnackbar(res.data.data.summary, { variant: 'success' });
        onDone();
      }
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'We could not read this file. Upload the CSV or Excel file as it was downloaded.'), { variant: 'error' });
    } finally {
      setBusy('');
    }
  };

  const pick = (e) => {
    setFile(e.target.files?.[0] || null);
    setResult(null);
  };

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Typography variant="h6" fontWeight={700} sx={{ fontSize: '1.05rem' }}>Upload a lead file</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        The file of leads Meta lets you download from Facebook and Instagram lead ads (Meta Business Suite → Leads Center → Download),
        or a portal&apos;s export of enquiries. Someone who is already a lead is not added twice.
      </Typography>
      <Stack spacing={2}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <TextField select size="small" label="What file is it" value={kind} onChange={(e) => { setKind(e.target.value); setResult(null); }} sx={{ minWidth: 240 }}>
            <MenuItem value="meta">Facebook / Instagram leads</MenuItem>
            <MenuItem value="portal">A property portal&apos;s export</MenuItem>
          </TextField>
          {kind === 'portal' && (
            <TextField select size="small" label="Which portal" value={portal} onChange={(e) => setPortal(e.target.value)} sx={{ minWidth: 180 }}>
              {PORTALS.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
            </TextField>
          )}
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <TextField select size="small" label="Project, when a row does not say" value={project} onChange={(e) => setProject(e.target.value)} fullWidth>
            <MenuItem value="">As set for this source</MenuItem>
            {(choices.projects || []).map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Give the new leads to" value={assignTo} onChange={(e) => setAssignTo(e.target.value)} fullWidth>
            <MenuItem value="">As set for this source</MenuItem>
            {(choices.people || []).map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
          </TextField>
        </Stack>
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
          <input ref={input} type="file" accept=".csv,.tsv,.txt,.xlsx" hidden onChange={pick} data-testid="lead-file-input" />
          <Button variant="outlined" startIcon={<UploadFile />} onClick={() => input.current?.click()} sx={{ textTransform: 'none' }}>
            {file ? 'Choose another file' : 'Choose the file'}
          </Button>
          {file && <Typography variant="body2">{file.name}</Typography>}
          <Box sx={{ flexGrow: 1 }} />
          <Button onClick={() => send(true)} disabled={!file || Boolean(busy)} sx={{ textTransform: 'none' }}>
            {busy === 'check' ? 'Checking…' : 'Check the file'}
          </Button>
          <Button variant="contained" onClick={() => send(false)} disabled={!file || Boolean(busy) || !result?.dryRun} sx={{ textTransform: 'none' }}>
            {busy === 'bring' ? 'Bringing in…' : 'Bring the leads in'}
          </Button>
        </Stack>
        {result && (
          <Alert severity={result.dryRun ? 'info' : 'success'}>
            <strong>{result.formatLabel}, {result.total} rows.</strong> {result.summary}
            {result.dryRun && ' Nothing has been added yet.'}
          </Alert>
        )}
        {result?.problems?.length > 0 && (
          <Table size="small">
            <TableHead>
              <TableRow><TableCell>Row</TableCell><TableCell>Who</TableCell><TableCell>What happened</TableCell></TableRow>
            </TableHead>
            <TableBody>
              {result.problems.map((p) => (
                <TableRow key={`${p.row}-${p.status}`}>
                  <TableCell>{p.row}</TableCell>
                  <TableCell>{p.name || p.phone || '—'}</TableCell>
                  <TableCell><strong>{p.statusLabel}.</strong> {p.reason}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Stack>
    </Paper>
  );
};

export default UploadCard;
