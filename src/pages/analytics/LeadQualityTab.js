// File: src/pages/analytics/LeadQualityTab.js
// Description: Leads & channel partners › Lead quality tab (was the LeadQualityPage). Quality of the
//   leads each channel partner submits: accepted, rejected and why, duplicates. Straight from the server.

import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Card, CardContent, Typography, Stack, Chip, Skeleton, Alert,
  Table, TableBody, TableCell, TableHead, TableRow, TableContainer,
} from '@mui/material';
import { devAnalyticsAPI } from '../../services/api';
import { RangeSelect, rangeLabel, fmtPct, fmtScore } from './AnalyticsRange';

const LeadQualityTab = () => {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    devAnalyticsAPI.getLeadQuality({ range })
      .then((r) => { setData(r.data?.data || null); })
      .catch((e) => {
        setData(null);
        setError(e.response?.status === 403
          ? 'Your role does not include channel partner reports.'
          : 'Could not load lead quality. Check your connection and try again.');
      })
      .finally(() => setLoading(false));
  }, [range]);
  useEffect(() => { load(); }, [load]);

  const partners = data?.partners || [];

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mb: 2 }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Lead quality by channel partner — {rangeLabel(range)}</Typography>
          <Typography variant="body2" color="text.secondary">
            How many of each channel partner's leads you accepted, why the rest were rejected, and how many were duplicates. Best score first.
          </Typography>
        </Box>
        <RangeSelect value={range} onChange={setRange} />
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Card variant="outlined"><CardContent>
        {loading
          ? <Skeleton variant="rectangular" height={300} />
          : <TableContainer><Table size="small">
              <TableHead><TableRow>
                <TableCell>Channel partner</TableCell>
                <TableCell align="right">Leads submitted</TableCell>
                <TableCell align="right">Accepted</TableCell>
                <TableCell align="right">Rejected</TableCell>
                <TableCell align="right">Accepted %</TableCell>
                <TableCell>Main reasons for rejection</TableCell>
                <TableCell align="right">Duplicate leads %</TableCell>
                <TableCell align="right">Score (out of 100)</TableCell>
              </TableRow></TableHead>
              <TableBody>
                {partners.length === 0
                  ? <TableRow><TableCell colSpan={8}><Typography variant="body2" color="text.secondary" align="center" sx={{ py: 2 }}>{error ? 'Nothing to show.' : 'No channel partner submitted a lead in this period.'}</Typography></TableCell></TableRow>
                  : partners.map((p) => (
                    <TableRow key={String(p.partnershipId)} hover>
                      <TableCell>{p.channelPartnerOrg?.name || '—'}</TableCell>
                      <TableCell align="right">{p.totalSubmitted}</TableCell>
                      <TableCell align="right">{p.accepted}</TableCell>
                      <TableCell align="right">{p.rejected}</TableCell>
                      <TableCell align="right">{fmtPct(p.acceptRate)}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                          {(p.topRejectionReasons || []).map((r) => (
                            <Chip key={r.reason} size="small" variant="outlined" label={`${String(r.reason).replace(/_/g, ' ')} (${r.count})`} />
                          ))}
                          {(p.topRejectionReasons || []).length === 0 && <Typography variant="caption" color="text.secondary">—</Typography>}
                        </Stack>
                      </TableCell>
                      <TableCell align="right">{fmtPct(p.duplicateFlagRate)}</TableCell>
                      <TableCell align="right">
                        <Chip size="small" color={p.leadQualityScore >= 0.7 ? 'success' : p.leadQualityScore >= 0.4 ? 'warning' : 'default'} label={fmtScore(p.leadQualityScore)} />
                      </TableCell>
                    </TableRow>
                  ))
                }
              </TableBody>
            </Table></TableContainer>
        }
      </CardContent></Card>

      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        How the score is worked out: 60% from the share of leads accepted and 40% from the share that were not duplicates.
      </Typography>
    </Box>
  );
};

export default LeadQualityTab;
