// src/pages/payments/bankStatement/StatementTotals.js
// Credits found · Matched · Recorded · Left over — a count and ₹ for each.
import React from 'react';
import { Grid, Paper, Typography } from '@mui/material';
import { TOTALS, rupees, plural } from './bankStatementHelpers';

const COLORS = { credits: 'text.primary', matched: 'info.main', recorded: 'success.main', leftOver: 'warning.main' };

const StatementTotals = ({ summary }) => (
  <Grid container spacing={1.5} sx={{ mb: 2 }}>
    {TOTALS.map(({ key, label }) => {
      const part = summary?.[key] || { count: 0, total: 0 };
      return (
        <Grid item xs={6} md={3} key={key}>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: '100%' }} data-testid={`total-${key}`}>
            <Typography variant="body2" color="text.secondary">{label}</Typography>
            <Typography variant="h5" fontWeight={700} color={COLORS[key]} sx={{ wordBreak: 'break-word' }}>
              {rupees(part.total)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {plural(Number(part.count) || 0, 'deposit', 'deposits')}
            </Typography>
          </Paper>
        </Grid>
      );
    })}
  </Grid>
);

export default StatementTotals;
