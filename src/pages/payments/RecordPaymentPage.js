/**
 * File: src/pages/payments/RecordPaymentPage.js
 * "Record payment" page: one short form (PaymentEntryForm).
 * Routes: /payments/record, /payments/record?saleId=<id>,
 *         /payments/plans/:saleId/record-payment
 * When the booking is known from the address, the customer step is skipped.
 */

import React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Box, Card, CardContent, Alert, Button } from '@mui/material';
import { ArrowBack } from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common';
import PaymentEntryForm from './PaymentEntryForm';

const RecordPaymentPage = () => {
  const navigate = useNavigate();
  const { saleId: saleIdParam } = useParams();
  const [searchParams] = useSearchParams();
  const { canAccess } = useAuth();

  const saleId = saleIdParam || searchParams.get('saleId') || undefined;
  const canRecordPayments = canAccess && canAccess.salesPipeline ? canAccess.salesPipeline() : true;

  if (!canRecordPayments) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">
          You are not allowed to enter payments. Ask your admin.
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', p: { xs: 2, md: 3 } }}>
      <PageHeader
        title="Record payment"
        subtitle="Record a payment received from a customer"
        actions={
          <Button variant="outlined" startIcon={<ArrowBack />} onClick={() => navigate(-1)}>
            Back
          </Button>
        }
      />

      <Card sx={{ maxWidth: 640 }}>
        <CardContent>
          <PaymentEntryForm
            key={saleId || 'choose-customer'}
            saleId={saleId}
            onSaved={(result, savedSaleId) =>
              navigate(`/payments/plans/${savedSaleId}`, { state: { message: 'Payment saved' } })
            }
          />
        </CardContent>
      </Card>
    </Box>
  );
};

export default RecordPaymentPage;
