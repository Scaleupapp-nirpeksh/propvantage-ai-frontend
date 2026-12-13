// File: src/pages/esign/EsignSettingsPage.js
// Settings > Sign documents (/settings/esign). Signing with a one-time code
// needs no set-up. Here the owner can also connect the company's own
// Leegality or Digio account for Aadhaar e-sign and e-stamp.
// Server: /esign/provider (permission esign:manage_provider).
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Grid, IconButton, InputAdornment, Paper, Radio, Stack, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import CheckCircle from '@mui/icons-material/CheckCircle';
import ContentCopy from '@mui/icons-material/ContentCopy';
import Draw from '@mui/icons-material/Draw';
import LinkOff from '@mui/icons-material/LinkOff';
import NetworkCheck from '@mui/icons-material/NetworkCheck';
import Refresh from '@mui/icons-material/Refresh';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import Autorenew from '@mui/icons-material/Autorenew';
import { useSnackbar } from 'notistack';
import { useAuth } from '../../context/AuthContext';
import { esignAPI } from '../../services/esignAPI';
import PageHeader from '../../components/common/PageHeader';
import { FormSkeleton } from '../../components/common/LoadingSkeleton';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { LegalNote } from '../../components/esign/EsignBits';
import {
  PROVIDER_UPDATE_OUTCOME, SIGN_METHOD_LABELS, STAMP_STATES, canManageSigningProvider, reasonFrom, whenIST,
} from '../../components/esign/esignText';

const MODE_LABEL = { sandbox: 'Test system', live: 'Live system' };
const cardSx = { p: { xs: 2, sm: 3 }, borderRadius: 2 };

const NotTriedChip = () => <Chip size="small" color="warning" variant="outlined" label="Not yet tried with a real account" />;

/** One of the keys to paste in. Secret keys are hidden until "show" is pressed. */
const KeyField = ({ field, value, onChange }) => {
  const [show, setShow] = useState(false);
  return (
    <TextField
      fullWidth
      label={field.label}
      helperText={field.help}
      required={field.required}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      type={field.secret && !show ? 'password' : 'text'}
      autoComplete="off"
      inputProps={{ spellCheck: false }}
      InputProps={field.secret ? {
        endAdornment: (
          <InputAdornment position="end">
            <IconButton aria-label={show ? `Hide ${field.label}` : `Show ${field.label}`} onClick={() => setShow((v) => !v)} edge="end">
              {show ? <VisibilityOff /> : <Visibility />}
            </IconButton>
          </InputAdornment>
        ),
      } : undefined}
    />
  );
};

const ConnectForm = ({ providers, onConnected }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [providerId, setProviderId] = useState(providers[0]?.id || '');
  const [mode, setMode] = useState('sandbox');
  const [keys, setKeys] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const provider = providers.find((p) => p.id === providerId) || providers[0];
  const fields = provider?.credentialFields || [];
  const missing = fields.filter((f) => f.required && !(keys[f.key] || '').trim());

  const connect = async () => {
    if (missing.length) {
      setError(`${missing[0].label} is needed.`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const credentials = Object.fromEntries(fields.map((f) => [f.key, (keys[f.key] || '').trim()]).filter(([, v]) => v));
      const res = await esignAPI.connectProvider(provider.id, mode, credentials);
      enqueueSnackbar(res.data?.message || `Connected to ${provider.name}.`, { variant: 'success' });
      setKeys({});
      onConnected(res.data?.data || null);
    } catch (err) {
      setError(reasonFrom(err, 'We could not connect. Check the keys and try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography fontWeight={700} sx={{ mb: 1 }}>1. Choose your provider</Typography>
        <Grid container spacing={1.5}>
          {providers.map((p) => (
            <Grid item xs={12} sm={6} key={p.id}>
              <Paper
                variant="outlined"
                onClick={() => { setProviderId(p.id); setKeys({}); setError(''); }}
                sx={{
                  p: 2, borderRadius: 2, cursor: 'pointer', height: '100%',
                  borderColor: p.id === provider?.id ? 'primary.main' : 'divider',
                  borderWidth: p.id === provider?.id ? 2 : 1,
                }}
              >
                <Stack direction="row" spacing={1} alignItems="flex-start">
                  <Radio checked={p.id === provider?.id} value={p.id} inputProps={{ 'aria-label': p.name }} sx={{ p: 0.5 }} />
                  <Box>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                      <Typography fontWeight={700}>{p.name}</Typography>
                      {!p.verified && <NotTriedChip />}
                    </Stack>
                    <Typography variant="body2" color="text.secondary">{p.description}</Typography>
                  </Box>
                </Stack>
              </Paper>
            </Grid>
          ))}
        </Grid>
      </Box>

      <Box>
        <Typography fontWeight={700} sx={{ mb: 0.5 }}>2. Test system or live system?</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Start with the test system: nothing is legally signed and no stamp is bought. Switch to live once one document has gone through well.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          {['sandbox', 'live'].map((m) => (
            <Button
              key={m}
              variant={mode === m ? 'contained' : 'outlined'}
              onClick={() => setMode(m)}
              sx={{ textTransform: 'none', minWidth: 160 }}
            >
              {MODE_LABEL[m]}
            </Button>
          ))}
        </Stack>
      </Box>

      <Box>
        <Typography fontWeight={700} sx={{ mb: 1 }}>3. Paste your keys from {provider?.name}</Typography>
        <Stack spacing={2} sx={{ maxWidth: 560 }}>
          {fields.map((f) => (
            <KeyField key={`${provider.id}-${f.key}`} field={f} value={keys[f.key] || ''} onChange={(v) => setKeys((k) => ({ ...k, [f.key]: v }))} />
          ))}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          Your keys are kept locked away. Nobody, including you, can see them again here; only the last 4 characters are shown.
        </Typography>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}
      <Box>
        <Button
          variant="contained"
          onClick={connect}
          disabled={busy}
          startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <NetworkCheck />}
          sx={{ textTransform: 'none', minHeight: 44 }}
        >
          {busy ? 'Testing…' : 'Test and connect'}
        </Button>
      </Box>
    </Stack>
  );
};

const DefaultsForm = ({ connection, provider, onSaved }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [values, setValues] = useState(connection.defaults || {});
  const [busy, setBusy] = useState(false);
  useEffect(() => { setValues(connection.defaults || {}); }, [connection]);
  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));

  const save = async () => {
    setBusy(true);
    try {
      const res = await esignAPI.saveProviderSettings({
        signMethod: values.signMethod || 'aadhaar',
        stampState: values.stampState || '',
        stampSeries: values.stampSeries || '',
        ...(connection.provider === 'leegality' ? { profileId: values.profileId || '' } : {}),
      });
      enqueueSnackbar('Saved.', { variant: 'success' });
      onSaved(res.data?.data || null);
    } catch (err) {
      enqueueSnackbar(reasonFrom(err, 'We could not save. Try again.'), { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const methods = provider?.signMethods || ['aadhaar', 'dsc', 'virtual'];
  const state = values.stampState || '';
  return (
    <Stack spacing={2}>
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6}>
          <TextField select fullWidth label="How people sign, unless you choose otherwise" value={values.signMethod || 'aadhaar'} onChange={set('signMethod')} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
            {methods.map((m) => <option key={m} value={m}>{SIGN_METHOD_LABELS[m] || m}</option>)}
          </TextField>
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField select fullWidth label="State for e-stamps" value={state} onChange={set('stampState')} SelectProps={{ native: true }} InputLabelProps={{ shrink: true }}>
            <option value="">Choose each time</option>
            {(STAMP_STATES.includes(state) || !state ? STAMP_STATES : [state, ...STAMP_STATES]).map((s) => <option key={s} value={s}>{s}</option>)}
          </TextField>
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="Stamp series (optional)" helperText={`The e-stamp series set up in your ${connection.providerName} account.`} value={values.stampSeries || ''} onChange={set('stampSeries')} />
        </Grid>
        {connection.provider === 'leegality' && (
          <Grid item xs={12} sm={6}>
            <TextField fullWidth label="Leegality workflow id" helperText="The Leegality workflow to use for documents you send." value={values.profileId || ''} onChange={set('profileId')} />
          </Grid>
        )}
      </Grid>
      <Box>
        <Button variant="outlined" onClick={save} disabled={busy} sx={{ textTransform: 'none' }}>{busy ? 'Saving…' : 'Save'}</Button>
      </Box>
    </Stack>
  );
};

const EsignSettingsPage = () => {
  const auth = useAuth();
  const { enqueueSnackbar } = useSnackbar();
  const canManage = canManageSigningProvider(auth);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [setup, setSetup] = useState(null);
  const [legalPoints, setLegalPoints] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [updatesLoading, setUpdatesLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState('');

  const loadUpdates = useCallback(async () => {
    setUpdatesLoading(true);
    try {
      const res = await esignAPI.getProviderUpdates();
      setUpdates(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      setUpdates([]);
    } finally {
      setUpdatesLoading(false);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [providerRes, optionsRes] = await Promise.all([
        esignAPI.getProvider(),
        esignAPI.getOptions('none').catch(() => null),
      ]);
      const data = providerRes.data?.data || {};
      setSetup(data);
      setLegalPoints(optionsRes?.data?.data?.legalPoints || []);
      if (data.connection) loadUpdates();
    } catch (err) {
      setLoadError(reasonFrom(err, 'We could not open this page. Check your internet and try again.'));
    } finally {
      setLoading(false);
    }
  }, [loadUpdates]);

  useEffect(() => { if (canManage) load(); else setLoading(false); }, [canManage, load]);

  const connection = setup?.connection || null;
  const providers = setup?.providers || [];
  const provider = connection ? providers.find((p) => p.id === connection.provider) : null;
  const setConnection = (next) => {
    setSetup((s) => ({ ...(s || {}), connection: next }));
    if (next) loadUpdates();
  };

  const run = async (name, call, fallback) => {
    setBusy(name);
    try {
      const res = await call();
      return res;
    } catch (err) {
      enqueueSnackbar(reasonFrom(err, fallback), { variant: 'error' });
      return null;
    } finally {
      setBusy('');
    }
  };

  const testAgain = async () => {
    const res = await run('test', () => esignAPI.testProvider(), 'We could not test the connection. Try again.');
    if (!res) return;
    const next = res.data?.data || connection;
    setConnection(next);
    enqueueSnackbar(res.data?.message || 'Tested.', { variant: next?.lastTestOk === false ? 'error' : 'success' });
  };

  const newAddress = async () => {
    const res = await run('address', () => esignAPI.newProviderAddress(), 'We could not make a new address. Try again.');
    setConfirm('');
    if (!res) return;
    setConnection(res.data?.data || connection);
    enqueueSnackbar(res.data?.message || 'New private address made.', { variant: 'success' });
  };

  const disconnect = async () => {
    const res = await run('disconnect', () => esignAPI.disconnectProvider(), 'We could not disconnect. Try again.');
    setConfirm('');
    if (!res) return;
    setSetup((s) => ({ ...(s || {}), connection: null }));
    setUpdates([]);
    enqueueSnackbar(res.data?.message || 'Disconnected.', { variant: 'success' });
  };

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(connection.callbackUrl);
      enqueueSnackbar('Copied.', { variant: 'success' });
    } catch {
      enqueueSnackbar('Could not copy. Select the address and copy it yourself.', { variant: 'warning' });
    }
  };

  const header = <PageHeader title="Sign documents" subtitle="How people sign the documents you send" icon={Draw} loading={loading} />;

  if (loading) return <Box>{header}<FormSkeleton /></Box>;
  if (!canManage) {
    return (
      <Box>
        {header}
        <Alert severity="info">Only the owner, or a role allowed to manage signing, can change how documents are signed.</Alert>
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

  return (
    <Box>
      {header}

      <LegalNote points={legalPoints} sx={{ mb: 2 }} />

      {/* Code by email: always ready */}
      <Paper variant="outlined" sx={{ ...cardSx, mb: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="flex-start">
          <CheckCircle color="success" sx={{ mt: 0.25 }} />
          <Box>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography variant="h6" fontWeight={700}>One-time code by email</Typography>
              <Chip size="small" color="success" label="Ready, nothing to set up" />
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              The people you send a document to get a private link by email. They read the document, type their name, tick
              "I agree" and enter a 6-digit code we email them. Good for cost sheet acceptance, booking forms, letters and acknowledgements.
            </Typography>
          </Box>
        </Stack>
      </Paper>

      {/* Own provider */}
      <Paper variant="outlined" sx={{ ...cardSx, mb: 2 }}>
        <Typography variant="h6" fontWeight={700}>Aadhaar e-sign and e-stamp through your own provider</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
          For an agreement for sale and anything else that needs Aadhaar e-sign or stamping, connect your company's own
          Leegality or Digio account. You pay them directly; PropVantage does not sell e-stamps.
        </Typography>

        {!connection ? (
          providers.length ? <ConnectForm providers={providers} onConnected={setConnection} /> : <Alert severity="info">No provider can be connected yet.</Alert>
        ) : (
          <Stack spacing={3}>
            {/* Who is connected */}
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
              <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Typography variant="h6" fontWeight={700}>{connection.providerName}</Typography>
                  <Chip size="small" variant="outlined" label={MODE_LABEL[connection.mode] || connection.mode} />
                  {connection.status === 'error'
                    ? <Chip size="small" color="error" label="Not working" />
                    : <Chip size="small" color="success" label="Connected" />}
                  {!connection.verified && <NotTriedChip />}
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  {connection.credentialHint ? `Key ending ••••${connection.credentialHint}` : 'Keys saved'}
                  {connection.connectedAt ? ` · Connected ${whenIST(connection.connectedAt)}` : ''}
                </Typography>
                <Typography variant="body2" color={connection.lastTestOk === false ? 'error' : 'text.secondary'}>
                  {connection.lastTestedAt
                    ? `Last checked ${whenIST(connection.lastTestedAt)}: ${connection.lastTestMessage || (connection.lastTestOk ? 'working' : 'not working')}`
                    : 'Not checked yet.'}
                </Typography>
              </Box>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Button size="small" startIcon={busy === 'test' ? <CircularProgress size={14} /> : <NetworkCheck />} onClick={testAgain} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
                  {busy === 'test' ? 'Testing…' : 'Test again'}
                </Button>
                <Button size="small" color="error" startIcon={<LinkOff />} onClick={() => setConfirm('disconnect')} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
                  Disconnect
                </Button>
              </Stack>
            </Stack>

            {!connection.verified && (
              <Alert severity="warning">
                This connection has not yet been tried with a real {connection.providerName} account. Send one document through the test system first and check it arrives.
              </Alert>
            )}

            {/* The private web address */}
            <Box>
              <Typography fontWeight={700}>Your private web address</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {connection.callbackHelp || provider?.callbackHelp || `Paste this into your ${connection.providerName} account so it can tell PropVantage when someone signs.`}
                {' '}Keep it private.
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
                <TextField
                  fullWidth
                  size="small"
                  value={connection.callbackUrl || ''}
                  InputProps={{ readOnly: true }}
                  inputProps={{ 'aria-label': 'Your private web address', style: { fontFamily: 'monospace', fontSize: 13 } }}
                  onFocus={(e) => e.target.select()}
                />
                <Button variant="outlined" startIcon={<ContentCopy />} onClick={copyAddress} disabled={!connection.callbackUrl} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>
                  Copy
                </Button>
              </Stack>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
                {connection.callbackIssuedAt && (
                  <Typography variant="caption" color="text.secondary">Made {whenIST(connection.callbackIssuedAt)}</Typography>
                )}
                <Button size="small" startIcon={<Autorenew />} onClick={() => setConfirm('address')} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
                  Make a new address
                </Button>
              </Stack>
            </Box>

            {/* Defaults */}
            <Box>
              <Typography fontWeight={700} sx={{ mb: 1 }}>Usual choices</Typography>
              <DefaultsForm connection={connection} provider={provider} onSaved={(next) => next && setConnection(next)} />
            </Box>

            {/* Updates received */}
            <Box>
              <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
                <Typography fontWeight={700} sx={{ flexGrow: 1 }}>Updates received from {connection.providerName}</Typography>
                <Button size="small" startIcon={<Refresh />} onClick={loadUpdates} disabled={updatesLoading} sx={{ textTransform: 'none' }}>Refresh</Button>
              </Stack>
              {updates.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {updatesLoading ? 'Loading…' : `Nothing received yet. Updates appear here once ${connection.providerName} starts telling PropVantage about signatures.`}
                </Typography>
              ) : (
                <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>When</TableCell>
                        <TableCell>Result</TableCell>
                        <TableCell>What it said</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {updates.map((u) => {
                        const look = PROVIDER_UPDATE_OUTCOME[u.outcome] || { label: u.outcome || 'Received', color: 'default' };
                        return (
                          <TableRow key={u.id}>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>{whenIST(u.at)}</TableCell>
                            <TableCell><Chip size="small" label={look.label} color={look.color} variant={look.color === 'default' ? 'outlined' : 'filled'} /></TableCell>
                            <TableCell>
                              <Typography variant="body2">{u.summary || '—'}</Typography>
                              {u.reason && <Typography variant="caption" color="text.secondary">{u.reason}</Typography>}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          </Stack>
        )}
      </Paper>

      {(setup?.notes || []).length > 0 && (
        <Alert severity="info" icon={false}>
          <Typography variant="body2" fontWeight={700} sx={{ mb: 0.5 }}>Good to know</Typography>
          <Box component="ul" sx={{ m: 0, pl: 2.25 }}>
            {setup.notes.map((n) => <Typography component="li" variant="body2" key={n}>{n}</Typography>)}
          </Box>
        </Alert>
      )}

      <ConfirmDialog
        open={confirm === 'address'}
        variant="warning"
        title="Make a new private address?"
        message={`The old address stops working at once. Paste the new one into your ${connection?.providerName || 'provider'} account straight away, or updates about signatures will not arrive.`}
        confirmLabel="Make a new address"
        loading={busy === 'address'}
        onCancel={() => setConfirm('')}
        onConfirm={newAddress}
      />
      <ConfirmDialog
        open={confirm === 'disconnect'}
        title={`Disconnect ${connection?.providerName || 'your provider'}?`}
        message="Your keys are deleted from PropVantage. Documents already sent stay as they are, but you cannot send new ones for Aadhaar e-sign until you connect again. Signing with a code by email keeps working."
        confirmLabel="Disconnect"
        loading={busy === 'disconnect'}
        onCancel={() => setConfirm('')}
        onConfirm={disconnect}
      />
    </Box>
  );
};

export default EsignSettingsPage;
