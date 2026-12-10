// File: src/pages/settings/accounting/ConnectPanel.js
// Step 1: connect an accounting system. Either a real account (PropVantage
// issues a certificate, the customer's administrator uploads it and pastes two
// ids back) or the built-in practice system.
import React, { useState } from 'react';
import {
  Box, Paper, Typography, TextField, Button, Stack, Alert, Divider, Chip,
} from '@mui/material';
import { Download, School, ArrowForward, RestartAlt } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { accountingAPI } from '../../../services/api';
import { downloadFromApi, blobErrorMessage } from '../../../utils/downloadFile';
import { errorMessage } from './helpers';

const cardSx = { p: 3, borderRadius: 2 };

const ConnectPanel = ({ provider, connection, onChange }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [accountId, setAccountId] = useState('');
  const [credentials, setCredentials] = useState({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const run = async (name, action) => {
    setBusy(name);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err, 'Something went wrong. Please try again.'));
    } finally {
      setBusy('');
    }
  };

  const start = () => run('start', async () => {
    const res = await accountingAPI.startConnection(provider.id, accountId);
    onChange(res.data.data);
  });

  const startDemo = () => run('demo', async () => {
    const res = await accountingAPI.connectDemo(provider.id);
    enqueueSnackbar(res.data.message || 'Connected to the practice system.', { variant: 'success' });
    onChange(res.data.data);
  });

  const verify = () => run('verify', async () => {
    const res = await accountingAPI.verifyConnection(credentials);
    enqueueSnackbar(res.data.message || 'Connected.', { variant: 'success' });
    onChange(res.data.data);
  });

  const startOver = () => run('reset', async () => {
    await accountingAPI.disconnect();
    onChange(null);
  });

  const downloadCertificate = async () => {
    try {
      await downloadFromApi(accountingAPI.downloadCertificate(), 'propvantage-netsuite-certificate.pem', null);
    } catch (err) {
      enqueueSnackbar(await blobErrorMessage(err, 'Could not download the certificate.'), { variant: 'error' });
    }
  };

  // ── Waiting for the administrator to finish their side ──
  if (connection?.status === 'pending') {
    const allFilled = provider.credentialFields.every((f) => (credentials[f.key] || '').trim());
    return (
      <Paper variant="outlined" sx={cardSx}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }} flexWrap="wrap" useFlexGap>
          <Typography variant="h6" fontWeight={700}>Finish connecting {provider.name}</Typography>
          <Chip size="small" label={`Account ${connection.accountId}`} />
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          These steps are done once, inside {provider.name}, by someone with administrator access. It takes about 30 minutes.
          You can leave this page and come back; the certificate stays the same.
        </Typography>

        <Stack spacing={1.5} sx={{ mb: 3 }}>
          {provider.setupGuide.map((step, index) => (
            <Stack key={step.title} direction="row" spacing={1.5} alignItems="flex-start">
              <Chip size="small" color="primary" label={index + 1} sx={{ mt: 0.25, minWidth: 28 }} />
              <Box>
                <Typography fontWeight={700}>{step.title}</Typography>
                <Typography variant="body2" color="text.secondary">{step.body}</Typography>
                {/upload/i.test(step.title) && (
                  <Button size="small" variant="outlined" startIcon={<Download />} onClick={downloadCertificate} sx={{ mt: 1, textTransform: 'none' }}>
                    Download certificate
                  </Button>
                )}
              </Box>
            </Stack>
          ))}
        </Stack>

        <Divider sx={{ mb: 2 }} />
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack spacing={2} sx={{ maxWidth: 560 }}>
          {provider.credentialFields.map((field) => (
            <TextField
              key={field.key}
              fullWidth
              label={field.label}
              helperText={field.help}
              value={credentials[field.key] || ''}
              onChange={(e) => setCredentials((prev) => ({ ...prev, [field.key]: e.target.value }))}
              autoComplete="off"
              inputProps={{ spellCheck: false }}
            />
          ))}
          <Stack direction="row" spacing={1}>
            <Button variant="contained" onClick={verify} disabled={!allFilled || Boolean(busy)} sx={{ textTransform: 'none' }}>
              {busy === 'verify' ? 'Testing…' : 'Test and connect'}
            </Button>
            <Button color="inherit" startIcon={<RestartAlt />} onClick={startOver} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}>
              Start over
            </Button>
          </Stack>
        </Stack>
      </Paper>
    );
  }

  // ── Nothing connected yet ──
  return (
    <Stack spacing={2}>
      {error && <Alert severity="error">{error}</Alert>}
      <Paper variant="outlined" sx={cardSx}>
        <Typography variant="h6" fontWeight={700}>Connect {provider.name}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {provider.description} PropVantage only adds new records. It never changes or deletes anything already in your books.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'flex-start' }} sx={{ maxWidth: 640 }}>
          <TextField
            fullWidth
            label={provider.accountIdLabel}
            helperText={provider.accountIdHelp}
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            autoComplete="off"
          />
          <Button
            variant="contained"
            endIcon={<ArrowForward />}
            onClick={start}
            disabled={!accountId.trim() || Boolean(busy)}
            sx={{ textTransform: 'none', whiteSpace: 'nowrap', mt: { sm: 1 } }}
          >
            {busy === 'start' ? 'Preparing…' : 'Continue'}
          </Button>
        </Stack>
      </Paper>

      {provider.supportsDemo && (
        <Paper variant="outlined" sx={cardSx}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
            <School color="primary" />
            <Box sx={{ flexGrow: 1 }}>
              <Typography fontWeight={700}>No {provider.name} account to hand?</Typography>
              <Typography variant="body2" color="text.secondary">
                Try the whole setup against a practice {provider.name} built into PropVantage. Nothing leaves PropVantage,
                and you can disconnect it at any time. It is a stand-in, not real {provider.name}.
              </Typography>
            </Box>
            <Button variant="outlined" onClick={startDemo} disabled={Boolean(busy)} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>
              {busy === 'demo' ? 'Connecting…' : 'Use the practice system'}
            </Button>
          </Stack>
        </Paper>
      )}
    </Stack>
  );
};

export default ConnectPanel;
