// File: src/pages/settings/accounting/AccountingSettingsPage.js
// Settings > Accounting. Connect an accounting system (NetSuite first), match
// the books once, choose what to send, and follow the sync log.
import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Paper, Typography, Button, Stack, Alert, Chip, Stepper, Step, StepLabel,
  Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions,
} from '@mui/material';
import { AccountBalance, Edit, NetworkCheck, LinkOff } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { Link as RouterLink } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { accountingAPI } from '../../../services/api';
import { PageHeader } from '../../../components/common';
import { FormSkeleton } from '../../../components/common/LoadingSkeleton';
import { formatDate, formatDateTime } from '../../../utils/formatters';
import ConnectPanel from './ConnectPanel';
import MappingPanel from './MappingPanel';
import SyncPanel from './SyncPanel';
import { errorMessage } from './helpers';

const STEPS = ['Connect', 'Match your books', 'Choose what to send', 'Running'];

const STATUS_CHIP = {
  pending: { label: 'Waiting for your admin', color: 'warning' },
  setup: { label: 'Connected, not set up yet', color: 'info' },
  paused: { label: 'Updates are off', color: 'default' },
  active: { label: 'Updates are on', color: 'success' },
  error: { label: 'Not connected properly', color: 'error' },
};

const AccountingSettingsPage = () => {
  const { enqueueSnackbar } = useSnackbar();
  const { isOwner, checkPerm } = useAuth();
  const canManage = isOwner || (checkPerm && checkPerm('integrations:manage'));

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [providers, setProviders] = useState([]);
  const [connection, setConnection] = useState(null);
  const [editingMapping, setEditingMapping] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [providersRes, connectionRes] = await Promise.all([
        accountingAPI.getProviders(), accountingAPI.getConnection(),
      ]);
      setProviders(providersRes.data.data || []);
      setConnection(connectionRes.data.data || null);
    } catch (err) {
      setLoadError(errorMessage(err, 'We could not open this page. Check your internet and try again.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (canManage) load(); else setLoading(false); }, [canManage, load]);

  const updateConnection = useCallback((next) => setConnection(next), []);

  const test = async () => {
    setBusy('test');
    try {
      const res = await accountingAPI.testConnection();
      const { ok, message, connection: next } = res.data.data;
      setConnection(next);
      enqueueSnackbar(message, { variant: ok ? 'success' : 'error' });
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'We could not test the connection. Try again.'), { variant: 'error' });
    } finally {
      setBusy('');
    }
  };

  const disconnect = async () => {
    setBusy('disconnect');
    try {
      const res = await accountingAPI.disconnect();
      setConnection(null);
      setEditingMapping(false);
      setConfirmDisconnect(false);
      enqueueSnackbar(res.data.message || 'Disconnected.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(errorMessage(err, 'We could not disconnect. Try again.'), { variant: 'error' });
    } finally {
      setBusy('');
    }
  };

  const header = (
    <PageHeader
      title="Accounts software"
      subtitle="Keep buyers, invoices and receipts in step with your accounts software"
      icon={AccountBalance}
      loading={loading}
    />
  );

  // Books in Tally: files instead of a connection (Settings > Accounting > Tally).
  const tallyNote = (isOwner || (checkPerm && checkPerm('accounting:tally'))) ? (
    <Alert severity="info" sx={{ mb: 2 }} action={<Button color="inherit" size="small" component={RouterLink} to="/settings/accounting/tally">Open Tally</Button>}>
      Books in Tally Prime or Tally ERP 9? Use Tally files instead. No connection needed.
    </Alert>
  ) : null;

  if (loading) return <Box>{header}<FormSkeleton /></Box>;

  if (!canManage) {
    return (
      <Box>
        {header}
        {tallyNote}
        <Alert severity="info">
          Only the owner, or a role allowed to manage "Integrations", can connect accounts software.
        </Alert>
      </Box>
    );
  }

  if (loadError) {
    return (
      <Box>
        {header}
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{loadError}</Alert>
      </Box>
    );
  }

  const provider = providers.find((p) => p.id === (connection?.provider || 'netsuite')) || providers[0];
  if (!provider) return <Box>{header}<Alert severity="info">No accounts software can be connected yet.</Alert></Box>;

  const connected = connection && connection.status !== 'pending';
  const needsMapping = connected && !connection.mappingCompletedAt;
  const showMapping = connected && (needsMapping || editingMapping);
  const everSynced = Boolean(connection?.lastSync?.finishedAt);
  const step = !connected ? 0 : needsMapping ? 1 : connection.status === 'active' || everSynced ? 3 : 2;
  const chip = connection ? STATUS_CHIP[connection.status] : null;
  const daysToExpiry = connection?.certificateExpiresAt
    ? Math.ceil((new Date(connection.certificateExpiresAt) - new Date()) / 86400000)
    : null;

  return (
    <Box>
      {header}
      {tallyNote}

      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, mb: 2 }}>
        <Stepper activeStep={step} alternativeLabel>
          {STEPS.map((label, index) => (
            <Step key={label} completed={index < step || (index === 3 && connection?.status === 'active')}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>
      </Paper>

      {connected && (
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, mb: 2 }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Typography variant="h6" fontWeight={700}>{connection.providerName}</Typography>
                {connection.mode === 'demo'
                  ? <Chip size="small" color="secondary" label="Practice system" />
                  : <Chip size="small" variant="outlined" label={`Account ${connection.accountId}`} />}
                {chip && <Chip size="small" color={chip.color} label={chip.label} />}
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {connection.lastTestedAt
                  ? `Connection last checked ${formatDateTime(connection.lastTestedAt)}: ${connection.lastTestMessage}`
                  : 'The connection has not been checked yet.'}
              </Typography>
            </Box>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Button size="small" startIcon={<NetworkCheck />} onClick={test} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
                {busy === 'test' ? 'Testing…' : 'Test connection'}
              </Button>
              {!needsMapping && !editingMapping && (
                <Button size="small" startIcon={<Edit />} onClick={() => setEditingMapping(true)} disabled={connection.syncing} sx={{ textTransform: 'none' }}>
                  Change the matching
                </Button>
              )}
              <Button size="small" color="error" startIcon={<LinkOff />} onClick={() => setConfirmDisconnect(true)} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
                Disconnect
              </Button>
            </Stack>
          </Stack>
        </Paper>
      )}

      {connection?.status === 'error' && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {connection.lastTestMessage || 'The connection is not working.'} Nothing will be sent until "Test connection" succeeds.
        </Alert>
      )}
      {connected && connection.mode === 'live' && daysToExpiry !== null && daysToExpiry <= 45 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          The certificate {connection.providerName} uses to recognise PropVantage expires on {formatDate(connection.certificateExpiresAt)}.
          Before then, disconnect and connect again to issue a new one. Nothing already sent to {connection.providerName} is affected.
        </Alert>
      )}

      {!connected && <ConnectPanel provider={provider} connection={connection} onChange={updateConnection} />}
      {showMapping && (
        <MappingPanel
          connection={connection}
          onSaved={(next) => { setConnection(next); setEditingMapping(false); }}
          onCancel={needsMapping ? undefined : () => setEditingMapping(false)}
        />
      )}
      {connected && !showMapping && <SyncPanel connection={connection} onChange={updateConnection} />}

      <Dialog open={confirmDisconnect} onClose={busy ? undefined : () => setConfirmDisconnect(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Disconnect {connection?.providerName}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            PropVantage will stop sending anything, and will forget the matching and the list of what was sent.
            Nothing is deleted in {connection?.providerName}. If you connect the same account again,
            what was already sent is recognised and not sent twice.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDisconnect(false)} disabled={Boolean(busy)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={disconnect} disabled={Boolean(busy)}>
            {busy === 'disconnect' ? 'Disconnecting…' : 'Disconnect'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AccountingSettingsPage;
