/**
 * File: src/pages/payments/PaymentDashboardPage.js
 * Payments overview (/payments/dashboard). Answers three things:
 *   1. How much came in (last 30 days)   -> GET /payments/reports/statistics?period=30
 *   2. How much is late, from how many   -> GET /payments/reports/overdue
 *   3. How much is due today             -> GET /payments/reports/due-today
 * Each links to the screen that lists it.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Grid,
  Card,
  CardActionArea,
  CardContent,
  Typography,
  Button,
  Alert,
  Skeleton,
} from '@mui/material';
import { Add, ArrowForward, AccountBalance } from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { paymentAPI } from '../../services/api';
import { PageHeader } from '../../components/common';
import { formatCurrency } from '../../utils/formatters';
import { loadWhoOwes, clearWhoOwes, totalOf } from './whoOwesData';

// The statistics endpoint counts payments received in the last `period` days.
const PERIOD_DAYS = 30;

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

const Tile = ({ title, amount, detail, linkLabel, onOpen, color, loading, problem }) => {
  const body = (
    <CardContent sx={{ p: 3 }}>
      <Typography variant="subtitle1" color="text.secondary" gutterBottom>
        {title}
      </Typography>
      {loading ? (
        <>
          <Skeleton variant="text" width="70%" height={48} />
          <Skeleton variant="text" width="50%" />
        </>
      ) : problem ? (
        <Typography variant="body2" color="text.secondary">{problem}</Typography>
      ) : (
        <>
          <Typography variant="h4" fontWeight={700} color={color} sx={{ wordBreak: 'break-word' }}>
            {formatCurrency(amount)}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {detail}
          </Typography>
          {onOpen && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 2, color: 'primary.main' }}>
              <Typography variant="body2" fontWeight={600}>{linkLabel}</Typography>
              <ArrowForward sx={{ fontSize: 16 }} />
            </Box>
          )}
        </>
      )}
    </CardContent>
  );

  return (
    <Card sx={{ height: '100%' }}>
      {onOpen && !loading && !problem ? (
        <CardActionArea onClick={onOpen} sx={{ height: '100%', display: 'block' }}>
          {body}
        </CardActionArea>
      ) : (
        body
      )}
    </Card>
  );
};

const problemText = (denied) =>
  denied ? 'You are not allowed to see this. Ask your admin.' : 'We could not load this. Check your internet and try again.';

const PaymentDashboardPage = () => {
  const navigate = useNavigate();
  const { canAccess, isOwner, checkPerm } = useAuth();

  const canViewPayments = canAccess && canAccess.payments ? canAccess.payments() : true;
  const canSeeReport = canAccess && canAccess.salesReports ? canAccess.salesReports() : true;
  const canEnterPayment = canAccess && canAccess.salesPipeline ? canAccess.salesPipeline() : true;
  const canMatchStatement = Boolean(isOwner || (checkPerm && checkPerm('payments:bank_statement')));

  const [loading, setLoading] = useState(true);
  const [received, setReceived] = useState({ ok: false, denied: false, data: null });
  const [owed, setOwed] = useState(null);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      paymentAPI
        .getPaymentStatistics({ period: PERIOD_DAYS })
        .then((res) => ({ ok: true, denied: false, data: res.data?.data || null }))
        .catch((err) => {
          console.error('Error loading collections:', err);
          return { ok: false, denied: err?.response?.status === 403, data: null };
        }),
      loadWhoOwes(),
    ]).then(([receivedAnswer, owedAnswer]) => {
      if (cancelled) return;
      setReceived(receivedAnswer);
      setOwed(owedAnswer);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => (canViewPayments ? load() : undefined), [canViewPayments, load]);

  if (!canViewPayments) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">
          You are not allowed to see payments. Ask your admin.
        </Alert>
      </Box>
    );
  }

  const payments = received.data?.payments;
  const paymentCount = Number(payments?.totalPayments) || 0;
  const late = owed?.late;
  const today = owed?.today;
  const anyFailed =
    !loading && ((!received.ok && !received.denied) || (late && !late.ok && !late.denied) || (today && !today.ok && !today.denied));

  const handleRetry = () => {
    clearWhoOwes();
    load();
  };

  return (
    <Box sx={{ width: '100%', p: { xs: 2, md: 3 } }}>
      <PageHeader
        title="Payments overview"
        subtitle="Collections, overdue amounts and amounts due today"
        actions={
          canEnterPayment || canMatchStatement ? (
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {canMatchStatement && (
                <Button variant="outlined" startIcon={<AccountBalance />} onClick={() => navigate('/payments/bank-statements')}>
                  Match a bank statement
                </Button>
              )}
              {canEnterPayment && (
                <Button variant="contained" startIcon={<Add />} onClick={() => navigate('/payments/record')}>
                  Record payment
                </Button>
              )}
            </Box>
          ) : undefined
        }
      />

      {anyFailed && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={<Button color="inherit" size="small" onClick={handleRetry}>Try again</Button>}
        >
          Some numbers did not load. Check your internet and try again.
        </Alert>
      )}

      <Grid container spacing={2}>
        <Grid item xs={12} md={4}>
          <Tile
            title={`Collections, last ${PERIOD_DAYS} days`}
            loading={loading}
            problem={!loading && !received.ok ? problemText(received.denied) : ''}
            amount={Number(payments?.totalAmount) || 0}
            detail={paymentCount > 0 ? plural(paymentCount, 'payment', 'payments') : 'No payments in this time'}
            color="success.main"
            linkLabel="See payments received"
            onOpen={canSeeReport ? () => navigate('/payments/reports') : undefined}
          />
        </Grid>
        <Grid item xs={12} md={4}>
          <Tile
            title="Overdue"
            loading={loading}
            problem={!loading && late && !late.ok ? problemText(late.denied) : ''}
            amount={late ? totalOf(late.rows) : 0}
            detail={late && late.rows.length > 0 ? `From ${plural(late.rows.length, 'customer', 'customers')}` : 'No overdue payments'}
            color={late && late.rows.length > 0 ? 'error.main' : 'text.primary'}
            linkLabel="See overdue payments"
            onOpen={() => navigate('/payments/overdue')}
          />
        </Grid>
        <Grid item xs={12} md={4}>
          <Tile
            title="Due today"
            loading={loading}
            problem={!loading && today && !today.ok ? problemText(today.denied) : ''}
            amount={today ? totalOf(today.rows) : 0}
            detail={today && today.rows.length > 0 ? `From ${plural(today.rows.length, 'customer', 'customers')}` : 'Nothing is due today'}
            color="text.primary"
            linkLabel="See payments due today"
            onOpen={() => navigate('/payments/due-today')}
          />
        </Grid>
      </Grid>
    </Box>
  );
};

export default PaymentDashboardPage;
