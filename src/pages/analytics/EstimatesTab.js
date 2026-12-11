// File: src/pages/analytics/EstimatesTab.js
// Description: Management summary › Estimates tab. The slim, honest remainder of the old
//   "Predictive Analytics" page. It keeps two things the server works out from real data:
//     1. Estimated bookings for the coming months — the server's base estimate (monthly run-rate
//        over the last 12 months, adjusted for trend and season, averaged with the leads now in
//        the pipeline, and never more than the units left to sell).
//     2. Months to sell the available units at the last 12 months' pace.
//   Left out: confidence percentages, pessimistic / optimistic scenarios with probabilities,
//   the "AI impact" adjustment, per-lead conversion probability and suggested actions with an
//   "estimated impact" — those come from fixed constants in the server code, not from this
//   organisation's data.

import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, Grid, Card, CardContent, Typography, Alert, Stack, TextField, MenuItem,
  IconButton, Tooltip, Skeleton, LinearProgress,
} from '@mui/material';
import { Refresh, EventAvailable, Speed, Inventory2, HourglassBottom } from '@mui/icons-material';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer,
} from 'recharts';

import { KPICard } from '../../components/common';
import { predictiveAPI, projectAPI } from '../../services/api';

const PERIODS = [
  { value: '3_months', label: 'Next 3 months', months: 3 },
  { value: '6_months', label: 'Next 6 months', months: 6 },
  { value: '12_months', label: 'Next 12 months', months: 12 },
];

const monthLabel = (date, fallback) => {
  const d = date ? new Date(date) : null;
  if (!d || isNaN(d.getTime())) return fallback;
  return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
};

const EstimatesTab = () => {
  const [period, setPeriod] = useState('6_months');
  const [project, setProject] = useState('');
  const [projects, setProjects] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [turnover, setTurnover] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    projectAPI.getProjects()
      .then((res) => {
        const d = res.data?.data || res.data || [];
        setProjects(Array.isArray(d) ? d : []);
      })
      .catch(() => setProjects([]));
  }, []);

  const fetchData = useCallback(async () => {
    setError(null);
    const params = { period };
    if (project) params.projectId = project;
    const [fRes, tRes] = await Promise.allSettled([
      predictiveAPI.getSalesForecast(params),
      predictiveAPI.getInventoryTurnover(params),
    ]);
    setForecast(fRes.status === 'fulfilled' ? fRes.value.data?.data || null : null);
    setTurnover(tRes.status === 'fulfilled' ? tRes.value.data?.data || null : null);
    if (fRes.status === 'rejected' && tRes.status === 'rejected') {
      setError(fRes.reason?.response?.status === 403
        ? 'Your role does not include estimates.'
        : 'Could not load the estimates. Check your connection and try again.');
    }
    setLoading(false);
    setRefreshing(false);
  }, [period, project]);

  useEffect(() => { setLoading(true); fetchData(); }, [fetchData]);

  const periodInfo = PERIODS.find(p => p.value === period) || PERIODS[1];
  const periodText = periodInfo.label.toLowerCase();

  // The server's base estimate for each month, before its extra "AI" adjustment.
  const monthly = (forecast?.forecast?.monthlyBreakdown || []).map((m) => ({
    month: monthLabel(m.date, `Month ${m.month}`),
    estimate: m.forecastedSales || 0,
  }));
  const estimatedTotal = monthly.reduce((sum, m) => sum + m.estimate, 0);
  const meta = forecast?.metadata || {};

  const inv = turnover?.currentInventory || null;
  const pace = turnover?.turnoverPrediction || null;
  const noHistory = !loading && pace && !pace.averageMonthlySales;

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mb: 2 }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Estimated bookings — {periodText}</Typography>
          <Typography variant="body2" color="text.secondary">
            An estimate, not a target. It is based on bookings in the last 12 months and the leads now in the pipeline.
          </Typography>
        </Box>
        <TextField select size="small" label="Estimate for" value={period} onChange={(e) => setPeriod(e.target.value)} sx={{ minWidth: 170 }}>
          {PERIODS.map(p => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
        </TextField>
        <TextField select size="small" label="Project" value={project} onChange={(e) => setProject(e.target.value)} sx={{ minWidth: 190 }}>
          <MenuItem value="">All projects</MenuItem>
          {projects.map(p => <MenuItem key={p._id} value={p._id}>{p.name}</MenuItem>)}
        </TextField>
        <Tooltip title="Refresh">
          <span>
            <IconButton onClick={() => { setRefreshing(true); fetchData(); }} disabled={refreshing} aria-label="Refresh"><Refresh /></IconButton>
          </span>
        </Tooltip>
      </Stack>

      {refreshing && <LinearProgress sx={{ mb: 2, borderRadius: 1 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {noHistory && (
        <Alert severity="info" sx={{ mb: 2 }}>
          There are no bookings in the last 12 months to base an estimate on. Estimates appear once bookings are recorded.
        </Alert>
      )}

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}>
          <KPICard title={`Estimated bookings, ${periodText}`} value={forecast ? estimatedTotal : '—'} icon={EventAvailable} color="primary" loading={loading}
            subtitle={meta.cappedByInventory ? 'Limited by the units left to sell' : 'Units'} />
        </Grid>
        <Grid item xs={6} md={3}>
          <KPICard title="Bookings a month, last 12 months" value={pace ? pace.averageMonthlySales : '—'} icon={Speed} color="info" loading={loading}
            subtitle="Average; months without a booking count as zero" />
        </Grid>
        <Grid item xs={6} md={3}>
          <KPICard title="Available units today" value={inv ? inv.available : '—'} icon={Inventory2} color="success" loading={loading}
            subtitle={inv ? `of ${inv.total} units in all` : undefined} />
        </Grid>
        <Grid item xs={6} md={3}>
          <KPICard title="Months to sell available units"
            value={pace ? (pace.monthsToSellOut == null ? '—' : pace.monthsToSellOut) : '—'}
            icon={HourglassBottom} color="warning" loading={loading}
            subtitle="At the last 12 months' pace" />
        </Grid>
      </Grid>

      <Card variant="outlined">
        <CardContent>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>Estimated bookings by month — {periodText}</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
            Each bar is the average of two figures: the monthly pace of the last 12 months (adjusted for trend and season)
            and the bookings expected from leads now in the pipeline. Beyond six months only the pace is used.
          </Typography>
          {loading ? <Skeleton variant="rounded" height={320} /> : monthly.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
              {forecast ? 'There is not enough booking history to estimate the coming months.' : 'The estimate could not be loaded.'}
            </Typography>
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <RechartsTooltip />
                <Legend />
                <Bar dataKey="estimate" name="Estimated bookings (units)" fill="#1e88e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
          {!loading && forecast && meta.conversionBasis && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              {meta.conversionBasis === 'industry_defaults'
                ? 'Pipeline leads are converted using standard stage-wise conversion rates, because there is not enough booking history here to measure your own.'
                : 'Pipeline leads are converted using stage-wise rates scaled to your own lead-to-booking history.'}
            </Typography>
          )}
        </CardContent>
      </Card>
    </Box>
  );
};

export default EstimatesTab;
