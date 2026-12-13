// File: src/pages/esign/VerifyDocumentPage.js
// PUBLIC, no sign-in: "Check a signed document" (/verify-document).
// Choose a PDF; we compare its fingerprint with documents signed through
// PropVantage and say, in plain words, whether it is the genuine signed copy.
import React, { useState } from 'react';
import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import CheckCircle from '@mui/icons-material/CheckCircle';
import ErrorOutline from '@mui/icons-material/ErrorOutline';
import HelpOutline from '@mui/icons-material/HelpOutline';
import UploadFile from '@mui/icons-material/UploadFile';
import Verified from '@mui/icons-material/Verified';
import { publicEsignAPI } from '../../services/esignAPI';
import { reasonFrom } from '../../components/esign/esignText';
import PublicShell, { C, SERIF, Hairline } from './PublicShell';

const MAX_BYTES = 25 * 1024 * 1024;

const RESULT_LOOK = {
  genuine: { icon: CheckCircle, color: C.green, bg: C.greenSoft, title: 'Genuine signed copy' },
  unsigned_original: { icon: HelpOutline, color: C.amber, bg: C.amberSoft, title: 'This is the original, before signing' },
  no_match: { icon: ErrorOutline, color: C.red, bg: C.redSoft, title: 'No match found' },
};

const Row = ({ label, children }) => (
  <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: { xs: 0.25, sm: 2 }, py: 1, borderBottom: `1px solid ${C.hairline}` }}>
    <Typography sx={{ fontSize: 13, color: C.muted, minWidth: 130 }}>{label}</Typography>
    <Typography sx={{ fontSize: 15, color: C.ink, wordBreak: 'break-word' }}>{children}</Typography>
  </Box>
);

const VerifyDocumentPage = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState(null);

  const check = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setError('Please choose a PDF file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('This file is larger than 25 MB.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    setFileName(file.name);
    try {
      const res = await publicEsignAPI.verify(file);
      setResult(res.data?.data || null);
    } catch (err) {
      setError(reasonFrom(err, 'We could not check this file. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const look = result ? RESULT_LOOK[result.result] || RESULT_LOOK.no_match : null;
  const Icon = look?.icon;
  const doc = result?.document;

  const chooser = (
    <Button
      component="label"
      variant="contained"
      fullWidth
      startIcon={busy ? <CircularProgress size={18} color="inherit" /> : <UploadFile />}
      disabled={busy}
      sx={{ minHeight: 52, fontSize: 16, fontWeight: 700, textTransform: 'none', borderRadius: '12px', bgcolor: C.ink, '&:hover': { bgcolor: '#1E293B' } }}
    >
      {busy ? 'Checking…' : result ? 'Check another file' : 'Choose the PDF'}
      <input hidden type="file" accept="application/pdf,.pdf" onChange={check} data-testid="verify-file-input" />
    </Button>
  );

  return (
    <PublicShell label="Check a document" footer="We only read your file to check it. We do not keep it.">
      <Stack spacing={1.5}>
        <Verified sx={{ fontSize: 40, color: C.gold }} />
        <Typography component="h1" sx={{ fontFamily: SERIF, fontSize: { xs: 24, md: 30 }, color: C.ink, lineHeight: 1.25 }}>
          Check a signed document
        </Typography>
        <Typography sx={{ fontSize: 15, color: C.muted, lineHeight: 1.7 }}>
          Choose the PDF you received. We compare its fingerprint with the documents signed through PropVantage
          and tell you whether it is the genuine signed copy, unchanged since everyone signed.
        </Typography>
      </Stack>

      <Box sx={{ mt: 3 }}>{chooser}</Box>
      {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}

      {result && look && (
        <>
          <Hairline />
          <Box sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: '14px', bgcolor: look.bg, border: `1px solid ${look.color}` }}>
            <Stack direction="row" spacing={1.5} alignItems="flex-start">
              <Icon sx={{ fontSize: 34, color: look.color, flexShrink: 0 }} />
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 19, fontWeight: 700, color: look.color }}>{look.title}</Typography>
                <Typography sx={{ fontSize: 15, color: C.ink, mt: 0.5, lineHeight: 1.6 }}>{result.message}</Typography>
                {fileName && <Typography sx={{ fontSize: 13, color: C.muted, mt: 0.5, wordBreak: 'break-all' }}>File: {fileName}</Typography>}
              </Box>
            </Stack>
          </Box>

          {doc && (
            <Box sx={{ mt: 2.5 }}>
              {doc.title && <Row label="Document">{doc.title}</Row>}
              {doc.orgName && <Row label="Company">{doc.orgName}</Row>}
              {doc.reference && <Row label="Reference">{doc.reference}</Row>}
              {doc.completedAtIST && <Row label="Everyone signed">{doc.completedAtIST}</Row>}
              {(doc.signers || []).length > 0 && (
                <Box sx={{ mt: 2 }}>
                  <Typography sx={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.gold, mb: 1 }}>
                    Signed by
                  </Typography>
                  <Stack spacing={1}>
                    {doc.signers.map((s, i) => (
                      <Box key={`${s.name}-${i}`} sx={{ p: 1.5, borderRadius: '10px', border: `1px solid ${C.hairline}` }}>
                        <Typography sx={{ fontSize: 15, fontWeight: 700, color: C.ink }}>{s.name}</Typography>
                        <Typography sx={{ fontSize: 14, color: C.muted }}>
                          {[s.signedAtIST, s.method].filter(Boolean).join(' · ')}
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                </Box>
              )}
            </Box>
          )}

          {result.fingerprint && (
            <Typography sx={{ fontSize: 12, color: C.muted, mt: 2.5, wordBreak: 'break-all' }}>
              Fingerprint of your file: {result.fingerprint}
            </Typography>
          )}
        </>
      )}
    </PublicShell>
  );
};

export default VerifyDocumentPage;
