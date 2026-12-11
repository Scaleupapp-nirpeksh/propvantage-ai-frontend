// File: src/pages/analytics/CommissionTab.js
// Description: Collections & budget › Commission tab (was the CommissionPayoutsPage, plus the
//   commission block that sat on the old analytics overview). Commission paid and outstanding to
//   channel partners, by month, by channel partner and by project. Straight from the server.

import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Card, CardContent, Typography, Grid, Stack, Skeleton, Alert,
  Table, TableBody, TableCell, TableHead, TableRow, TableContainer,
} from '@mui/material';
import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip } from 'recharts';
import { devAnalyticsAPI, analyticsAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { RangeSelect, rangeLabel, fmtMoneyIN } from './AnalyticsRange';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLabel = (key) => {
  const [y, m] = String(key || '').split('-');
  return MONTHS[Number(m) - 1] ? `${MONTHS[Number(m) - 1]} ${String(y).slice(2)}` : key;
};

// Start date for the chosen period, for the server call that takes dates.
const rangeStart = (range) => {
  const now = new Date();
  const d = new Date(now);
  if (range === '30d') d.setDate(now.getDate() - 30);
  else if (range === '90d') d.setDate(now.getDate() - 90);
  else if (range === '6m') d.setMonth(now.getMonth() - 6);
  else if (range === '12m') d.setMonth(now.getMonth() - 12);
  else if (range === 'ytd') return new Date(now.getFullYear(), 0, 1);
  else return null;
  return d;
};

const PAYMENT_STATUS_LABELS = { accrued: 'Not yet paid', partially_paid: 'Partly paid', paid: 'Paid' };

const Tile = ({ label, value, color, loading, note }) => (
  <Card variant="outlined" sx={{ height: '100%' }}><CardContent>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Typography variant="h5" sx={{ fontWeight: 700, mt: 0.5 }} color={color}>{loading ? <Skeleton width={100} /> : value}</Typography>
    {note && <Typography variant="caption" color="text.secondary">{note}</Typography>}
  </CardContent></Card>
);

const CommissionTab = () => {
  const { canAccess } = useAuth();
  // The commission-accrued figures were only on the old analytics overview, which needed
  // project management access as well as channel partner access. Same rule here.
  const canSeeAccrued = Boolean(canAccess?.projectManagement?.() && canAccess?.channelPartners?.());

  const [range, setRange] = useState('ytd');
  const [data, setData] = useState(null);
  const [accrued, setAccrued] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    devAnalyticsAPI.getCommissionPayouts({ range })
      .then((r) => { setData(r.data?.data || null); })
      .catch((e) => {
        setData(null);
        setError(e.response?.status === 403
          ? 'Your role does not include commission reports.'
          : 'Could not load commission paid. Check your connection and try again.');
      })
      .finally(() => setLoading(false));
  }, [range]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!canSeeAccrued) { setAccrued(null); return undefined; }
    let cancelled = false;
    const from = rangeStart(range);
    const params = from ? { dateFrom: from.toISOString(), dateTo: new Date().toISOString() } : {};
    analyticsAPI.getChannelPartnerCommission(params)
      .then((res) => { if (!cancelled) setAccrued(res.data?.data || null); })
      .catch(() => { if (!cancelled) setAccrued(null); });
    return () => { cancelled = true; };
  }, [range, canSeeAccrued]);

  const s = data?.summary || {};
  const byMonth = (data?.series?.byMonth || []).map((m) => ({ ...m, label: monthLabel(m.month) }));
  const byCp = data?.breakdowns?.byCp || [];
  const byProject = data?.breakdowns?.byProject || [];
  const statusRows = (accrued?.paymentStatus || []);

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mb: 2 }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Commission to channel partners — {rangeLabel(range)}</Typography>
          <Typography variant="body2" color="text.secondary">What has been paid, what is still outstanding, and to whom.</Typography>
        </Box>
        <RangeSelect value={range} onChange={setRange} />
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={6} md={3}><Tile label="Commission paid in this period" value={fmtMoneyIN(s.paidThisPeriod)} color="success.main" loading={loading} /></Grid>
        <Grid item xs={6} md={3}><Tile label="Commission outstanding" value={fmtMoneyIN(s.outstanding)} color="warning.main" loading={loading} note="All commission earned to date, less all paid to date" /></Grid>
        <Grid item xs={6} md={3}><Tile label="Channel partners paid" value={s.cpsPaid ?? 0} loading={loading} /></Grid>
        <Grid item xs={6} md={3}><Tile label="Average paid per channel partner" value={fmtMoneyIN(s.avgPayoutPerCp)} loading={loading} /></Grid>
      </Grid>

      <Card variant="outlined"><CardContent>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Commission paid by month — last 12 months</Typography>
        {loading
          ? <Skeleton variant="rectangular" height={220} />
          : byMonth.length === 0
            ? <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>No commission has been paid in the last 12 months.</Typography>
            : <Box sx={{ height: 240 }}>
                <ResponsiveContainer>
                  <BarChart data={byMonth}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => fmtMoneyIN(v)} width={80} />
                    <ReTooltip formatter={(v) => [fmtMoneyIN(v), 'Commission paid']} />
                    <Bar dataKey="paid" name="Commission paid" fill="#43a047" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
        }
      </CardContent></Card>

      <Grid container spacing={2} sx={{ mt: 0 }}>
        <Grid item xs={12} md={6}>
          <Card variant="outlined" sx={{ height: '100%' }}><CardContent>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Commission paid by channel partner — {rangeLabel(range)}</Typography>
            <TableContainer><Table size="small">
              <TableHead><TableRow><TableCell>Channel partner</TableCell><TableCell align="right">Payments made</TableCell><TableCell align="right">Commission paid</TableCell></TableRow></TableHead>
              <TableBody>
                {!loading && byCp.length === 0 && <TableRow><TableCell colSpan={3}><Typography variant="body2" color="text.secondary" align="center" sx={{ py: 2 }}>No commission was paid in this period.</Typography></TableCell></TableRow>}
                {byCp.slice(0, 10).map((r, i) => <TableRow key={i}><TableCell>{r.channelPartnerName || '—'}</TableCell><TableCell align="right">{r.payoutCount}</TableCell><TableCell align="right">{fmtMoneyIN(r.paid)}</TableCell></TableRow>)}
              </TableBody>
            </Table></TableContainer>
            {byCp.length > 10 && <Typography variant="caption" color="text.secondary">Top 10 of {byCp.length} channel partners.</Typography>}
          </CardContent></Card>
        </Grid>
        <Grid item xs={12} md={6}>
          <Card variant="outlined" sx={{ height: '100%' }}><CardContent>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Commission paid by project — {rangeLabel(range)}</Typography>
            <TableContainer><Table size="small">
              <TableHead><TableRow><TableCell>Project</TableCell><TableCell align="right">Commission paid</TableCell></TableRow></TableHead>
              <TableBody>
                {!loading && byProject.length === 0 && <TableRow><TableCell colSpan={2}><Typography variant="body2" color="text.secondary" align="center" sx={{ py: 2 }}>No commission was paid in this period.</Typography></TableCell></TableRow>}
                {byProject.slice(0, 10).map((r, i) => <TableRow key={i}><TableCell>{r.projectName || '—'}</TableCell><TableCell align="right">{fmtMoneyIN(r.paid)}</TableCell></TableRow>)}
              </TableBody>
            </Table></TableContainer>
            {byProject.length > 10 && <Typography variant="caption" color="text.secondary">Top 10 of {byProject.length} projects.</Typography>}
          </CardContent></Card>
        </Grid>
      </Grid>

      {canSeeAccrued && accrued && (
        <>
          <Typography variant="h6" sx={{ fontWeight: 700, mt: 4, mb: 2 }}>Commission earned on bookings — {rangeLabel(range)}</Typography>
          <Grid container spacing={2}>
            <Grid item xs={6} md={3}><Tile label="Commission earned (after TDS)" value={fmtMoneyIN(accrued.summary?.netAccrued || 0)} /></Grid>
            <Grid item xs={6} md={3}><Tile label="Paid" value={fmtMoneyIN(accrued.summary?.paid || 0)} color="success.main" /></Grid>
            <Grid item xs={6} md={3}><Tile label="Due" value={fmtMoneyIN(accrued.summary?.pending || 0)} color="warning.main" /></Grid>
            <Grid item xs={6} md={3}><Tile label="Commission as % of channel partner booking value" value={`${accrued.effectiveCommissionRate || 0}%`} /></Grid>
            <Grid item xs={12} md={5}>
              <Card variant="outlined" sx={{ height: '100%' }}><CardContent>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Commission earned, by payment status</Typography>
                <Table size="small">
                  <TableHead><TableRow><TableCell>Status</TableCell><TableCell align="right">Commission (after TDS)</TableCell></TableRow></TableHead>
                  <TableBody>
                    {statusRows.length === 0 && <TableRow><TableCell colSpan={2}><Typography variant="body2" color="text.secondary" align="center" sx={{ py: 2 }}>No commission was earned in this period.</Typography></TableCell></TableRow>}
                    {statusRows.map((p) => <TableRow key={p.status}><TableCell>{PAYMENT_STATUS_LABELS[p.status] || p.status}</TableCell><TableCell align="right">{fmtMoneyIN(p.netAmount || 0)}</TableCell></TableRow>)}
                  </TableBody>
                </Table>
              </CardContent></Card>
            </Grid>
            <Grid item xs={12} md={7}>
              <Card variant="outlined" sx={{ height: '100%' }}><CardContent>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Top channel partners by booking value</Typography>
                <TableContainer><Table size="small">
                  <TableHead><TableRow><TableCell>Channel partner firm</TableCell><TableCell align="right">Booking value</TableCell><TableCell align="right">Commission earned</TableCell></TableRow></TableHead>
                  <TableBody>
                    {(accrued.topPerformers || []).length === 0 && <TableRow><TableCell colSpan={3}><Typography variant="body2" color="text.secondary" align="center" sx={{ py: 2 }}>No bookings came through channel partners in this period.</Typography></TableCell></TableRow>}
                    {(accrued.topPerformers || []).slice(0, 5).map((partner) => (
                      <TableRow key={partner.channelPartnerId}>
                        <TableCell>{partner.firmName}</TableCell>
                        <TableCell align="right">{fmtMoneyIN(partner.bookedRevenue)}</TableCell>
                        <TableCell align="right">{fmtMoneyIN(partner.netCommission)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table></TableContainer>
              </CardContent></Card>
            </Grid>
          </Grid>
        </>
      )}
    </Box>
  );
};

export default CommissionTab;
