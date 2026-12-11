// File: src/pages/cp-portal/ReconciliationDashboardPage.js
// /partner/commission/reconciliation — your commission records next to each
// developer's records, prospect by prospect, for every prospect registered
// with a developer on PropVantage.
//
// Data: GET /cp/analytics/reconciliation, …/:prospectId and
// POST …/:prospectId/reviewed.

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Card, CardContent, CardActionArea, Typography, Stack, Chip, Skeleton, Tabs, Tab,
  Table, TableBody, TableCell, TableHead, TableRow, Drawer, Divider, Button,
  IconButton, Tooltip as MuiTooltip, Alert,
} from '@mui/material';
import { Close, Done } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { cpAnalyticsAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';
import {
  fmtMoneyIN, fmtMoney, fmtDate, statusLabel, devTotals,
  RECON_LABEL, RECON_COLOR, RECON_EXPLAIN, useIsPhone,
} from '../../components/cp-portal/cpFormat';

// Tabs filter on the result the server gives each row; summaryKey is the
// matching count in the server's summary.
const STATUS_TABS = [
  { key: 'all' },
  { key: 'mismatched', summaryKey: 'mismatched' },
  { key: 'cp_only', summaryKey: 'cpOnly' },
  { key: 'dev_only', summaryKey: 'devOnly' },
  { key: 'matched', summaryKey: 'matched' },
];

const ReconciliationDashboardPage = () => {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const isPhone = useIsPhone();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState('all');
  const [drawerId, setDrawerId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [marking, setMarking] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    cpAnalyticsAPI.getReconciliation({ range: 'all' })
      .then((r) => { setData(r.data?.data); setLoading(false); })
      .catch(() => { setData(null); setFailed(true); setLoading(false); });
  }, []);
  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => data?.rows || [], [data]);
  const filteredRows = useMemo(
    () => (tab === 'all' ? rows : rows.filter((r) => r.status === tab)),
    [rows, tab],
  );
  const s = data?.summary || {};

  const openDrawer = (id) => {
    setDrawerId(id);
    setDetail(null);
    setDetailLoading(true);
    cpAnalyticsAPI.getReconciliationDetail(id)
      .then((r) => { setDetail(r.data?.data); setDetailLoading(false); })
      .catch(() => {
        setDetail(null);
        setDetailLoading(false);
        enqueueSnackbar('We could not open this. Try again.', { variant: 'error' });
      });
  };

  const markReviewed = async () => {
    setMarking(true);
    try {
      await cpAnalyticsAPI.markReconciliationReviewed(drawerId);
      enqueueSnackbar('Marked as reviewed.', { variant: 'success' });
      setDrawerId(null);
      load();
    } catch (err) {
      enqueueSnackbar(serverReason(err, 'We could not mark this as reviewed. Try again.'), { variant: 'error' });
    } finally {
      setMarking(false);
    }
  };

  const tabLabel = (t) => {
    const name = t.key === 'all' ? 'All' : RECON_LABEL[t.key];
    const count = t.key === 'all' ? rows.length : (s[t.summaryKey] ?? 0);
    return loading ? name : `${name} (${count})`;
  };

  const dev = devTotals(detail?.devRecords);
  const agreement = detail?.cpLedger?.agreement;

  return (
    <Box>
      <Box sx={{ mb: 2 }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>Reconciliation</Typography>
        <Typography variant="body2" color="text.secondary">
          Reconciliation compares the commission in your records with what each developer has recorded,
          for every prospect registered with a developer on PropVantage. Open a row to see both sides.
        </Typography>
      </Box>

      {failed && (
        <Alert severity="error" sx={{ mb: 2 }}>
          We could not show the reconciliation. Check your internet and open this page again.
        </Alert>
      )}
      {!loading && (s.mismatched || 0) > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {s.mismatched} prospect{s.mismatched === 1 ? '' : 's'} mismatched, by {fmtMoneyIN(s.totalDiscrepancy || 0)} in all.
        </Alert>
      )}

      <Card variant="outlined">
        <CardContent>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 1 }} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
            {STATUS_TABS.map((t) => <Tab key={t.key} value={t.key} label={tabLabel(t)} sx={{ textTransform: 'none' }} />)}
          </Tabs>
          {loading ? (
            <Skeleton variant="rectangular" height={240} />
          ) : filteredRows.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
              {rows.length === 0
                ? 'Nothing to compare yet. Prospects appear here once they are registered with a developer.'
                : 'Nothing in this group.'}
            </Typography>
          ) : isPhone ? (
            <Stack spacing={1}>
              {filteredRows.map((r) => (
                <Card key={String(r.prospectId)} variant="outlined">
                  <CardActionArea onClick={() => openDrawer(r.prospectId)}>
                    <CardContent sx={{ py: 1.5 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{r.prospectName}</Typography>
                          <Typography variant="caption" color="text.secondary">{statusLabel(r.leadStatus === 'unknown' ? '' : r.leadStatus)}</Typography>
                        </Box>
                        <Chip size="small" label={RECON_LABEL[r.status] || 'Not set'} color={RECON_COLOR[r.status] || 'default'} />
                      </Stack>
                      <Typography variant="body2" sx={{ mt: 0.5 }}>
                        Yours {fmtMoneyIN(r.cpExpected)} · Developer’s {fmtMoneyIN(r.devExpected)}
                      </Typography>
                      {r.reviewedAt && (
                        <Typography variant="caption" color="success.main">Reviewed on {fmtDate(r.reviewedAt)}</Typography>
                      )}
                    </CardContent>
                  </CardActionArea>
                </Card>
              ))}
            </Stack>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Prospect</TableCell>
                  <TableCell>Result</TableCell>
                  <TableCell>Developer’s status</TableCell>
                  <TableCell align="right">Your commission</TableCell>
                  <TableCell align="right">Developer’s commission</TableCell>
                  <TableCell align="right">Difference</TableCell>
                  <TableCell align="right">You received</TableCell>
                  <TableCell align="right">Developer paid</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredRows.map((r) => (
                  <TableRow key={String(r.prospectId)} hover sx={{ cursor: 'pointer' }} onClick={() => openDrawer(r.prospectId)}>
                    <TableCell>
                      <Typography variant="body2">{r.prospectName}</Typography>
                      <Typography variant="caption" color="text.secondary">{r.phone}</Typography>
                    </TableCell>
                    <TableCell><Chip size="small" label={RECON_LABEL[r.status] || 'Not set'} color={RECON_COLOR[r.status] || 'default'} /></TableCell>
                    <TableCell>{statusLabel(r.leadStatus === 'unknown' ? '' : r.leadStatus)}</TableCell>
                    <TableCell align="right">{fmtMoneyIN(r.cpExpected)}</TableCell>
                    <TableCell align="right">{fmtMoneyIN(r.devExpected)}</TableCell>
                    <TableCell align="right" sx={{ color: r.status === 'mismatched' && r.expectedDelta > 0 ? 'error.main' : 'inherit' }}>
                      {r.expectedDelta > 0 ? fmtMoneyIN(r.expectedDelta) : '—'}
                    </TableCell>
                    <TableCell align="right">{fmtMoneyIN(r.cpReceived)}</TableCell>
                    <TableCell align="right">{fmtMoneyIN(r.devPaid)}</TableCell>
                    <TableCell align="right">
                      {r.reviewedAt && <MuiTooltip title={`Reviewed on ${fmtDate(r.reviewedAt)}`}><Done fontSize="small" color="success" /></MuiTooltip>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Drawer anchor="right" open={!!drawerId} onClose={() => setDrawerId(null)} PaperProps={{ sx: { width: { xs: '100vw', sm: 480 } } }}>
        <Box sx={{ p: 2 }}>
          <Stack direction="row" alignItems="center" sx={{ mb: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, flexGrow: 1 }}>Both sides</Typography>
            <IconButton aria-label="Close" onClick={() => setDrawerId(null)}><Close /></IconButton>
          </Stack>
          {detailLoading ? (
            <><Skeleton height={40} /><Skeleton height={120} /><Skeleton height={120} /></>
          ) : !detail ? (
            <Typography variant="body2" color="text.secondary">Nothing to show for this prospect.</Typography>
          ) : (
            <>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{detail.prospect?.name}</Typography>
              <Typography variant="body2" color="text.secondary">{detail.prospect?.phone}</Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 1, mb: 1.5 }} flexWrap="wrap" useFlexGap>
                <Chip size="small" label={RECON_LABEL[detail.status] || 'Not set'} color={RECON_COLOR[detail.status] || 'default'} />
                {detail.lead?.status && (
                  <Chip size="small" variant="outlined" label={`Developer’s status: ${statusLabel(detail.lead.status)}`} />
                )}
              </Stack>
              <Typography variant="body2">{RECON_EXPLAIN[detail.status] || ''}</Typography>

              <Divider sx={{ my: 2 }} />
              <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Your records</Typography>
              <Stack spacing={0.5}>
                <Typography variant="body2">
                  Commission agreement:{' '}
                  {agreement?.type === 'percentage' ? `${agreement.value}% of the agreement value`
                    : agreement?.type === 'flat' ? `${fmtMoney(agreement.value, agreement.currency)} fixed amount`
                      : 'Not set'}
                </Typography>
                <Typography variant="body2">Commission: <strong>{fmtMoney(detail.cpLedger?.expectedAmount)}</strong></Typography>
                <Typography variant="body2">
                  Received: <strong>{fmtMoney(detail.cpLedger?.receivedAmount)}</strong>
                  {' '}({detail.cpLedger?.payments?.length || 0} payment{(detail.cpLedger?.payments?.length || 0) === 1 ? '' : 's'})
                </Typography>
              </Stack>

              <Divider sx={{ my: 2 }} />
              <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Developer’s records</Typography>
              {dev.count === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  The developer has not recorded any commission for this prospect yet.
                </Typography>
              ) : (
                <Stack spacing={0.5}>
                  <Typography variant="body2">Commission: <strong>{fmtMoney(dev.expected)}</strong></Typography>
                  <Typography variant="body2">Paid to you: <strong>{fmtMoney(dev.paid)}</strong></Typography>
                </Stack>
              )}

              {(detail.discrepancy?.expectedDelta > 0 || detail.discrepancy?.receivedDelta > 0) && detail.status === 'mismatched' && (
                <Alert severity="warning" sx={{ mt: 2 }}>
                  {detail.discrepancy.expectedDelta > 0 && `Commission differs by ${fmtMoney(detail.discrepancy.expectedDelta)}. `}
                  {detail.discrepancy.receivedDelta > 0 && `Payments differ by ${fmtMoney(detail.discrepancy.receivedDelta)}.`}
                </Alert>
              )}

              <Stack spacing={1} sx={{ mt: 3 }}>
                <Button variant="outlined" fullWidth
                  onClick={() => navigate(`/partner/prospects/${drawerId}?tab=commission`)}>
                  Open this prospect’s commission
                </Button>
                {detail.reviewedAt ? (
                  <Typography variant="body2" color="success.main">Reviewed on {fmtDate(detail.reviewedAt)}</Typography>
                ) : (
                  <Button variant="contained" fullWidth onClick={markReviewed} disabled={marking}>
                    {marking ? 'Saving…' : 'Mark as reviewed'}
                  </Button>
                )}
              </Stack>
            </>
          )}
        </Box>
      </Drawer>
    </Box>
  );
};

export default ReconciliationDashboardPage;
