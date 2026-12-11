// File: src/pages/settings/accounting/InboundPanel.js
// Payments the accounts team recorded in the accounting system. Nothing here
// touches a payment plan until a person adds it (or the organization chose
// automatic adding and the payment is unambiguous).
import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Typography, Button, Stack, Chip, Divider, Alert, TextField, MenuItem, CircularProgress,
  Table, TableHead, TableBody, TableRow, TableCell, TableContainer, TablePagination, Tabs, Tab,
  Dialog, DialogTitle, DialogContent, DialogActions, List, ListItemButton, ListItemText,
} from '@mui/material';
import { WarningAmber, HelpOutline, CheckCircle, Block, ErrorOutline } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { accountingAPI } from '../../../services/api';
import { formatCurrency, formatDate } from '../../../utils/formatters';
import { errorMessage } from './helpers';
import { serverReason } from '../../../utils/plainError';

const TABS = [
  { value: 'waiting', label: 'Waiting for you' },
  { value: 'changed', label: 'Changed after adding' },
  { value: 'added', label: 'Added' },
  { value: 'ignored', label: 'Ignored' },
];

const ICON = {
  needs_matching: <HelpOutline color="warning" sx={{ fontSize: 18, mt: 0.2 }} />,
  needs_review: <WarningAmber color="warning" sx={{ fontSize: 18, mt: 0.2 }} />,
  failed: <ErrorOutline color="error" sx={{ fontSize: 18, mt: 0.2 }} />,
  changed: <WarningAmber color="error" sx={{ fontSize: 18, mt: 0.2 }} />,
  posted: <CheckCircle color="success" sx={{ fontSize: 18, mt: 0.2 }} />,
  ignored: <Block color="disabled" sx={{ fontSize: 18, mt: 0.2 }} />,
};

/** Choose the buyer (and, if they have several, the payment plan) for a payment. */
const MatchDialog = ({ row, providerName, onClose, onDone }) => {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [buyer, setBuyer] = useState(row.buyer ? { ...row.buyer, plans: row.plans } : null);
  const [planId, setPlanId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [needsConfirm, setNeedsConfirm] = useState(false);

  useEffect(() => {
    if (buyer || search.trim().length < 2) { setResults([]); return undefined; }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await accountingAPI.searchBuyers(search.trim());
        setResults(res.data.data || []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [search, buyer]);

  const plans = buyer?.plans || [];
  const chosenPlan = plans.length === 1 ? plans[0].id : planId;

  const add = async () => {
    setBusy(true);
    setMessage('');
    try {
      const res = await accountingAPI.addInbound(row.id, {
        leadId: buyer.id, paymentPlanId: chosenPlan || undefined, confirm: needsConfirm,
      });
      if (res.data.data.state === 'posted') { onDone('Added to PropVantage.'); return; }
      // Matched, but something about it needs a deliberate yes.
      setMessage(res.data.data.reason);
      setNeedsConfirm(String(res.data.data.needs || '').startsWith('confirm'));
    } catch (err) {
      setMessage(errorMessage(err, serverReason(err, 'We could not add this payment. Try again.')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Which buyer is this payment from?</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {formatCurrency(row.amount)} on {formatDate(row.date)}, recorded in {providerName} against
          {' '}<strong>{row.customerName || 'an unnamed customer'}</strong>. Your choice is remembered for later payments from this customer.
        </Typography>
        {message && <Alert severity={needsConfirm ? 'warning' : 'error'} sx={{ mb: 2 }}>{message}</Alert>}

        {!buyer ? (
          <>
            <TextField
              autoFocus fullWidth size="small" label="Search buyers by name" value={search}
              onChange={(e) => setSearch(e.target.value)}
              helperText="Only buyers with an active payment plan are shown."
              InputProps={{ endAdornment: searching ? <CircularProgress size={16} /> : null }}
            />
            <List dense sx={{ maxHeight: 240, overflow: 'auto' }}>
              {results.map((b) => (
                <ListItemButton key={b.id} onClick={() => { setBuyer(b); setPlanId(''); setMessage(''); setNeedsConfirm(false); }}>
                  <ListItemText primary={b.name} secondary={b.plans.map((p) => p.label).join('  |  ')} />
                </ListItemButton>
              ))}
              {search.trim().length >= 2 && !searching && results.length === 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ p: 1 }}>No buyer with an active payment plan matches.</Typography>
              )}
            </List>
          </>
        ) : (
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} alignItems="center">
              <Chip label={buyer.name} onDelete={busy ? undefined : () => { setBuyer(null); setMessage(''); setNeedsConfirm(false); }} />
            </Stack>
            {plans.length === 0 && <Alert severity="warning">This buyer has no active payment plan. Create the payment plan first.</Alert>}
            {plans.length > 1 && (
              <TextField select fullWidth size="small" label="Payment plan" value={planId} onChange={(e) => setPlanId(e.target.value)}>
                {plans.map((p) => <MenuItem key={p.id} value={p.id}>{p.label}</MenuItem>)}
              </TextField>
            )}
            {plans.length === 1 && <Typography variant="body2">Payment plan: <strong>{plans[0].label}</strong></Typography>}
            <Typography variant="caption" color="text.secondary">
              The money goes to the oldest unpaid instalment first, the same as a payment recorded in PropVantage.
            </Typography>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={add} disabled={busy || !buyer || !chosenPlan} color={needsConfirm ? 'warning' : 'primary'}>
          {busy ? 'Adding…' : needsConfirm ? 'Add anyway' : 'Add to PropVantage'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const InboundPanel = ({ connection, refreshKey, onChanged }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [tab, setTab] = useState('waiting');
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ rows: [], total: 0 });
  const [busyId, setBusyId] = useState('');
  const [matching, setMatching] = useState(null);
  const [confirming, setConfirming] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await accountingAPI.getInbound({ state: tab, page: page + 1, limit: 10 });
      setData({ rows: res.data.data || [], total: res.data.pagination?.total || 0 });
    } catch { /* keep what is on screen */ }
  }, [tab, page]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const done = (message, variant = 'success') => {
    enqueueSnackbar(message, { variant });
    load();
    onChanged();
  };

  const act = async (row, action, okMessage) => {
    setBusyId(row.id);
    try {
      const res = await action();
      const state = res.data.data?.state;
      if (okMessage === 'add' && state !== 'posted') done(res.data.data.reason, 'warning');
      else done(okMessage === 'add' ? 'Added to PropVantage.' : res.data.message || okMessage);
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'That did not work. Try again.'), { variant: 'error' });
      load();
    } finally {
      setBusyId('');
    }
  };

  const actionsFor = (row) => {
    const disabled = Boolean(busyId) || connection.syncing;
    const ignore = (
      <Button size="small" color="inherit" disabled={disabled} onClick={() => act(row, () => accountingAPI.ignoreInbound(row.id), 'Ignored.')} sx={{ textTransform: 'none' }}>
        Ignore
      </Button>
    );
    if (row.state === 'changed') {
      return (
        <Button size="small" variant="outlined" disabled={disabled} onClick={() => act(row, () => accountingAPI.markInboundHandled(row.id), 'Marked as handled.')} sx={{ textTransform: 'none' }}>
          Mark as handled
        </Button>
      );
    }
    if (row.state === 'ignored') {
      return (
        <Button size="small" disabled={disabled} onClick={() => act(row, () => accountingAPI.restoreInbound(row.id), 'Restored.')} sx={{ textTransform: 'none' }}>
          Restore
        </Button>
      );
    }
    if (row.state === 'posted') return null;
    if (row.needs === 'buyer' || row.needs === 'plan') {
      return (
        <>
          <Button size="small" variant="contained" disabled={disabled} onClick={() => setMatching(row)} sx={{ textTransform: 'none' }}>
            {row.needs === 'buyer' ? 'Choose buyer' : 'Choose plan'}
          </Button>
          {ignore}
        </>
      );
    }
    if (String(row.needs || '').startsWith('confirm')) {
      return (
        <>
          <Button size="small" variant="outlined" color="warning" disabled={disabled} onClick={() => setConfirming(row)} sx={{ textTransform: 'none' }}>
            Add anyway
          </Button>
          {ignore}
        </>
      );
    }
    return (
      <>
        <Button size="small" variant="contained" disabled={disabled} onClick={() => act(row, () => accountingAPI.addInbound(row.id), 'add')} sx={{ textTransform: 'none' }}>
          {busyId === row.id ? 'Adding…' : 'Add to PropVantage'}
        </Button>
        {ignore}
      </>
    );
  };

  return (
    <Box>
      <Tabs value={tab} onChange={(e, v) => { setTab(v); setPage(0); }} sx={{ px: 2 }} variant="scrollable" scrollButtons="auto">
        {TABS.map((t) => <Tab key={t.value} value={t.value} label={t.label} sx={{ textTransform: 'none' }} />)}
      </Tabs>
      <Divider />
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Payment in {connection.providerName}</TableCell>
              <TableCell align="right">Amount</TableCell>
              <TableCell>Buyer in PropVantage</TableCell>
              <TableCell>What it needs</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {data.rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                  {tab === 'waiting' ? 'Nothing is waiting for you.' : 'Nothing to show.'}
                </TableCell>
              </TableRow>
            )}
            {data.rows.map((row) => (
              <TableRow key={row.id} hover>
                <TableCell sx={{ maxWidth: 220 }}>
                  <Typography variant="body2" fontWeight={600} noWrap>{row.number || `Payment ${row.remoteId}`}</Typography>
                  <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                    {formatDate(row.date)}{row.customerName ? ` · ${row.customerName}` : ''}
                  </Typography>
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{formatCurrency(row.amount)}</TableCell>
                <TableCell>{row.buyer ? row.buyer.name : <Typography variant="body2" color="text.secondary">Not known</Typography>}</TableCell>
                <TableCell sx={{ maxWidth: 420 }}>
                  <Stack direction="row" spacing={0.75} alignItems="flex-start">
                    {ICON[row.state]}
                    <Typography variant="body2">
                      {row.state === 'posted'
                        ? `Added as receipt ${row.receiptNumber || ''}${row.postedAutomatically ? ' (automatically)' : ''}`
                        : row.reason}
                    </Typography>
                  </Stack>
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{actionsFor(row)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination component="div" count={data.total} page={page} onPageChange={(e, p) => setPage(p)} rowsPerPage={10} rowsPerPageOptions={[10]} />

      {matching && (
        <MatchDialog
          row={matching}
          providerName={connection.providerName}
          onClose={() => { setMatching(null); load(); }}
          onDone={(message) => { setMatching(null); done(message); }}
        />
      )}

      <Dialog open={Boolean(confirming)} onClose={busyId ? undefined : () => setConfirming(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Add this payment anyway?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">{confirming?.reason}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(null)} disabled={Boolean(busyId)}>Cancel</Button>
          <Button
            variant="contained" color="warning" disabled={Boolean(busyId)}
            onClick={async () => {
              const row = confirming;
              await act(row, () => accountingAPI.addInbound(row.id, { confirm: true }), 'add');
              setConfirming(null);
            }}
          >
            Add anyway
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default InboundPanel;
