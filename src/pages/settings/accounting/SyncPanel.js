// File: src/pages/settings/accounting/SyncPanel.js
// Steps 3 and 4: choose what to sync, switch it on, and watch the sync log.
import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Box, Grid, Paper, Typography, Button, Stack, Alert, Switch, Chip, TextField, Divider,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer, TablePagination,
  Tabs, Tab, Tooltip, LinearProgress, Accordion, AccordionSummary, AccordionDetails,
} from '@mui/material';
import {
  Sync, CheckCircle, ErrorOutline, WarningAmber, HourglassEmpty, Replay, ExpandMore, PlayArrow, Pause,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { accountingAPI } from '../../../services/api';
import { formatCurrency, formatDate, formatDateTime } from '../../../utils/formatters';
import { errorMessage, FLOW_LABELS, toDateInput } from './helpers';

const FLOWS = ['customers', 'invoices', 'payments'];
const LOG_TABS = [
  { value: '', label: 'Everything' },
  { value: 'failed', label: 'Needs attention' },
  { value: 'warning', label: 'Sent, please check' },
  { value: 'synced', label: 'Sent' },
];
const DEMO_TYPES = { customer: 'Customers', invoice: 'Invoices', customerpayment: 'Customer payments' };

const Stat = ({ icon: Icon, color, value, label }) => (
  <Stack direction="row" spacing={0.75} alignItems="center">
    <Icon sx={{ fontSize: 18 }} color={color} />
    <Typography variant="body2"><strong>{value}</strong> {label}</Typography>
  </Stack>
);

const SyncPanel = ({ connection, onChange }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [flows, setFlows] = useState(null);
  const [settings, setSettings] = useState({
    flows: connection.flows,
    autoSync: connection.autoSync,
    syncFrom: toDateInput(connection.syncFrom),
  });
  const [busy, setBusy] = useState('');
  const [tab, setTab] = useState('');
  const [page, setPage] = useState(0);
  const [log, setLog] = useState({ rows: [], total: 0 });
  const [retrying, setRetrying] = useState('');
  const [demoRecords, setDemoRecords] = useState([]);
  const wasSyncing = useRef(connection.syncing);

  const active = connection.status === 'active';
  const isDemo = connection.mode === 'demo';
  const noneChosen = !FLOWS.some((f) => settings.flows[f]?.enabled);
  const dirty =
    FLOWS.some((f) => Boolean(settings.flows[f]?.enabled) !== Boolean(connection.flows[f]?.enabled)) ||
    settings.autoSync !== connection.autoSync ||
    settings.syncFrom !== toDateInput(connection.syncFrom);

  const loadLog = useCallback(async () => {
    try {
      const res = await accountingAPI.getRecords({ status: tab || undefined, page: page + 1, limit: 10 });
      setLog({ rows: res.data.data || [], total: res.data.pagination?.total || 0 });
    } catch {
      /* the summary call reports connection trouble; keep the last log on screen */
    }
  }, [tab, page]);

  const loadDemo = useCallback(async () => {
    if (!isDemo) return;
    try {
      const res = await accountingAPI.getDemoRecords();
      setDemoRecords(res.data.data || []);
    } catch { /* optional panel */ }
  }, [isDemo]);

  const loadSummary = useCallback(async () => {
    try {
      const res = await accountingAPI.getSummary();
      if (!res.data.data) return;
      setFlows(res.data.data.flows);
      onChange(res.data.data.connection);
    } catch { /* shown on next successful poll */ }
  }, [onChange]);

  useEffect(() => { loadSummary(); }, [loadSummary]);
  useEffect(() => { loadLog(); }, [loadLog]);
  useEffect(() => { loadDemo(); }, [loadDemo]);

  // While a sync runs, refresh every 3 seconds; when it ends, refresh the log once.
  useEffect(() => {
    if (connection.syncing) {
      wasSyncing.current = true;
      const timer = setInterval(() => { loadSummary(); loadLog(); }, 3000);
      return () => clearInterval(timer);
    }
    if (wasSyncing.current) {
      wasSyncing.current = false;
      loadLog();
      loadDemo();
      if (connection.lastSync?.message) {
        enqueueSnackbar(`Sync finished: ${connection.lastSync.message}`, {
          variant: connection.lastSync.failed ? 'warning' : 'success',
        });
      }
    }
    return undefined;
  }, [connection.syncing, connection.lastSync, loadSummary, loadLog, loadDemo, enqueueSnackbar]);

  const act = async (name, action, fallback) => {
    setBusy(name);
    try {
      await action();
    } catch (err) {
      enqueueSnackbar(errorMessage(err, fallback), { variant: 'error' });
    } finally {
      setBusy('');
    }
  };

  const payload = () => ({
    flows: settings.flows,
    autoSync: settings.autoSync,
    ...(settings.syncFrom ? { syncFrom: new Date(`${settings.syncFrom}T00:00:00`).toISOString() } : {}),
  });

  const saveSettings = () => act('save', async () => {
    const res = await accountingAPI.saveSettings(payload());
    onChange(res.data.data);
    enqueueSnackbar('Saved.', { variant: 'success' });
    loadSummary();
  }, 'Could not save.');

  const setActive = (value) => act('toggle', async () => {
    const res = await accountingAPI.saveSettings({ ...payload(), active: value });
    onChange(res.data.data);
    enqueueSnackbar(value ? 'Syncing is on.' : 'Syncing is paused.', { variant: 'success' });
    loadSummary();
  }, 'Could not change syncing.');

  const syncNow = () => act('sync', async () => {
    await accountingAPI.syncNow();
    wasSyncing.current = true;
    await loadSummary();
  }, 'Could not start the sync.');

  const retry = async (row) => {
    setRetrying(row.id);
    try {
      const res = await accountingAPI.retryRecord(row.id);
      const ok = res.data.data.status === 'synced';
      enqueueSnackbar(ok ? `${row.label} was sent.` : res.data.message, { variant: ok ? 'success' : 'error' });
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'Retry failed.'), { variant: 'error' });
    } finally {
      setRetrying('');
      loadLog();
      loadSummary();
      loadDemo();
    }
  };

  const waitingTotal = flows ? FLOWS.reduce((sum, f) => sum + (flows[f].enabled ? flows[f].waiting : 0), 0) : 0;

  return (
    <Stack spacing={2}>
      {/* What to sync */}
      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
        <Typography variant="h6" fontWeight={700}>What to send to {connection.providerName}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          PropVantage only adds new records. It never changes or deletes anything already in your books.
        </Typography>

        {FLOWS.map((flow) => (
          <Stack key={flow} direction="row" alignItems="center" spacing={1} sx={{ py: 0.75 }}>
            <Switch
              checked={Boolean(settings.flows[flow]?.enabled)}
              onChange={(e) => setSettings((prev) => ({ ...prev, flows: { ...prev.flows, [flow]: { enabled: e.target.checked } } }))}
              inputProps={{ 'aria-label': FLOW_LABELS[flow].title }}
            />
            <Box sx={{ flexGrow: 1 }}>
              <Typography fontWeight={600}>{FLOW_LABELS[flow].title}</Typography>
              <Typography variant="body2" color="text.secondary">{FLOW_LABELS[flow].description}</Typography>
            </Box>
            {flows && (
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={{ xs: 0, md: 2 }}>
                <Stat icon={CheckCircle} color="success" value={flows[flow].synced} label="sent" />
                <Stat icon={ErrorOutline} color={flows[flow].failed ? 'error' : 'disabled'} value={flows[flow].failed} label={flows[flow].failed === 1 ? 'needs attention' : 'need attention'} />
                <Stat icon={HourglassEmpty} color="action" value={flows[flow].waiting} label="waiting" />
              </Stack>
            )}
          </Stack>
        ))}

        <Divider sx={{ my: 2 }} />
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={5}>
            <TextField
              fullWidth
              size="small"
              type="date"
              label="Only send records dated on or after"
              value={settings.syncFrom}
              onChange={(e) => setSettings((prev) => ({ ...prev, syncFrom: e.target.value }))}
              InputLabelProps={{ shrink: true }}
              inputProps={{ max: toDateInput(new Date()) }}
              helperText="Older records are never sent. Move this back only if you want history in your books."
            />
          </Grid>
          <Grid item xs={12} md={7}>
            <Stack direction="row" alignItems="center" spacing={1}>
              <Switch
                checked={settings.autoSync}
                onChange={(e) => setSettings((prev) => ({ ...prev, autoSync: e.target.checked }))}
                inputProps={{ 'aria-label': 'Send automatically every 30 minutes' }}
              />
              <Box>
                <Typography fontWeight={600}>Send automatically every 30 minutes</Typography>
                <Typography variant="body2" color="text.secondary">Off: nothing is sent until someone presses "Sync now".</Typography>
              </Box>
            </Stack>
          </Grid>
        </Grid>

        <Stack direction="row" spacing={1} sx={{ mt: 2 }} flexWrap="wrap" useFlexGap>
          {active ? (
            <>
              <Button variant="contained" onClick={saveSettings} disabled={!dirty || noneChosen || Boolean(busy)} sx={{ textTransform: 'none' }}>
                {busy === 'save' ? 'Saving…' : 'Save changes'}
              </Button>
              <Button color="inherit" startIcon={<Pause />} onClick={() => setActive(false)} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
                Pause syncing
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="contained"
                startIcon={<PlayArrow />}
                onClick={() => setActive(true)}
                disabled={noneChosen || Boolean(busy) || connection.status === 'error'}
                sx={{ textTransform: 'none' }}
              >
                {busy === 'toggle' ? 'Switching on…' : 'Switch syncing on'}
              </Button>
              {dirty && (
                <Button color="inherit" onClick={saveSettings} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
                  Save without switching on
                </Button>
              )}
            </>
          )}
        </Stack>
        {noneChosen && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Choose at least one thing to send.</Typography>}
      </Paper>

      {/* Sync now + log */}
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        {connection.syncing && <LinearProgress />}
        <Box sx={{ p: 3, pb: 1 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
            <Box sx={{ flexGrow: 1 }}>
              <Typography variant="h6" fontWeight={700}>Sync log</Typography>
              <Typography variant="body2" color="text.secondary">
                {connection.syncing
                  ? 'Sending now…'
                  : connection.lastSync?.finishedAt
                    ? `Last sync ${formatDateTime(connection.lastSync.finishedAt)}: ${connection.lastSync.message}`
                    : 'Nothing has been sent yet.'}
              </Typography>
            </Box>
            <Tooltip title={active ? '' : 'Switch syncing on first'}>
              <span>
                <Button
                  variant="contained"
                  startIcon={<Sync />}
                  onClick={syncNow}
                  disabled={!active || connection.syncing || Boolean(busy) || dirty}
                  sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}
                >
                  {connection.syncing ? 'Syncing…' : waitingTotal ? `Sync now (${waitingTotal} waiting)` : 'Sync now'}
                </Button>
              </span>
            </Tooltip>
          </Stack>
          {dirty && active && <Typography variant="caption" color="text.secondary">Save your changes above before syncing.</Typography>}
        </Box>

        <Tabs value={tab} onChange={(e, v) => { setTab(v); setPage(0); }} sx={{ px: 2 }} variant="scrollable" scrollButtons="auto">
          {LOG_TABS.map((t) => <Tab key={t.value || 'all'} value={t.value} label={t.label} sx={{ textTransform: 'none' }} />)}
        </Tabs>
        <Divider />
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Record</TableCell>
                <TableCell align="right">Amount</TableCell>
                <TableCell>Result</TableCell>
                <TableCell>Last tried</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {log.rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                    {tab === 'failed' ? 'Nothing needs attention.' : 'Nothing to show yet.'}
                  </TableCell>
                </TableRow>
              )}
              {log.rows.map((row) => (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ maxWidth: 240 }}>
                    <Typography variant="body2" fontWeight={600} noWrap>{row.label}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {FLOW_LABELS[row.flow]?.title}{row.recordDate ? ` · ${formatDate(row.recordDate)}` : ''}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">{row.amount != null ? formatCurrency(row.amount) : '—'}</TableCell>
                  <TableCell sx={{ maxWidth: 460 }}>
                    {row.status === 'failed' ? (
                      <Stack direction="row" spacing={0.75} alignItems="flex-start">
                        <ErrorOutline color="error" sx={{ fontSize: 18, mt: 0.2 }} />
                        <Tooltip title={row.errorDetail ? `For support: ${row.errorDetail}` : ''}>
                          <Typography variant="body2">{row.error}</Typography>
                        </Tooltip>
                      </Stack>
                    ) : row.warning ? (
                      <Stack direction="row" spacing={0.75} alignItems="flex-start">
                        <WarningAmber color="warning" sx={{ fontSize: 18, mt: 0.2 }} />
                        <Typography variant="body2">{row.warning}</Typography>
                      </Stack>
                    ) : (
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <CheckCircle color="success" sx={{ fontSize: 18 }} />
                        <Typography variant="body2">Sent{row.remoteId ? ` (${connection.providerName} id ${row.remoteId})` : ''}</Typography>
                      </Stack>
                    )}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <Typography variant="body2">{row.lastAttemptAt ? formatDateTime(row.lastAttemptAt) : '—'}</Typography>
                    {row.status === 'failed' && (
                      <Typography variant="caption" color="text.secondary">
                        {row.retryable ? 'Will be tried again automatically' : 'Fix it, then press Retry'}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right">
                    {row.status === 'failed' && (
                      <Button
                        size="small"
                        startIcon={<Replay />}
                        onClick={() => retry(row)}
                        disabled={Boolean(retrying) || connection.syncing}
                        sx={{ textTransform: 'none' }}
                      >
                        {retrying === row.id ? 'Retrying…' : 'Retry'}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={log.total}
          page={page}
          onPageChange={(e, p) => setPage(p)}
          rowsPerPage={10}
          rowsPerPageOptions={[10]}
        />
      </Paper>

      <Alert severity="info">
        Receipts arrive in {connection.providerName} as payments on the buyer's account, not yet applied to a particular invoice.
        Your accountant applies them there. Changes made in PropVantage after a record has been sent are not sent again.
      </Alert>

      {/* Practice inbox */}
      {isDemo && (
        <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
          <Typography variant="h6" fontWeight={700}>What the practice {connection.providerName} has received</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            This is what a real {connection.providerName} would now hold. The practice system adds GST by its own rules
            (5% on the base price, 18% on most other charges), so you can see how a difference in totals is reported.
          </Typography>
          {demoRecords.length === 0 && <Typography variant="body2" color="text.secondary">Nothing yet. Switch syncing on and press "Sync now".</Typography>}
          {Object.entries(DEMO_TYPES).map(([type, title]) => {
            const rows = demoRecords.filter((r) => r.type === type);
            if (!rows.length) return null;
            return (
              <Accordion key={type} disableGutters variant="outlined" sx={{ '&:before': { display: 'none' }, mb: 1 }}>
                <AccordionSummary expandIcon={<ExpandMore />}>
                  <Typography fontWeight={600}>{title}</Typography>
                  <Chip size="small" label={rows.length} sx={{ ml: 1 }} />
                </AccordionSummary>
                <AccordionDetails sx={{ p: 0 }}>
                  <Table size="small">
                    <TableBody>
                      {rows.map((r) => (
                        <TableRow key={`${type}-${r.internalId}`}>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>id {r.internalId}</TableCell>
                          <TableCell>
                            {type === 'customer' && `${r.body.firstName || ''} ${r.body.lastName || ''} ${r.body.email ? `· ${r.body.email}` : ''}`}
                            {type === 'invoice' && `${r.body.memo || ''} · ${(r.body.item?.items || []).length} lines`}
                            {type === 'customerpayment' && `${r.body.memo || ''} · ${r.body.undepFunds ? 'Undeposited Funds' : `bank account ${r.body.account?.id}`}`}
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            {type === 'invoice' && `${formatCurrency(r.body.subtotal)} + GST ${formatCurrency(r.body.taxTotal)} = ${formatCurrency(r.body.total)}`}
                            {type === 'customerpayment' && formatCurrency(r.body.total)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </AccordionDetails>
              </Accordion>
            );
          })}
        </Paper>
      )}
    </Stack>
  );
};

export default SyncPanel;
