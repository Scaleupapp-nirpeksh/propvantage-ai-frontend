// File: src/pages/cp-portal/ReconciliationDashboardPage.js
// Description: SP5 — /partner/commission/reconciliation. The headline
//   cross-org feature: four filter-tab KPI tiles, sortable table, drill-
//   through drawer with side-by-side CP vs developer ledger, mark-reviewed
//   action, embedded AIInsightCard.

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Box, Card, CardContent, Typography, Stack, Chip, Skeleton, Grid, Tabs, Tab,
  Table, TableBody, TableCell, TableHead, TableRow, Drawer, Divider, Button,
  IconButton, Tooltip as MuiTooltip,
} from '@mui/material';
import { FactCheck, Close, Done } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { cpAnalyticsAPI } from '../../services/api';
import { leadStageLabel } from '../../constants/statusConfig';
import { serverReason } from '../../utils/plainError';
import AIInsightCard from '../../components/ai/AIInsightCard';

const fmtMoneyIN = (v) => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  if (v >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `₹${(v / 1e5).toFixed(2)} lakh`;
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
};

const STATUS_TABS = [
  { key: 'all',         label: 'All' },
  { key: 'mismatched',  label: 'Amounts differ', color: 'error' },
  { key: 'cp_only',     label: 'Only in your books', color: 'warning' },
  { key: 'dev_only',    label: 'Only with developer', color: 'info' },
  { key: 'matched',     label: 'Matches',    color: 'success' },
];

// Plain words for each result (the values themselves come from the server).
const STATUS_LABEL = {
  matched: 'Matches', mismatched: 'Amounts differ', cp_only: 'Only in your books',
  dev_only: 'Only with developer', pending_trigger: 'Not booked yet', no_record: 'Nothing entered yet',
};
const PAYOUT_STATUS_LABEL = {
  accrued: 'Earned, not paid yet', pending: 'Not paid yet', paid: 'Paid',
  partially_paid: 'Part paid', cancelled: 'Cancelled',
};
const fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

const STATUS_COLOR = {
  matched: 'success', mismatched: 'error', cp_only: 'warning', dev_only: 'info',
  pending_trigger: 'default', no_record: 'default',
};

const ReconciliationDashboardPage = () => {
  const { enqueueSnackbar } = useSnackbar();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('all');
  const [drawerId, setDrawerId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    cpAnalyticsAPI.getReconciliation({ range: 'all' })
      .then((r) => { setData(r.data?.data); setLoading(false); })
      .catch(() => { setData(null); setLoading(false); });
  }, []);
  useEffect(() => { load(); }, [load]);

  const filteredRows = useMemo(() => {
    const rows = data?.rows || [];
    if (tab === 'all') return rows;
    return rows.filter((r) => r.status === tab);
  }, [data, tab]);

  const openDrawer = (id) => {
    setDrawerId(id);
    setDetail(null);
    setDetailLoading(true);
    cpAnalyticsAPI.getReconciliationDetail(id)
      .then((r) => { setDetail(r.data?.data); setDetailLoading(false); })
      .catch(() => { setDetail(null); setDetailLoading(false); enqueueSnackbar('We could not open this. Try again.', { variant: 'error' }); });
  };

  const markReviewed = async () => {
    try {
      await cpAnalyticsAPI.markReconciliationReviewed(drawerId);
      enqueueSnackbar('Marked as checked.', { variant: 'success' });
      setDrawerId(null);
      load();
    } catch (err) {
      enqueueSnackbar(serverReason(err, 'We could not mark this as checked. Try again.'), { variant: 'error' });
    }
  };

  const s = data?.summary || {};

  return (
    <Box>
      <Stack direction="row" alignItems="center" sx={{ mb: 2 }}>
        <FactCheck sx={{ mr: 1, color: 'primary.main' }} />
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>Commission check with developers</Typography>
          <Typography variant="body2" color="text.secondary">
            Your commission numbers next to what each developer has entered.
          </Typography>
        </Box>
      </Stack>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[
          { k: 'matched',    label: 'Matches',    color: 'success.main' },
          { k: 'cpOnly',     label: 'Only in your books', color: 'warning.main' },
          { k: 'devOnly',    label: 'Only with developer', color: 'info.main' },
          { k: 'mismatched', label: 'Amounts differ', color: 'error.main' },
        ].map(({ k, label, color }) => (
          <Grid item xs={6} md={3} key={k}>
            <Card variant="outlined"><CardContent>
              <Typography variant="caption" color="text.secondary">{label}</Typography>
              <Typography variant="h4" sx={{ fontWeight: 700, mt: 0.5, color }}>
                {loading ? <Skeleton width={40} /> : (s[k] ?? 0)}
              </Typography>
            </CardContent></Card>
          </Grid>
        ))}
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12} md={8}>
          <Card variant="outlined"><CardContent>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 1 }}>
              {STATUS_TABS.map((t) => <Tab key={t.key} value={t.key} label={t.label} sx={{ textTransform: 'none' }} />)}
            </Tabs>
            {loading
              ? <Skeleton variant="rectangular" height={300} />
              : (
                <Table size="small">
                  <TableHead><TableRow><TableCell>Lead</TableCell><TableCell>Result</TableCell><TableCell>Stage</TableCell><TableCell align="right">You expect</TableCell><TableCell align="right">Developer expects</TableCell><TableCell align="right">Difference</TableCell><TableCell></TableCell></TableRow></TableHead>
                  <TableBody>
                    {filteredRows.length === 0
                      ? <TableRow><TableCell colSpan={7}><Typography variant="body2" color="text.secondary" align="center" sx={{ py: 2 }}>Nothing here.</Typography></TableCell></TableRow>
                      : filteredRows.map((r) => (
                        <TableRow key={String(r.prospectId)} hover sx={{ cursor: 'pointer' }} onClick={() => openDrawer(r.prospectId)}>
                          <TableCell><Stack><Typography variant="body2">{r.prospectName}</Typography><Typography variant="caption" color="text.secondary">{r.phone}</Typography></Stack></TableCell>
                          <TableCell><Chip size="small" label={STATUS_LABEL[r.status] || 'Not set'} color={STATUS_COLOR[r.status] || 'default'} /></TableCell>
                          <TableCell><Typography variant="caption">{r.leadStatus ? leadStageLabel(r.leadStatus) : '—'}</Typography></TableCell>
                          <TableCell align="right">{fmtMoneyIN(r.cpExpected)}</TableCell>
                          <TableCell align="right">{fmtMoneyIN(r.devExpected)}</TableCell>
                          <TableCell align="right" sx={{ color: r.expectedDelta > 0 ? 'error.main' : 'inherit' }}>
                            {r.expectedDelta > 0 ? fmtMoneyIN(r.expectedDelta) : '—'}
                          </TableCell>
                          <TableCell align="right">
                            {r.reviewedAt && <MuiTooltip title="Checked"><Done fontSize="small" color="success" /></MuiTooltip>}
                          </TableCell>
                        </TableRow>
                      ))
                    }
                  </TableBody>
                </Table>
              )
            }
          </CardContent></Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <AIInsightCard surface="commission_reconciliation" compact={false} />
        </Grid>
      </Grid>

      <Drawer anchor="right" open={!!drawerId} onClose={() => setDrawerId(null)} PaperProps={{ sx: { width: { xs: '100vw', md: 520 } } }}>
        <Box sx={{ p: 2 }}>
          <Stack direction="row" alignItems="center" sx={{ mb: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, flexGrow: 1 }}>Commission check</Typography>
            <IconButton onClick={() => setDrawerId(null)}><Close /></IconButton>
          </Stack>
          {detailLoading
            ? <><Skeleton height={40} /><Skeleton height={120} /><Skeleton height={120} /></>
            : !detail
            ? <Typography variant="body2" color="text.secondary">Nothing to show for this lead.</Typography>
            : <>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{detail.prospect?.name}</Typography>
              <Typography variant="caption" color="text.secondary">{detail.prospect?.phone}</Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 1, mb: 2 }}>
                <Chip size="small" label={STATUS_LABEL[detail.status] || 'Not set'} color={STATUS_COLOR[detail.status] || 'default'} />
                <Chip size="small" variant="outlined" label={`Stage: ${detail.lead?.status ? leadStageLabel(detail.lead.status) : '—'}`} />
              </Stack>
              <Typography variant="body2" sx={{ mb: 2 }}>{detail.explanation}</Typography>

              <Divider sx={{ my: 2 }}><Chip size="small" label="Your numbers" /></Divider>
              <Stack spacing={0.5}>
                <Typography variant="caption">Agreed commission: {detail.cpLedger?.agreement?.type === 'percentage' ? `${detail.cpLedger?.agreement?.value}%` : detail.cpLedger?.agreement?.type === 'flat' ? fmtMoneyIN(detail.cpLedger?.agreement?.value) : '—'}</Typography>
                <Typography variant="caption">Expected: <strong>{fmtMoneyIN(detail.cpLedger?.expectedAmount)}</strong></Typography>
                <Typography variant="caption">Received: <strong>{fmtMoneyIN(detail.cpLedger?.receivedAmount)}</strong> ({detail.cpLedger?.payments?.length || 0} payment{(detail.cpLedger?.payments?.length || 0) === 1 ? '' : 's'})</Typography>
              </Stack>

              <Divider sx={{ my: 2 }}><Chip size="small" label="Developer's numbers" /></Divider>
              {(detail.devRecords || []).length === 0
                ? <Typography variant="caption" color="text.secondary">The developer has not entered any commission for this lead yet.</Typography>
                : detail.devRecords.map((r, i) => (
                  <Stack key={i} spacing={0.5} sx={{ mb: 1 }}>
                    <Typography variant="caption">Before tax: <strong>{fmtMoneyIN(r.grossAmount)}</strong> · After tax: <strong>{fmtMoneyIN(r.netAmount)}</strong> · {PAYOUT_STATUS_LABEL[r.status] || 'Not set'}</Typography>
                    <Typography variant="caption">Payments to you: {(r.payouts || []).filter((p) => p.status === 'paid').length} paid of {(r.payouts || []).length}</Typography>
                  </Stack>
                ))
              }

              {detail.reviewedAt
                ? <Typography variant="caption" color="success.main" sx={{ mt: 2, display: 'block' }}>Checked on {fmtDate(detail.reviewedAt)}</Typography>
                : <Button variant="contained" fullWidth sx={{ mt: 3 }} onClick={markReviewed}>Mark as checked</Button>
              }
            </>
          }
        </Box>
      </Drawer>
    </Box>
  );
};

export default ReconciliationDashboardPage;
