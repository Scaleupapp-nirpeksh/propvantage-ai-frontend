// File: src/pages/analytics/SalesBookingsTab.js
// Description: Sales › Bookings tab (was the SalesAnalytics page). Every figure is counted from the
//   booking list the server returns for the chosen period, project and salesperson.

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box, Grid, Card, CardContent, CardHeader, Typography,
  IconButton, Avatar, Alert, Stack, Tooltip,
  LinearProgress, Skeleton,
  useTheme, alpha,
  CircularProgress, Table, TableHead, TableBody, TableRow, TableCell,
} from '@mui/material';
import {
  TrendingUp, Refresh, MonetizationOn, CheckCircle, Assessment,
  Business, EmojiEvents,
} from '@mui/icons-material';
import {
  BarChart as RechartsBarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  Legend, ResponsiveContainer, PieChart as RechartsPieChart,
  Pie, Cell, ComposedChart, Line,
} from 'recharts';

import { useAuth } from '../../context/AuthContext';
import { salesAPI, projectAPI, userAPI, analyticsAPI } from '../../services/api';
import { formatCurrency, fmtCurrency } from '../../utils/formatters';
import { KPICard, FilterBar } from '../../components/common';
import { withTabParam } from './AnalyticsTabs';
import { useProjectContext } from '../../context/ProjectContext';
import { CHART_COLORS } from '../../constants/statusConfig';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

// Most bookings the server is asked for in one go.
const LIST_LIMIT = 1000;

const TIME_PERIODS = [
  { value: 'all', label: 'All time' },
  { value: '7',   label: 'Last 7 days' },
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

const getMonthLabel = (dateStr) => {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
};

const getWeekLabel = (dateStr) => {
  const d = new Date(dateStr);
  const ws = new Date(d);
  ws.setDate(d.getDate() - d.getDay());
  return ws.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

const getDayLabel = (dateStr) => {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

const periodLabel = (period) => (TIME_PERIODS.find(p => p.value === period)?.label || 'All time').toLowerCase();

const SectionTitle = ({ children }) => (
  <Typography variant="h6" sx={{ fontWeight: 700, mt: 4, mb: 2 }}>{children}</Typography>
);

const getSalespersonName = (sale) => {
  const sp = sale?.salesPerson;
  if (!sp) return 'Unassigned';
  return `${sp.firstName || ''} ${sp.lastName || ''}`.trim() || 'Unassigned';
};

// ---------------------------------------------------------------------------
// Chart tooltip
// ---------------------------------------------------------------------------

const ChartTooltipContent = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <Card sx={{ p: 1.5, minWidth: 160 }} elevation={3}>
      <Typography variant="caption" color="text.secondary" gutterBottom display="block">{label}</Typography>
      {payload.map((p, i) => (
        <Box key={i} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
          <Typography variant="caption" sx={{ color: p.color }}>{p.name}</Typography>
          <Typography variant="caption" sx={{ fontWeight: 600 }}>
            {p.name.toLowerCase().includes('value') ? formatCurrency(p.value) : p.value}
          </Typography>
        </Box>
      ))}
    </Card>
  );
};

// ---------------------------------------------------------------------------
// Overview Tab — trend chart + status pie
// ---------------------------------------------------------------------------

const OverviewTab = ({ salesData, period, loading }) => {
  const theme = useTheme();

  const trendData = useMemo(() => {
    const grouped = {};
    const periodDays = parseInt(period) || 999;
    // The list arrives newest first; the chart reads oldest to newest.
    [...salesData].reverse().forEach(item => {
      const dateStr = item.bookingDate || item.createdAt;
      let key;
      if (periodDays <= 30) key = getDayLabel(dateStr);
      else if (periodDays <= 180) key = getWeekLabel(dateStr);
      else key = getMonthLabel(dateStr);
      if (!grouped[key]) grouped[key] = { period: key, sales: 0, revenue: 0 };
      grouped[key].sales += 1;
      grouped[key].revenue += item.salePrice || 0;
    });
    return Object.values(grouped);
  }, [salesData, period]);

  const statusBreakdown = useMemo(() => {
    const counts = {};
    salesData.forEach(s => { counts[s.status || 'Not set'] = (counts[s.status || 'Not set'] || 0) + 1; });
    return Object.entries(counts).map(([name, value], i) => ({
      name, value, fill: CHART_COLORS[i % CHART_COLORS.length],
    }));
  }, [salesData]);

  if (loading) {
    return (
      <Grid container spacing={3}>
        <Grid item xs={12} md={8}><Skeleton variant="rounded" height={380} /></Grid>
        <Grid item xs={12} md={4}><Skeleton variant="rounded" height={380} /></Grid>
      </Grid>
    );
  }

  return (
    <Grid container spacing={3}>
      <Grid item xs={12} md={8}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardHeader
            title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Bookings and booking value — {periodLabel(period)}</Typography>}
            subheader="Bars show booking value, the line shows number of bookings"
            subheaderTypographyProps={{ variant: 'caption' }}
          />
          <CardContent sx={{ height: 340 }}>
            {trendData.length === 0 ? (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <Typography color="text.secondary">No bookings in this period.</Typography>
              </Box>
            ) : (
              <ResponsiveContainer>
                <ComposedChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={alpha(theme.palette.divider, 0.5)} />
                  <XAxis dataKey="period" stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="value" stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} tickFormatter={(v) => fmtCurrency(v)} width={70} />
                  <YAxis yAxisId="count" orientation="right" allowDecimals={false} stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} />
                  <RechartsTooltip content={<ChartTooltipContent />} />
                  <Legend />
                  <Bar yAxisId="value" dataKey="revenue" name="Booking value" fill={alpha(theme.palette.success.main, 0.7)} radius={[3, 3, 0, 0]} />
                  <Line yAxisId="count" type="monotone" dataKey="sales" name="Bookings" stroke={theme.palette.primary.main} strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </Grid>

      <Grid item xs={12} md={4}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardHeader title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Bookings by stage — {periodLabel(period)}</Typography>} />
          <CardContent>
            {statusBreakdown.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <Typography color="text.secondary">No bookings in this period.</Typography>
              </Box>
            ) : (
              <>
                <Box sx={{ height: 220 }}>
                  <ResponsiveContainer>
                    <RechartsPieChart>
                      <Pie data={statusBreakdown} cx="50%" cy="50%" outerRadius={80} dataKey="value"
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                        {statusBreakdown.map((e, i) => <Cell key={i} fill={e.fill} />)}
                      </Pie>
                      <RechartsTooltip />
                    </RechartsPieChart>
                  </ResponsiveContainer>
                </Box>
                <Stack spacing={0.75} sx={{ mt: 1 }}>
                  {statusBreakdown.map(s => (
                    <Box key={s.name} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: s.fill }} />
                        <Typography variant="caption">{s.name}</Typography>
                      </Box>
                      <Typography variant="caption" sx={{ fontWeight: 600 }}>{s.value}</Typography>
                    </Box>
                  ))}
                </Stack>
              </>
            )}
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
};

// ---------------------------------------------------------------------------
// Team Performance Tab
// ---------------------------------------------------------------------------

const TeamPerformanceTab = ({ salesData, period, loading }) => {
  const theme = useTheme();

  const performers = useMemo(() => {
    const map = {};
    salesData.forEach(sale => {
      const id = sale.salesPerson?._id || 'unassigned';
      const name = getSalespersonName(sale);
      if (!map[id]) map[id] = { id, name, sales: 0, revenue: 0, completed: 0 };
      map[id].sales += 1;
      map[id].revenue += sale.salePrice || 0;
      if (sale.status === 'Completed') map[id].completed += 1;
    });
    return Object.values(map)
      .map(p => ({ ...p, avg: p.sales > 0 ? p.revenue / p.sales : 0, rate: p.sales > 0 ? ((p.completed / p.sales) * 100) : 0 }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [salesData]);

  if (loading) return <Skeleton variant="rounded" height={400} />;

  return (
    <Grid container spacing={3}>
      {/* Bar chart */}
      <Grid item xs={12} md={8}>
        <Card variant="outlined">
          <CardHeader title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Booking value by salesperson — {periodLabel(period)}</Typography>} />
          <CardContent sx={{ height: 380 }}>
            {performers.length === 0 ? (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <Typography color="text.secondary">No bookings in this period.</Typography>
              </Box>
            ) : (
              <ResponsiveContainer>
                <RechartsBarChart data={performers.slice(0, 10)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke={alpha(theme.palette.divider, 0.5)} />
                  <XAxis type="number" stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} tickFormatter={(v) => fmtCurrency(v)} />
                  <YAxis type="category" dataKey="name" width={120} stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} />
                  <RechartsTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="revenue" name="Booking value" fill={theme.palette.primary.main} radius={[0, 4, 4, 0]} />
                </RechartsBarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </Grid>

      {/* Rankings */}
      <Grid item xs={12} md={4}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardHeader title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Top 10 by booking value</Typography>} />
          <CardContent sx={{ p: 0, maxHeight: 420, overflow: 'auto' }}>
            {performers.slice(0, 10).map((p, i) => (
              <Box key={p.id} sx={{ px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 0.5 }}>
                  <Avatar sx={{ width: 28, height: 28, fontSize: '0.75rem', bgcolor: i < 3 ? 'primary.main' : 'grey.400' }}>
                    {i < 3 ? <EmojiEvents sx={{ fontSize: 16 }} /> : i + 1}
                  </Avatar>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{p.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{p.sales} booking{p.sales !== 1 ? 's' : ''} &middot; {p.completed} completed</Typography>
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', pl: 5.5 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700, color: 'primary.main' }}>{formatCurrency(p.revenue)}</Typography>
                  <Typography variant="caption" color="text.secondary">Average: {formatCurrency(p.avg)}</Typography>
                </Box>
              </Box>
            ))}
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
};

// ---------------------------------------------------------------------------
// Project Breakdown Tab
// ---------------------------------------------------------------------------

const ProjectBreakdownTab = ({ salesData, period, loading }) => {
  const theme = useTheme();

  const projectData = useMemo(() => {
    const map = {};
    salesData.forEach(sale => {
      const id = sale.project?._id || 'unknown';
      const name = sale.project?.name || 'Project not set';
      if (!map[id]) map[id] = { id, name, sales: 0, revenue: 0, completed: 0 };
      map[id].sales += 1;
      map[id].revenue += sale.salePrice || 0;
      if (sale.status === 'Completed') map[id].completed += 1;
    });
    return Object.values(map)
      .map(p => ({ ...p, avg: p.sales > 0 ? p.revenue / p.sales : 0, fill: CHART_COLORS[Object.keys(map).indexOf(p.id) % CHART_COLORS.length] }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [salesData]);

  if (loading) return <Skeleton variant="rounded" height={400} />;

  return (
    <Grid container spacing={3}>
      {/* Bar chart */}
      <Grid item xs={12} md={7}>
        <Card variant="outlined">
          <CardHeader title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Booking value by project — {periodLabel(period)}</Typography>} />
          <CardContent sx={{ height: 380 }}>
            {projectData.length === 0 ? (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <Typography color="text.secondary">No bookings in this period.</Typography>
              </Box>
            ) : (
              <ResponsiveContainer>
                <RechartsBarChart data={projectData.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" stroke={alpha(theme.palette.divider, 0.5)} />
                  <XAxis dataKey="name" stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} />
                  <YAxis stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} tickFormatter={(v) => fmtCurrency(v)} width={70} />
                  <RechartsTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="revenue" name="Booking value" radius={[4, 4, 0, 0]}>
                    {projectData.slice(0, 10).map((e, i) => <Cell key={i} fill={e.fill} />)}
                  </Bar>
                </RechartsBarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </Grid>

      {/* Pie chart */}
      <Grid item xs={12} md={5}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardHeader title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Share of booking value by project</Typography>} />
          <CardContent>
            {projectData.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <Typography color="text.secondary">No bookings in this period.</Typography>
              </Box>
            ) : (
              <>
                <Box sx={{ height: 220 }}>
                  <ResponsiveContainer>
                    <RechartsPieChart>
                      <Pie data={projectData} cx="50%" cy="50%" outerRadius={80} dataKey="revenue"
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                        {projectData.map((e, i) => <Cell key={i} fill={e.fill} />)}
                      </Pie>
                      <RechartsTooltip formatter={(v) => formatCurrency(v)} />
                    </RechartsPieChart>
                  </ResponsiveContainer>
                </Box>
                <Stack spacing={0.75} sx={{ mt: 1 }}>
                  {projectData.map(p => (
                    <Box key={p.id} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: p.fill }} />
                        <Typography variant="caption">{p.name}</Typography>
                      </Box>
                      <Typography variant="caption" sx={{ fontWeight: 600 }}>{formatCurrency(p.revenue)}</Typography>
                    </Box>
                  ))}
                </Stack>
              </>
            )}
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
};

// ---------------------------------------------------------------------------
// Channel Partner Tab
// ---------------------------------------------------------------------------

function ChannelPartnerTab({ period, project }) {
  const theme = useTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    const range = generateDateRange(period);
    const params = {};
    if (range.startDate && range.endDate) {
      params.dateFrom = range.startDate.toISOString();
      params.dateTo = range.endDate.toISOString();
    }
    if (project) params.project = project;
    analyticsAPI
      .getChannelPartnerVolume(params)
      .then((res) => { if (!cancelled) setData(res.data?.data || null); })
      .catch(() => { if (!cancelled) { setData(null); setError(true); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [period, project]);

  if (loading) return <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>;

  if (error) {
    return <Alert severity="error" sx={{ mt: 1 }}>Could not load channel partner bookings. Check your connection and try again.</Alert>;
  }

  const hasCP = data?.sales?.channelPartner?.count > 0;
  if (!hasCP) {
    return <Alert severity="info" sx={{ mt: 1 }}>No bookings came through channel partners in this period.</Alert>;
  }

  const CATEGORY_LABELS = {
    broker_firm: 'Broker Firm',
    individual_agent: 'Individual Agent',
    corporate: 'Corporate',
    digital_aggregator: 'Digital Aggregator',
  };
  const fmtCr = (n) => `₹${(Number(n || 0) / 10000000).toFixed(2)} Cr`;
  const splitData = [
    { name: 'Direct', value: data.sales?.direct?.revenue, fill: theme.palette.grey[500] },
    { name: 'Channel Partner', value: data.sales?.channelPartner?.revenue, fill: theme.palette.primary.main },
  ];
  const categoryData = (data.byCategory || []).map((c) => ({
    name: CATEGORY_LABELS[c.category] || c.category,
    revenue: c.revenue,
  }));

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} md={4}>
        <Card variant="outlined"><CardContent>
          <Typography variant="subtitle2" color="text.secondary">Direct vs channel partner — booking value</Typography>
          <ResponsiveContainer width="100%" height={240}>
            <RechartsPieChart>
              <Pie data={splitData} cx="50%" cy="50%" outerRadius={80} dataKey="value"
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                {splitData.map((e) => <Cell key={e.name} fill={e.fill} />)}
              </Pie>
              <RechartsTooltip formatter={(v) => fmtCr(v)} />
            </RechartsPieChart>
          </ResponsiveContainer>
        </CardContent></Card>
      </Grid>
      <Grid item xs={12} md={4}>
        <Card variant="outlined"><CardContent>
          <Typography variant="subtitle2" color="text.secondary">Bookings through channel partners</Typography>
          <Typography variant="h4" sx={{ mt: 1 }}>{data.sales?.channelPartner?.count}</Typography>
          <Typography variant="body2" color="text.secondary">{fmtCr(data.sales?.channelPartner?.revenue)} booking value</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {data.sales?.cpSharePct}% of total booking value
          </Typography>
        </CardContent></Card>
      </Grid>
      <Grid item xs={12} md={4}>
        <Card variant="outlined"><CardContent>
          <Typography variant="subtitle2" color="text.secondary">Average booking value</Typography>
          <Typography variant="body2" sx={{ mt: 1 }}>Direct: {fmtCr(data.avgDealSize?.direct)}</Typography>
          <Typography variant="body2">Channel Partner: {fmtCr(data.avgDealSize?.channelPartner)}</Typography>
        </CardContent></Card>
      </Grid>
      <Grid item xs={12} md={6}>
        <Card variant="outlined"><CardContent>
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>Booking value by channel partner category</Typography>
          <ResponsiveContainer width="100%" height={260}>
            <RechartsBarChart data={categoryData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={(v) => `${(v / 10000000).toFixed(0)}Cr`} tick={{ fontSize: 11 }} />
              <RechartsTooltip formatter={(v) => fmtCr(v)} />
              <Bar dataKey="revenue" name="Booking value" fill={theme.palette.primary.main} radius={[4, 4, 0, 0]} />
            </RechartsBarChart>
          </ResponsiveContainer>
        </CardContent></Card>
      </Grid>
      <Grid item xs={12} md={6}>
        <Card variant="outlined"><CardContent>
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>By channel partner firm</Typography>
          <Table size="small">
            <TableHead><TableRow>
              <TableCell>Firm</TableCell><TableCell>Category</TableCell>
              <TableCell align="right">Bookings</TableCell><TableCell align="right">Booking value</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {(data.byFirm || []).map((r) => (
                <TableRow key={r.channelPartnerId}>
                  <TableCell>{r.firmName}</TableCell>
                  <TableCell>{CATEGORY_LABELS[r.category] || r.category}</TableCell>
                  <TableCell align="right">{r.sales}</TableCell>
                  <TableCell align="right">{fmtCr(r.revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent></Card>
      </Grid>
    </Grid>
  );
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------

const SalesBookingsTab = () => {
  const { canAccess } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeProjectId } = useProjectContext();

  const [salesData, setSalesData] = useState([]);
  const [apiStats, setApiStats] = useState(null);
  const [totalOnServer, setTotalOnServer] = useState(null);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [filters, setFilters] = useState({
    search: '',
    period: searchParams.get('period') || 'all',
    project: searchParams.get('project') || activeProjectId || '',
    salesperson: searchParams.get('salesperson') || '',
  });

  const canView = canAccess?.salesReports ? canAccess.salesReports() : false;

  // ---------------------------------------------------------------------------
  // Fetch data
  // ---------------------------------------------------------------------------

  const fetchData = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true);
      setError(null);

      const dateRange = generateDateRange(filters.period);
      const queryParams = {
        limit: LIST_LIMIT,
        project: filters.project || undefined,
        salesperson: filters.salesperson || undefined,
        dateFrom: dateRange.startDate?.toISOString() || undefined,
        dateTo: dateRange.endDate?.toISOString() || undefined,
        sortBy: 'bookingDate',
        sortOrder: 'desc',
      };
      Object.keys(queryParams).forEach(k => queryParams[k] === undefined && delete queryParams[k]);

      const [salesResult, projectsResult, usersResult] = await Promise.allSettled([
        salesAPI.getSales(queryParams),
        projectAPI.getProjects(),
        canAccess?.userManagement?.() ? userAPI.getUsers() : Promise.resolve({ data: { data: [] } }),
      ]);

      if (salesResult.status === 'fulfilled') {
        const resp = salesResult.value.data;
        setSalesData(resp.data || []);
        setApiStats(resp.stats || null);
        setTotalOnServer(resp.pagination?.total ?? null);
      } else {
        setSalesData([]);
        setApiStats(null);
        setTotalOnServer(null);
        setError('Could not load bookings. Check your connection and try again.');
      }

      if (projectsResult.status === 'fulfilled') {
        const d = projectsResult.value.data?.data || projectsResult.value.data || [];
        setProjects(Array.isArray(d) ? d : []);
      }

      if (usersResult.status === 'fulfilled') {
        const raw = usersResult.value.data?.data;
        const d = raw?.users || raw || [];
        setUsers(Array.isArray(d) ? d : []);
      }

      setLoading(false);
    } catch (err) {
      setError('Could not load bookings. Check your connection and try again.');
      setLoading(false);
    } finally {
      if (showRefreshing) setRefreshing(false);
    }
  }, [filters.period, filters.project, filters.salesperson, canAccess]);

  useEffect(() => { if (canView) fetchData(); }, [fetchData, canView]);

  useEffect(() => {
    setSearchParams((prev) => withTabParam(prev, {
      period: filters.period !== 'all' ? filters.period : '',
      project: filters.project,
      salesperson: filters.salesperson,
    }), { replace: true });
  }, [filters.period, filters.project, filters.salesperson, setSearchParams]);

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------

  const handleFilterChange = (key, value) => setFilters(prev => ({ ...prev, [key]: value }));
  const clearFilters = () => setFilters({ search: '', period: 'all', project: '', salesperson: '' });

  // Search filter (client-side)
  const filteredSales = useMemo(() => {
    if (!filters.search) return salesData;
    const q = filters.search.toLowerCase();
    return salesData.filter(s =>
      getSalespersonName(s).toLowerCase().includes(q) ||
      (s.project?.name || '').toLowerCase().includes(q) ||
      (s.unit?.unitNumber || '').toLowerCase().includes(q) ||
      (s.lead?.firstName || '').toLowerCase().includes(q) ||
      (s.lead?.lastName || '').toLowerCase().includes(q)
    );
  }, [salesData, filters.search]);

  // The server sends at most LIST_LIMIT bookings. When there are more, the totals come from the
  // server's own count and sum; the charts below cover the latest LIST_LIMIT only.
  const truncated = !filters.search && totalOnServer != null && totalOnServer > salesData.length;

  // KPIs
  const listRevenue = filteredSales.reduce((s, sale) => s + (sale.salePrice || 0), 0);
  const totalSales = truncated ? totalOnServer : filteredSales.length;
  const totalRevenue = truncated && apiStats?.totalRevenue ? apiStats.totalRevenue : listRevenue;
  const avgValue = totalSales > 0 ? totalRevenue / totalSales : 0;
  const completedCount = filteredSales.filter(s => s.status === 'Completed').length;

  // Top project
  const topProject = useMemo(() => {
    const map = {};
    filteredSales.forEach(s => {
      const name = s.project?.name || 'Project not set';
      map[name] = (map[name] || 0) + (s.salePrice || 0);
    });
    const entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
    return entries.length > 0 ? entries[0][0] : '—';
  }, [filteredSales]);

  // Top salesperson
  const topSalesperson = useMemo(() => {
    const map = {};
    filteredSales.forEach(s => {
      const name = getSalespersonName(s);
      map[name] = (map[name] || 0) + (s.salePrice || 0);
    });
    const entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
    return entries.length > 0 ? entries[0][0] : '—';
  }, [filteredSales]);

  // FilterBar config
  const salespeople = users.filter(u => u.role?.includes('Sales'));
  const filterConfig = [
    { key: 'search', type: 'search', label: 'Search', placeholder: 'Search by customer, unit, project or salesperson' },
    { key: 'period', type: 'select', label: 'Period', options: TIME_PERIODS },
    { key: 'project', type: 'select', label: 'Project', options: projects.map(p => ({ value: p._id, label: p.name })) },
    ...(salespeople.length > 0 ? [{
      key: 'salesperson', type: 'select', label: 'Salesperson',
      options: salespeople.map(u => ({ value: u._id, label: `${u.firstName} ${u.lastName}` })),
    }] : []),
  ];

  if (!canView) {
    return <Alert severity="info">Your role does not include sales reports.</Alert>;
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <Box>
      {refreshing && <LinearProgress sx={{ mb: 2, borderRadius: 1 }} />}

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>
      )}

      {/* Filters */}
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

      {truncated && (
        <Alert severity="info" sx={{ mb: 2 }}>
          There are {totalOnServer.toLocaleString('en-IN')} bookings for this selection. The number of bookings and
          the booking value below cover all of them; the charts and rankings cover the latest {salesData.length.toLocaleString('en-IN')}.
          Choose a shorter period or one project to see everything.
        </Alert>
      )}

      {/* KPI Cards */}
      <Grid container spacing={2} sx={{ mb: 3, mt: 0 }}>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Bookings" value={totalSales} icon={Assessment} color="primary" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Booking value" value={fmtCurrency(totalRevenue)} icon={MonetizationOn} color="success" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Average booking value" value={fmtCurrency(avgValue)} icon={TrendingUp} color="info" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Completed bookings" value={completedCount} icon={CheckCircle} color="warning" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Top project by value" value={topProject} icon={Business} color="secondary" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Top salesperson by value" value={topSalesperson} icon={EmojiEvents} color="primary" loading={loading} />
        </Grid>
      </Grid>

      <OverviewTab salesData={filteredSales} period={filters.period} loading={loading} />

      <SectionTitle>By salesperson</SectionTitle>
      <TeamPerformanceTab salesData={filteredSales} period={filters.period} loading={loading} />

      <SectionTitle>By project</SectionTitle>
      <ProjectBreakdownTab salesData={filteredSales} period={filters.period} loading={loading} />

      <SectionTitle>Direct vs channel partner</SectionTitle>
      <ChannelPartnerTab period={filters.period} project={filters.project} />
    </Box>
  );
};

export default SalesBookingsTab;
