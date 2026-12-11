// File: src/pages/cp-portal/CommissionDashboardPage.js
// /partner/commission — one picture of the firm's commission:
//   Earned, Invoiced, Paid, Pending — then every commission invoice and where
//   it stands, then the split by developer and by team member.
//
// Data: GET /cp/analytics/commission (totals are all-time; the server does not
// narrow them by date) and GET /cp/commission-invoices.

import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Card, CardContent, CardActionArea, Typography, Grid, Stack, Chip, Skeleton,
  Table, TableBody, TableCell, TableHead, TableRow, Button, Alert, Divider, useTheme,
} from '@mui/material';
import {
  LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip as ReTooltip,
} from 'recharts';
import { cpAnalyticsAPI, cpCommissionInvoicesAPI } from '../../services/api';
import {
  fmtMoneyIN, fmtMoney, fmtDate, fullName, CONTEXT_LABEL,
  INVOICE_STATUS_LABEL, INVOICE_STATUS_COLOR, useIsPhone,
} from '../../components/cp-portal/cpFormat';

// Invoice groups shown as quick filters. The statuses are the server's.
const INVOICE_GROUPS = [
  { key: 'all', label: 'All', statuses: null },
  { key: 'to_send', label: 'To send', statuses: ['draft', 'rejected'] },
  { key: 'awaiting', label: 'Awaiting payment', statuses: ['submitted', 'approved'] },
  { key: 'paid', label: 'Paid', statuses: ['paid'] },
];

const Figure = ({ label, value, hint, color, loading }) => (
  <Card variant="outlined" sx={{ height: '100%' }}>
    <CardContent>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="h5" sx={{ fontWeight: 700, mt: 0.5, color: color || 'text.primary' }}>
        {loading ? <Skeleton width={110} /> : value}
      </Typography>
      <Typography variant="caption" color="text.secondary">{hint}</Typography>
    </CardContent>
  </Card>
);

const CommissionDashboardPage = () => {
  const navigate = useNavigate();
  const theme = useTheme();
  const isPhone = useIsPhone();
  const [data, setData] = useState(null);
  const [invoices, setInvoices] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [group, setGroup] = useState('all');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.allSettled([
      cpAnalyticsAPI.getCommission().then((r) => r.data?.data),
      cpCommissionInvoicesAPI.list({ limit: 500 }).then((r) => r.data?.data),
    ]).then(([c, inv]) => {
      if (cancelled) return;
      setData(c.status === 'fulfilled' ? c.value : null);
      setInvoices(inv.status === 'fulfilled' && Array.isArray(inv.value) ? inv.value : null);
      setFailed(c.status !== 'fulfilled');
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const currencies = data?.summary?.byCurrency || [];
  const inr = currencies.find((c) => c.currency === 'INR') || currencies[0] || null;
  const ccy = inr?.currency || 'INR';

  // Invoiced = commission (before tax) on invoices sent to developers.
  const invoiced = useMemo(() => (invoices || [])
    .filter((i) => ['submitted', 'approved', 'paid'].includes(i.status) && (i.currency || 'INR') === ccy)
    .reduce((s, i) => s + (Number(i.baseAmount) || 0), 0), [invoices, ccy]);

  const shownInvoices = useMemo(() => {
    const g = INVOICE_GROUPS.find((x) => x.key === group);
    const list = invoices || [];
    return g?.statuses ? list.filter((i) => g.statuses.includes(i.status)) : list;
  }, [invoices, group]);
  const countIn = (g) => (g.statuses ? (invoices || []).filter((i) => g.statuses.includes(i.status)).length : (invoices || []).length);

  const months = (data?.series?.byMonth || []).filter((m) => (m.currency || 'INR') === ccy);
  const byDeveloper = (data?.breakdowns?.byDeveloper || []).filter((d) => d.expected > 0 || d.received > 0);
  const byAgent = (data?.breakdowns?.byAgent || []).filter((a) => a.expected > 0 || a.received > 0);

  const openInvoice = (inv) => {
    if (inv.prospect?._id) navigate(`/partner/prospects/${inv.prospect._id}?tab=commission`);
  };

  return (
    <Box>
      <Box sx={{ mb: 2 }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>Commission</Typography>
        <Typography variant="body2" color="text.secondary">
          What you have earned, invoiced and been paid across all developers, since you started.
        </Typography>
      </Box>

      {failed && !loading && (
        <Alert severity="error" sx={{ mb: 2 }}>
          We could not show your commission totals. Check your internet and open this page again.
        </Alert>
      )}
      {currencies.length > 1 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          The totals below are for {ccy} only. You also have commission in {currencies.filter((c) => c.currency !== ccy).map((c) => c.currency).join(', ')}.
        </Alert>
      )}

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}>
          <Figure loading={loading} label="Earned" value={fmtMoneyIN(inr?.expected ?? 0)}
            hint="From the agreed commission on your prospects" />
        </Grid>
        <Grid item xs={6} md={3}>
          <Figure loading={loading} label="Invoiced" value={invoices ? fmtMoneyIN(invoiced) : '—'}
            hint="On invoices sent to developers, before tax" />
        </Grid>
        <Grid item xs={6} md={3}>
          <Figure loading={loading} label="Paid" value={fmtMoneyIN(inr?.received ?? 0)} color="success.main"
            hint="Payments you have received" />
        </Grid>
        <Grid item xs={6} md={3}>
          <Figure loading={loading} label="Pending" value={fmtMoneyIN(inr?.outstanding ?? 0)}
            color={inr?.outstanding > 0 ? 'warning.main' : undefined}
            hint="Earned but not yet paid" />
        </Grid>
      </Grid>

      {/* ── Invoices ── */}
      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Commission invoices</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            To raise an invoice, open a booked prospect and go to its Commission tab.
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
            {INVOICE_GROUPS.map((g) => (
              <Chip key={g.key}
                label={invoices ? `${g.label} (${countIn(g)})` : g.label}
                color={group === g.key ? 'primary' : 'default'}
                variant={group === g.key ? 'filled' : 'outlined'}
                onClick={() => setGroup(g.key)} />
            ))}
            <Button size="small" onClick={() => navigate('/partner/prospects?status=Booked')}>
              See booked prospects
            </Button>
          </Stack>

          {loading ? (
            <Skeleton variant="rectangular" height={120} />
          ) : !invoices ? (
            <Typography variant="body2" color="text.secondary">
              We could not show your invoices. Check your internet and open this page again.
            </Typography>
          ) : shownInvoices.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              {invoices.length === 0 ? 'You have not raised any invoice yet.' : 'No invoices here.'}
            </Typography>
          ) : isPhone ? (
            <Stack spacing={1}>
              {shownInvoices.map((inv) => (
                <Card key={inv._id} variant="outlined">
                  <CardActionArea onClick={() => openInvoice(inv)}>
                    <CardContent sx={{ py: 1.5 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{fullName(inv.prospect) || '—'}</Typography>
                          <Typography variant="caption" color="text.secondary" noWrap>
                            {inv.developerOrg?.name || 'Developer'} · {inv.invoiceNumber || 'Draft'}
                          </Typography>
                        </Box>
                        <Chip size="small" label={INVOICE_STATUS_LABEL[inv.status] || 'Not set'} color={INVOICE_STATUS_COLOR[inv.status] || 'default'} />
                      </Stack>
                      <Typography variant="body2" sx={{ mt: 0.5 }}>
                        Net payable <strong>{fmtMoney(inv.netPayable, inv.currency)}</strong>
                      </Typography>
                    </CardContent>
                  </CardActionArea>
                </Card>
              ))}
            </Stack>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Invoice no.</TableCell>
                  <TableCell>Prospect</TableCell>
                  <TableCell>Developer</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Commission</TableCell>
                  <TableCell align="right">Net payable</TableCell>
                  <TableCell>Sent on</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shownInvoices.map((inv) => (
                  <TableRow key={inv._id} hover sx={{ cursor: inv.prospect?._id ? 'pointer' : 'default' }} onClick={() => openInvoice(inv)}>
                    <TableCell>{inv.invoiceNumber || 'Draft'}</TableCell>
                    <TableCell>{fullName(inv.prospect) || '—'}</TableCell>
                    <TableCell>{inv.developerOrg?.name || '—'}</TableCell>
                    <TableCell><Chip size="small" label={INVOICE_STATUS_LABEL[inv.status] || 'Not set'} color={INVOICE_STATUS_COLOR[inv.status] || 'default'} /></TableCell>
                    <TableCell align="right">{fmtMoney(inv.baseAmount, inv.currency)}</TableCell>
                    <TableCell align="right"><strong>{fmtMoney(inv.netPayable, inv.currency)}</strong></TableCell>
                    <TableCell>{inv.submittedAt ? fmtDate(inv.submittedAt) : '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Grid container spacing={2}>
        {/* ── By developer ── */}
        <Grid item xs={12} md={byAgent.length > 0 ? 6 : 12}>
          <Card variant="outlined" sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>By developer</Typography>
              {loading ? (
                <Skeleton variant="rectangular" height={120} />
              ) : byDeveloper.length === 0 ? (
                <Typography variant="body2" color="text.secondary">No commission with any developer yet.</Typography>
              ) : (
                <Stack spacing={1.25} divider={<Divider flexItem />}>
                  {byDeveloper.slice(0, 10).map((d, i) => (
                    <Box key={`${d.developerId}-${i}`}>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{d.developerName || 'Developer'}</Typography>
                        <Chip size="small" variant="outlined" label={CONTEXT_LABEL[d.context] || 'Developer'} />
                      </Stack>
                      <Typography variant="body2" color="text.secondary">
                        Earned {fmtMoneyIN(d.expected)} · Paid {fmtMoneyIN(d.received)} · Pending {fmtMoneyIN(Math.max(0, d.expected - d.received))}
                      </Typography>
                    </Box>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* ── By team member (owners and managers) ── */}
        {byAgent.length > 0 && (
          <Grid item xs={12} md={6}>
            <Card variant="outlined" sx={{ height: '100%' }}>
              <CardContent>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>By team member</Typography>
                <Stack spacing={1.25} divider={<Divider flexItem />}>
                  {byAgent.slice(0, 10).map((a, i) => (
                    <Box key={`${a.agentId}-${i}`}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{a.agentName || '—'}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        Earned {fmtMoneyIN(a.expected)} · Paid {fmtMoneyIN(a.received)}
                      </Typography>
                    </Box>
                  ))}
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        )}

        {/* ── Received month by month ── */}
        {months.length >= 2 && (
          <Grid item xs={12}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Commission paid to you, last 12 months</Typography>
                <Box sx={{ height: 200 }}>
                  <ResponsiveContainer>
                    <LineChart data={months} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis hide />
                      <ReTooltip formatter={(v) => [fmtMoneyIN(v), 'Paid']} />
                      <Line type="monotone" dataKey="received" stroke={theme.palette.success.main} strokeWidth={2} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        )}

        {/* ── Reconciliation ── */}
        <Grid item xs={12}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Reconciliation</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Compares the commission in your records with what each developer has recorded, so you can spot differences.
              </Typography>
              <Button variant="outlined" onClick={() => navigate('/partner/commission/reconciliation')}>
                Open reconciliation
              </Button>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default CommissionDashboardPage;
