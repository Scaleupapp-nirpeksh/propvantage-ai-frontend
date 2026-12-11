// File: src/pages/analytics/TargetVsAchievementTab.js
// Description: Sales › Target vs achievement tab (was the RevenueAnalytics and BudgetVarianceDashboard
//   pages, which showed the same comparison twice). Booking value from the booking list, set against
//   the revenue target saved on each project. Cancelled bookings are left out.

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box, Grid, Card, CardContent, CardHeader, Typography,
  IconButton, Alert, Stack, Tooltip, LinearProgress,
  Skeleton, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow,
  useTheme, alpha,
} from '@mui/material';
import {
  TrendingUp, Refresh, MonetizationOn, CheckCircle, Assessment,
  Business, CompareArrows,
} from '@mui/icons-material';
import {
  BarChart as RechartsBarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  Legend, ResponsiveContainer,
} from 'recharts';

import { useAuth } from '../../context/AuthContext';
import { salesAPI, projectAPI } from '../../services/api';
import { formatCurrency, fmtCurrency } from '../../utils/formatters';
import { useProjectContext } from '../../context/ProjectContext';
import { KPICard, FilterBar } from '../../components/common';
import { withTabParam } from './AnalyticsTabs';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

// Most bookings the server is asked for in one go.
const LIST_LIMIT = 5000;

const TIME_PERIODS = [
  { value: 'all', label: 'All time' },
  { value: '30',  label: 'Last 30 days' },
  { value: '90',  label: 'Last 3 months' },
  { value: '180', label: 'Last 6 months' },
  { value: '365', label: 'Last year' },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const generateDateRange = (period) => {
  if (!period || period === 'all') return { startDate: null, endDate: null };
  const days = parseInt(period, 10);
  if (isNaN(days)) return { startDate: null, endDate: null };
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(endDate.getDate() - days);
  return { startDate, endDate };
};

const periodLabel = (period) => (TIME_PERIODS.find(p => p.value === period)?.label || 'All time').toLowerCase();

const overUnder = (amount) => {
  if (!amount) return 'On target';
  return `${formatCurrency(Math.abs(amount))} ${amount > 0 ? 'over' : 'under'}`;
};

const ChartTooltipContent = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <Card sx={{ p: 1.5, minWidth: 160 }} elevation={3}>
      <Typography variant="caption" color="text.secondary" gutterBottom display="block">{label}</Typography>
      {payload.map((p, i) => (
        <Box key={i} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
          <Typography variant="caption" sx={{ color: p.color }}>{p.name}</Typography>
          <Typography variant="caption" sx={{ fontWeight: 600 }}>{formatCurrency(p.value)}</Typography>
        </Box>
      ))}
    </Card>
  );
};

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const TargetVsAchievementTab = () => {
  const { canAccess } = useAuth();
  const theme = useTheme();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeProjectId } = useProjectContext();

  const [salesData, setSalesData] = useState([]);
  const [totalOnServer, setTotalOnServer] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [filters, setFilters] = useState({
    period: searchParams.get('period') || 'all',
    project: searchParams.get('project') || activeProjectId || '',
  });

  const canView = canAccess?.viewFinancials ? canAccess.viewFinancials() : false;

  const fetchData = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true);
      setError(null);

      const dateRange = generateDateRange(filters.period);
      const queryParams = {
        limit: LIST_LIMIT,
        project: filters.project || undefined,
        dateFrom: dateRange.startDate?.toISOString() || undefined,
        dateTo: dateRange.endDate?.toISOString() || undefined,
        sortBy: 'bookingDate',
        sortOrder: 'desc',
      };
      Object.keys(queryParams).forEach(k => queryParams[k] === undefined && delete queryParams[k]);

      const [salesResult, projectsResult] = await Promise.allSettled([
        salesAPI.getSales(queryParams),
        projectAPI.getProjects(),
      ]);

      if (salesResult.status === 'fulfilled') {
        const resp = salesResult.value.data;
        setSalesData(resp.data || []);
        setTotalOnServer(resp.pagination?.total ?? null);
      } else {
        setSalesData([]);
        setTotalOnServer(null);
        setError('Could not load bookings. Check your connection and try again.');
      }

      if (projectsResult.status === 'fulfilled') {
        const d = projectsResult.value.data?.data || projectsResult.value.data || [];
        setProjects(Array.isArray(d) ? d : []);
      } else {
        setProjects([]);
        setError('Could not load projects. Check your connection and try again.');
      }
    } finally {
      setLoading(false);
      if (showRefreshing) setRefreshing(false);
    }
  }, [filters.period, filters.project]);

  useEffect(() => { if (canView) fetchData(); }, [fetchData, canView]);

  useEffect(() => {
    setSearchParams((prev) => withTabParam(prev, {
      period: filters.period !== 'all' ? filters.period : '',
      project: filters.project,
    }), { replace: true });
  }, [filters.period, filters.project, setSearchParams]);

  const handleFilterChange = (key, value) => setFilters(prev => ({ ...prev, [key]: value }));
  const clearFilters = () => setFilters({ period: 'all', project: '' });

  // Target vs achievement per project
  const projectPerf = useMemo(() => {
    const actualMap = {};
    salesData.forEach(sale => {
      if (sale.status === 'Cancelled') return;
      const id = sale.project?._id || sale.project || 'none';
      if (!actualMap[id]) actualMap[id] = { value: 0, bookings: 0 };
      actualMap[id].value += sale.salePrice || 0;
      actualMap[id].bookings += 1;
    });

    return projects
      .filter(p => !filters.project || p._id === filters.project)
      .map((p) => {
        const actual = actualMap[p._id] || { value: 0, bookings: 0 };
        const target = p.targetRevenue || 0;
        return {
          id: p._id,
          name: p.name,
          city: p.location?.city || '—',
          totalUnits: p.totalUnits || 0,
          target,
          actual: actual.value,
          bookings: actual.bookings,
          achievement: target > 0 ? (actual.value / target) * 100 : null,
          variance: target > 0 ? actual.value - target : null,
        };
      })
      .sort((a, b) => b.actual - a.actual);
  }, [salesData, projects, filters.project]);

  const totals = useMemo(() => {
    const withTarget = projectPerf.filter(p => p.target > 0);
    const target = withTarget.reduce((s, p) => s + p.target, 0);
    const actualAgainstTarget = withTarget.reduce((s, p) => s + p.actual, 0);
    return {
      target,
      actual: projectPerf.reduce((s, p) => s + p.actual, 0),
      actualAgainstTarget,
      bookings: projectPerf.reduce((s, p) => s + p.bookings, 0),
      units: projectPerf.reduce((s, p) => s + p.totalUnits, 0),
      achievement: target > 0 ? (actualAgainstTarget / target) * 100 : null,
      variance: target > 0 ? actualAgainstTarget - target : null,
      withoutTarget: projectPerf.length - withTarget.length,
    };
  }, [projectPerf]);

  const truncated = totalOnServer != null && totalOnServer > salesData.length;
  const chartData = projectPerf.filter(p => p.target > 0 || p.actual > 0).slice(0, 12);
  const inPeriod = periodLabel(filters.period);

  const filterConfig = [
    { key: 'period', type: 'select', label: 'Bookings made in', options: TIME_PERIODS },
    { key: 'project', type: 'select', label: 'Project', options: projects.map(p => ({ value: p._id, label: p.name })) },
  ];

  if (!canView) {
    return <Alert severity="info">Your role does not include financial reports.</Alert>;
  }

  return (
    <Box>
      {refreshing && <LinearProgress sx={{ mb: 2, borderRadius: 1 }} />}

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>
      )}

      <Stack direction="row" alignItems="flex-start" spacing={1}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <FilterBar
            filters={filterConfig}
            values={filters}
            onChange={handleFilterChange}
            onClear={clearFilters}
          />
        </Box>
        <Tooltip title="Refresh">
          <span>
            <IconButton onClick={() => fetchData(true)} disabled={refreshing} aria-label="Refresh">
              <Refresh />
            </IconButton>
          </span>
        </Tooltip>
      </Stack>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Booking value ({inPeriod}, cancelled bookings left out) against the revenue target saved on each project.
        The target is for the whole project, not for the period.
      </Typography>

      {truncated && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          There are {totalOnServer.toLocaleString('en-IN')} bookings for this selection and only the
          latest {salesData.length.toLocaleString('en-IN')} are counted here. Choose one project or a shorter period for exact figures.
        </Alert>
      )}

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Target" value={fmtCurrency(totals.target)} icon={Assessment} color="primary" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Booking value" value={fmtCurrency(totals.actual)} icon={MonetizationOn} color="success" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard
            title="Achievement"
            value={totals.achievement == null ? 'No target set' : `${totals.achievement.toFixed(1)}%`}
            icon={CheckCircle} color="warning" loading={loading}
          />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard
            title="Over / under target"
            value={totals.variance == null ? '—' : `${totals.variance >= 0 ? '+' : '−'}${fmtCurrency(Math.abs(totals.variance))}`}
            icon={CompareArrows} color={totals.variance != null && totals.variance >= 0 ? 'success' : 'error'} loading={loading}
          />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Bookings" value={totals.bookings} icon={TrendingUp} color="info" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Total units" value={totals.units} icon={Business} color="secondary" loading={loading} />
        </Grid>
      </Grid>

      {!loading && totals.withoutTarget > 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {totals.withoutTarget} project{totals.withoutTarget !== 1 ? 's have' : ' has'} no revenue target saved,
          so {totals.withoutTarget !== 1 ? 'they are' : 'it is'} left out of achievement. Add the target on the project to include it.
        </Alert>
      )}

      {loading ? <Skeleton variant="rounded" height={400} /> : (
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <Card variant="outlined">
              <CardHeader title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Target vs booking value by project — bookings {inPeriod}</Typography>} />
              <CardContent sx={{ height: 360 }}>
                {chartData.length === 0 ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                    <Typography color="text.secondary">No project has a revenue target or a booking in this period.</Typography>
                  </Box>
                ) : (
                  <ResponsiveContainer>
                    <RechartsBarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke={alpha(theme.palette.divider, 0.5)} />
                      <XAxis dataKey="name" stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} />
                      <YAxis stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} tickFormatter={(v) => fmtCurrency(v)} width={70} />
                      <RechartsTooltip content={<ChartTooltipContent />} />
                      <Legend />
                      <Bar dataKey="target" name="Target" fill={alpha(theme.palette.grey[500], 0.3)} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="actual" name="Booking value" fill={theme.palette.success.main} radius={[4, 4, 0, 0]} />
                    </RechartsBarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12}>
            <Card variant="outlined">
              <CardHeader title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Target vs achievement — project by project</Typography>} />
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Project</TableCell>
                      <TableCell>City</TableCell>
                      <TableCell align="right">Total units</TableCell>
                      <TableCell align="right">Bookings</TableCell>
                      <TableCell align="right">Target</TableCell>
                      <TableCell align="right">Booking value</TableCell>
                      <TableCell align="right">Over / under target</TableCell>
                      <TableCell align="right">Achievement</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {projectPerf.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} sx={{ textAlign: 'center', py: 4 }}>
                          <Typography color="text.secondary">No projects have been added yet.</Typography>
                        </TableCell>
                      </TableRow>
                    ) : projectPerf.map((p) => (
                      <TableRow key={p.id} hover>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{p.name}</Typography>
                        </TableCell>
                        <TableCell>{p.city}</TableCell>
                        <TableCell align="right">{p.totalUnits}</TableCell>
                        <TableCell align="right">{p.bookings}</TableCell>
                        <TableCell align="right" sx={{ color: 'text.secondary' }}>{p.target > 0 ? formatCurrency(p.target) : 'No target set'}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>{formatCurrency(p.actual)}</TableCell>
                        <TableCell align="right" sx={{ color: p.variance == null ? 'text.secondary' : p.variance >= 0 ? 'success.main' : 'error.main' }}>
                          {p.variance == null ? '—' : overUnder(p.variance)}
                        </TableCell>
                        <TableCell align="right">
                          {p.achievement == null ? '—' : (
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 1 }}>
                              <Box sx={{ width: 60, mr: 1 }}>
                                <LinearProgress
                                  variant="determinate"
                                  value={Math.min(p.achievement, 100)}
                                  color={p.achievement >= 100 ? 'success' : p.achievement >= 50 ? 'warning' : 'error'}
                                  sx={{ height: 6, borderRadius: 3 }}
                                />
                              </Box>
                              <Typography variant="caption" sx={{ fontWeight: 600, minWidth: 36, textAlign: 'right' }}>
                                {p.achievement.toFixed(1)}%
                              </Typography>
                            </Box>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Card>
          </Grid>
        </Grid>
      )}
    </Box>
  );
};

export default TargetVsAchievementTab;
