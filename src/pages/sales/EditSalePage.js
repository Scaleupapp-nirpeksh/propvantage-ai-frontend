/**
 * File: src/pages/sales/EditSalePage.js
 * Edit a booking: only what can be changed after booking — its stage and its
 * booking date. The price and the cost sheet are fixed at booking and are
 * shown on the booking page; the instalments are on the payment plan page.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  TextField,
  MenuItem,
  IconButton,
  Alert,
  CircularProgress,
  Stack,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Chip,
} from '@mui/material';
import { ArrowBack, Refresh } from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { salesAPI } from '../../services/api';
import { formatCurrency } from '../../utils/formatters';
import { serverReason } from '../../utils/plainError';
import { ConfirmDialog } from '../../components/common';
import { BOOKING_MOVE_STAGES, bookingStatusLabel, bookingStatusColor } from './bookingStatus';
import { readCostSheet } from './costSheetRows';

const toDateInput = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const EditSalePage = () => {
  const { saleId } = useParams();
  const navigate = useNavigate();
  const { user, canAccess, checkPerm } = useAuth();

  const [sale, setSale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [status, setStatus] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);

  const loadSale = useCallback(async () => {
    if (!saleId) {
      setError('We could not tell which booking to open. Go back and open it from the list.');
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError('');
      const response = await salesAPI.getSale(saleId);
      const saleData = response.data?.data || response.data;
      if (saleData && saleData._id) {
        setSale(saleData);
        setStatus(saleData.status || '');
        setBookingDate(toDateInput(saleData.bookingDate));
      } else {
        setError('We could not find this booking. Go back and open it from the list.');
      }
    } catch (loadError) {
      console.error('Error loading sale:', loadError);
      setError('We could not get this booking. Check your internet and try again.');
    } finally {
      setLoading(false);
    }
  }, [saleId]);

  useEffect(() => {
    loadSale();
  }, [loadSale]);

  const canEdit = canAccess && canAccess.salesPipeline ? canAccess.salesPipeline() : false;
  const canCancel = (checkPerm && checkPerm('sales:cancel')) || (user && (user.role === 'Business Head' || user.role === 'Sales Head' || user.role === 'Project Director'));

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!sale) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error" sx={{ mb: 2 }}>{error || 'We could not find this booking.'}</Alert>
        <Stack direction="row" spacing={2}>
          <Button variant="contained" onClick={loadSale} startIcon={<Refresh />}>Try again</Button>
          <Button variant="outlined" onClick={() => navigate('/sales')}>Back to bookings</Button>
        </Stack>
      </Box>
    );
  }

  // The stage can be moved by hand only between the working stages. Waiting for
  // approval is settled by the approver; a cancelled booking stays cancelled.
  const stageCanMove = BOOKING_MOVE_STAGES.some((s) => s.value === sale.status);
  const statusChanged = stageCanMove && status !== sale.status;
  const dateChanged = bookingDate !== toDateInput(sale.bookingDate);
  const hasChanges = statusChanged || dateChanged;
  const costSheet = readCostSheet(sale);
  const buyerName = [sale.lead?.firstName, sale.lead?.lastName].filter(Boolean).join(' ');

  const handleSave = async () => {
    if (!bookingDate) {
      setError('Enter the booking date.');
      return;
    }
    // PUT /api/sales/:id — send only what changed.
    const updateData = {};
    if (statusChanged) updateData.status = status;
    if (dateChanged) updateData.bookingDate = new Date(`${bookingDate}T00:00:00`).toISOString();

    try {
      setSaving(true);
      setError('');
      await salesAPI.updateSale(saleId, updateData);
      setSuccess('Booking saved');
      await loadSale();
    } catch (saveError) {
      console.error('Error updating sale:', saveError);
      setError(serverReason(saveError, 'We could not save this booking. Check your internet and try again.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmCancelSale = async () => {
    try {
      setSaving(true);
      const response = await salesAPI.cancelSale(saleId, {
        reason: 'Cancelled via edit page',
        cancelledBy: user?._id,
      });
      if (response.data?.pendingApproval) {
        navigate('/sales', { state: { message: 'Cancellation sent for approval' } });
      } else {
        navigate('/sales', { state: { message: 'Booking cancelled' } });
      }
    } catch (cancelError) {
      console.error('Error cancelling sale:', cancelError);
      setError(serverReason(cancelError, 'We could not cancel this booking. Check your internet and try again.'));
    } finally {
      setSaving(false);
      setCancelOpen(false);
    }
  };

  return (
    <Box sx={{ maxWidth: 720, mx: 'auto' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
        <IconButton onClick={() => navigate(`/sales/${saleId}`)} aria-label="Back to the booking">
          <ArrowBack />
        </IconButton>
        <Box>
          <Typography variant="h5" component="h1" fontWeight="bold">Edit booking</Typography>
          <Typography variant="body2" color="text.secondary">
            {[sale.saleNumber, sale.unit?.unitNumber && `Unit ${sale.unit.unitNumber}`, buyerName].filter(Boolean).join(' - ')}
          </Typography>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>
      )}

      {!canEdit && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Your login is not allowed to edit bookings. Ask your admin.
        </Alert>
      )}

      <Stack spacing={3}>
        <Card>
          <CardContent>
            <Stack spacing={2.5}>
              {stageCanMove ? (
                <TextField
                  select
                  fullWidth
                  label="Status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  disabled={!canEdit || saving}
                >
                  {BOOKING_MOVE_STAGES.map((s) => (
                    <MenuItem key={s.value} value={s.value}>{s.label}</MenuItem>
                  ))}
                </TextField>
              ) : (
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>Status</Typography>
                  <Chip label={bookingStatusLabel(sale.status)} color={bookingStatusColor(sale.status)} size="small" />
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    {sale.status === 'Pending Approval'
                      ? 'The status changes when the discount is approved or rejected.'
                      : 'The status of this booking cannot be changed.'}
                  </Typography>
                </Box>
              )}

              <TextField
                fullWidth
                type="date"
                label="Booking date"
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                disabled={!canEdit || saving}
                InputLabelProps={{ shrink: true }}
              />

              {canEdit && (
                <Box>
                  <Button variant="contained" onClick={handleSave} disabled={!hasChanges || saving}>
                    {saving ? 'Saving...' : 'Save changes'}
                  </Button>
                </Box>
              )}
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Typography variant="h6" sx={{ mb: 0.5 }}>Price</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              The price was fixed when the unit was booked. It cannot be changed here.
            </Typography>
            <Table size="small">
              <TableBody>
                {costSheet.rows.map((row, index) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <TableRow key={`${index}-${row.label}`}>
                    <TableCell>{row.label}</TableCell>
                    <TableCell align="right">{formatCurrency(row.amount)}</TableCell>
                  </TableRow>
                ))}
                {costSheet.discount > 0 && (
                  <TableRow>
                    <TableCell>Discount</TableCell>
                    <TableCell align="right">- {formatCurrency(costSheet.discount)}</TableCell>
                  </TableRow>
                )}
                {costSheet.gst > 0 && (
                  <TableRow>
                    <TableCell>GST</TableCell>
                    <TableCell align="right">{formatCurrency(costSheet.gst)}</TableCell>
                  </TableRow>
                )}
                <TableRow>
                  <TableCell sx={{ fontWeight: 700, borderBottom: 'none' }}>Total price</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700, borderBottom: 'none' }}>{formatCurrency(costSheet.total)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
            <Button sx={{ mt: 1.5 }} onClick={() => navigate(`/payments/plans/${saleId}`)}>
              Open payment plan
            </Button>
          </CardContent>
        </Card>

        {canCancel && sale.status !== 'Cancelled' && (
          <Box>
            <Button color="error" onClick={() => setCancelOpen(true)} disabled={saving}>
              Cancel this booking
            </Button>
          </Box>
        )}
      </Stack>

      <ConfirmDialog
        open={cancelOpen}
        title="Cancel booking"
        message="Cancel this booking? The unit becomes available again. You cannot undo this."
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        variant="danger"
        onConfirm={confirmCancelSale}
        onCancel={() => setCancelOpen(false)}
        loading={saving}
      />

      <Snackbar
        open={!!success}
        autoHideDuration={6000}
        onClose={() => setSuccess('')}
        message={success}
      />
    </Box>
  );
};

export default EditSalePage;
