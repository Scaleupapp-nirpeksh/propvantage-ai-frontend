// File: src/pages/analytics/SalesIntelligencePage.js
// Description: Sales Intelligence — what the organisation's sales register, stacking sheets and
//   meeting log say when read together. Headlines first, then the evidence: inventory, booking
//   velocity vs target, rates, apartments on hold, the booking desk, sales-vs-audit differences,
//   sources, channel partners, the client funnel and the team. Live from the database, so every
//   import is reflected here. Aggregates only.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Typography, Grid, Stack, Chip, Alert, CircularProgress, Table, TableHead, TableRow, TableCell, TableBody,
  LinearProgress, IconButton, Tooltip, MenuItem, TextField, Divider, Link,
} from '@mui/material';
import { Insights, Refresh, TrendingUp, WarningAmber, InfoOutlined, CheckCircleOutline } from '@mui/icons-material';
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, Legend, BarChart } from 'recharts';
import { useNavigate } from 'react-router-dom';
import { analyticsAPI } from '../../services/api';
import { PageHeader } from '../../components/common';

const n = (v) => Number(v || 0).toLocaleString('en-IN');
const cr = (v) => `₹${n(v)} Cr`;
const monthLabel = (k) => { const [y, m] = k.split('-'); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1]} ${y.slice(2)}`; };
const TONE = { risk: { color: 'warning', icon: WarningAmber }, good: { color: 'success', icon: CheckCircleOutline }, info: { color: 'info', icon: InfoOutlined } };

const Section = ({ title, subtitle, children, action }) => (
  <Paper variant="outlined" sx={{ p: 2.5, height: '100%' }}>
    <Stack direction="row" alignItems="flex-start" sx={{ mb: 1.5 }}>
      <Box sx={{ flex: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.3 }}>{title}</Typography>
        {subtitle && <Typography variant="caption" color="text.secondary">{subtitle}</Typography>}
      </Box>
      {action}
    </Stack>
    {children}
  </Paper>
);

const Stat = ({ label, value, sub, color }) => (
  <Box>
    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{label}</Typography>
    <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.2, color: color || 'text.primary' }}>{value}</Typography>
    {sub && <Typography variant="caption" color="text.secondary">{sub}</Typography>}
  </Box>
);

const Bar100 = ({ value, color = 'primary' }) => <LinearProgress variant="determinate" value={Math.min(100, Math.max(0, value || 0))} color={color} sx={{ height: 6, borderRadius: 3, mt: 0.5 }} />;

const SimpleTable = ({ head, rows, dense = true }) => (
  <Box sx={{ overflowX: 'auto' }}>
    <Table size={dense ? 'small' : 'medium'} sx={{ '& th, & td': { px: 1, py: 0.75 }, '& th:first-of-type, & td:first-of-type': { pl: 0.5 } }}>
      <TableHead><TableRow>{head.map((h, i) => <TableCell key={h} align={i ? 'right' : 'left'} sx={{ whiteSpace: 'nowrap' }}>{h}</TableCell>)}</TableRow></TableHead>
      <TableBody>{rows.map((r, i) => <TableRow key={i} hover>{r.map((c, j) => <TableCell key={j} align={j ? 'right' : 'left'} sx={{ fontWeight: j ? 400 : 600, whiteSpace: j ? 'nowrap' : 'normal', minWidth: j ? 0 : 120 }}>{c}</TableCell>)}</TableRow>)}</TableBody>
    </Table>
  </Box>
);

const SalesIntelligencePage = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [project, setProject] = useState('');

  const load = useCallback(async (pid) => {
    setLoading(true); setError('');
    try { const res = await analyticsAPI.getSalesIntelligence(pid ? { project: pid } : {}); setData(res.data?.data || null); } catch (e) { setError(e.response?.data?.message || 'Could not load sales intelligence'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(project); }, [load, project]);

  const months = useMemo(() => (data?.velocity?.months || []).slice(-24).map((m) => ({ ...m, label: monthLabel(m.month) })), [data]);
  const quarters = data?.rates?.byQuarter || [];
  const empty = data && !data.inventory?.totals?.total && !data.funnel?.totalClients;

  return (
    <Box>
      <PageHeader title="Sales Intelligence" subtitle="What your sales register, stacking sheets and meeting log say when read together — refreshed with every import." icon={Insights} />

      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
        {(data?.projects || []).length > 1 && (
          <TextField select size="small" label="Project" value={project} onChange={(e) => setProject(e.target.value)} sx={{ minWidth: 220 }}>
            <MenuItem value="">All projects</MenuItem>
            {data.projects.map((p) => <MenuItem key={p._id} value={p._id}>{p.name}</MenuItem>)}
          </TextField>
        )}
        <Box sx={{ flex: 1 }} />
        {data?.generatedAt && <Typography variant="caption" color="text.secondary">Computed {new Date(data.generatedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</Typography>}
        <Tooltip title="Refresh"><span><IconButton size="small" onClick={() => load(project)} disabled={loading}><Refresh fontSize="small" /></IconButton></span></Tooltip>
      </Stack>

      {loading && <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress /></Box>}
      {!loading && error && <Alert severity="error">{error}</Alert>}
      {!loading && empty && <Alert severity="info">Nothing to analyse yet. Import your sales register and stacking sheets from <Link component="button" onClick={() => navigate('/settings/import-data')}>Admin → Import Data</Link>, or add projects and bookings, and this page fills itself in.</Alert>}

      {!loading && data && !empty && (
        <>
          {/* Headlines */}
          <Grid container spacing={1.5} sx={{ mb: 2.5 }}>
            {(data.headlines || []).map((h, i) => {
              const T = TONE[h.tone] || TONE.info; const Icon = T.icon;
              return (
                <Grid item xs={12} md={6} key={i}>
                  <Paper variant="outlined" sx={{ p: 2, height: '100%', borderLeft: 4, borderLeftColor: `${T.color}.main` }}>
                    <Stack direction="row" spacing={1.25} alignItems="flex-start">
                      <Icon fontSize="small" sx={{ color: `${T.color}.main`, mt: 0.25 }} />
                      <Box>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700, lineHeight: 1.35 }}>{h.title}</Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{h.detail}</Typography>
                      </Box>
                    </Stack>
                  </Paper>
                </Grid>
              );
            })}
          </Grid>

          <Grid container spacing={2}>
            {/* Inventory */}
            <Grid item xs={12} md={7}>
              <Section title="Inventory & absorption" subtitle="Committed = on hold, booked or registered">
                <Grid container spacing={2} sx={{ mb: 2 }}>
                  <Grid item xs={6} sm={3}><Stat label="Apartments" value={n(data.inventory.totals.total)} sub={`${data.inventory.totals.absorptionPct}% committed`} /></Grid>
                  <Grid item xs={6} sm={3}><Stat label="Available" value={n(data.inventory.totals.available)} sub={cr(data.inventory.totals.availableValueCr)} /></Grid>
                  <Grid item xs={6} sm={3}><Stat label="On hold" value={n(data.inventory.totals.blocked)} /></Grid>
                  <Grid item xs={6} sm={3}><Stat label="Booked · registered" value={`${n(data.inventory.totals.booked)} · ${n(data.inventory.totals.sold)}`} /></Grid>
                </Grid>
                <SimpleTable head={['Tower', 'Total', 'Available', 'On hold', 'Booked', 'Registered', 'Committed']} rows={data.inventory.byTower.map((t) => [<Box key="t">{t.name}<Typography component="span" variant="caption" color="text.secondary"> · {t.tower}</Typography><Bar100 value={t.absorptionPct} /></Box>, t.total, t.available, t.blocked, t.booked, t.sold, `${t.absorptionPct}%`])} />
                {data.inventory.totals.estimatedPrices > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>{data.inventory.totals.estimatedPrices} available apartments are valued at an estimated rate (no rate card on file).</Typography>}
              </Section>
            </Grid>
            <Grid item xs={12} md={5}>
              <Section title="What is selling" subtitle="By apartment type and floor band">
                <SimpleTable head={['Type', 'Committed', 'Total', '%']} rows={data.inventory.byType.map((t) => [t.type, t.committed, t.total, `${t.absorptionPct}%`])} />
                <Divider sx={{ my: 1.5 }} />
                {data.inventory.byFloorBand.map((b) => (
                  <Box key={b.band} sx={{ mb: 1 }}>
                    <Stack direction="row" justifyContent="space-between"><Typography variant="body2">{b.band}</Typography><Typography variant="body2" color="text.secondary">{b.committed} of {b.total} · {b.absorptionPct}%</Typography></Stack>
                    <Bar100 value={b.absorptionPct} />
                  </Box>
                ))}
              </Section>
            </Grid>

            {/* Velocity */}
            <Grid item xs={12} md={8}>
              <Section title="Booking velocity" subtitle="Bookings by month (bars) and value in ₹ Cr (line) — last 24 months">
                <Box sx={{ height: 280 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={months} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={1} />
                      <YAxis yAxisId="l" tick={{ fontSize: 11 }} allowDecimals={false} />
                      <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 11 }} />
                      <RTooltip formatter={(v, k) => (k === 'Value (₹ Cr)' ? [cr(v), k] : [v, k])} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar yAxisId="l" dataKey="bookings" name="Bookings" fill="#1976d2" radius={[3, 3, 0, 0]} />
                      <Line yAxisId="r" type="monotone" dataKey="valueCr" name="Value (₹ Cr)" stroke="#ed6c02" strokeWidth={2} dot={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </Box>
              </Section>
            </Grid>
            <Grid item xs={12} md={4}>
              <Section title="Against the year" subtitle="Indian financial year, April to March">
                <Stack spacing={2}>
                  {(data.velocity.targets || []).map((t) => (
                    <Box key={t.fy}>
                      <Stack direction="row" justifyContent="space-between" alignItems="baseline"><Typography variant="body2" sx={{ fontWeight: 700 }}>{t.fy}{t.closed ? ' · closed' : ''}</Typography><Typography variant="body2">{cr(t.platformAchievedCr)} of {cr(t.targetCr)}</Typography></Stack>
                      <Bar100 value={t.achievedPct} color={t.achievedPct >= 100 ? 'success' : t.closed ? 'warning' : 'primary'} />
                      <Typography variant="caption" color="text.secondary">{t.achievedPct}% · {t.bookings} bookings{t.registerAchievedCr != null ? ` · register's summary box: ${cr(t.registerAchievedCr)}` : ''}</Typography>
                    </Box>
                  ))}
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{data.velocity.currentFy.fy} so far</Typography>
                    <Typography variant="body2">{data.velocity.currentFy.bookings} bookings · {cr(data.velocity.currentFy.valueCr)}</Typography>
                    <Typography variant="caption" color="text.secondary">Same stretch last year: {data.velocity.currentFy.samePeriodLastFy.bookings} bookings · {cr(data.velocity.currentFy.samePeriodLastFy.valueCr)}{data.velocity.currentFy.holdsStarted ? ` · ${data.velocity.currentFy.holdsStarted} more on hold (${cr(data.velocity.currentFy.holdsValueCr)})` : ''}</Typography>
                  </Box>
                  <Divider />
                  <Grid container spacing={1.5}>
                    <Grid item xs={6}><Stat label="Last 3 months" value={cr(data.velocity.last3MonthsCr)} sub={`${data.velocity.bookingsLast3Months} bookings`} /></Grid>
                    <Grid item xs={6}><Stat label="Last 12 months" value={cr(data.velocity.last12MonthsCr)} sub={`${data.velocity.avgBookingsPerMonth12} a month`} /></Grid>
                    <Grid item xs={12}><Stat label="Months to sell the rest at this pace" value={data.velocity.monthsToSellOut ?? '—'} /></Grid>
                  </Grid>
                </Stack>
              </Section>
            </Grid>

            {/* Rates */}
            <Grid item xs={12} md={7}>
              <Section title="Achieved rate" subtitle="Median agreement value per sq ft, by quarter of booking">
                <Box sx={{ height: 240 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={quarters} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="quarter" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                      <RTooltip formatter={(v, k, p) => [`₹${n(v)} psf · ${p.payload.bookings} bookings`, 'Median']} />
                      <Bar dataKey="medianPsf" fill="#2e7d32" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              </Section>
            </Grid>
            <Grid item xs={12} md={5}>
              <Section title="Rate by tower" subtitle="Across all bookings to date">
                <SimpleTable head={['Tower', 'Bookings', 'Median psf', 'Low', 'High']} rows={(data.rates.byTower || []).map((t) => [`${t.name || t.tower}`, t.bookings, `₹${n(t.medianPsf)}`, `₹${n(t.minPsf)}`, `₹${n(t.maxPsf)}`])} />
              </Section>
            </Grid>

            {/* Holds */}
            <Grid item xs={12} md={6}>
              <Section title="Apartments on hold" subtitle="Expression of interest or blocked — committed, but not a booking">
                <Grid container spacing={2} sx={{ mb: 1.5 }}>
                  <Grid item xs={4}><Stat label="On hold" value={n(data.holds.total)} sub={cr(data.holds.valueCr)} /></Grid>
                  <Grid item xs={4}><Stat label="With a token" value={n(data.holds.withToken)} sub={`₹${data.holds.tokenCollectedCr} Cr collected`} /></Grid>
                  <Grid item xs={4}><Stat label="No value agreed" value={n(data.holds.withoutAgreedValue)} /></Grid>
                </Grid>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}>{data.holds.ageing.map((a) => <Chip key={a.bucket} size="small" variant="outlined" color={/Over 180|91/.test(a.bucket) ? 'warning' : 'default'} label={`${a.bucket}: ${a.count}`} />)}</Box>
                <SimpleTable head={['Longest held', 'Type', 'Days', 'Value', 'Token']} rows={data.holds.oldest.map((o) => [o.unit, o.type, n(o.days), o.valueCr ? cr(o.valueCr) : '—', o.token ? 'Yes' : 'No'])} />
              </Section>
            </Grid>

            {/* Desk */}
            <Grid item xs={12} md={6}>
              <Section title="Booking desk" subtitle={`${data.desk.trackedBookings} bookings tracked · where the paperwork is stuck`}>
                {data.desk.steps.map((st) => (
                  <Box key={st.step} sx={{ mb: 0.75 }}>
                    <Stack direction="row" justifyContent="space-between"><Typography variant="body2">{st.step}</Typography><Typography variant="body2" color={st.pending ? 'warning.main' : 'text.secondary'}>{st.done} done{st.pending ? ` · ${st.pending} pending` : ''}</Typography></Stack>
                    <Bar100 value={(st.done / Math.max(1, st.done + st.pending)) * 100} color={st.pending > st.done ? 'warning' : 'success'} />
                  </Box>
                ))}
                <Divider sx={{ my: 1.5 }} />
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Typography variant="caption" color="text.secondary" sx={{ width: '100%' }}>Bookings with something pending are waiting on</Typography>
                  {data.desk.waitingOn.map((w) => <Chip key={w.who} size="small" label={`${w.who}: ${w.count}`} />)}
                  {data.desk.notLiveInSystem > 0 && <Chip size="small" color="warning" variant="outlined" label={`Not live in accounts: ${data.desk.notLiveInSystem}`} />}
                </Stack>
              </Section>
            </Grid>

            {/* Unregistered + reconciliation */}
            <Grid item xs={12} md={6}>
              <Section title="Booked but not registered" subtitle={`${data.desk.bookedNotRegistered} bookings · ${cr(data.desk.bookedNotRegisteredValueCr)}`}>
                <SimpleTable head={['Oldest first', 'Days since booking', 'Value', 'Waiting on']} rows={data.desk.oldestUnregistered.map((o) => [<Link key="l" component="button" underline="hover" onClick={() => navigate(`/sales/${o.saleId}`)}>{o.unit}</Link>, n(o.days), cr(o.valueCr), o.waitingOn || '—'])} />
              </Section>
            </Grid>
            <Grid item xs={12} md={6}>
              <Section title="Sales record vs audit record" subtitle={`${data.reconciliation.mismatched} of ${data.reconciliation.compared} bookings differ · ${cr(data.reconciliation.mismatchedValueCr)}`}>
                {data.reconciliation.pairs.length ? <SimpleTable head={['Difference', 'Bookings', 'Value']} rows={data.reconciliation.pairs.map((p) => [p.pair, p.count, cr(p.valueCr)])} /> : <Typography variant="body2" color="text.secondary">No differences — or no audit status has been loaded.</Typography>}
              </Section>
            </Grid>

            {/* Sources & partners */}
            <Grid item xs={12} md={5}>
              <Section title="Where bookings come from" subtitle="Clients, bookings and conversion by source">
                <SimpleTable head={['Source', 'Clients', 'Bookings', 'Value', 'Conv.']} rows={data.sources.map((s) => [s.source, n(s.clients), s.bookings, cr(s.valueCr), s.clients ? `${s.conversionPct}%` : '—'])} />
              </Section>
            </Grid>
            <Grid item xs={12} md={7}>
              <Section title="Channel partners" subtitle={`${data.channelPartners.firmsWithBookings} of ${data.channelPartners.firms} firms have produced a booking · top 3 = ${data.channelPartners.top3SharePct}% of partner value`}>
                <SimpleTable head={['Firm', 'Clients brought', 'Bookings', 'Value', 'Conv.']} rows={data.channelPartners.top.map((c) => [c.firm, n(c.clients), c.bookings, cr(c.valueCr), c.clients ? `${c.conversionPct}%` : '—'])} />
                {data.channelPartners.busiestWithoutBookings.length > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Most clients without a booking: {data.channelPartners.busiestWithoutBookings.map((c) => `${c.firm} (${c.clients})`).join(' · ')}</Typography>}
              </Section>
            </Grid>

            {/* Funnel & team */}
            <Grid item xs={12} md={5}>
              <Section title="Client funnel" subtitle={`${n(data.funnel.totalClients)} clients · ${n(data.funnel.clientsMet)} met · ${n(data.funnel.booked)} booked (${data.funnel.visitToBookingPct}% of those met)`}>
                <Grid container spacing={2} sx={{ mb: 1.5 }}>
                  <Grid item xs={6}><Stat label="First meeting → booking" value={data.funnel.medianDaysFirstMeetingToBooking != null ? `${data.funnel.medianDaysFirstMeetingToBooking} days` : '—'} sub="median" /></Grid>
                  <Grid item xs={6}><Stat label="Came back, not booked" value={n(data.funnel.cameBackNotBooked)} sub="two or more meetings" color="warning.main" /></Grid>
                </Grid>
                <Typography variant="caption" color="text.secondary">Open clients by when they were last met</Typography>
                {data.funnel.dormancy.filter((d) => d.count).map((d) => (
                  <Box key={d.bucket} sx={{ mb: 0.5 }}>
                    <Stack direction="row" justifyContent="space-between"><Typography variant="body2">{d.bucket}</Typography><Typography variant="body2" color="text.secondary">{n(d.count)}</Typography></Stack>
                    <Bar100 value={(d.count / Math.max(1, data.funnel.openClients)) * 100} color={/year|181/.test(d.bucket) ? 'warning' : 'primary'} />
                  </Box>
                ))}
                <Divider sx={{ my: 1.5 }} />
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>Open clients by score</Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>{data.funnel.scoreBands.map((b) => <Chip key={b.band} size="small" variant="outlined" color={/hot/.test(b.band) ? 'error' : /warm/.test(b.band) ? 'warning' : 'default'} label={`${b.band}: ${n(b.count)}`} onClick={/hot|warm/.test(b.band) ? () => navigate('/leads?sortBy=score&sortOrder=desc') : undefined} />)}</Box>
              </Section>
            </Grid>
            <Grid item xs={12} md={7}>
              <Section title="Team" subtitle="Bookings closed, value, meetings held and clients met" action={<TrendingUp fontSize="small" color="action" />}>
                <SimpleTable head={['Person', 'Bookings', 'Value', 'Registered', 'Meetings', 'Clients met', 'Bookings / 100 clients']} rows={data.team.slice(0, 15).map((t) => [t.name, t.bookings, cr(t.valueCr), t.registered, n(t.meetings), n(t.clientsMet), t.clientsMet ? t.bookingsPer100Clients : '—'])} />
              </Section>
            </Grid>
          </Grid>
        </>
      )}
    </Box>
  );
};

export default SalesIntelligencePage;
