// File: src/pages/esign/SigningListPage.js
// Documents > Signing (/documents/signing; channel partner portal: /partner/signing).
// Everything sent for signing: who has signed, reminders, withdraw, download.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, Chip, InputAdornment, Pagination,
  Paper, Skeleton, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField,
  Typography, useMediaQuery, useTheme,
} from '@mui/material';
import Download from '@mui/icons-material/Download';
import Draw from '@mui/icons-material/Draw';
import NotificationsActive from '@mui/icons-material/NotificationsActive';
import Search from '@mui/icons-material/Search';
import Undo from '@mui/icons-material/Undo';
import Verified from '@mui/icons-material/Verified';
import { useSnackbar } from 'notistack';
import { useAuth } from '../../context/AuthContext';
import { esignAPI } from '../../services/esignAPI';
import { downloadFromApi, blobErrorMessage } from '../../utils/downloadFile';
import PageHeader from '../../components/common/PageHeader';
import EmptyState from '../../components/common/EmptyState';
import SendForSigningDialog from '../../components/esign/SendForSigningDialog';
import WithdrawDialog from '../../components/esign/WithdrawDialog';
import { RequestStatusChip, SigningProgress } from '../../components/esign/EsignBits';
import {
  DOCUMENT_KIND_LABELS, REQUEST_STATUS_ORDER, VERIFY_PATH, canSendForSigning, dayIST, reasonFrom, requestStatus,
  signingBasePath,
} from '../../components/esign/esignText';

const LIMIT = 20;

const canRemind = (r) => r.status === 'in_progress' && r.method === 'otp' && (r.signers || []).some((s) => ['sent', 'opened'].includes(s.status));

const SigningListPage = () => {
  const auth = useAuth();
  const navigate = useNavigate();
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('md'));
  const { enqueueSnackbar } = useSnackbar();
  const [searchParams, setSearchParams] = useSearchParams();
  const allowed = canSendForSigning(auth);
  const base = signingBasePath(auth);

  const linkedKind = searchParams.get('linkedKind') || '';
  const linkedId = searchParams.get('linkedId') || '';

  const [status, setStatus] = useState('');
  const [kind, setKind] = useState('');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState([]);
  const [pages, setPages] = useState(1);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [sendOpen, setSendOpen] = useState(false);
  const [withdrawTarget, setWithdrawTarget] = useState(null);
  const [busyId, setBusyId] = useState('');

  // Wait for the person to stop typing before searching.
  useEffect(() => {
    const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const filters = useMemo(() => ({
    ...(kind ? { kind } : {}),
    ...(q ? { q } : {}),
    ...(linkedKind && linkedId ? { linkedKind, linkedId } : {}),
  }), [kind, q, linkedKind, linkedId]);

  const load = useCallback(async () => {
    if (!allowed) { setLoading(false); return; }
    setLoading(true);
    setError('');
    try {
      const [res, all] = await Promise.all([
        esignAPI.list({ ...filters, ...(status ? { status } : {}), page, limit: LIMIT }),
        // The tab counts are for every status, so they come from a call without the status.
        status ? esignAPI.list({ ...filters, page: 1, limit: 1 }) : Promise.resolve(null),
      ]);
      const data = res.data?.data || {};
      setItems(data.items || []);
      setPages(data.pagination?.pages || 1);
      setCounts((all ? all.data?.data?.counts : data.counts) || {});
    } catch (err) {
      setError(reasonFrom(err, 'We could not load the documents sent for signing.'));
    } finally {
      setLoading(false);
    }
  }, [allowed, filters, status, page]);

  useEffect(() => { load(); }, [load]);

  const total = Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0);
  const tabs = [
    { value: '', label: `All (${total})` },
    ...REQUEST_STATUS_ORDER
      .filter((s) => s === 'in_progress' || s === 'completed' || counts[s] > 0 || status === s)
      .map((s) => ({ value: s, label: `${requestStatus(s).label} (${counts[s] || 0})` })),
  ];

  const remind = async (r) => {
    setBusyId(r.id);
    try {
      const res = await esignAPI.remind(r.id);
      enqueueSnackbar(res.data?.message || 'Reminder sent.', { variant: 'success' });
      load();
    } catch (err) {
      enqueueSnackbar(reasonFrom(err, 'We could not send the reminder. Try again.'), { variant: 'error' });
    } finally {
      setBusyId('');
    }
  };

  const withdraw = async (reason) => {
    const r = withdrawTarget;
    setBusyId(r.id);
    try {
      const res = await esignAPI.cancel(r.id, reason);
      enqueueSnackbar(res.data?.message || 'Withdrawn.', { variant: 'success' });
      setWithdrawTarget(null);
      load();
    } catch (err) {
      enqueueSnackbar(reasonFrom(err, 'We could not withdraw this. Try again.'), { variant: 'error' });
    } finally {
      setBusyId('');
    }
  };

  const downloadSigned = async (r) => {
    setBusyId(r.id);
    try {
      await downloadFromApi(esignAPI.downloadFile(r.id, 'signed'), `${r.reference || 'document'}-signed.pdf`);
    } catch (err) {
      enqueueSnackbar(await blobErrorMessage(err, 'We could not download the signed copy. Try again.'), { variant: 'error' });
    } finally {
      setBusyId('');
    }
  };

  const open = (r) => navigate(`${base}/${r.id}`);
  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };

  const actions = (r) => (
    <Stack direction="row" spacing={0.5} justifyContent={isPhone ? 'flex-start' : 'flex-end'} flexWrap="wrap" useFlexGap>
      {canRemind(r) && (
        <Button size="small" startIcon={<NotificationsActive />} disabled={busyId === r.id} onClick={stop(() => remind(r))} sx={{ textTransform: 'none' }}>
          Remind
        </Button>
      )}
      {r.status === 'in_progress' && (
        <Button size="small" color="error" startIcon={<Undo />} disabled={busyId === r.id} onClick={stop(() => setWithdrawTarget(r))} sx={{ textTransform: 'none' }}>
          Withdraw
        </Button>
      )}
      {r.hasSignedCopy && (
        <Button size="small" startIcon={<Download />} disabled={busyId === r.id} onClick={stop(() => downloadSigned(r))} sx={{ textTransform: 'none' }}>
          Download signed
        </Button>
      )}
    </Stack>
  );

  const signerNames = (r) => (r.signers || []).map((s) => s.name).join(', ');

  const header = (
    <PageHeader
      title="Signing"
      subtitle="Documents sent for signing, and who has signed"
      icon={Draw}
      actions={allowed ? (
        <>
          <Button variant="outlined" startIcon={<Verified />} href={VERIFY_PATH} target="_blank" rel="noopener" sx={{ textTransform: 'none' }}>
            Check a signed document
          </Button>
          <Button variant="contained" startIcon={<Draw />} onClick={() => setSendOpen(true)} sx={{ textTransform: 'none' }}>
            Send a document
          </Button>
        </>
      ) : null}
    />
  );

  if (!allowed) {
    return (
      <Box>
        {header}
        <Alert severity="info">You do not have access to documents sent for signing. Ask the owner if you need it.</Alert>
      </Box>
    );
  }

  return (
    <Box>
      {header}

      {linkedKind && linkedId && (
        <Chip
          sx={{ mb: 2 }}
          label={items[0]?.linkedLabel ? `For ${items[0].linkedLabel}` : 'For one record'}
          onDelete={() => setSearchParams({})}
        />
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2, mb: 2 }}>
        <Tabs
          value={status}
          onChange={(_e, v) => { setStatus(v); setPage(1); }}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{ borderBottom: 1, borderColor: 'divider', px: 1 }}
        >
          {tabs.map((t) => <Tab key={t.value || 'all'} value={t.value} label={t.label} sx={{ textTransform: 'none' }} />)}
        </Tabs>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ p: 2 }}>
          <TextField
            size="small"
            placeholder="Search by title, reference or signer"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ flexGrow: 1 }}
            inputProps={{ 'aria-label': 'Search' }}
            InputProps={{ startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }}
          />
          <TextField
            select
            size="small"
            label="Document"
            value={kind}
            onChange={(e) => { setKind(e.target.value); setPage(1); }}
            SelectProps={{ native: true }}
            InputLabelProps={{ shrink: true }}
            sx={{ minWidth: 240 }}
          >
            <option value="">All documents</option>
            {Object.entries(DOCUMENT_KIND_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </TextField>
        </Stack>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert>}

      {loading ? (
        <Stack spacing={1}>{[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={64} />)}</Stack>
      ) : items.length === 0 && !error ? (
        <Paper variant="outlined" sx={{ borderRadius: 2 }}>
          <EmptyState
            icon={Draw}
            title={q || kind || status ? 'Nothing matches' : 'Nothing sent for signing yet'}
            description={q || kind || status
              ? 'Try another search or tab.'
              : 'Send a cost sheet, booking form, allotment letter or any PDF. You will see here who has signed.'}
            action={q || kind || status ? undefined : { label: 'Send a document', onClick: () => setSendOpen(true) }}
          />
        </Paper>
      ) : isPhone ? (
        <Stack spacing={1.5}>
          {items.map((r) => (
            <Paper key={r.id} variant="outlined" onClick={() => open(r)} sx={{ p: 2, borderRadius: 2, cursor: 'pointer' }}>
              <Stack direction="row" spacing={1} alignItems="flex-start" justifyContent="space-between">
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 700 }}>{r.title}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {[r.reference, r.documentKindLabel, dayIST(r.createdAt)].filter(Boolean).join(' · ')}
                  </Typography>
                </Box>
                <RequestStatusChip status={r.status} />
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{signerNames(r)}</Typography>
              <Box sx={{ mt: 1 }}><SigningProgress progress={r.progress} /></Box>
              <Box sx={{ mt: 1 }}>{actions(r)}</Box>
            </Paper>
          ))}
        </Stack>
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Document</TableCell>
                <TableCell>Signers</TableCell>
                <TableCell>Progress</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Sent</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {items.map((r) => (
                <TableRow key={r.id} hover onClick={() => open(r)} sx={{ cursor: 'pointer' }}>
                  <TableCell sx={{ maxWidth: 320 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.title}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {[r.reference, r.documentKindLabel].filter(Boolean).join(' · ')}
                    </Typography>
                    {r.linkedLabel && <Typography variant="caption" color="text.secondary">{r.linkedLabel}</Typography>}
                  </TableCell>
                  <TableCell sx={{ maxWidth: 220 }}>
                    <Typography variant="body2">{signerNames(r)}</Typography>
                  </TableCell>
                  <TableCell><SigningProgress progress={r.progress} width={120} /></TableCell>
                  <TableCell><RequestStatusChip status={r.status} /></TableCell>
                  <TableCell>
                    <Typography variant="body2">{dayIST(r.createdAt)}</Typography>
                    {r.createdByName && <Typography variant="caption" color="text.secondary">by {r.createdByName}</Typography>}
                  </TableCell>
                  <TableCell align="right">{actions(r)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {pages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}>
          <Pagination count={pages} page={page} onChange={(_e, p) => setPage(p)} />
        </Box>
      )}

      {sendOpen && (
        <SendForSigningDialog
          open={sendOpen}
          onClose={() => setSendOpen(false)}
          linkedKind={linkedKind && linkedId ? linkedKind : 'none'}
          linkedId={linkedKind && linkedId ? linkedId : undefined}
          onSent={load}
        />
      )}

      <WithdrawDialog
        open={Boolean(withdrawTarget)}
        title={withdrawTarget?.title}
        busy={Boolean(busyId)}
        onCancel={() => setWithdrawTarget(null)}
        onConfirm={withdraw}
      />
    </Box>
  );
};

export default SigningListPage;
