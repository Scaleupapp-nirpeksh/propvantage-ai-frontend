// File: src/pages/settings/tally/TallyComparePanel.js
// "Check against Tally": pick a file exported from Tally (Day Book, the bank
// ledger, or one buyer's ledger) and see, per buyer, what differs.
import React, { useRef, useState } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, Grid, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import { CompareArrows, ExpandMore, UploadFile } from '@mui/icons-material';
import { tallyAPI } from '../../../services/api';
import { errorMessage, rupees, dayWords, COMPARE_STATUS } from './tallyHelpers';

const MAX_BYTES = 20 * 1024 * 1024;

const TallyComparePanel = ({ data }) => {
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [project, setProject] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const pick = (e) => {
    const chosen = e.target.files?.[0] || null;
    setResult(null);
    setError('');
    if (chosen && chosen.size > MAX_BYTES) {
      setError('This file is larger than 20 MB. Export a shorter period from Tally and try again.');
      setFile(null);
      return;
    }
    setFile(chosen);
  };

  const compare = async () => {
    if (!file) return;
    if ((from && !to) || (!from && to)) {
      setError('Choose both dates, or leave both empty to use the dates in the file.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      if (from && to) { form.append('from', from); form.append('to', to); }
      if (project) form.append('project', project);
      const res = await tallyAPI.compare(form);
      setResult(res.data.data);
    } catch (err) {
      setError(errorMessage(err, 'We could not compare this file. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const s = result?.summary;
  const problemBuyers = result ? result.buyers.filter((b) => b.problems > 0) : [];
  const fineBuyers = result ? result.buyers.filter((b) => b.problems === 0) : [];

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Typography variant="subtitle1" fontWeight={700}>Check Tally against PropVantage</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          In Tally, open the Day Book, your bank ledger, or one buyer&apos;s ledger. Press Alt+E (Export), choose XML (Data Interchange) or Excel, and save the file.
          Then choose it here. We compare the payments received, buyer by buyer.
        </Typography>
        <input ref={input} type="file" accept=".xml,.xlsx,.csv" hidden onChange={pick} data-testid="tally-file-input" />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
          <Button variant="outlined" startIcon={<UploadFile />} onClick={() => input.current?.click()} disabled={busy}>
            {file ? 'Choose another file' : 'Choose the file from Tally'}
          </Button>
          {file && <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>{file.name}</Typography>}
        </Stack>
        <Grid container spacing={2} sx={{ mt: 0.5 }}>
          <Grid item xs={6} sm={3}>
            <TextField fullWidth size="small" type="date" label="From (optional)" InputLabelProps={{ shrink: true }} value={from} onChange={(e) => setFrom(e.target.value)} />
          </Grid>
          <Grid item xs={6} sm={3}>
            <TextField fullWidth size="small" type="date" label="To (optional)" InputLabelProps={{ shrink: true }} value={to} onChange={(e) => setTo(e.target.value)} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField select fullWidth size="small" label="Project" value={project} onChange={(e) => setProject(e.target.value)}>
              <MenuItem value="">All projects</MenuItem>
              {(data.projects || []).map((p) => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
            </TextField>
          </Grid>
        </Grid>
        <Box sx={{ mt: 2 }}>
          <Button variant="contained" startIcon={<CompareArrows />} onClick={compare} disabled={!file || busy}>
            {busy ? 'Comparing…' : 'Compare'}
          </Button>
        </Box>
      </Paper>

      {error && <Alert severity="error">{error}</Alert>}

      {result && (
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
          <Typography variant="h6" fontWeight={700}>{result.headline}</Typography>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            {dayWords(result.period.from)} to {dayWords(result.period.to)} · {result.file.receipts} payment{result.file.receipts === 1 ? '' : 's'} in the file · {result.scopeWords}
          </Typography>
          {result.noReceipts && (
            <Alert severity="info" sx={{ my: 1 }}>
              This file has no payments received in it. Export the Day Book, your bank ledger, or a buyer&apos;s ledger.
            </Alert>
          )}
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ my: 1.5 }}>
            <Chip label={`${s.matched + s.dateDiffers} match`} color="success" variant="outlined" />
            {s.amountDiffers > 0 && <Chip label={`${s.amountDiffers} amount differs`} color="error" variant="outlined" />}
            {s.onlyInPropVantage > 0 && <Chip label={`${s.onlyInPropVantage} not in Tally`} color="warning" variant="outlined" />}
            {s.onlyInTally > 0 && <Chip label={`${s.onlyInTally} not in PropVantage`} color="warning" variant="outlined" />}
            {s.dateDiffers > 0 && <Chip label={`${s.dateDiffers} on a different date`} color="info" variant="outlined" />}
          </Stack>
          <Typography variant="body2" sx={{ mb: 2 }}>
            PropVantage {rupees(s.pvTotalPaise)} · Tally {rupees(s.tallyTotalPaise)}
          </Typography>

          {problemBuyers.map((b) => (
            <Accordion key={b.key} variant="outlined" disableGutters defaultExpanded={problemBuyers.length <= 5} sx={{ '&:before': { display: 'none' }, mb: 1 }}>
              <AccordionSummary expandIcon={<ExpandMore />}>
                <Box sx={{ flexGrow: 1 }}>
                  <Typography fontWeight={600}>{b.name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    PropVantage {rupees(b.pvTotalPaise)} · Tally {rupees(b.tallyTotalPaise)}
                    {b.differencePaise ? ` · difference ${rupees(Math.abs(b.differencePaise))}` : ''}
                  </Typography>
                </Box>
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={1}>
                  {b.items.map((item, i) => (
                    <Stack key={i} direction="row" spacing={1} alignItems="flex-start">
                      <Chip size="small" label={COMPARE_STATUS[item.status]?.label} color={COMPARE_STATUS[item.status]?.color} sx={{ flexShrink: 0 }} />
                      <Typography variant="body2">{item.words}</Typography>
                    </Stack>
                  ))}
                </Stack>
              </AccordionDetails>
            </Accordion>
          ))}

          {fineBuyers.length > 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              {fineBuyers.length} buyer{fineBuyers.length === 1 ? '' : 's'} match{fineBuyers.length === 1 ? 'es' : ''} fully: {fineBuyers.slice(0, 8).map((b) => b.name).join(', ')}{fineBuyers.length > 8 ? ' and more' : ''}.
            </Typography>
          )}
        </Paper>
      )}
    </Stack>
  );
};

export default TallyComparePanel;
