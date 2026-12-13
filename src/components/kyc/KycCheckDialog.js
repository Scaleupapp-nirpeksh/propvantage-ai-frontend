// File: src/components/kyc/KycCheckDialog.js
// One check for one person: see the last result and run the check again.
// Aadhaar on the website uses the UIDAI offline file (a ZIP + 4-digit share
// code). Scanning the QR code on an Aadhaar card is done on the iPhone app.
import React, { useEffect, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Stack, Typography, Alert, Divider, Box,
} from '@mui/material';
import { UploadFile } from '@mui/icons-material';
import kycAPI from '../../services/kycAPI';
import KycResultDetails from './KycResultDetails';
import { KIND_LABEL, errorText } from './kycUi';

const BUTTON = {
  pan: 'Check PAN',
  gstin: 'Check GST number',
  aadhaar: 'Check Aadhaar',
  panAadhaarLink: 'Check the link',
};

const KycCheckDialog = ({ open, onClose, subject, view, person, kind, onChecked }) => {
  const entry = view?.people?.find((p) => p.person === person);
  const check = entry?.checks?.[kind];
  const [value, setValue] = useState('');
  const [file, setFile] = useState(null);
  const [shareCode, setShareCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) { setValue(''); setFile(null); setShareCode(''); setError(''); }
  }, [open, person, kind]);

  if (!check) return null;
  const live = view?.liveChecks?.connected && subject.type !== 'my_firm' && (kind === 'pan' || kind === 'gstin' || kind === 'panAadhaarLink');

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      let res;
      if (kind === 'pan') res = await kycAPI.checkPan(subject, person, value.trim() || undefined);
      else if (kind === 'gstin') res = await kycAPI.checkGstin(subject, person, value.trim() || undefined);
      else if (kind === 'panAadhaarLink') res = await kycAPI.checkPanAadhaarLink(subject, person);
      else res = await kycAPI.checkAadhaarOffline(subject, person, file, shareCode.trim());
      onChecked(res.data.data);
      setValue('');
    } catch (err) {
      setError(errorText(err));
    } finally {
      // The Aadhaar file and share code are not kept in the browser.
      setFile(null);
      setShareCode('');
      setBusy(false);
    }
  };

  const typedNeeded = (kind === 'pan' || kind === 'gstin') && check.typed && !check.onFile;
  const ready =
    check.canRun &&
    !busy &&
    (kind !== 'aadhaar' || (file && /^\d{4}$/.test(shareCode.trim()))) &&
    (!typedNeeded || value.trim().length > 0);

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{KIND_LABEL[kind]} · {entry.label}{entry.name ? ` — ${entry.name}` : ''}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          {check.onFile && (
            <Typography variant="body2" color="text.secondary">On file: <b style={{ fontFamily: 'monospace' }}>{check.onFile}</b></Typography>
          )}
          <KycResultDetails result={check.result} />

          {check.canRun && <Divider />}

          {check.canRun && (kind === 'pan' || kind === 'gstin') && check.typed && (
            <TextField
              label={kind === 'pan' ? 'PAN' : 'GST number'}
              placeholder={kind === 'pan' ? 'ABCDE1234F' : '27ABCDE1234F1Z5'}
              helperText={check.onFile ? 'Leave empty to check the number on file, or type a new one.' : (check.optional ? 'Only if buying in a company\'s or firm\'s name.' : '')}
              value={value}
              onChange={(e) => setValue(e.target.value.toUpperCase())}
              inputProps={{ maxLength: kind === 'pan' ? 10 : 15, style: { fontFamily: 'monospace' } }}
              fullWidth
            />
          )}

          {check.canRun && kind === 'aadhaar' && (
            <Stack spacing={1.5}>
              <Typography variant="body2">
                Ask the {entry.label.toLowerCase()} to download their <b>Aadhaar offline file</b> from the UIDAI website
                (myAadhaar → Offline e-KYC). They choose a 4-digit share code while downloading it.
              </Typography>
              <Box>
                <Button component="label" variant="outlined" startIcon={<UploadFile />}>
                  {file ? file.name : 'Choose the ZIP file'}
                  <input
                    hidden
                    type="file"
                    accept=".zip,application/zip"
                    data-testid="kyc-aadhaar-file"
                    onChange={(e) => { setFile(e.target.files?.[0] || null); e.target.value = ''; }}
                  />
                </Button>
              </Box>
              <TextField
                label="Share code"
                value={shareCode}
                onChange={(e) => setShareCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                inputProps={{ inputMode: 'numeric', maxLength: 4 }}
                helperText="The 4-digit code chosen when the file was downloaded."
                sx={{ maxWidth: 220 }}
              />
              <Typography variant="caption" color="text.secondary">
                To scan the QR code on an Aadhaar card instead, use the PropVantage iPhone app.
                We keep only the last 4 digits, the name on Aadhaar and the result; the file is deleted straight after the check.
              </Typography>
            </Stack>
          )}

          {!check.canRun && check.needs && <Alert severity="info">{check.needs}</Alert>}
          {live && check.canRun && (
            <Typography variant="caption" color="text.secondary">
              This uses one check from your {view.liveChecks.providerName} account.
            </Typography>
          )}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Close</Button>
        {check.canRun && (
          <Button variant="contained" onClick={run} disabled={!ready}>
            {busy ? 'Checking…' : BUTTON[kind]}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default KycCheckDialog;
