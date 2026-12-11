// File: src/pages/analytics/CollectionsTab.js
// Description: Collections & budget › Collections tab. Collected, outstanding and overdue from the
//   server's payment reports (the same ones the Payments pages use): overall position, overdue
//   ageing, collections in the chosen period by mode, and project by project.

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Grid, Card, CardContent, Typography, Alert, Stack, Button,
  LinearProgress, IconButton, Tooltip, TextField, MenuItem, Skeleton,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  useTheme,
} from '@mui/material';
import { Refresh, AccountBalanceWallet, HourglassEmpty, WarningAmber, Percent } from '@mui/icons-material';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Cell,
} from 'recharts';

import { KPICard } from '../../components/common';
import { useAuth } from '../../context/AuthContext';
import { paymentAPI } from '../../services/api';
import { formatCurrency, fmtCurrency } from '../../utils/formatters';

const PERIODS = [
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '180', label: 'Last 6 months' },
  { value: '365', label: 'Last year' },
];

const AGEING_BUCKETS = [
  { key: 'd30', label: '1–30 days', max: 30 },
  { key: 'd60', label: '31–60 days', max: 60 },
  { key: 'd90', label: '61–90 days', max: 90 },
  { key: 'd90plus', label: 'Over 90 days', max: Infinity },
];

const DAY_MS = 24 * 60 * 60 * 1000;
const modeLabel = (m) => (m ? String(m).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : 'Mode not set');

const CollectionsTab = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const { canAccess } = useAuth();

  const [period, setPeriod] = useState('30');
  const [stats, setStats] = useState(null);
  const [performance, setPerformance] = useState(null);
  const [overdue, setOverdue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const canView = canAccess?.viewFinancials ? canAccess.viewFinancials() : false;
  const periodText = (PERIODS.find(p => p.value === period)?.label || '').toLowerCase();

  const fetchData = useCallback(async () => {
    setError(null);
    const [statsRes, perfRes, overdueRes] = await Promise.allSettled([
      paymentAPI.getPaymentStatistics({ period }),
      paymentAPI.getCollectionPerformance({ period }),
      paymentAPI.getOverduePayments(),
    ]);
    setStats(statsRes.status === 'fulfilled' ? statsRes.value.data?.data || null : null);
    setPerformance(perfRes.status === 'fulfilled' ? perfRes.value.data?.data || null : null);
    setOverdue(overdueRes.status === 'fulfilled' ? overdueRes.value.data?.data || null : null);

    const failed = [statsRes, perfRes, overdueRes].filter(r => r.status === 'rejected');
    if (failed.length === 3) {
      setError(failed[0].reason?.response?.status === 403
        ? 'Your role does not include collection reports.'
        : 'Could not load collections. Check your connection and try again.');
    } else if (failed.length > 0) {
      setError('Some collection figures could not be loaded. The sections that did load are shown below.');
    }
    setLoading(false);
    setRefreshing(false);
  }, [period]);

  useEffect(() => { if (canView) fetchData(); }, [fetchData, canView]);

  const position = stats?.position || null;

  // Overdue ageing — each overdue instalment placed by how long ago it fell due.
  const ageing = useMemo(() => {
    if (!overdue) return null;
    const now = Date.now();
    const buckets = AGEING_BUCKETS.map(b => ({ ...b, amount: 0, count: 0 }));
    (overdue.customerGroups || []).forEach(group => {
      (group.installments || []).forEach(inst => {
        const due = inst.currentDueDate ? new Date(inst.currentDueDate).getTime() : null;
        if (!due) return;
        const days = Math.max(1, Math.floor((now - due) / DAY_MS));
        const bucket = buckets.find(b => days <= b.max);
        bucket.amount += inst.pendingAmount || 0;
        bucket.count += 1;
      });
    });
    return buckets;
  }, [overdue]);
  const ageingTotal = ageing ? ageing.reduce((s, b) => s + b.amount, 0) : 0;
  const ageingColors = [theme.palette.warning.light, theme.palette.warning.main, theme.palette.error.light, theme.palette.error.main];

  const methods = (stats?.methodBreakdown || [])
    .map(m => ({ name: modeLabel(m._id), amount: m.amount || 0, count: m.count || 0 }))
    .sort((a, b) => b.amount - a.amount);

  const projects = performance?.projects || [];

  if (!canView) {
    return <Alert severity="info">Your role does not include financial reports.</Alert>;
  }

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mb: 2 }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Collections</Typography>
          <Typography variant="body2" color="text.secondary">
            Collected, outstanding and overdue across all payment schedules. Waived and cancelled instalments are left out.
          </Typography>
        </Box>
        <TextField select size="small" label="Receipts in" value={period} onChange={(e) => { setLoading(true); setPeriod(e.target.value); }} sx={{ minWidth: 170 }}>
          {PERIODS.map(p => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
        </TextField>
        <Tooltip title="Refresh">
          <span>
            <IconButton onClick={() => { setRefreshing(true); fetchData(); }} disabled={refreshing} aria-label="Refresh"><Refresh /></IconButton>
          </span>
        </Tooltip>
      </Stack>

      {refreshing && <LinearProgress sx={{ mb: 2, borderRadius: 1 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}>
          <KPICard title="Collected to date" value={position ? fmtCurrency(position.totalCollected) : '—'} icon={AccountBalanceWallet} color="success" loading={loading}
            subtitle={position ? `of ${fmtCurrency(position.totalScheduled)} scheduled` : undefined} />
        </Grid>
        <Grid item xs={6} md={3}>
          <KPICard title="Outstanding" value={position ? fmtCurrency(position.totalOutstanding) : '—'} icon={HourglassEmpty} color="info" loading={loading}
            subtitle="Due now or later, not yet received" />
        </Grid>
        <Grid item xs={6} md={3}>
          <KPICard title="Overdue" value={position ? fmtCurrency(position.overdueOutstanding) : '—'} icon={WarningAmber} color="error" loading={loading}
            subtitle="Past its due date and not yet received" />
        </Grid>
        <Grid item xs={6} md={3}>
          <KPICard title="Collected, of what has fallen due"
            value={position ? (position.collectionRate == null ? 'Nothing due yet' : `${position.collectionRate}%`) : '—'}
            icon={Percent} color="primary" loading={loading}
            subtitle={position ? `${fmtCurrency(position.dueToDate)} has fallen due so far` : undefined} />
        </Grid>
      </Grid>

      {loading ? <Skeleton variant="rounded" height={320} /> : (
        <>
          <Grid container spacing={3} sx={{ mb: 3 }}>
            {/* Overdue ageing */}
            <Grid item xs={12} md={6}>
              <Card variant="outlined" sx={{ height: '100%' }}>
                <CardContent>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }} gutterBottom>Overdue ageing — as of today</Typography>
                  {!ageing ? (
                    <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>Overdue instalments could not be loaded.</Typography>
                  ) : ageingTotal === 0 ? (
                    <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>No instalment is overdue.</Typography>
                  ) : (
                    <>
                      <ResponsiveContainer width="100%" height={220}>
                        <BarChart data={ageing}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => fmtCurrency(v)} width={70} />
                          <RechartsTooltip formatter={(v, n, item) => [`${formatCurrency(v)} · ${item.payload.count} instalment${item.payload.count !== 1 ? 's' : ''}`, 'Overdue']} />
                          <Bar dataKey="amount" name="Overdue" radius={[4, 4, 0, 0]}>
                            {ageing.map((b, i) => <Cell key={b.key} fill={ageingColors[i]} />)}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                      <Typography variant="caption" color="text.secondary">
                        {formatCurrency(ageingTotal)} overdue from {overdue.totalOverdueCustomers ?? (overdue.customerGroups || []).length} customer{(overdue.totalOverdueCustomers ?? 0) !== 1 ? 's' : ''}, by days since the due date.
                      </Typography>
                    </>
                  )}
                </CardContent>
              </Card>
            </Grid>

            {/* Receipts in period */}
            <Grid item xs={12} md={6}>
              <Card variant="outlined" sx={{ height: '100%' }}>
                <CardContent>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }} gutterBottom>Receipts by payment mode — {periodText}</Typography>
                  {!stats ? (
                    <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>Receipts could not be loaded.</Typography>
                  ) : (
                    <>
                      <Stack direction="row" spacing={4} sx={{ mb: 2 }}>
                        <Box>
                          <Typography variant="caption" color="text.secondary">Collected</Typography>
                          <Typography variant="h5" fontWeight={700}>{formatCurrency(stats.payments?.totalAmount || 0)}</Typography>
                        </Box>
                        <Box>
                          <Typography variant="caption" color="text.secondary">Receipts</Typography>
                          <Typography variant="h5" fontWeight={700}>{(stats.payments?.totalPayments || 0).toLocaleString('en-IN')}</Typography>
                        </Box>
                      </Stack>
                      {methods.length === 0 ? (
                        <Typography variant="body2" color="text.secondary">No payment was received in this period.</Typography>
                      ) : (
                        <Table size="small">
                          <TableHead><TableRow><TableCell>Payment mode</TableCell><TableCell align="right">Receipts</TableCell><TableCell align="right">Amount</TableCell></TableRow></TableHead>
                          <TableBody>
                            {methods.map(m => (
                              <TableRow key={m.name}><TableCell>{m.name}</TableCell><TableCell align="right">{m.count}</TableCell><TableCell align="right">{formatCurrency(m.amount)}</TableCell></TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* By project */}
          <Card variant="outlined">
            <CardContent>
              <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, flexGrow: 1 }}>Collections by project — to date, most overdue first</Typography>
                <Button size="small" onClick={() => navigate('/payments/collections')}>Open collection performance</Button>
              </Stack>
              {!performance ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>Project figures could not be loaded.</Typography>
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Project</TableCell>
                        <TableCell align="right">Units booked or sold / total</TableCell>
                        <TableCell align="right">Booking value</TableCell>
                        <TableCell align="right">Collected</TableCell>
                        <TableCell align="right">Outstanding</TableCell>
                        <TableCell align="right">Overdue</TableCell>
                        <TableCell align="right">Collected, of what has fallen due</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {projects.length === 0 && (
                        <TableRow><TableCell colSpan={7}><Typography variant="body2" color="text.secondary" align="center" sx={{ py: 2 }}>No payment schedule has been created yet. Collections appear here once bookings have a payment schedule.</Typography></TableCell></TableRow>
                      )}
                      {projects.map(p => (
                        <TableRow key={p.id} hover>
                          <TableCell sx={{ fontWeight: 600 }}>{p.name}</TableCell>
                          <TableCell align="right">{p.soldUnits} / {p.totalUnits}</TableCell>
                          <TableCell align="right">{formatCurrency(p.totalSales)}</TableCell>
                          <TableCell align="right">{formatCurrency(p.totalCollected)}</TableCell>
                          <TableCell align="right">{formatCurrency(p.pendingAmount)}</TableCell>
                          <TableCell align="right" sx={{ color: p.overdueAmount > 0 ? 'error.main' : 'text.primary' }}>{formatCurrency(p.overdueAmount)}</TableCell>
                          <TableCell align="right">{p.collectionRate == null ? 'Nothing due yet' : `${p.collectionRate}%`}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </Box>
  );
};

export default CollectionsTab;
