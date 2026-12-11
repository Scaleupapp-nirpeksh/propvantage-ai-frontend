// File: src/pages/analytics/ChannelPartnerPerformanceTab.js
// Description: Leads & channel partners › Channel partner performance tab (was the
//   ChannelPartnerScorecardPage). One row per active channel partner, straight from the server.

import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Card, CardContent, Typography, Stack, Chip, Skeleton, Alert,
  Table, TableBody, TableCell, TableHead, TableRow, TableContainer,
  Drawer, IconButton, Divider,
} from '@mui/material';
import { Close } from '@mui/icons-material';
import { devAnalyticsAPI } from '../../services/api';
import { RangeSelect, rangeLabel, fmtMoneyIN, fmtPct, fmtScore } from './AnalyticsRange';

const hours = (h) => (typeof h === 'number' ? (h >= 48 ? `${Math.round(h / 24)} days` : `${Math.round(h)} hrs`) : '—');
const scoreColor = (s) => (s >= 0.7 ? 'success' : s >= 0.4 ? 'warning' : 'default');

const ChannelPartnerPerformanceTab = () => {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    devAnalyticsAPI.getChannelPartnerScorecard({ range })
      .then((r) => { setData(r.data?.data || null); })
      .catch((e) => {
        setData(null);
        setError(e.response?.status === 403
          ? 'Your role does not include channel partner reports.'
          : 'Could not load channel partner performance. Check your connection and try again.');
      })
      .finally(() => setLoading(false));
  }, [range]);
  useEffect(() => { load(); }, [load]);

  const partners = data?.partners || [];

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mb: 2 }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Channel partner performance — {rangeLabel(range)}</Typography>
          <Typography variant="body2" color="text.secondary">
            Leads each channel partner submitted, how many you accepted, and how many became bookings. Best score first.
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
                <TableCell align="right">Conversion</TableCell>
                <TableCell align="right">Average time to accept or reject</TableCell>
                <TableCell align="right">Commission paid this year</TableCell>
                <TableCell align="right">Score (out of 100)</TableCell>
              </TableRow></TableHead>
              <TableBody>
                {partners.length === 0
                  ? <TableRow><TableCell colSpan={9}><Typography variant="body2" color="text.secondary" align="center" sx={{ py: 2 }}>{error ? 'Nothing to show.' : 'No channel partner submitted a lead in this period.'}</Typography></TableCell></TableRow>
                  : partners.map((p) => (
                    <TableRow key={String(p.partnershipId)} hover sx={{ cursor: 'pointer' }} onClick={() => setSelected(p)}>
                      <TableCell>{p.channelPartnerOrg?.name || '—'}</TableCell>
                      <TableCell align="right">{p.leadsSubmitted}</TableCell>
                      <TableCell align="right">{p.accepted}</TableCell>
                      <TableCell align="right">{p.rejected}</TableCell>
                      <TableCell align="right">{fmtPct(p.acceptRate)}</TableCell>
                      <TableCell align="right">{fmtPct(p.conversionRate)}</TableCell>
                      <TableCell align="right">{hours(p.avgTimeToDecisionHours)}</TableCell>
                      <TableCell align="right">{fmtMoneyIN(p.commissionPaidYtd)}</TableCell>
                      <TableCell align="right"><Chip size="small" color={scoreColor(p.partnerQualityScore)} label={fmtScore(p.partnerQualityScore)} /></TableCell>
                    </TableRow>
                  ))
                }
              </TableBody>
            </Table></TableContainer>
        }
      </CardContent></Card>

      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
        How the score is worked out: half from the share of leads accepted, 30% from conversion to bookings,
        and 20% from how quickly leads are accepted or rejected (full marks within a day).
        Commission paid is always for this calendar year, whatever period is chosen.
      </Typography>

      <Drawer anchor="right" open={!!selected} onClose={() => setSelected(null)} PaperProps={{ sx: { width: { xs: '100vw', md: 440 } } }}>
        {selected && <Box sx={{ p: 2 }}>
          <Stack direction="row" alignItems="center" sx={{ mb: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, flexGrow: 1 }}>{selected.channelPartnerOrg?.name || 'Channel partner'}</Typography>
            <IconButton onClick={() => setSelected(null)} aria-label="Close"><Close /></IconButton>
          </Stack>
          <Typography variant="caption" color="text.secondary">{rangeLabel(range)}</Typography>
          <Divider sx={{ my: 2 }} />
          <Stack spacing={1}>
            <Typography variant="body2">Leads submitted: <strong>{selected.leadsSubmitted}</strong></Typography>
            <Typography variant="body2">Accepted: <strong>{selected.accepted}</strong> · Rejected: <strong>{selected.rejected}</strong></Typography>
            <Typography variant="body2">Accepted %: <strong>{fmtPct(selected.acceptRate)}</strong></Typography>
            <Typography variant="body2">Conversion: <strong>{fmtPct(selected.conversionRate)}</strong></Typography>
            <Typography variant="body2">Average time to accept or reject: <strong>{hours(selected.avgTimeToDecisionHours)}</strong></Typography>
            <Typography variant="body2">Commission paid this year: <strong>{fmtMoneyIN(selected.commissionPaidYtd)}</strong></Typography>
            <Typography variant="body2">Score: <strong>{fmtScore(selected.partnerQualityScore)} out of 100</strong></Typography>
          </Stack>
        </Box>}
      </Drawer>
    </Box>
  );
};

export default ChannelPartnerPerformanceTab;
