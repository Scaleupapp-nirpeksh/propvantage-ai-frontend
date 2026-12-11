// File: src/pages/analytics/BudgetVsActualTab.js
// Description: Collections & budget › Budget vs actual tab. Replaces the BudgetVsActualDashboard and
//   RealTimeFinancialDashboard pages, which read the same server report twice. Shows only what the
//   server measures: booking value against project revenue targets, construction cost planned
//   against spent, and inventory by status. The report's assumed targets (70% of units, 150 leads a
//   month), marketing ROI on assumed cost per lead, year-end projection and suggested actions are
//   left out because they are not measured from the organisation's data.

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Box, Grid, Card, CardContent, Typography, Alert, Stack, Chip,
  LinearProgress, IconButton, Tooltip, TextField, MenuItem, Skeleton,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  useTheme, useMediaQuery, alpha,
} from '@mui/material';
import { Refresh, AccountBalance, MonetizationOn, CompareArrows, Engineering } from '@mui/icons-material';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  Legend, ResponsiveContainer,
} from 'recharts';

import { KPICard } from '../../components/common';
import { useAuth } from '../../context/AuthContext';
import { budgetVsActualAPI } from '../../services/api';
import { formatCurrency, fmtCurrency } from '../../utils/formatters';

// The server report understands these two periods (anything else is read as "this year").
const PERIODS = [
  { value: 'current_year', label: 'This year so far' },
  { value: 'last_year', label: 'Last year' },
];

const UNIT_STATUS_LABELS = { available: 'Available', blocked: 'Blocked', booked: 'Booked', sold: 'Sold', hold: 'Hold' };

const overUnder = (amount, { goodWhenOver }) => {
  if (!amount) return { text: 'On target', color: 'text.secondary' };
  const over = amount > 0;
  return {
    text: `${formatCurrency(Math.abs(amount))} ${over ? 'over' : 'under'}`,
    color: over === goodWhenOver ? 'success.main' : 'error.main',
  };
};

const ChartTooltipContent = ({ active, payload }) => {
  if (!active || !payload?.[0]) return null;
  const d = payload[0].payload;
  return (
    <Box sx={{ bgcolor: 'background.paper', p: 1.5, borderRadius: 1, border: '1px solid', borderColor: 'divider', minWidth: 180 }}>
      <Typography variant="subtitle2" gutterBottom>{d.fullName}</Typography>
      <Typography variant="body2" color="text.secondary">Target: {formatCurrency(d.target)}</Typography>
      <Typography variant="body2" color="text.secondary">Booking value: {formatCurrency(d.actual)}</Typography>
      {d.target > 0 && (
        <Typography variant="body2" fontWeight={600}>Achievement: {d.achievement.toFixed(1)}%</Typography>
      )}
    </Box>
  );
};

const BudgetVsActualTab = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const { canAccess } = useAuth();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [period, setPeriod] = useState('current_year');
  const [report, setReport] = useState(null);

  const canView = canAccess?.viewFinancials ? canAccess.viewFinancials() : false;
  const periodText = (PERIODS.find(p => p.value === period)?.label || '').toLowerCase();

  const fetchData = useCallback(async () => {
    try {
      setError(null);
      const res = await budgetVsActualAPI.getBudgetVsActual({ period });
      setReport(res.data?.data || null);
    } catch (e) {
      setReport(null);
      setError(e.response?.status === 403
        ? 'Your role does not include the budget vs actual report.'
        : 'Could not load budget vs actual. Check your connection and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [period]);

  useEffect(() => { if (canView) fetchData(); }, [fetchData, canView]);

  const handleRefresh = () => { setRefreshing(true); fetchData(); };

  const revenue = report?.revenue || {};
  const costs = useMemo(() => report?.costs || {}, [report]);
  const sales = useMemo(() => report?.sales || {}, [report]);
  const projects = useMemo(() => report?.projects || [], [report]);

  const targetRevenue = revenue.target?.totalRevenue || 0;
  const actualRevenue = revenue.actual?.totalRevenue || 0;
  const revenueGap = overUnder(targetRevenue > 0 ? actualRevenue - targetRevenue : 0, { goodWhenOver: true });

  const plannedCost = costs.target?.totalPlannedCost || 0;
  const actualCost = costs.actual?.totalActualCost || 0;
  const hasCosts = Boolean(costs.available) && (plannedCost > 0 || actualCost > 0);
  const costGap = overUnder(hasCosts ? actualCost - plannedCost : 0, { goodWhenOver: false });

  const phaseRows = useMemo(() => {
    const actualByPhase = {};
    (costs.actual?.phaseBreakdown || []).forEach(p => { actualByPhase[p.phase] = p; });
    return (costs.target?.phaseBreakdown || []).map(p => ({
      phase: p.phase || 'Phase not set',
      planned: p.plannedCost || 0,
      actual: actualByPhase[p.phase]?.actualCost || 0,
      milestones: p.milestoneCount || 0,
      completed: actualByPhase[p.phase]?.completedCount || 0,
    }));
  }, [costs]);

  const projectRows = useMemo(() =>
    projects.map(p => ({
      id: p._id,
      name: p.name?.length > 16 ? p.name.slice(0, 16) + '…' : p.name,
      fullName: p.name,
      target: p.targetRevenue || 0,
      actual: p.actualRevenue || 0,
      achievement: p.revenueAchievement || 0,
      totalUnits: p.totalUnits || 0,
      soldUnits: p.soldUnits || 0,
    })),
  [projects]);

  const inventory = useMemo(() => {
    const colors = {
      available: theme.palette.success.main,
      sold: theme.palette.primary.main,
      booked: theme.palette.info.main,
      blocked: theme.palette.warning.main,
    };
    return (sales.actual?.inventoryStatus || []).map(s => ({
      status: UNIT_STATUS_LABELS[s._id] || s._id || 'Status not set',
      count: s.count,
      color: colors[s._id] || theme.palette.grey[500],
    }));
  }, [sales, theme]);
  const totalUnits = inventory.reduce((s, i) => s + i.count, 0);

  if (!canView) {
    return <Alert severity="info">Your role does not include financial reports.</Alert>;
  }

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mb: 2 }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Budget vs actual — {periodText}</Typography>
          <Typography variant="body2" color="text.secondary">
            Booking value against project revenue targets, and construction cost spent against the planned cost.
          </Typography>
        </Box>
        <TextField select size="small" label="Period" value={period} onChange={(e) => { setLoading(true); setPeriod(e.target.value); }} sx={{ minWidth: 180 }}>
          {PERIODS.map(p => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
        </TextField>
        <Tooltip title="Refresh">
          <span>
            <IconButton onClick={handleRefresh} disabled={refreshing} aria-label="Refresh"><Refresh /></IconButton>
          </span>
        </Tooltip>
      </Stack>

      {refreshing && <LinearProgress sx={{ mb: 2, borderRadius: 1 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}>
          <KPICard title="Revenue target (all projects)" value={fmtCurrency(targetRevenue)} icon={AccountBalance} color="primary" loading={loading}
            subtitle={`${revenue.target?.projectCount || 0} project${(revenue.target?.projectCount || 0) !== 1 ? 's' : ''}, whole-project targets`} />
        </Grid>
        <Grid item xs={6} md={3}>
          <KPICard title={`Booking value, ${periodText}`} value={fmtCurrency(actualRevenue)} icon={MonetizationOn} color="success" loading={loading}
            subtitle={`${revenue.actual?.salesCount || 0} booking${(revenue.actual?.salesCount || 0) !== 1 ? 's' : ''}`} />
        </Grid>
        <Grid item xs={6} md={3}>
          <KPICard title="Booking value vs target — over / under"
            value={targetRevenue > 0 ? revenueGap.text : 'No target set'}
            icon={CompareArrows} color={targetRevenue > 0 && actualRevenue >= targetRevenue ? 'success' : 'warning'} loading={loading}
            subtitle={targetRevenue > 0 ? `${(revenue.performance?.achievementRate || 0).toFixed(1)}% of target` : 'Add a revenue target on each project'} />
        </Grid>
        <Grid item xs={6} md={3}>
          <KPICard title="Construction cost vs budget — over / under"
            value={hasCosts ? costGap.text : 'No cost budget yet'}
            icon={Engineering} color={hasCosts && actualCost > plannedCost ? 'error' : 'info'} loading={loading}
            subtitle={hasCosts ? `Spent ${fmtCurrency(actualCost)} of ${fmtCurrency(plannedCost)} planned` : 'Add planned and actual cost on construction milestones'} />
        </Grid>
      </Grid>

      {loading ? <Skeleton variant="rounded" height={360} /> : !report ? (
        !error && <Alert severity="info">There is nothing to compare yet. Add projects with a revenue target, and bookings, to see this report.</Alert>
      ) : (
        <>
          {/* Booking value vs target by project */}
          <Card variant="outlined" sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }} gutterBottom>
                Revenue target vs booking value by project — bookings {periodText}
              </Typography>
              {projectRows.filter(p => p.target > 0 || p.actual > 0).length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                  No project has a revenue target or a booking in this period.
                </Typography>
              ) : (
                <ResponsiveContainer width="100%" height={isMobile ? 250 : 320}>
                  <BarChart data={projectRows.filter(p => p.target > 0 || p.actual > 0)} margin={{ top: 10, right: 10, left: 0, bottom: isMobile ? 70 : 50 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={alpha(theme.palette.text.primary, 0.08)} />
                    <XAxis dataKey="name" angle={-30} textAnchor="end" fontSize={11} height={isMobile ? 80 : 60} />
                    <YAxis tickFormatter={v => fmtCurrency(v)} fontSize={11} width={70} />
                    <RechartsTooltip content={<ChartTooltipContent />} />
                    <Legend />
                    <Bar dataKey="target" name="Target" fill={alpha(theme.palette.primary.main, 0.3)} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="actual" name="Booking value" fill={theme.palette.success.main} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Grid container spacing={3} sx={{ mb: 3 }}>
            {/* Construction cost */}
            <Grid item xs={12} md={7}>
              <Card variant="outlined" sx={{ height: '100%' }}>
                <CardContent>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }} gutterBottom>
                    Construction cost: planned vs spent, by phase — milestones added {periodText}
                  </Typography>
                  {!hasCosts ? (
                    <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                      No planned or actual cost has been entered on construction milestones for this period.
                      Enter them on each milestone to see budget vs actual here.
                    </Typography>
                  ) : (
                    <TableContainer>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>Phase</TableCell>
                            <TableCell align="right">Milestones completed</TableCell>
                            <TableCell align="right">Planned cost</TableCell>
                            <TableCell align="right">Spent</TableCell>
                            <TableCell align="right">Over / under budget</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {phaseRows.map((p) => {
                            const gap = overUnder(p.actual - p.planned, { goodWhenOver: false });
                            return (
                              <TableRow key={p.phase} hover>
                                <TableCell>{p.phase}</TableCell>
                                <TableCell align="right">{p.completed} of {p.milestones}</TableCell>
                                <TableCell align="right">{formatCurrency(p.planned)}</TableCell>
                                <TableCell align="right">{formatCurrency(p.actual)}</TableCell>
                                <TableCell align="right" sx={{ color: gap.color }}>{gap.text}</TableCell>
                              </TableRow>
                            );
                          })}
                          <TableRow>
                            <TableCell sx={{ fontWeight: 700 }}>Total</TableCell>
                            <TableCell />
                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatCurrency(plannedCost)}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatCurrency(actualCost)}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700, color: costGap.color }}>{costGap.text}</TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}
                </CardContent>
              </Card>
            </Grid>

            {/* Inventory */}
            <Grid item xs={12} md={5}>
              <Card variant="outlined" sx={{ height: '100%' }}>
                <CardContent>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }} gutterBottom>Inventory by status — today</Typography>
                  {inventory.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                      No units have been added yet.
                    </Typography>
                  ) : (
                    <>
                      <Typography variant="h4" fontWeight={700} sx={{ mb: 2 }}>{totalUnits.toLocaleString('en-IN')} units</Typography>
                      {inventory.map((inv) => (
                        <Box key={inv.status} sx={{ mb: 1.5 }}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                            <Typography variant="body2">{inv.status}</Typography>
                            <Typography variant="body2" fontWeight={600}>{inv.count.toLocaleString('en-IN')}</Typography>
                          </Box>
                          <LinearProgress
                            variant="determinate"
                            value={totalUnits > 0 ? (inv.count / totalUnits) * 100 : 0}
                            sx={{ height: 6, borderRadius: 3, bgcolor: alpha(inv.color, 0.1), '& .MuiLinearProgress-bar': { bgcolor: inv.color } }}
                          />
                        </Box>
                      ))}
                    </>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* Project table */}
          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }} gutterBottom>
                Project by project — bookings {periodText}
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Project</TableCell>
                      <TableCell align="right">Units sold / total</TableCell>
                      <TableCell align="right">Revenue target</TableCell>
                      <TableCell align="right">Booking value</TableCell>
                      <TableCell align="right">Over / under target</TableCell>
                      <TableCell align="right">Achievement</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {projectRows.length === 0 && (
                      <TableRow><TableCell colSpan={6}><Typography variant="body2" color="text.secondary" align="center" sx={{ py: 2 }}>No projects have been added yet.</Typography></TableCell></TableRow>
                    )}
                    {projectRows.map((p) => {
                      const gap = overUnder(p.actual - p.target, { goodWhenOver: true });
                      return (
                        <TableRow key={p.id || p.fullName} hover>
                          <TableCell sx={{ fontWeight: 600 }}>{p.fullName}</TableCell>
                          <TableCell align="right">{p.soldUnits} / {p.totalUnits}</TableCell>
                          <TableCell align="right">{p.target > 0 ? formatCurrency(p.target) : 'No target set'}</TableCell>
                          <TableCell align="right">{formatCurrency(p.actual)}</TableCell>
                          <TableCell align="right" sx={{ color: p.target > 0 ? gap.color : 'text.secondary' }}>{p.target > 0 ? gap.text : '—'}</TableCell>
                          <TableCell align="right">
                            {p.target > 0
                              ? <Chip size="small" label={`${p.achievement.toFixed(1)}%`} color={p.achievement >= 100 ? 'success' : p.achievement >= 50 ? 'warning' : 'default'} />
                              : '—'}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                Revenue targets are for the whole project, so achievement over a single year will look low on long projects.
                For bookings over any period, open Sales › Target vs achievement.
              </Typography>
            </CardContent>
          </Card>
        </>
      )}
    </Box>
  );
};

export default BudgetVsActualTab;
