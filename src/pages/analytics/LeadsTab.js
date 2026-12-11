// File: src/pages/analytics/LeadsTab.js
// Description: Leads & channel partners › Leads tab (was the LeadAnalytics page). Every figure is counted
//   from the lead list the server returns; the period is applied here on the date each lead was added.

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box, Grid, Card, CardContent, CardHeader, Typography,
  IconButton, Alert, Stack, Tooltip, LinearProgress,
  Skeleton, ToggleButton, ToggleButtonGroup, Avatar,
  useTheme, alpha,
  CircularProgress, Table, TableHead, TableBody, TableRow, TableCell,
} from '@mui/material';
import {
  TrendingUp, Refresh, People, Person, Business, Analytics,
  EmojiEvents, CheckCircle, Assessment,
} from '@mui/icons-material';
import {
  BarChart as RechartsBarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  Legend, ResponsiveContainer, PieChart as RechartsPieChart,
  Pie, Cell,
} from 'recharts';

import { useAuth } from '../../context/AuthContext';
import { leadAPI, projectAPI, analyticsAPI } from '../../services/api';
import { KPICard, FilterBar } from '../../components/common';
import { withTabParam } from './AnalyticsTabs';
import { CHART_COLORS } from '../../constants/statusConfig';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const TIME_PERIODS = [
  { value: 'all', label: 'All time' },
  { value: '7',   label: 'Last 7 days' },
  { value: '30',  label: 'Last 30 days' },
  { value: '90',  label: 'Last 3 months' },
  { value: '180', label: 'Last 6 months' },
  { value: '365', label: 'Last year' },
];

// Most leads the server is asked for in one go.
const LIST_LIMIT = 1000;

// The product's default lead stages, in pipeline order.
const PIPELINE_STAGES = ['New', 'Qualified', 'Site Visit Completed', 'Negotiating', 'Booked', 'Lost', 'Revived'];
// A lead counts as qualified once it has reached Qualified or any later stage.
const QUALIFIED_STAGES = ['Qualified', 'Site Visit Completed', 'Negotiating', 'Booked'];

const periodLabel = (period) => (TIME_PERIODS.find(p => p.value === period)?.label || 'All time').toLowerCase();

const SectionTitle = ({ children }) => (
  <Typography variant="h6" sx={{ fontWeight: 700, mt: 4, mb: 2 }}>{children}</Typography>
);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

const getAssigneeName = (lead) => {
  const a = lead?.assignedTo;
  if (!a) return 'Unassigned';
  return `${a.firstName || ''} ${a.lastName || ''}`.trim() || 'Unassigned';
};

// ---------------------------------------------------------------------------
// Chart tooltip
// ---------------------------------------------------------------------------

const ChartTooltipContent = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <Card sx={{ p: 1.5, minWidth: 140 }} elevation={3}>
      <Typography variant="caption" color="text.secondary" gutterBottom display="block">{label}</Typography>
      {payload.map((p, i) => (
        <Box key={i} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
          <Typography variant="caption" sx={{ color: p.color }}>{p.name}</Typography>
          <Typography variant="caption" sx={{ fontWeight: 600 }}>{p.value}</Typography>
        </Box>
      ))}
    </Card>
  );
};

// ---------------------------------------------------------------------------
// Overview Tab — trend + status breakdown
// ---------------------------------------------------------------------------

const OverviewTab = ({ leads, period, loading }) => {
  const theme = useTheme();

  const trendData = useMemo(() => {
    const grouped = {};
    const periodDays = parseInt(period) || 999;
    // The list arrives newest first; the chart reads oldest to newest.
    [...leads].reverse().forEach(lead => {
      const dateStr = lead.createdAt;
      let key;
      if (periodDays <= 30) key = getDayLabel(dateStr);
      else if (periodDays <= 180) key = getWeekLabel(dateStr);
      else key = getMonthLabel(dateStr);
      if (!grouped[key]) grouped[key] = { period: key, leads: 0 };
      grouped[key].leads += 1;
    });
    return Object.values(grouped);
  }, [leads, period]);

  const statusBreakdown = useMemo(() => {
    const counts = {};
    leads.forEach(l => { counts[l.status || 'Not set'] = (counts[l.status || 'Not set'] || 0) + 1; });
    return Object.entries(counts).map(([name, value], i) => ({
      name, value, fill: CHART_COLORS[i % CHART_COLORS.length],
    }));
  }, [leads]);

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
          <CardHeader title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>New leads added — {periodLabel(period)}</Typography>} />
          <CardContent sx={{ height: 340 }}>
            {trendData.length === 0 ? (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <Typography color="text.secondary">No leads were added in this period.</Typography>
              </Box>
            ) : (
              <ResponsiveContainer>
                <RechartsBarChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={alpha(theme.palette.divider, 0.5)} />
                  <XAxis dataKey="period" stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} />
                  <RechartsTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="leads" name="Leads" fill={theme.palette.primary.main} radius={[4, 4, 0, 0]} />
                </RechartsBarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </Grid>

      <Grid item xs={12} md={4}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardHeader title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Leads by stage — {periodLabel(period)}</Typography>} />
          <CardContent>
            {statusBreakdown.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <Typography color="text.secondary">No leads in this period.</Typography>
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
// Funnel & Source Tab
// ---------------------------------------------------------------------------

const FunnelSourceTab = ({ leads, loading }) => {
  const theme = useTheme();

  // Funnel — count leads at each stage or beyond
  const funnelData = useMemo(() => {
    const counts = {};
    leads.forEach(l => { counts[l.status || 'Not set'] = (counts[l.status || 'Not set'] || 0) + 1; });
    return PIPELINE_STAGES.map((stage, i) => ({
      name: stage,
      count: counts[stage] || 0,
      fill: CHART_COLORS[i % CHART_COLORS.length],
    }));
  }, [leads]);

  // Source breakdown
  const sourceData = useMemo(() => {
    const map = {};
    leads.forEach(l => {
      const src = l.source || 'Source not set';
      if (!map[src]) map[src] = { name: src, count: 0, qualified: 0, booked: 0 };
      map[src].count += 1;
      if (QUALIFIED_STAGES.includes(l.status)) map[src].qualified += 1;
      if (l.status === 'Booked') map[src].booked += 1;
    });
    return Object.values(map).sort((a, b) => b.count - a.count);
  }, [leads]);

  if (loading) return <Skeleton variant="rounded" height={400} />;

  return (
    <Grid container spacing={3}>
      {/* Funnel */}
      <Grid item xs={12} md={6}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardHeader title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Pipeline — leads at each stage now</Typography>} />
          <CardContent sx={{ height: 380 }}>
            {funnelData.every(d => d.count === 0) ? (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <Typography color="text.secondary">No leads in this period.</Typography>
              </Box>
            ) : (
              <ResponsiveContainer>
                <RechartsBarChart data={funnelData} layout="horizontal">
                  <CartesianGrid strokeDasharray="3 3" stroke={alpha(theme.palette.divider, 0.5)} />
                  <XAxis dataKey="name" stroke={theme.palette.text.secondary} tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={60} />
                  <YAxis stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} />
                  <RechartsTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="count" name="Leads" radius={[4, 4, 0, 0]}>
                    {funnelData.map((e, i) => <Cell key={i} fill={e.fill} />)}
                  </Bar>
                </RechartsBarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </Grid>

      {/* Source breakdown */}
      <Grid item xs={12} md={6}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardHeader title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Leads by source</Typography>} />
          <CardContent>
            {sourceData.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <Typography color="text.secondary">No leads in this period.</Typography>
              </Box>
            ) : (
              <>
                <Box sx={{ height: 220 }}>
                  <ResponsiveContainer>
                    <RechartsPieChart>
                      <Pie data={sourceData} cx="50%" cy="50%" outerRadius={80} dataKey="count"
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                        {sourceData.map((e, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                      </Pie>
                      <RechartsTooltip />
                    </RechartsPieChart>
                  </ResponsiveContainer>
                </Box>
                <Stack spacing={0.75} sx={{ mt: 1 }}>
                  {sourceData.map((s, i) => {
                    const convRate = s.count > 0 ? ((s.qualified / s.count) * 100).toFixed(0) : 0;
                    return (
                      <Box key={s.name} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: CHART_COLORS[i % CHART_COLORS.length] }} />
                          <Typography variant="caption">{s.name}</Typography>
                        </Box>
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>{s.count} ({convRate}% qualified)</Typography>
                      </Box>
                    );
                  })}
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
// Team & Project Tab
// ---------------------------------------------------------------------------

const TeamProjectTab = ({ leads, loading }) => {
  const theme = useTheme();
  const [view, setView] = useState('assignee');

  const data = useMemo(() => {
    const map = {};
    leads.forEach(lead => {
      let id, name;
      if (view === 'assignee') {
        id = lead.assignedTo?._id || 'unassigned';
        name = getAssigneeName(lead);
      } else {
        id = lead.project?._id || 'unknown';
        name = lead.project?.name || 'Project not set';
      }
      if (!map[id]) map[id] = { id, name, total: 0, qualified: 0, booked: 0, lost: 0, avgScore: 0, scores: [] };
      map[id].total += 1;
      map[id].scores.push(lead.score || 0);
      if (QUALIFIED_STAGES.includes(lead.status)) map[id].qualified += 1;
      if (lead.status === 'Booked') map[id].booked += 1;
      if (lead.status === 'Lost') map[id].lost += 1;
    });
    return Object.values(map)
      .map(p => ({
        ...p,
        avgScore: p.scores.length > 0 ? Math.round(p.scores.reduce((a, b) => a + b, 0) / p.scores.length) : 0,
        qualRate: p.total > 0 ? ((p.qualified / p.total) * 100) : 0,
        convRate: p.total > 0 ? ((p.booked / p.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [leads, view]);

  if (loading) return <Skeleton variant="rounded" height={400} />;

  return (
    <Grid container spacing={3}>
      {/* Bar chart */}
      <Grid item xs={12} md={8}>
        <Card variant="outlined">
          <CardHeader
            title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{view === 'assignee' ? 'Leads by salesperson' : 'Leads by project'}</Typography>}
            action={
              <ToggleButtonGroup value={view} exclusive onChange={(e, v) => v && setView(v)} size="small">
                <ToggleButton value="assignee"><Person sx={{ fontSize: 18, mr: 0.5 }} /> People</ToggleButton>
                <ToggleButton value="project"><Business sx={{ fontSize: 18, mr: 0.5 }} /> Projects</ToggleButton>
              </ToggleButtonGroup>
            }
          />
          <CardContent sx={{ height: 380 }}>
            {data.length === 0 ? (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <Typography color="text.secondary">No leads in this period.</Typography>
              </Box>
            ) : (
              <ResponsiveContainer>
                <RechartsBarChart data={data.slice(0, 10)} layout="horizontal">
                  <CartesianGrid strokeDasharray="3 3" stroke={alpha(theme.palette.divider, 0.5)} />
                  <XAxis type="number" stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={120} stroke={theme.palette.text.secondary} tick={{ fontSize: 11 }} />
                  <RechartsTooltip content={<ChartTooltipContent />} />
                  <Legend />
                  <Bar dataKey="total" name="Total" fill={theme.palette.primary.main} radius={[0, 4, 4, 0]} />
                  <Bar dataKey="qualified" name="Qualified" fill={theme.palette.success.main} radius={[0, 4, 4, 0]} />
                </RechartsBarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </Grid>

      {/* Rankings */}
      <Grid item xs={12} md={4}>
        <Card variant="outlined" sx={{ height: '100%' }}>
          <CardHeader title={<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Top 10 by number of leads</Typography>} />
          <CardContent sx={{ p: 0, maxHeight: 420, overflow: 'auto' }}>
            {data.slice(0, 10).map((p, i) => (
              <Box key={p.id} sx={{ px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 0.5 }}>
                  <Avatar sx={{ width: 28, height: 28, fontSize: '0.75rem', bgcolor: i < 3 ? 'primary.main' : 'grey.400' }}>
                    {i < 3 ? <EmojiEvents sx={{ fontSize: 16 }} /> : i + 1}
                  </Avatar>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{p.name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {p.total} lead{p.total !== 1 ? 's' : ''} &middot; Average lead score {p.avgScore}
                    </Typography>
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', pl: 5.5 }}>
                  <Typography variant="caption" sx={{ color: 'success.main', fontWeight: 600 }}>
                    {p.qualRate.toFixed(0)}% qualified
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {p.convRate.toFixed(0)}% booked
                  </Typography>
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
// Channel Partner Tab
// ---------------------------------------------------------------------------

function ChannelPartnerLeadTab({ period, project }) {
  const theme = useTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    const params = {};
    if (period && period !== 'all') {
      const days = parseInt(period, 10);
      if (!isNaN(days)) {
        const to = new Date();
        const from = new Date();
        from.setDate(to.getDate() - days);
        params.dateFrom = from.toISOString();
        params.dateTo = to.toISOString();
      }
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
    return <Alert severity="error" sx={{ mt: 1 }}>Could not load channel partner leads. Check your connection and try again.</Alert>;
  }

  const hasCP = data?.leads?.channelPartner?.count > 0;
  if (!hasCP) {
    return <Alert severity="info" sx={{ mt: 1 }}>No leads came through channel partners in this period.</Alert>;
  }

  const CATEGORY_LABELS = {
    broker_firm: 'Broker Firm',
    individual_agent: 'Individual Agent',
    corporate: 'Corporate',
    digital_aggregator: 'Digital Aggregator',
  };
  const splitData = [
    { name: 'Direct', value: data.leads?.direct?.count || 0, fill: theme.palette.grey[500] },
    { name: 'Channel Partner', value: data.leads?.channelPartner?.count || 0, fill: theme.palette.primary.main },
  ];
  const categoryData = (data.byCategory || []).map((c) => ({
    name: CATEGORY_LABELS[c.category] || c.category,
    leads: c.leads,
  }));

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} md={4}>
        <Card variant="outlined"><CardContent>
          <Typography variant="subtitle2" color="text.secondary">Direct vs channel partner — leads</Typography>
          <ResponsiveContainer width="100%" height={240}>
            <RechartsPieChart>
              <Pie data={splitData} cx="50%" cy="50%" outerRadius={80} dataKey="value"
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                {splitData.map((e) => <Cell key={e.name} fill={e.fill} />)}
              </Pie>
              <RechartsTooltip />
            </RechartsPieChart>
          </ResponsiveContainer>
        </CardContent></Card>
      </Grid>
      <Grid item xs={12} md={4}>
        <Card variant="outlined"><CardContent>
          <Typography variant="subtitle2" color="text.secondary">Leads through channel partners</Typography>
          <Typography variant="h4" sx={{ mt: 1 }}>{data.leads?.channelPartner?.count || 0}</Typography>
          <Typography variant="body2" color="text.secondary">{data.leads?.cpSharePct || 0}% of total leads</Typography>
        </CardContent></Card>
      </Grid>
      <Grid item xs={12} md={4}>
        <Card variant="outlined"><CardContent>
          <Typography variant="subtitle2" color="text.secondary">Conversion (leads that became bookings)</Typography>
          <Typography variant="body2" sx={{ mt: 1 }}>Direct: {data.conversion?.direct || 0}%</Typography>
          <Typography variant="body2">Channel Partner: {data.conversion?.channelPartner || 0}%</Typography>
        </CardContent></Card>
      </Grid>
      <Grid item xs={12} md={6}>
        <Card variant="outlined"><CardContent>
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>Leads by channel partner category</Typography>
          <ResponsiveContainer width="100%" height={260}>
            <RechartsBarChart data={categoryData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <RechartsTooltip />
              <Bar dataKey="leads" name="Leads" fill={theme.palette.primary.main} radius={[4, 4, 0, 0]} />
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
              <TableCell align="right">Leads</TableCell><TableCell align="right">Bookings</TableCell>
              <TableCell align="right">Conversion</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {(data.byFirm || []).map((r) => (
                <TableRow key={r.channelPartnerId}>
                  <TableCell>{r.firmName}</TableCell>
                  <TableCell>{CATEGORY_LABELS[r.category] || r.category}</TableCell>
                  <TableCell align="right">{r.leads}</TableCell>
                  <TableCell align="right">{r.sales}</TableCell>
                  <TableCell align="right">{r.conversionPct}%</TableCell>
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

const LeadsTab = () => {
  const { canAccess } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [leads, setLeads] = useState([]);
  const [totalOnServer, setTotalOnServer] = useState(null);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [filters, setFilters] = useState({
    search: '',
    period: searchParams.get('period') || 'all',
    project: searchParams.get('project') || '',
    status: searchParams.get('status') || '',
  });

  const canView = canAccess?.leadManagement ? canAccess.leadManagement() : false;

  // ---------------------------------------------------------------------------
  // Fetch data
  // ---------------------------------------------------------------------------

  const fetchData = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true);
      setError(null);

      // Newest first, so that when there are more leads than one request returns,
      // the ones left out are the oldest.
      const params = { limit: LIST_LIMIT, sortBy: 'createdAt', sortOrder: 'desc' };
      if (filters.project) params.project = filters.project;
      if (filters.status) params.status = filters.status;

      const [leadsResult, projectsResult] = await Promise.allSettled([
        leadAPI.getLeads(params),
        projectAPI.getProjects(),
      ]);

      if (leadsResult.status === 'fulfilled') {
        const resp = leadsResult.value.data;
        const list = resp.data?.leads || resp.data || [];
        setLeads(Array.isArray(list) ? list : []);
        setTotalOnServer(resp.data?.pagination?.total ?? null);
      } else {
        setLeads([]);
        setTotalOnServer(null);
        setError('Could not load leads. Check your connection and try again.');
      }

      if (projectsResult.status === 'fulfilled') {
        const d = projectsResult.value.data?.data || projectsResult.value.data || [];
        setProjects(Array.isArray(d) ? d : []);
      }

      setLoading(false);
    } catch (err) {
      setError('Could not load leads. Check your connection and try again.');
      setLoading(false);
    } finally {
      if (showRefreshing) setRefreshing(false);
    }
  }, [filters.project, filters.status]);

  useEffect(() => { if (canView) fetchData(); }, [fetchData, canView]);

  useEffect(() => {
    setSearchParams((prev) => withTabParam(prev, {
      period: filters.period !== 'all' ? filters.period : '',
      project: filters.project,
      status: filters.status,
    }), { replace: true });
  }, [filters.period, filters.project, filters.status, setSearchParams]);

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------

  const handleFilterChange = (key, value) => setFilters(prev => ({ ...prev, [key]: value }));
  const clearFilters = () => setFilters({ search: '', period: 'all', project: '', status: '' });

  // Period (on the date the lead was added) and search are applied here.
  const filteredLeads = useMemo(() => {
    let list = leads;
    const days = parseInt(filters.period, 10);
    if (filters.period !== 'all' && !isNaN(days)) {
      const from = new Date();
      from.setDate(from.getDate() - days);
      list = list.filter(l => l.createdAt && new Date(l.createdAt) >= from);
    }
    if (!filters.search) return list;
    const q = filters.search.toLowerCase();
    return list.filter(l =>
      (`${l.firstName || ''} ${l.lastName || ''}`).toLowerCase().includes(q) ||
      (l.email || '').toLowerCase().includes(q) ||
      (l.phone || '').toLowerCase().includes(q) ||
      (l.project?.name || '').toLowerCase().includes(q) ||
      (l.source || '').toLowerCase().includes(q)
    );
  }, [leads, filters.search, filters.period]);

  const truncated = totalOnServer != null && totalOnServer > leads.length;

  // KPIs
  const totalLeads = filteredLeads.length;
  const qualifiedCount = filteredLeads.filter(l => QUALIFIED_STAGES.includes(l.status)).length;
  const bookedCount = filteredLeads.filter(l => l.status === 'Booked').length;
  const qualRate = totalLeads > 0 ? ((qualifiedCount / totalLeads) * 100).toFixed(1) : '0';
  const convRate = totalLeads > 0 ? ((bookedCount / totalLeads) * 100).toFixed(1) : '0';
  const scored = filteredLeads.filter(l => typeof l.score === 'number');
  const avgScore = scored.length > 0 ? Math.round(scored.reduce((s, l) => s + l.score, 0) / scored.length) : null;

  // Filter config
  const filterConfig = [
    { key: 'search', type: 'search', label: 'Search', placeholder: 'Search by name, phone, email, project or source' },
    { key: 'period', type: 'select', label: 'Leads added in', options: TIME_PERIODS },
    { key: 'project', type: 'select', label: 'Project', options: projects.map(p => ({ value: p._id, label: p.name })) },
    { key: 'status', type: 'select', label: 'Stage', options: PIPELINE_STAGES.map(st => ({ value: st, label: st })) },
  ];

  if (!canView) {
    return <Alert severity="info">Your role does not include lead reports.</Alert>;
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
        <Alert severity="warning" sx={{ mb: 2 }}>
          There are {totalOnServer.toLocaleString('en-IN')} leads for this selection and only the
          latest {leads.length.toLocaleString('en-IN')} are counted here. Choose one project or one stage for exact figures.
        </Alert>
      )}

      {/* KPI Cards */}
      <Grid container spacing={2} sx={{ mb: 3, mt: 0 }}>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Leads" value={totalLeads} icon={People} color="primary" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Qualified or beyond" value={qualifiedCount} icon={TrendingUp} color="success" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Booked" value={bookedCount} icon={CheckCircle} color="info" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Qualified %" value={`${qualRate}%`} icon={Analytics} color="warning" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Conversion (lead to booking)" value={`${convRate}%`} icon={Assessment} color="secondary" loading={loading} />
        </Grid>
        <Grid item xs={6} sm={4} md={2}>
          <KPICard title="Average lead score" value={avgScore == null ? '—' : avgScore} icon={EmojiEvents} color="primary" loading={loading} />
        </Grid>
      </Grid>

      <OverviewTab leads={filteredLeads} period={filters.period} loading={loading} />

      <SectionTitle>Pipeline and sources</SectionTitle>
      <FunnelSourceTab leads={filteredLeads} loading={loading} />

      <SectionTitle>By salesperson and project</SectionTitle>
      <TeamProjectTab leads={filteredLeads} loading={loading} />

      <SectionTitle>Direct vs channel partner</SectionTitle>
      <ChannelPartnerLeadTab period={filters.period} project={filters.project} />
    </Box>
  );
};

export default LeadsTab;
