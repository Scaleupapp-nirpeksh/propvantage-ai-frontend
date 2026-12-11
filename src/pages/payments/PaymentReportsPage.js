/**
 * File: src/pages/payments/PaymentReportsPage.js
 * Payments report (/payments/reports): real payments received only.
 *
 * Everything here comes from GET /payments/reports/statistics?period=<days>:
 *   payments        { totalPayments, totalAmount }      received in the last <days> days
 *   methodBreakdown [{ _id: method, count, amount }]    the same payments, by how they were paid
 *   position        { totalScheduled, totalCollected, totalOutstanding,
 *                     overdueOutstanding, collectionRate }   all time
 * The server has no list of every payment across customers, so this page does not
 * show one. Each customer's payments are on their payment plan.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box,
  Grid,
  Card,
  CardContent,
  CardHeader,
  Typography,
  Button,
  TextField,
  MenuItem,
  Alert,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Link,
  Snackbar,
} from '@mui/material';
import { Download } from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { paymentAPI } from '../../services/api';
import { PageHeader, EmptyState } from '../../components/common';
import { formatCurrency, formatPercentage } from '../../utils/formatters';
import { downloadCsv } from '../../utils/exportCsv';

const TIME_PERIODS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last 12 months' },
];

const METHOD_LABELS = {
  cash: 'Cash',
  cheque: 'Cheque',
  bank_transfer: 'Bank transfer',
  online_payment: 'UPI or online',
  card_payment: 'Card',
  demand_draft: 'Demand draft',
  home_loan: 'Home loan',
};

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

const Figure = ({ label, value, note, color = 'text.primary' }) => (
  <Box>
    <Typography variant="body2" color="text.secondary">{label}</Typography>
    <Typography variant="h5" fontWeight={700} color={color} sx={{ wordBreak: 'break-word' }}>
      {value}
    </Typography>
    {note && (
      <Typography variant="body2" color="text.secondary">{note}</Typography>
    )}
  </Box>
);

const PaymentReportsPage = () => {
  const navigate = useNavigate();
  const { canAccess } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const canViewPayments = canAccess && canAccess.payments ? canAccess.payments() : true;

  const wantedPeriod = searchParams.get('period');
  const [period, setPeriod] = useState(TIME_PERIODS.some((p) => p.value === wantedPeriod) ? wantedPeriod : '30');
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState('');
  const [statistics, setStatistics] = useState(null);
  const [message, setMessage] = useState('');

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setProblem('');
    paymentAPI
      .getPaymentStatistics({ period })
      .then((res) => {
        if (cancelled) return;
        setStatistics(res.data?.data || null);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Error loading the payments report:', err);
        setStatistics(null);
        setProblem(
          err?.response?.status === 403
            ? 'You are not allowed to see this report. Ask your admin.'
            : 'We could not load the report. Check your internet and try again.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period]);

  useEffect(() => (canViewPayments ? load() : undefined), [canViewPayments, load]);

  const handlePeriodChange = (event) => {
    setPeriod(event.target.value);
    setSearchParams({ period: event.target.value }, { replace: true });
  };

  if (!canViewPayments) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">You are not allowed to see payments. Ask your admin.</Alert>
      </Box>
    );
  }

  const periodLabel = (TIME_PERIODS.find((p) => p.value === period)?.label || '').toLowerCase();
  const receivedAmount = num(statistics?.payments?.totalAmount);
  const receivedCount = num(statistics?.payments?.totalPayments);
  const methods = (Array.isArray(statistics?.methodBreakdown) ? statistics.methodBreakdown : [])
    .map((row) => ({
      method: row._id,
      label: METHOD_LABELS[row._id] || 'Other',
      count: num(row.count),
      amount: num(row.amount),
    }))
    .sort((a, b) => b.amount - a.amount);
  const position = statistics?.position || null;

  const handleDownload = () => {
    if (!methods.length) return;
    const columns = [
      { header: 'How it was paid', value: (row) => row.label },
      { header: 'Number of payments', value: (row) => row.count },
      { header: 'Amount (Rs)', value: (row) => row.amount },
    ];
    const rows = [...methods, { label: 'Total', count: receivedCount, amount: receivedAmount }];
    const today = new Date();
    const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    try {
      downloadCsv(`payments-received-${period}-days-${stamp}.csv`, columns, rows);
      setMessage('Saved to a file. Check your Downloads folder.');
    } catch (err) {
      console.error('Error saving the file:', err);
      setMessage('We could not save the file. Try again.');
    }
  };

  return (
    <Box sx={{ width: '100%', p: { xs: 2, md: 3 } }}>
      <PageHeader
        title="Payments report"
        subtitle="Payments received from customers"
        actions={
          <>
            <TextField
              select
              size="small"
              label="Period"
              value={period}
              onChange={handlePeriodChange}
              sx={{ minWidth: 170 }}
            >
              {TIME_PERIODS.map((p) => (
                <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>
              ))}
            </TextField>
            <Button
              variant="outlined"
              startIcon={<Download />}
              onClick={handleDownload}
              disabled={loading || methods.length === 0}
            >
              Download
            </Button>
          </>
        }
      />

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress size={36} />
        </Box>
      ) : problem ? (
        <Alert
          severity="error"
          action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}
        >
          {problem}
        </Alert>
      ) : (
        <Grid container spacing={2}>
          {/* Payments received in the chosen period */}
          <Grid item xs={12}>
            <Card>
              <CardHeader
                title={`Payments received, ${periodLabel}`}
                titleTypographyProps={{ variant: 'h6' }}
              />
              <CardContent sx={{ pt: 0 }}>
                <Figure
                  label="Amount collected"
                  value={formatCurrency(receivedAmount)}
                  note={receivedCount > 0 ? plural(receivedCount, 'payment', 'payments') : undefined}
                  color="success.main"
                />
              </CardContent>

              {methods.length === 0 ? (
                <EmptyState
                  size="small"
                  title="No payments in this time"
                  description="Choose a longer period, or enter a payment."
                  action={{ label: 'Record payment', onClick: () => navigate('/payments/record') }}
                />
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>How it was paid</TableCell>
                        <TableCell align="right">Payments</TableCell>
                        <TableCell align="right">Amount</TableCell>
                        <TableCell align="right">Share</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {methods.map((row) => (
                        <TableRow key={row.method || row.label}>
                          <TableCell>{row.label}</TableCell>
                          <TableCell align="right">{row.count}</TableCell>
                          <TableCell align="right">{formatCurrency(row.amount)}</TableCell>
                          <TableCell align="right">
                            {receivedAmount > 0 ? formatPercentage((row.amount / receivedAmount) * 100) : '-'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Card>
          </Grid>

          {/* All-time position */}
          {position && (
            <Grid item xs={12}>
              <Card>
                <CardHeader
                  title="All bookings, to date"
                  subheader="Not changed by the period above"
                  titleTypographyProps={{ variant: 'h6' }}
                />
                <CardContent sx={{ pt: 0 }}>
                  <Grid container spacing={3}>
                    <Grid item xs={12} sm={6} md={3}>
                      <Figure label="Total of all instalments" value={formatCurrency(num(position.totalScheduled))} />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <Figure
                        label="Received so far"
                        value={formatCurrency(num(position.totalCollected))}
                        color="success.main"
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <Figure label="Still to come" value={formatCurrency(num(position.totalOutstanding))} />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <Figure
                        label="Due date passed, not paid"
                        value={formatCurrency(num(position.overdueOutstanding))}
                        color={num(position.overdueOutstanding) > 0 ? 'error.main' : 'text.primary'}
                      />
                    </Grid>
                  </Grid>
                  {typeof position.collectionRate === 'number' && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                      {`Of the ${formatCurrency(num(position.dueToDate))} that has become due so far, ${formatPercentage(position.collectionRate)} has been received.`}
                    </Typography>
                  )}
                </CardContent>
              </Card>
            </Grid>
          )}

          <Grid item xs={12}>
            <Typography variant="body2" color="text.secondary">
              To see each payment from a customer, open the customer's payment plan.{' '}
              <Link component="button" type="button" variant="body2" onClick={() => navigate('/payments/overdue')}>
                See outstanding dues
              </Link>
            </Typography>
          </Grid>
        </Grid>
      )}

      <Snackbar
        open={Boolean(message)}
        autoHideDuration={6000}
        onClose={() => setMessage('')}
        message={message}
      />
    </Box>
  );
};

export default PaymentReportsPage;
