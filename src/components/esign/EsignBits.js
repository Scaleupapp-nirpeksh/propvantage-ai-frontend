// File: src/components/esign/EsignBits.js
// Small pieces shared by the "Sign documents" screens: status chips, the
// progress line and the legal note.
import React from 'react';
import { Alert, AlertTitle, Box, Chip, LinearProgress, Stack, Typography } from '@mui/material';
import Gavel from '@mui/icons-material/Gavel';
import { requestStatus, signerStatus, progressText } from './esignText';

export const RequestStatusChip = ({ status, size = 'small' }) => {
  const s = requestStatus(status);
  return <Chip size={size} label={s.label} color={s.color} variant={s.color === 'default' ? 'outlined' : 'filled'} />;
};

export const SignerStatusChip = ({ signer, size = 'small' }) => {
  if (signer?.locked && ['sent', 'opened'].includes(signer.status)) {
    return <Chip size={size} label="Locked: wrong codes" color="error" variant="outlined" />;
  }
  const s = signerStatus(signer?.status);
  return <Chip size={size} label={s.label} color={s.color} variant={s.color === 'default' ? 'outlined' : 'filled'} />;
};

export const SigningProgress = ({ progress, width = 140 }) => {
  const total = progress?.total || 0;
  const signed = progress?.signed || 0;
  const pct = total ? Math.round((signed / total) * 100) : 0;
  return (
    <Stack spacing={0.5} sx={{ minWidth: width }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>{progressText(progress)}</Typography>
      <LinearProgress
        variant="determinate"
        value={pct}
        color={pct === 100 ? 'success' : 'primary'}
        sx={{ height: 6, borderRadius: 3 }}
        aria-label={progressText(progress)}
      />
    </Stack>
  );
};

/** The legal note the server sends, as short plain points. */
export const LegalNote = ({ points, note, title = 'Is this legally valid?', sx }) => {
  const list = Array.isArray(points) && points.length ? points : (note ? [note] : []);
  if (!list.length) return null;
  return (
    <Alert severity="info" icon={<Gavel fontSize="inherit" />} sx={sx}>
      <AlertTitle sx={{ fontWeight: 700 }}>{title}</AlertTitle>
      <Box component="ul" sx={{ m: 0, pl: 2.25 }}>
        {list.map((p) => (
          <Typography component="li" variant="body2" key={p} sx={{ mb: 0.5 }}>{p}</Typography>
        ))}
      </Box>
    </Alert>
  );
};
