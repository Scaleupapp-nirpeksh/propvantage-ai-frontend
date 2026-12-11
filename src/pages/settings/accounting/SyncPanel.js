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
  CallMade, CallReceived, Balance,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { accountingAPI } from '../../../services/api';
import { formatCurrency, formatDate, formatDateTime } from '../../../utils/formatters';
import { errorMessage, FLOW_LABELS, toDateInput } from './helpers';
import InboundPanel from './InboundPanel';
import BalancesPanel from './BalancesPanel';
import { serverReason } from '../../../utils/plainError';

const FLOWS = ['customers', 'invoices', 'payments'];
const LOG_TABS = [
  { value: '', label: 'Everything' },
  { value: 'failed', label: 'Needs attention' },
  { value: 'warning', label: 'Sent, please check' },
  { value: 'synced', label: 'Sent' },
];
const SIMULATIONS = [
  { action: 'payment_known', label: 'Record a payment from a known buyer' },
  { action: 'payment_duplicate', label: 'Type in a payment PropVantage already has' },
  { action: 'payment_unknown', label: 'Record a payment from an unknown customer' },
  { action: 'edit', label: 'Change the latest payment' },
  { action: 'void', label: 'Cancel the latest payment' },
  { action: 'delete', label: 'Delete the latest payment' },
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
  const [overview, setOverview] = useState(null);
  const [view, setView] = useState('sent');
  const [refreshKey, setRefreshKey] = useState(0);
  const [settings, setSettings] = useState({
    flows: connection.flows,
    autoSync: connection.autoSync,
    syncFrom: toDateInput(connection.syncFrom),
    inboundPayments: Boolean(connection.inbound?.payments?.enabled),
    autoPost: Boolean(connection.inbound?.autoPost),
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
  const canReceive = Boolean(connection.inbound?.supported);
  const noneChosen = !FLOWS.some((f) => settings.flows[f]?.enabled) && !settings.inboundPayments;
  const dirty =
    FLOWS.some((f) => Boolean(settings.flows[f]?.enabled) !== Boolean(connection.flows[f]?.enabled)) ||
    settings.inboundPayments !== Boolean(connection.inbound?.payments?.enabled) ||
    settings.autoPost !== Boolean(connection.inbound?.autoPost) ||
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
      setOverview(res.data.data);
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
      const timer = setInterval(() => { loadSummary(); loadLog(); setRefreshKey((k) => k + 1); }, 3000);
      return () => clearInterval(timer);
    }
    if (wasSyncing.current) {
      wasSyncing.current = false;
      loadLog();
      loadDemo();
      setRefreshKey((k) => k + 1);
      if (connection.lastSync?.message) {
        enqueueSnackbar(`Update finished: ${connection.lastSync.message}`, {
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
    inbound: { payments: { enabled: settings.inboundPayments }, autoPost: settings.autoPost },
    ...(settings.syncFrom ? { syncFrom: new Date(`${settings.syncFrom}T00:00:00`).toISOString() } : {}),
  });

  const saveSettings = () => act('save', async () => {
    const res = await accountingAPI.saveSettings(payload());
    onChange(res.data.data);
    enqueueSnackbar('Saved.', { variant: 'success' });
    loadSummary();
  }, 'We could not save. Try again.');

  const setActive = (value) => act('toggle', async () => {
    const res = await accountingAPI.saveSettings({ ...payload(), active: value });
    onChange(res.data.data);
    enqueueSnackbar(value ? 'Updates are on.' : 'Updates are paused.', { variant: 'success' });
    loadSummary();
  }, 'We could not change this. Try again.');

  const syncNow = () => act('sync', async () => {
    await accountingAPI.syncNow();
    wasSyncing.current = true;
    await loadSummary();
  }, 'We could not start the update. Try again.');

  const retry = async (row) => {
    setRetrying(row.id);
    try {
      const res = await accountingAPI.retryRecord(row.id);
      const ok = res.data.data.status === 'synced';
      enqueueSnackbar(ok ? `${row.label} was sent.` : res.data.message, { variant: ok ? 'success' : 'error' });
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'It did not go through again. Check the message and try once more.'), { variant: 'error' });
    } finally {
      setRetrying('');
      loadLog();
      loadSummary();
      loadDemo();
    }
  };

  const markHandled = async (row) => {
    setRetrying(row.id);
    try {
      await accountingAPI.markRecordHandled(row.id);
      enqueueSnackbar('Marked as handled.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(errorMessage(err, serverReason(err, 'We could not mark this as handled. Try again.')), { variant: 'error' });
    } finally {
      setRetrying('');
      loadLog();
      loadSummary();
    }
  };

  const simulate = (action) => act(`sim-${action}`, async () => {
    const res = await accountingAPI.simulateDemo(action);
    enqueueSnackbar(res.data.message, { variant: 'info' });
    loadDemo();
  }, 'That did not work. Try again.');

  const inbound = overview?.inbound;
  const sentNeedsYou = flows ? FLOWS.reduce((sum, f) => sum + flows[f].failed, 0) + (overview?.drifted || 0) : 0;
  const receivedNeedsYou = inbound ? inbound.waiting + inbound.changed : 0;

  const waitingTotal = flows ? FLOWS.reduce((sum, f) => sum + (flows[f].enabled ? flows[f].waiting : 0), 0) : 0;

  return (
    <Stack spacing={2}>
      {/* What to sync */}
      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
        <Typography variant="h6" fontWeight={700}>What to send to {connection.providerName}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          PropVantage only adds new entries. It never changes or deletes anything already in your books.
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

        {canReceive && (
          <>
            <Divider sx={{ my: 2 }} />
            <Typography variant="h6" fontWeight={700}>What to bring in from {connection.providerName}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              A payment found there only ever becomes a new receipt here. It never changes anything PropVantage already has.
            </Typography>
            <Stack direction="row" alignItems="center" spacing={1} sx={{ py: 0.75 }}>
              <Switch
                checked={settings.inboundPayments}
                onChange={(e) => setSettings((prev) => ({ ...prev, inboundPayments: e.target.checked }))}
                inputProps={{ 'aria-label': 'Payments entered by the accounts team' }}
              />
              <Box sx={{ flexGrow: 1 }}>
                <Typography fontWeight={600}>Payments entered by the accounts team</Typography>
                <Typography variant="body2" color="text.secondary">
                  Customer payments entered directly in {connection.providerName}. Each one waits in "Received" until someone adds it.
                </Typography>
              </Box>
              {inbound && (
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={{ xs: 0, md: 2 }}>
                  <Stat icon={CheckCircle} color="success" value={inbound.added} label="added" />
                  <Stat icon={HourglassEmpty} color={inbound.waiting ? 'warning' : 'action'} value={inbound.waiting} label="waiting for you" />
                  <Stat icon={WarningAmber} color={inbound.changed ? 'error' : 'disabled'} value={inbound.changed} label="changed" />
                </Stack>
              )}
            </Stack>
            <Stack direction="row" alignItems="center" spacing={1} sx={{ py: 0.75, opacity: settings.inboundPayments ? 1 : 0.5 }}>
              <Switch
                checked={settings.autoPost}
                disabled={!settings.inboundPayments}
                onChange={(e) => setSettings((prev) => ({ ...prev, autoPost: e.target.checked }))}
                inputProps={{ 'aria-label': 'Add clear-cut payments automatically' }}
              />
              <Box>
                <Typography fontWeight={600}>Add clear-cut payments automatically</Typography>
                <Typography variant="body2" color="text.secondary">
                  Only when the buyer and the payment plan are certain and nothing looks unusual. A possible duplicate, an overpayment,
                  an unknown customer or a buyer with several plans always waits for a person.
                </Typography>
              </Box>
            </Stack>
          </>
        )}

        <Divider sx={{ my: 2 }} />
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={5}>
            <TextField
              fullWidth
              size="small"
              type="date"
              label="Only entries dated on or after"
              value={settings.syncFrom}
              onChange={(e) => setSettings((prev) => ({ ...prev, syncFrom: e.target.value }))}
              InputLabelProps={{ shrink: true }}
              inputProps={{ max: toDateInput(new Date()) }}
              helperText="Older entries are never sent or brought in. Pick an earlier date only if you want old entries too."
            />
          </Grid>
          <Grid item xs={12} md={7}>
            <Stack direction="row" alignItems="center" spacing={1}>
              <Switch
                checked={settings.autoSync}
                onChange={(e) => setSettings((prev) => ({ ...prev, autoSync: e.target.checked }))}
                inputProps={{ 'aria-label': 'Update automatically every 30 minutes' }}
              />
              <Box>
                <Typography fontWeight={600}>Update automatically every 30 minutes</Typography>
                <Typography variant="body2" color="text.secondary">When off, nothing is sent or brought in until someone presses "Update now".</Typography>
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
                Pause updates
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
                {busy === 'toggle' ? 'Switching on…' : 'Switch updates on'}
              </Button>
              {dirty && (
                <Button color="inherit" onClick={saveSettings} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
                  Save without switching on
                </Button>
              )}
            </>
          )}
        </Stack>
        {noneChosen && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Choose at least one thing to send or bring in.</Typography>}
      </Paper>

      {/* Sync now + log */}
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        {connection.syncing && <LinearProgress />}
        <Box sx={{ p: 3, pb: 1 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
            <Box sx={{ flexGrow: 1 }}>
              <Typography variant="h6" fontWeight={700}>Activity</Typography>
              <Typography variant="body2" color="text.secondary">
                {connection.syncing
                  ? 'Sending now…'
                  : connection.lastSync?.finishedAt
                    ? `Last update ${formatDateTime(connection.lastSync.finishedAt)}: ${connection.lastSync.message}`
                    : 'Nothing has been sent yet.'}
              </Typography>
            </Box>
            <Tooltip title={active ? '' : 'Switch updates on first'}>
              <span>
                <Button
                  variant="contained"
                  startIcon={<Sync />}
                  onClick={syncNow}
                  disabled={!active || connection.syncing || Boolean(busy) || dirty}
                  sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}
                >
                  {connection.syncing ? 'Updating…' : waitingTotal ? `Update now (${waitingTotal} waiting)` : 'Update now'}
                </Button>
              </span>
            </Tooltip>
          </Stack>
          {dirty && active && <Typography variant="caption" color="text.secondary">Save your changes above before you update.</Typography>}
        </Box>

        <Tabs value={view} onChange={(e, v) => setView(v)} sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }} variant="scrollable" scrollButtons="auto">
          <Tab value="sent" icon={<CallMade fontSize="small" />} iconPosition="start" sx={{ textTransform: 'none', minHeight: 48 }}
            label={`Sent to ${connection.providerName}${sentNeedsYou ? ` (${sentNeedsYou} need you)` : ''}`} />
          {canReceive && (
            <Tab value="received" icon={<CallReceived fontSize="small" />} iconPosition="start" sx={{ textTransform: 'none', minHeight: 48 }}
              label={`Received from ${connection.providerName}${receivedNeedsYou ? ` (${receivedNeedsYou} need you)` : ''}`} />
          )}
          <Tab value="balances" icon={<Balance fontSize="small" />} iconPosition="start" sx={{ textTransform: 'none', minHeight: 48 }}
            label={`Balances${overview?.balanceDifferences ? ` (${overview.balanceDifferences} differ)` : ''}`} />
        </Tabs>

        {view === 'received' && <InboundPanel connection={connection} refreshKey={refreshKey} onChanged={loadSummary} />}
        {view === 'balances' && <BalancesPanel connection={connection} refreshKey={refreshKey} />}

        {view === 'sent' && (<>
        <Tabs value={tab} onChange={(e, v) => { setTab(v); setPage(0); }} sx={{ px: 2 }} variant="scrollable" scrollButtons="auto">
          {LOG_TABS.map((t) => <Tab key={t.value || 'all'} value={t.value} label={t.label} sx={{ textTransform: 'none' }} />)}
        </Tabs>
        <Divider />
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>What</TableCell>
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
                    ) : row.drift ? (
                      <Stack direction="row" spacing={0.75} alignItems="flex-start">
                        <WarningAmber color="error" sx={{ fontSize: 18, mt: 0.2 }} />
                        <Typography variant="body2">{row.drift}</Typography>
                      </Stack>
                    ) : row.warning ? (
                      <Stack direction="row" spacing={0.75} alignItems="flex-start">
                        <WarningAmber color="warning" sx={{ fontSize: 18, mt: 0.2 }} />
                        <Typography variant="body2">{row.warning}</Typography>
                      </Stack>
                    ) : (
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <CheckCircle color="success" sx={{ fontSize: 18 }} />
                        <Typography variant="body2">Sent{row.remoteId ? ` (${connection.providerName} no. ${row.remoteId})` : ''}</Typography>
                      </Stack>
                    )}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <Typography variant="body2">{row.lastAttemptAt ? formatDateTime(row.lastAttemptAt) : '—'}</Typography>
                    {row.status === 'failed' && (
                      <Typography variant="caption" color="text.secondary">
                        {row.retryable ? 'Will be tried again automatically' : 'Fix it, then press "Try again"'}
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
                        {retrying === row.id ? 'Trying…' : 'Try again'}
                      </Button>
                    )}
                    {row.status !== 'failed' && row.drift && (
                      <Button size="small" variant="outlined" onClick={() => markHandled(row)} disabled={Boolean(retrying)} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>
                        Mark as handled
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
        </>)}
      </Paper>

      {overview?.health?.stale && (
        <Alert severity="warning">
          Automatic updates are on, but no update has finished without a problem
          {overview.health.lastSuccessAt ? ` since ${formatDateTime(overview.health.lastSuccessAt)}` : ' yet'}.
          Press "Update now" and read the message it gives.
        </Alert>
      )}
      <Alert severity="info">
        Receipts arrive in {connection.providerName} as payments on the buyer's account, not yet applied to a particular invoice;
        your accountant applies them there. Nothing already in either system is ever changed automatically. If something sent
        or received is changed later on either side, it is shown here with what to correct.
      </Alert>

      {/* Practice inbox */}
      {isDemo && (
        <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
          <Typography variant="h6" fontWeight={700}>What the practice {connection.providerName} has received</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            This is what a real {connection.providerName} would now hold. The practice system adds GST by its own rules
            (5% on the base price, 18% on most other charges), so you can see how a difference in totals is reported.
          </Typography>
          <Typography variant="body2" fontWeight={600} sx={{ mb: 1 }}>Pretend the accounts team did something in {connection.providerName}:</Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
            {SIMULATIONS.map((sim) => (
              <Button key={sim.action} size="small" variant="outlined" disabled={Boolean(busy) || connection.syncing} onClick={() => simulate(sim.action)} sx={{ textTransform: 'none' }}>
                {sim.label}
              </Button>
            ))}
          </Stack>
          {demoRecords.length === 0 && <Typography variant="body2" color="text.secondary">Nothing yet. Switch updates on and press "Update now".</Typography>}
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
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>no. {r.internalId}</TableCell>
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
