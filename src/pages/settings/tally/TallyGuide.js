// File: src/pages/settings/tally/TallyGuide.js
// "How to bring the file into Tally": the server's own steps, with the
// backup warning first.
import React from 'react';
import { Alert, Box, Paper, Typography, Stack } from '@mui/material';

const TallyGuide = ({ guide, title = 'How to bring the file into Tally' }) => {
  if (!guide) return null;
  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Typography variant="subtitle1" fontWeight={700} gutterBottom>{title}</Typography>
      <Alert severity="warning" sx={{ mb: 2 }}>
        <strong>First, take a backup.</strong> {guide.warning}
      </Alert>
      <Stack component="ol" spacing={1.5} sx={{ pl: 0, m: 0, listStyle: 'none' }}>
        {(guide.steps || []).map((step, index) => (
          <Box component="li" key={step.title} sx={{ display: 'flex', gap: 1.5 }}>
            <Box
              sx={{
                flex: '0 0 28px', height: 28, borderRadius: '50%', bgcolor: 'primary.main', color: 'primary.contrastText',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14,
              }}
              aria-hidden
            >
              {index + 1}
            </Box>
            <Box>
              <Typography fontWeight={600}>{step.title}</Typography>
              <Typography variant="body2" color="text.secondary">{step.detail}</Typography>
            </Box>
          </Box>
        ))}
      </Stack>
    </Paper>
  );
};

export default TallyGuide;
