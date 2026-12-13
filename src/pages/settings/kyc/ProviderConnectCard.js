// File: src/pages/settings/kyc/ProviderConnectCard.js
// Connect the company's own checking service, or show the one connected.
import React, { useState } from 'react';
import {
  Paper, Typography, Stack, TextField, Button, ToggleButton, ToggleButtonGroup, Alert, Chip, Box,
  Radio, RadioGroup, FormControlLabel, Dialog, DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import kycAPI from '../../../services/kycAPI';
import { errorText, fmtWhen } from '../../../components/kyc/kycUi';

const ConnectForm = ({ providers, current, onDone, onCancel }) => {
  const [provider, setProvider] = useState(current?.provider || providers[0]?.id || 'surepass');
  const [environment, setEnvironment] = useState(current?.environment || 'live');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chosen = providers.find((p) => p.id === provider);
  const keepingKey = Boolean(current && current.provider === provider && !key);

  const connect = async () => {
    setBusy(true);
    setError('');
    try {
      await kycAPI.saveProvider({ provider, environment, key: key.trim() });
      setKey('');
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack spacing={2}>
      <RadioGroup value={provider} onChange={(e) => setProvider(e.target.value)}>
        {providers.map((p) => (
          <FormControlLabel
            key={p.id}
            value={p.id}
            control={<Radio />}
            label={
              <Box>
                <Typography fontWeight={600}>{p.name}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {[p.supports.pan && 'PAN', p.supports.gstin && 'GST number', p.supports.panAadhaarLink && 'PAN–Aadhaar link'].filter(Boolean).join(' · ')}
                  {!p.tried ? ' · not yet tried with a real account' : ''}
                </Typography>
              </Box>
            }
          />
        ))}
      </RadioGroup>
      <Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>Which account</Typography>
        <ToggleButtonGroup size="small" exclusive value={environment} onChange={(e, v) => v && setEnvironment(v)}>
          <ToggleButton value="live">Live</ToggleButton>
          <ToggleButton value="test">Test</ToggleButton>
        </ToggleButtonGroup>
      </Box>
      <TextField
        type="password"
        autoComplete="off"
        label={chosen?.credentialFields?.[0]?.label || 'Your key'}
        helperText={keepingKey ? 'Leave empty to keep the key already saved.' : chosen?.credentialFields?.[0]?.help}
        value={key}
        onChange={(e) => setKey(e.target.value)}
        fullWidth
      />
      {error && <Alert severity="error">{error}</Alert>}
      <Stack direction="row" spacing={1}>
        <Button variant="contained" onClick={connect} disabled={busy || (!key.trim() && !keepingKey)}>
          {busy ? 'Connecting…' : 'Connect'}
        </Button>
        {onCancel && <Button onClick={onCancel} disabled={busy}>Cancel</Button>}
      </Stack>
      <Typography variant="caption" color="text.secondary">
        We try your key once before saving it. Your key is stored locked and is never shown again — only its last 4 characters.
      </Typography>
    </Stack>
  );
};

const ProviderConnectCard = ({ data, onChanged }) => {
  const { connection, providers } = data;
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const [confirmOff, setConfirmOff] = useState(false);

  const test = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await kycAPI.testProvider();
      setNote({ ok: res.data.data.ok, text: res.data.data.message });
      onChanged();
    } catch (err) {
      setNote({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setConfirmOff(false);
    setBusy(true);
    try {
      await kycAPI.disconnectProvider();
      onChanged();
    } catch (err) {
      setNote({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>Your checking service</Typography>
      {!connection || changing ? (
        <ConnectForm
          providers={providers}
          current={connection}
          onDone={() => { setChanging(false); onChanged(); }}
          onCancel={connection ? () => setChanging(false) : null}
        />
      ) : (
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography fontWeight={600}>{connection.providerName}</Typography>
            <Chip size="small" label={connection.environment === 'test' ? 'Test account' : 'Live account'} />
            <Chip size="small" color={connection.status === 'connected' ? 'success' : 'error'} label={connection.status === 'connected' ? 'Connected' : 'Needs attention'} />
            {connection.keyHint && <Typography variant="body2" color="text.secondary" sx={{ fontFamily: 'monospace' }}>{connection.keyHint}</Typography>}
          </Stack>
          {!connection.tried && (
            <Alert severity="info">
              PropVantage has not yet tried {connection.providerName} with a real account. If a check does not work, please tell PropVantage support.
            </Alert>
          )}
          {connection.lastTestMessage && (
            <Typography variant="body2" color={connection.lastTestOk ? 'success.main' : 'error.main'}>
              Last test {fmtWhen(connection.lastTestedAt)}: {connection.lastTestMessage}
            </Typography>
          )}
          {note && <Alert severity={note.ok ? 'success' : 'error'}>{note.text}</Alert>}
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button variant="outlined" onClick={test} disabled={busy}>Test the connection</Button>
            <Button onClick={() => setChanging(true)} disabled={busy}>Change</Button>
            <Button color="error" onClick={() => setConfirmOff(true)} disabled={busy}>Disconnect</Button>
          </Stack>
        </Stack>
      )}
      <Dialog open={confirmOff} onClose={() => setConfirmOff(false)}>
        <DialogTitle>Disconnect {connection?.providerName}?</DialogTitle>
        <DialogContent>
          <Typography>Checks will go back to free checks only. Results already saved stay. You can connect again at any time.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOff(false)}>Keep it</Button>
          <Button color="error" variant="contained" onClick={disconnect}>Disconnect</Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
};

export default ProviderConnectCard;
