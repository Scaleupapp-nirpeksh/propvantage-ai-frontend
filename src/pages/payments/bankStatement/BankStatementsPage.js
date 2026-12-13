// src/pages/payments/bankStatement/BankStatementsPage.js
// /payments/bank-statements — "Match a bank statement".
// Upload the statement from net banking; we find which buyer each deposit is from.
// Nothing is recorded here: every payment waits for a person to confirm it on the
// statement's own screen (BankStatementReviewPage).
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, FormControlLabel, Grid, MenuItem, Paper, Stack,
  Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, Typography,
} from '@mui/material';
import { AccountBalance, InsertDriveFile, UploadFile } from '@mui/icons-material';
import { useSnackbar } from 'notistack';

import { useAuth } from '../../../context/AuthContext';
import { bankStatementAPI } from '../../../services/api';
import { PageHeader } from '../../../components/common';
import {
  DEFAULT_PDF_NOTE, TOTALS, accessFor, buildMapping, countAndMoney, fileProblem, initialColumns,
  mappingProblem, periodText, plural, reasonFrom, whenText,
} from './bankStatementHelpers';

const PAGE_SIZE = 20;

const SETUP_DEFAULTS = {
  banks: [],
  savedLayouts: [],
  maxFileMB: 10,
  fileTypes: ['csv', 'xls', 'xlsx'],
  pdfNote: DEFAULT_PDF_NOTE,
};

/** What to say on the statement's screen right after it is read. */
const readNotice = (statement) => {
  const s = statement?.summary || {};
  const credits = Number(s.credits?.count) || 0;
  const matched = Number(s.matched?.count) || 0;
  if (credits === 0) return 'Your statement is read. We found no deposits in it.';
  return `Your statement is read. We found ${plural(credits, 'deposit', 'deposits')} and matched ${matched} of them to buyers. Nothing is recorded until you confirm it.`;
};

// ---- "Which column is which?" ----------------------------------------------------

const ColumnChooser = ({ ask, columns, setColumns, remember, setRemember, rememberFor, sending, onSend, onCancel }) => {
  const headers = ask.headers || [];
  const problem = mappingProblem(columns);
  // Which fields point at each column, to label the preview.
  const usedBy = {};
  (ask.fields || []).forEach((f) => {
    const v = columns[f.key];
    if (v !== '' && v !== undefined) (usedBy[v] = usedBy[v] || []).push(f.label);
  });

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: 2, mb: 3 }}>
      <Typography variant="h6" fontWeight={700} gutterBottom>Which column is which?</Typography>
      <Alert severity="info" sx={{ mb: 2 }}>
        {ask.message || 'We could not tell which column is which in this file. Choose them below.'}
      </Alert>
      {ask.fileName && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          File: <strong>{ask.fileName}</strong>
        </Typography>
      )}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        {(ask.fields || []).map((f) => (
          <Grid item xs={12} sm={6} md={3} key={f.key}>
            <TextField
              select
              fullWidth
              size="small"
              label={f.label}
              required={Boolean(f.required)}
              value={columns[f.key] ?? ''}
              onChange={(e) => setColumns((c) => ({ ...c, [f.key]: e.target.value }))}
              SelectProps={{ native: true }}
              InputLabelProps={{ shrink: true }}
              disabled={sending}
            >
              <option value="">Not in this file</option>
              {headers.map((h, i) => (
                <option key={i} value={String(i)}>{h || `Column ${i + 1}`}</option>
              ))}
            </TextField>
          </Grid>
        ))}
      </Grid>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        The first rows of your file, so you can check:
      </Typography>
      <TableContainer component={Paper} variant="outlined" sx={{ mb: 2, maxHeight: 360 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              {headers.map((h, i) => (
                <TableCell key={i} sx={{ verticalAlign: 'top', minWidth: 110 }}>
                  <Typography variant="body2" fontWeight={700}>{h || `Column ${i + 1}`}</Typography>
                  {(usedBy[String(i)] || []).map((label) => (
                    <Chip key={label} label={label} size="small" color="primary" variant="outlined" sx={{ mt: 0.5, mr: 0.5 }} />
                  ))}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {(ask.sampleRows || []).map((row, r) => (
              <TableRow key={r}>
                {headers.map((_, i) => (
                  <TableCell key={i} sx={{ wordBreak: 'break-word' }}>{row?.[i] ?? ''}</TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <FormControlLabel
        control={<Checkbox checked={remember} onChange={(e) => setRemember(e.target.checked)} disabled={sending} />}
        label={`Remember these columns for ${rememberFor}`}
      />

      {problem && <Alert severity="warning" sx={{ mt: 1 }}>{problem}</Alert>}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 2 }}>
        <Button variant="contained" onClick={onSend} disabled={sending || Boolean(problem)}>
          {sending ? 'Reading your statement…' : 'Read the file with these columns'}
        </Button>
        <Button onClick={onCancel} disabled={sending}>Choose another file</Button>
      </Stack>
    </Paper>
  );
};

// ---- The page -------------------------------------------------------------------------

const BankStatementsPage = () => {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { canUse } = accessFor(useAuth());

  const [setup, setSetup] = useState(SETUP_DEFAULTS);
  const [bank, setBank] = useState('');
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [ask, setAsk] = useState(null);
  const [columns, setColumns] = useState({});
  const [remember, setRemember] = useState(true);

  const [history, setHistory] = useState({ statements: [], total: 0, undoNote: '' });
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [page, setPage] = useState(0);
  const [forgetting, setForgetting] = useState('');

  const loadSetup = useCallback(async () => {
    try {
      const res = await bankStatementAPI.banks();
      const d = res.data?.data || {};
      setSetup({
        banks: d.banks || [],
        savedLayouts: d.savedLayouts || [],
        maxFileMB: d.maxFileMB || SETUP_DEFAULTS.maxFileMB,
        fileTypes: d.fileTypes && d.fileTypes.length ? d.fileTypes : SETUP_DEFAULTS.fileTypes,
        pdfNote: d.pdfNote || DEFAULT_PDF_NOTE,
      });
    } catch {
      /* the bank list is a nicety: the server works the bank out by itself */
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await bankStatementAPI.list({ page: page + 1, limit: PAGE_SIZE });
      const d = res.data?.data || {};
      setHistory({ statements: d.statements || [], total: Number(d.total) || 0, undoNote: d.undoNote || '' });
      setHistoryError('');
    } catch (err) {
      setHistoryError(reasonFrom(err, 'We could not load your earlier statements. Check your internet and try again.'));
    } finally {
      setHistoryLoading(false);
    }
  }, [page]);

  useEffect(() => { if (canUse) loadSetup(); }, [canUse, loadSetup]);
  useEffect(() => { if (canUse) loadHistory(); }, [canUse, loadHistory]);

  if (!canUse) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">You are not allowed to match bank statements. Ask your admin.</Alert>
      </Box>
    );
  }

  const bankName = (code) => setup.banks.find((b) => b.code === code)?.name || '';
  const rememberCode = bank || ask?.bankCode || '';
  const rememberFor = rememberCode && rememberCode !== 'other' && bankName(rememberCode) ? bankName(rememberCode) : 'this bank';

  const chooseFile = (e) => {
    const picked = e.target.files && e.target.files[0];
    // Let the same file be chosen again after a change.
    try { e.target.value = ''; } catch { /* some browsers refuse; harmless */ }
    if (!picked) return;
    setAsk(null);
    setUploadError('');
    const problem = fileProblem(picked, setup);
    if (problem) {
      setFile(null);
      setFileError(problem);
      return;
    }
    setFile(picked);
    setFileError('');
  };

  const send = async (mapping) => {
    if (!file) return;
    setSending(true);
    setUploadError('');
    try {
      const res = await bankStatementAPI.upload(file, {
        bank: bank || (mapping ? ask?.bankCode : '') || undefined,
        mapping: mapping || undefined,
        remember: mapping ? remember : undefined,
      });
      const d = res.data?.data || {};
      if (d.needsMapping) {
        setAsk(d);
        setColumns(initialColumns(d));
        setRemember(true);
        return;
      }
      const statement = d.statement;
      if (!statement?._id) {
        setUploadError('We could not read this file. Try again.');
        return;
      }
      const notice = d.alreadyUploaded
        ? `You uploaded this same file on ${whenText(statement.uploadedAt)}. Here it is.`
        : readNotice(statement);
      navigate(`/payments/bank-statements/${statement._id}`, { state: { notice } });
    } catch (err) {
      setUploadError(reasonFrom(err, 'We could not read this file. Check it is the statement from your net banking and try again.'));
    } finally {
      setSending(false);
    }
  };

  const startOver = () => {
    setAsk(null);
    setFile(null);
    setUploadError('');
  };

  const forget = async (layout) => {
    setForgetting(layout._id);
    try {
      await bankStatementAPI.forgetLayout(layout._id);
      setSetup((s) => ({ ...s, savedLayouts: s.savedLayouts.filter((l) => l._id !== layout._id) }));
      enqueueSnackbar('Forgotten. Next time we will ask which column is which.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(reasonFrom(err, 'We could not forget these columns. Try again.'), { variant: 'error' });
    } finally {
      setForgetting('');
    }
  };

  return (
    <Box sx={{ width: '100%', p: { xs: 2, md: 3 } }}>
      <PageHeader
        title="Match a bank statement"
        subtitle="Upload your bank statement; we find which buyer each deposit is from."
        icon={AccountBalance}
      />

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2, maxWidth: 760 }}>
        Download the statement from your net banking as Excel (XLS or XLSX) or CSV and choose it below.
        We look at every deposit and suggest the buyer, unit and instalment it belongs to. Nothing is recorded
        until you check it and press Confirm.
      </Typography>

      {/* ---- Upload ---- */}
      {ask ? (
        <ColumnChooser
          ask={ask}
          columns={columns}
          setColumns={setColumns}
          remember={remember}
          setRemember={setRemember}
          rememberFor={rememberFor}
          sending={sending}
          onSend={() => send(buildMapping(ask, columns))}
          onCancel={startOver}
        />
      ) : (
        <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: 2, mb: 3 }}>
          <Typography variant="h6" fontWeight={700} gutterBottom>Upload a statement</Typography>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={4}>
              <TextField
                select
                fullWidth
                size="small"
                label="Bank"
                value={bank}
                onChange={(e) => setBank(e.target.value)}
                disabled={sending}
                helperText="Optional. We can usually tell from the file."
              >
                <MenuItem value="">Let us work it out</MenuItem>
                {setup.banks.map((b) => (
                  <MenuItem key={b.code} value={b.code}>{b.name}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} md={8}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ xs: 'stretch', sm: 'center' }}>
                <Button variant="outlined" component="label" startIcon={<InsertDriveFile />} disabled={sending}>
                  {file ? 'Choose a different file' : 'Choose the statement file'}
                  <input
                    type="file"
                    hidden
                    accept=".csv,.xls,.xlsx"
                    aria-label="Statement file"
                    onChange={chooseFile}
                  />
                </Button>
                {file && (
                  <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>
                    {file.name}
                  </Typography>
                )}
              </Stack>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                {setup.fileTypes.map((t) => String(t).toUpperCase()).join(', ')} · up to {setup.maxFileMB} MB
              </Typography>
            </Grid>
          </Grid>

          {fileError && <Alert severity="warning" sx={{ mt: 2 }}>{fileError}</Alert>}
          {uploadError && <Alert severity="error" sx={{ mt: 2 }}>{uploadError}</Alert>}

          <Button
            variant="contained"
            startIcon={sending ? <CircularProgress size={16} color="inherit" /> : <UploadFile />}
            onClick={() => send()}
            disabled={!file || sending}
            sx={{ mt: 2 }}
          >
            {sending ? 'Reading your statement…' : 'Upload and match'}
          </Button>
        </Paper>
      )}

      {/* ---- Earlier statements ---- */}
      <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>Statements you uploaded</Typography>
      {history.undoNote && <Alert severity="info" sx={{ mb: 2 }}>{history.undoNote}</Alert>}
      {historyError && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={<Button color="inherit" size="small" onClick={loadHistory}>Try again</Button>}
        >
          {historyError}
        </Alert>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2, mb: 3 }}>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>File</TableCell>
                <TableCell>Bank</TableCell>
                <TableCell>Account ending</TableCell>
                <TableCell>Period</TableCell>
                <TableCell>Uploaded</TableCell>
                {TOTALS.map((t) => (
                  <TableCell key={t.key} align="right" sx={{ whiteSpace: 'nowrap' }}>{t.label}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {historyLoading && history.statements.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} sx={{ py: 4, textAlign: 'center' }}>
                    <CircularProgress size={24} />
                  </TableCell>
                </TableRow>
              )}
              {!historyLoading && history.statements.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                    No statements yet. Upload one above.
                  </TableCell>
                </TableRow>
              )}
              {history.statements.map((s) => (
                <TableRow
                  key={s._id}
                  hover
                  onClick={() => navigate(`/payments/bank-statements/${s._id}`)}
                  sx={{ cursor: 'pointer' }}
                >
                  <TableCell sx={{ maxWidth: 220 }}>
                    <Typography variant="body2" fontWeight={600} sx={{ wordBreak: 'break-all' }}>{s.fileName}</Typography>
                    {s.projectName && (
                      <Typography variant="caption" color="text.secondary">{s.projectName}</Typography>
                    )}
                  </TableCell>
                  <TableCell>{s.bankName || '—'}</TableCell>
                  <TableCell>{s.accountLast4 || '—'}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{periodText(s)}</TableCell>
                  <TableCell>
                    <Typography variant="body2">{s.uploadedBy?.name || '—'}</Typography>
                    <Typography variant="caption" color="text.secondary">{whenText(s.uploadedAt)}</Typography>
                  </TableCell>
                  {TOTALS.map((t) => (
                    <TableCell key={t.key} align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {countAndMoney(s.summary?.[t.key])}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        {history.total > PAGE_SIZE && (
          <TablePagination
            component="div"
            count={history.total}
            page={page}
            onPageChange={(e, p) => setPage(p)}
            rowsPerPage={PAGE_SIZE}
            rowsPerPageOptions={[PAGE_SIZE]}
          />
        )}
      </Paper>

      {/* ---- Saved column layouts ---- */}
      {setup.savedLayouts.length > 0 && (
        <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: 2 }}>
          <Typography variant="subtitle1" fontWeight={700}>Saved column layouts</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            Columns you chose for a bank's statement. We use them next time. Forget one to choose again.
          </Typography>
          <Stack spacing={1}>
            {setup.savedLayouts.map((l) => (
              <Stack
                key={l._id}
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                justifyContent="space-between"
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" fontWeight={600}>{l.bankName || bankName(l.bankCode) || 'A bank'}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
                    {l.label}{l.updatedAt ? ` · saved ${whenText(l.updatedAt)}` : ''}
                  </Typography>
                </Box>
                <Button size="small" color="inherit" onClick={() => forget(l)} disabled={forgetting === l._id}>
                  {forgetting === l._id ? 'Forgetting…' : 'Forget'}
                </Button>
              </Stack>
            ))}
          </Stack>
        </Paper>
      )}
    </Box>
  );
};

export default BankStatementsPage;
