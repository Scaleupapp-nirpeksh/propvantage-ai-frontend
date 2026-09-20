// File: src/pages/settings/ImportDataPage.js
// Description: Admin → Import data. Upload Excel workbooks (a developer's sales MIS,
//   stacking sheets, or the PropVantage intake template), check them first, then import.
//   Imports only ever ADD records: anything already in the platform is skipped, never
//   edited. Every run — check or import — is kept in the history below.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box, Paper, Typography, TextField, Button, Stack, Switch, FormControlLabel, Divider, LinearProgress,
  CircularProgress, Alert, Chip, Grid, Table, TableHead, TableRow, TableCell, TableBody, IconButton,
  Tooltip, Collapse, Dialog, DialogTitle, DialogContent, DialogActions, InputAdornment, Link,
} from '@mui/material';
import {
  CloudUpload, FactCheck, PlaylistAddCheck, Delete, History, ExpandMore, ExpandLess, InsertDriveFile,
  CheckCircle, ErrorOutline, WarningAmber, InfoOutlined, Visibility, VisibilityOff, Refresh, Lock, Insights,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { importAPI } from '../../services/api';
import { PageHeader } from '../../components/common';

const FORMAT_LABEL = { developer_mis: 'Sales & CRM register', stacking_sheet: 'Stacking sheet', propvantage_template: 'PropVantage template', unrecognised: 'Not recognised' };
const STATUS = {
  validated: { label: 'Checked', color: 'info' }, importing: { label: 'Importing…', color: 'warning' }, completed: { label: 'Imported', color: 'success' },
  completed_with_issues: { label: 'Imported with issues', color: 'warning' }, failed: { label: 'Failed', color: 'error' },
};
const SEVERITY = { error: { icon: ErrorOutline, color: 'error.main', label: 'Must fix' }, warning: { icon: WarningAmber, color: 'warning.main', label: 'Check' }, info: { icon: InfoOutlined, color: 'info.main', label: 'For your information' } };

const fmtWhen = (iso) => { try { return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch { return ''; } };
const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((b || 0) / 1024))} KB`);
const fmtCr = (n) => `₹${(Number(n || 0) / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr`;
const passwordOk = (p) => p.length >= 8 && /[A-Z]/.test(p) && /[a-z]/.test(p) && /\d/.test(p) && /[!@#$%^&*(),.?":{}|<>]/.test(p);
const sum = (rows, k) => (rows || []).reduce((a, r) => a + (r[k] || 0), 0);

/* ── Result of one run: counts, accounts, issues, things we could not place ── */
const BatchReport = ({ batch }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState({ error: true, warning: true, info: false, skipped: false });
  if (!batch) return null;
  const dry = batch.mode === 'dry_run';
  const issues = batch.issues || [];
  const groups = ['error', 'warning', 'info'].map((s) => ({ s, rows: issues.filter((i) => i.severity === s) })).filter((g) => g.rows.length);
  const created = sum(batch.counts, 'created'); const dup = sum(batch.counts, 'duplicates'); const rej = sum(batch.counts, 'rejected');
  const sm = batch.summary;

  return (
    <Box>
      {batch.status === 'failed' && <Alert severity="error" sx={{ mb: 2 }}>{batch.error || 'The run failed.'}</Alert>}
      {batch.status !== 'failed' && (
        <Alert severity={rej || batch.issueTotals?.errors ? 'warning' : 'success'} icon={dry ? <FactCheck /> : <CheckCircle />} sx={{ mb: 2 }}>
          {dry
            ? <>Check complete — <b>nothing has been written yet</b>. Importing would add <b>{created.toLocaleString('en-IN')}</b> records{dup ? <>, skip <b>{dup.toLocaleString('en-IN')}</b> that already exist</> : null}{rej ? <>, and leave out <b>{rej}</b> that cannot be placed</> : null}.</>
            : <>Import finished — <b>{created.toLocaleString('en-IN')}</b> records added{dup ? <>, <b>{dup.toLocaleString('en-IN')}</b> already existed and were left untouched</> : null}{rej ? <>, <b>{rej}</b> could not be placed</> : null}.</>}
        </Alert>
      )}

      {batch.intelligence && (
        <Alert severity="info" icon={<Insights />} sx={{ mb: 2 }}>
          Intelligence updated — <b>{(batch.intelligence.clientsScored || 0).toLocaleString('en-IN')}</b> clients scored from their meeting history and stage (average {batch.intelligence.averageScore}).
          {batch.intelligence.undated?.clients || batch.intelligence.undated?.meetings ? ` ${(batch.intelligence.undated.clients || 0) + (batch.intelligence.undated.meetings || 0)} records with no date in the files were dated at the earliest record rather than today.` : ''}
          {' '}<Link component="button" onClick={() => navigate('/analytics/intelligence')} sx={{ verticalAlign: 'baseline' }}>Open Sales Intelligence</Link>
        </Alert>
      )}

      {sm && (
        <Grid container spacing={1.5} sx={{ mb: 2 }}>
          {[
            { l: 'Project', v: sm.project || '—', s: (sm.towers || []).map((t) => `${t.code} ${t.units}`).join(' · ') },
            { l: 'Apartments', v: sum(Object.entries(sm.unitsByStatus || {}).map(([, n]) => ({ n })), 'n').toLocaleString('en-IN'), s: Object.entries(sm.unitsByStatus || {}).map(([k, n]) => `${n} ${k}`).join(' · ') },
            { l: 'Booked value', v: fmtCr(sm.bookedValue), s: Object.entries(sm.bookingsByStatus || {}).map(([k, n]) => `${n} ${k}`).join(' · ') },
            { l: 'On hold (EOI / blocked)', v: fmtCr(sm.holdValue), s: Object.entries(sm.holdsByType || {}).map(([k, n]) => `${n} ${k}`).join(' · ') },
          ].map((t) => (
            <Grid item xs={6} md={3} key={t.l}>
              <Paper variant="outlined" sx={{ p: 1.5, height: '100%' }}>
                <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.3 }}>{t.l}</Typography>
                <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.2 }}>{t.v}</Typography>
                <Typography variant="caption" color="text.secondary">{t.s}</Typography>
              </Paper>
            </Grid>
          ))}
        </Grid>
      )}

      {(batch.counts || []).length > 0 && (
        <Paper variant="outlined" sx={{ mb: 2, overflowX: 'auto' }}>
          <Table size="small">
            <TableHead><TableRow>
              <TableCell>What</TableCell><TableCell align="right">Found in files</TableCell>
              <TableCell align="right">{dry ? 'Will be added' : 'Added'}</TableCell>
              <TableCell align="right"><Tooltip title="Already in the platform — left exactly as they are"><span>Already exist (skipped)</span></Tooltip></TableCell>
              <TableCell align="right"><Tooltip title="Could not be placed — see the notes below"><span>Left out</span></Tooltip></TableCell>
            </TableRow></TableHead>
            <TableBody>
              {batch.counts.map((c) => (
                <TableRow key={c.entity} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{c.entity}</TableCell>
                  <TableCell align="right">{(c.found || 0).toLocaleString('en-IN')}</TableCell>
                  <TableCell align="right" sx={{ color: c.created ? 'success.main' : 'text.disabled', fontWeight: 600 }}>{(c.created || 0).toLocaleString('en-IN')}</TableCell>
                  <TableCell align="right" sx={{ color: c.duplicates ? 'text.primary' : 'text.disabled' }}>{(c.duplicates || 0).toLocaleString('en-IN')}</TableCell>
                  <TableCell align="right" sx={{ color: c.rejected ? 'warning.main' : 'text.disabled', fontWeight: c.rejected ? 700 : 400 }}>{c.rejected || 0}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}

      {(batch.accounts || []).length > 0 && (
        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>{dry ? 'Login accounts that will be created' : 'Login accounts created'}</Typography>
          <Typography variant="caption" color="text.secondary">Everyone signs in with the starting password you set. Placeholder accounts exist so each role&apos;s view can be opened until the real person is added.</Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1.5 }}>
            {batch.accounts.map((a) => <Chip key={a.email} size="small" variant={a.placeholder ? 'outlined' : 'filled'} label={`${a.email} · ${a.role}`} />)}
          </Box>
        </Paper>
      )}

      {groups.map(({ s, rows }) => {
        const S = SEVERITY[s]; const Icon = S.icon;
        return (
          <Paper variant="outlined" sx={{ mb: 1.5 }} key={s}>
            <Stack direction="row" alignItems="center" spacing={1} sx={{ p: 1.5, cursor: 'pointer' }} onClick={() => setOpen((o) => ({ ...o, [s]: !o[s] }))}>
              <Icon sx={{ color: S.color }} fontSize="small" />
              <Typography variant="subtitle2" sx={{ flex: 1 }}>{S.label} · {rows.length}</Typography>
              {open[s] ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />}
            </Stack>
            <Collapse in={open[s]}>
              <Divider />
              <Box sx={{ p: 1.5, maxHeight: 320, overflowY: 'auto' }}>
                {rows.map((i, n) => (
                  <Typography key={n} variant="body2" sx={{ py: 0.4 }}>
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ mr: 1 }}>{i.sheet}{i.row ? ` · row ${i.row}` : ''}{i.field ? ` · ${i.field}` : ''}</Typography>
                    {i.message}
                  </Typography>
                ))}
              </Box>
            </Collapse>
          </Paper>
        );
      })}

      {((batch.unmappedColumns || []).length > 0 || (batch.skippedSheets || []).length > 0) && (
        <Paper variant="outlined" sx={{ mb: 1.5 }}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ p: 1.5, cursor: 'pointer' }} onClick={() => setOpen((o) => ({ ...o, skipped: !o.skipped }))}>
            <InfoOutlined sx={{ color: 'text.secondary' }} fontSize="small" />
            <Typography variant="subtitle2" sx={{ flex: 1 }}>Not imported — no place for it in the platform yet · {(batch.unmappedColumns || []).length + (batch.skippedSheets || []).length}</Typography>
            {open.skipped ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />}
          </Stack>
          <Collapse in={open.skipped}>
            <Divider />
            <Box sx={{ p: 1.5, maxHeight: 280, overflowY: 'auto' }}>
              {(batch.unmappedColumns || []).map((u, n) => <Typography key={`c${n}`} variant="body2" sx={{ py: 0.3 }}><b>Column</b> “{u.column}” <Typography component="span" variant="caption" color="text.secondary">in {u.sheet}</Typography></Typography>)}
              {(batch.skippedSheets || []).map((u, n) => <Typography key={`s${n}`} variant="body2" sx={{ py: 0.3 }}><b>Sheet</b> “{u.sheet}” <Typography component="span" variant="caption" color="text.secondary">— {u.reason}</Typography></Typography>)}
            </Box>
          </Collapse>
        </Paper>
      )}
    </Box>
  );
};

const ImportDataPage = () => {
  const { enqueueSnackbar } = useSnackbar();
  const { isOwner, checkPerm } = useAuth();
  const canImport = isOwner || (checkPerm && checkPerm('data:import'));
  const inputRef = useRef(null);
  const pollRef = useRef(null);

  const [files, setFiles] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [opts, setOpts] = useState({ projectName: '', emailDomain: '', defaultPassword: '', createTeam: true, createPlaceholders: true, applyNewBookings: false });
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(null); // 'dry_run' | 'commit'
  const [batch, setBatch] = useState(null);
  const [checkedKey, setCheckedKey] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [viewing, setViewing] = useState(null);

  const fileKey = useMemo(() => files.map((f) => `${f.name}:${f.size}:${f.lastModified}`).sort().join('|') + JSON.stringify({ ...opts, defaultPassword: !!opts.defaultPassword }), [files, opts]);
  const wantsAccounts = opts.createTeam || opts.createPlaceholders;
  const accountsReady = !wantsAccounts || (opts.emailDomain.trim() && passwordOk(opts.defaultPassword));

  const loadHistory = useCallback(async () => {
    try { const res = await importAPI.list(); setHistory(res.data?.data || []); } catch { /* history is non-critical */ } finally { setHistoryLoading(false); }
  }, []);
  useEffect(() => { if (canImport) loadHistory(); else setHistoryLoading(false); return () => clearInterval(pollRef.current); }, [canImport, loadHistory]);

  const addFiles = (list) => {
    const incoming = Array.from(list || []);
    const bad = incoming.filter((f) => !/\.xlsx$/i.test(f.name));
    if (bad.length) enqueueSnackbar(`Only Excel workbooks (.xlsx) can be imported — skipped ${bad.map((b) => b.name).join(', ')}`, { variant: 'warning' });
    setFiles((cur) => { const seen = new Set(cur.map((f) => `${f.name}:${f.size}`)); return [...cur, ...incoming.filter((f) => /\.xlsx$/i.test(f.name) && !seen.has(`${f.name}:${f.size}`))].slice(0, 12); });
    setBatch(null);
  };

  const formData = (mode) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    fd.append('mode', mode);
    Object.entries(opts).forEach(([k, v]) => fd.append(k, typeof v === 'boolean' ? String(v) : v));
    return fd;
  };

  const poll = (id) => {
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const res = await importAPI.get(id); const b = res.data?.data; setBatch(b);
        if (b && b.status !== 'importing') {
          clearInterval(pollRef.current); setBusy(null); loadHistory();
          enqueueSnackbar(b.status === 'failed' ? 'Import failed — see the report' : 'Import finished', { variant: b.status === 'failed' ? 'error' : 'success' });
        }
      } catch { /* keep polling */ }
    }, 2000);
  };

  const run = async (mode) => {
    setConfirm(false); setBusy(mode); if (mode === 'dry_run') setBatch(null);
    try {
      const res = await importAPI.create(formData(mode));
      const b = res.data?.data; setBatch(b);
      if (mode === 'dry_run') { setCheckedKey(b?.status === 'validated' ? fileKey : ''); setBusy(null); loadHistory(); } else if (b?.status === 'importing') poll(b._id); else { setBusy(null); loadHistory(); }
    } catch (err) {
      setBusy(null);
      enqueueSnackbar(err.response?.data?.message || err.message || 'Could not process the files', { variant: 'error' });
    }
  };

  const openHistory = async (id) => {
    try { const res = await importAPI.get(id); setViewing(res.data?.data); } catch (err) { enqueueSnackbar(err.response?.data?.message || 'Could not open that run', { variant: 'error' }); }
  };

  if (!canImport) {
    return (
      <Box>
        <PageHeader title="Import data" subtitle="Bring your existing sales, inventory and client records into PropVantage." icon={CloudUpload} />
        <Alert severity="info" icon={<Lock />}>Importing data is limited to the organisation owner and roles with the “Import data” permission.</Alert>
      </Box>
    );
  }

  const checked = checkedKey === fileKey && batch?.mode === 'dry_run' && batch?.status === 'validated';
  const willAdd = sum(batch?.counts, 'created');
  const prog = batch?.progress;

  return (
    <Box>
      <PageHeader
        title="Import data"
        subtitle="Bring your existing sales register, stacking sheets and client records into PropVantage. Check the files first, then import."
        icon={CloudUpload}
      />

      <Alert severity="info" sx={{ mb: 2 }}>
        Imports only <b>add</b> records. Anything already in the platform — including anything you have edited here — is skipped and left exactly as it is, so the same files can be imported again safely. Files are read in memory and are not stored. PAN numbers are encrypted; Aadhaar numbers are reduced to their last four digits.
      </Alert>

      <Grid container spacing={2}>
        <Grid item xs={12} md={7}>
          <Paper
            variant="outlined"
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
            sx={{ p: 3, textAlign: 'center', borderStyle: 'dashed', borderWidth: 2, borderColor: dragging ? 'primary.main' : 'divider', bgcolor: dragging ? 'action.hover' : 'background.paper', transition: 'all .15s' }}
          >
            <CloudUpload sx={{ fontSize: 40, color: 'text.secondary' }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mt: 1 }}>Drop Excel workbooks here</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Sales &amp; CRM register, tower stacking sheets, or the PropVantage intake template · .xlsx · up to 12 files</Typography>
            <Button variant="outlined" onClick={() => inputRef.current?.click()} disabled={!!busy}>Choose files</Button>
            <input ref={inputRef} type="file" accept=".xlsx" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          </Paper>

          {files.length > 0 && (
            <Paper variant="outlined" sx={{ mt: 1.5 }}>
              {files.map((f, i) => {
                const meta = (batch?.files || []).find((x) => x.name === f.name);
                return (
                  <Stack key={`${f.name}${f.size}`} direction="row" alignItems="center" spacing={1.5} sx={{ px: 2, py: 1, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
                    <InsertDriveFile fontSize="small" color="action" />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>{f.name}</Typography>
                      <Typography variant="caption" color="text.secondary">{fmtSize(f.size)}</Typography>
                    </Box>
                    {meta?.format && <Chip size="small" color={meta.format === 'unrecognised' ? 'error' : 'default'} variant="outlined" label={FORMAT_LABEL[meta.format] || meta.format} />}
                    <IconButton size="small" disabled={!!busy} onClick={() => { setFiles((cur) => cur.filter((_, n) => n !== i)); setBatch(null); }}><Delete fontSize="small" /></IconButton>
                  </Stack>
                );
              })}
            </Paper>
          )}
        </Grid>

        <Grid item xs={12} md={5}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Options</Typography>
            <Stack spacing={1.5}>
              <TextField size="small" label="Project name" placeholder="Taken from the files if left empty" value={opts.projectName} onChange={(e) => setOpts((o) => ({ ...o, projectName: e.target.value }))} disabled={!!busy} />
              <FormControlLabel control={<Switch checked={opts.createTeam} onChange={(e) => setOpts((o) => ({ ...o, createTeam: e.target.checked }))} disabled={!!busy} />} label={<Typography variant="body2">Create login accounts for team members named in the files</Typography>} />
              <FormControlLabel control={<Switch checked={opts.createPlaceholders} onChange={(e) => setOpts((o) => ({ ...o, createPlaceholders: e.target.checked }))} disabled={!!busy} />} label={<Typography variant="body2">Add a placeholder account for every role nobody holds yet</Typography>} />
              {wantsAccounts && (
                <>
                  <TextField size="small" label="Email domain for new accounts" placeholder="yourcompany.com" value={opts.emailDomain} onChange={(e) => setOpts((o) => ({ ...o, emailDomain: e.target.value }))} disabled={!!busy}
                    InputProps={{ startAdornment: <InputAdornment position="start">name@</InputAdornment> }} />
                  <TextField size="small" label="Starting password" type={showPw ? 'text' : 'password'} value={opts.defaultPassword} onChange={(e) => setOpts((o) => ({ ...o, defaultPassword: e.target.value }))} disabled={!!busy} autoComplete="new-password"
                    error={!!opts.defaultPassword && !passwordOk(opts.defaultPassword)} helperText="8+ characters with upper and lower case, a number and a symbol. Never stored in the import history."
                    InputProps={{ endAdornment: <InputAdornment position="end"><IconButton size="small" onClick={() => setShowPw((s) => !s)}>{showPw ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}</IconButton></InputAdornment> }} />
                </>
              )}
              <Divider />
              <FormControlLabel control={<Switch checked={opts.applyNewBookings} onChange={(e) => setOpts((o) => ({ ...o, applyNewBookings: e.target.checked }))} disabled={!!busy} />}
                label={<Box><Typography variant="body2">Apply new bookings to apartments that already exist</Typography><Typography variant="caption" color="text.secondary">Off by default. When on, a new booking in the files moves an existing available apartment to booked / sold — the only case where an import touches an existing record.</Typography></Box>} />
            </Stack>
          </Paper>
        </Grid>
      </Grid>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} sx={{ my: 2 }}>
        <Button variant="contained" startIcon={busy === 'dry_run' ? <CircularProgress size={16} color="inherit" /> : <FactCheck />} disabled={!files.length || !!busy} onClick={() => run('dry_run')}>1 · Check files</Button>
        <Button variant="contained" color="success" startIcon={busy === 'commit' ? <CircularProgress size={16} color="inherit" /> : <PlaylistAddCheck />} disabled={!checked || !!busy || !willAdd || !accountsReady} onClick={() => setConfirm(true)}>2 · Import{checked && willAdd ? ` ${willAdd.toLocaleString('en-IN')} records` : ''}</Button>
        <Typography variant="caption" color="text.secondary">
          {!files.length ? 'Add at least one workbook to begin.' : !checked ? 'Check the files first — nothing is written until you import.' : !willAdd ? 'Everything in these files is already in the platform — nothing to import.' : !accountsReady ? 'Give an email domain and a valid starting password to create accounts, or switch account creation off.' : 'Ready to import.'}
        </Typography>
      </Stack>

      {busy === 'commit' && (
        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Typography variant="body2" sx={{ mb: 1 }}>Importing… {prog?.stage ? `${prog.stage}${prog.total > 1 ? ` (${prog.done.toLocaleString('en-IN')} of ${prog.total.toLocaleString('en-IN')})` : ''}` : ''}</Typography>
          <LinearProgress variant={prog?.total > 1 ? 'determinate' : 'indeterminate'} value={prog?.total > 1 ? Math.min(100, (prog.done / prog.total) * 100) : undefined} />
          <Typography variant="caption" color="text.secondary">You can leave this page — the import carries on and will appear in the history.</Typography>
        </Paper>
      )}

      {batch && batch.status !== 'importing' && <BatchReport batch={batch} />}

      <Paper variant="outlined" sx={{ mt: 3 }}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ p: 2 }}>
          <History fontSize="small" color="action" />
          <Typography variant="subtitle1" sx={{ fontWeight: 700, flex: 1 }}>Import history</Typography>
          <Tooltip title="Refresh"><IconButton size="small" onClick={loadHistory}><Refresh fontSize="small" /></IconButton></Tooltip>
        </Stack>
        <Divider />
        {historyLoading ? <Box sx={{ p: 3, textAlign: 'center' }}><CircularProgress size={22} /></Box> : history.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>No imports yet. Every check and import you run will be listed here.</Typography>
        ) : (
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead><TableRow><TableCell>When</TableCell><TableCell>By</TableCell><TableCell>Run</TableCell><TableCell>Files</TableCell><TableCell align="right">Added</TableCell><TableCell align="right">Skipped</TableCell><TableCell align="right">Left out</TableCell><TableCell>Result</TableCell></TableRow></TableHead>
              <TableBody>
                {history.map((h) => {
                  const st = STATUS[h.status] || { label: h.status, color: 'default' }; const dry = h.mode === 'dry_run';
                  return (
                    <TableRow key={h._id} hover sx={{ cursor: 'pointer' }} onClick={() => openHistory(h._id)}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtWhen(h.createdAt)}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{h.uploadedBy ? `${h.uploadedBy.firstName} ${h.uploadedBy.lastName}` : '—'}</TableCell>
                      <TableCell><Chip size="small" variant="outlined" label={dry ? 'Check only' : 'Import'} /></TableCell>
                      <TableCell sx={{ maxWidth: 280 }}><Typography variant="body2" noWrap>{(h.files || []).map((f) => f.name).join(', ')}</Typography></TableCell>
                      <TableCell align="right">{dry ? <Typography variant="caption" color="text.secondary">—</Typography> : sum(h.counts, 'created').toLocaleString('en-IN')}</TableCell>
                      <TableCell align="right">{sum(h.counts, 'duplicates').toLocaleString('en-IN')}</TableCell>
                      <TableCell align="right">{sum(h.counts, 'rejected')}</TableCell>
                      <TableCell><Chip size="small" color={st.color} label={st.label} /></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
        )}
      </Paper>

      <Dialog open={confirm} onClose={() => setConfirm(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Import {willAdd.toLocaleString('en-IN')} records?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1 }}>This adds the new records from {files.length} file{files.length > 1 ? 's' : ''} to your organisation. Records that already exist are skipped and never changed.</Typography>
          {(batch?.accounts || []).length > 0 && <Typography variant="body2">{batch.accounts.length} login accounts will be created with the starting password you entered.</Typography>}
        </DialogContent>
        <DialogActions><Button onClick={() => setConfirm(false)}>Cancel</Button><Button variant="contained" color="success" onClick={() => run('commit')}>Import</Button></DialogActions>
      </Dialog>

      <Dialog open={!!viewing} onClose={() => setViewing(null)} maxWidth="md" fullWidth>
        <DialogTitle>{viewing?.mode === 'dry_run' ? 'Check' : 'Import'} · {viewing ? fmtWhen(viewing.createdAt) : ''}</DialogTitle>
        <DialogContent dividers>
          {viewing && (
            <>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 2 }}>
                {(viewing.files || []).map((f) => <Chip key={f.name} size="small" icon={<InsertDriveFile />} label={`${f.name} · ${FORMAT_LABEL[f.format] || f.format || ''}`} />)}
              </Box>
              <BatchReport batch={viewing} />
            </>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setViewing(null)}>Close</Button></DialogActions>
      </Dialog>
    </Box>
  );
};

export default ImportDataPage;
