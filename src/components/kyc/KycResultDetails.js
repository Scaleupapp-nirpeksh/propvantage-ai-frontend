// File: src/components/kyc/KycResultDetails.js
// What a check found: the chip, one sentence, the details and any warnings.
import React from 'react';
import { Box, Typography, Stack, Alert, Grid } from '@mui/material';
import { KycResultChip, fmtWhen } from './kycUi';

const KycResultDetails = ({ result }) => {
  if (!result) {
    return <Typography variant="body2" color="text.secondary">Not checked yet.</Typography>;
  }
  return (
    <Stack spacing={1.5}>
      <Box><KycResultChip result={result} size="medium" /></Box>
      {result.summary && <Typography variant="body2">{result.summary}</Typography>}
      {result.stale && (
        <Alert severity="info">The number on file has changed since this check. Please check again.</Alert>
      )}
      {result.details?.length > 0 && (
        <Grid container spacing={1.5}>
          {result.details.map((d) => (
            <Grid item xs={12} sm={6} key={d.label}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{d.label}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>{d.value}</Typography>
            </Grid>
          ))}
        </Grid>
      )}
      {result.warnings?.map((w) => (
        <Alert severity="warning" key={w}>{w}</Alert>
      ))}
      <Typography variant="caption" color="text.secondary">
        {[result.methodLabel, fmtWhen(result.checkedAt), result.checkedBy ? `by ${result.checkedBy}` : null].filter(Boolean).join(' · ')}
      </Typography>
    </Stack>
  );
};

export default KycResultDetails;
