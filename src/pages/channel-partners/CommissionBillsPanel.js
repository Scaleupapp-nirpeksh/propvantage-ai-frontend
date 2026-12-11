// File: src/pages/channel-partners/CommissionBillsPanel.js
// Description: "Bills from brokers" tab of the Commission screen. Brokers who
//   use the app send a bill for their commission; here you approve it, send it
//   back with a reason, or enter the payment.
//   Server: /api/commission-invoices (approve, reject, payment).

import React, { useState } from 'react';
import {
  Box, Typography, Table, TableBody, TableCell, TableHead, TableRow, Alert,
  Button, TextField, MenuItem, Stack, Dialog, DialogTitle, DialogContent,
  DialogActions, TableContainer, Chip,
} from '@mui/material';
import { devCommissionInvoicesAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { serverReason } from '../../utils/plainError';
import { inr, fmtDate, personName } from './commissionText';

// Drafts and cancelled bills belong to the broker; they are not shown here.
export const SHOWN_BILL_STATUSES = ['submitted', 'approved', 'rejected', 'paid'];
export const OPEN_BILL_STATUSES = ['submitted', 'approved'];

const BILL_STATUS_LABEL = {
  submitted: 'Pending approval',
  approved: 'Approved',
  rejected: 'Rejected',
  paid: 'Paid',
};

const BILL_STATUS_COLOR = { submitted: 'warning', approved: 'info', rejected: 'default', paid: 'success' };

// Values the server accepts for how a bill was paid.
const PAY_METHODS = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
];

const brokerName = (bill) => bill.cpOrg?.name || bill.cpParty?.legalName || 'Channel partner';

const CommissionBillsPanel = ({ bills, onChanged }) => {
  const { checkPerm } = useAuth();
  const canDecide = checkPerm('commission_invoices:approve');
  const canPay = checkPerm('commission_invoices:pay');

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [approveTarget, setApproveTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [payTarget, setPayTarget] = useState(null);
  const [payForm, setPayForm] = useState({ reference: '', method: 'bank_transfer' });
  const [payError, setPayError] = useState('');

  const approve = async () => {
    setBusy(true);
    setError('');
    try {
      await devCommissionInvoicesAPI.approve(approveTarget._id);
      setApproveTarget(null);
      await onChanged();
    } catch (e) {
      setApproveTarget(null);
      setError(serverReason(e, 'We could not approve this invoice. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    const reason = rejectReason.trim();
    if (!reason) {
      setRejectError('Write why you are rejecting this invoice. The channel partner will see it.');
      return;
    }
    setBusy(true);
    setRejectError('');
    try {
      await devCommissionInvoicesAPI.reject(rejectTarget._id, { note: reason });
      setRejectTarget(null);
      setRejectReason('');
      await onChanged();
    } catch (e) {
      setRejectError(serverReason(e, 'We could not reject this invoice. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const pay = async () => {
    const reference = payForm.reference.trim();
    if (!reference) {
      setPayError('Enter the payment reference, for example the UTR or cheque number.');
      return;
    }
    setBusy(true);
    setPayError('');
    try {
      await devCommissionInvoicesAPI.recordPayment(payTarget._id, { reference, method: payForm.method });
      setPayTarget(null);
      setPayForm({ reference: '', method: 'bank_transfer' });
      await onChanged();
    } catch (e) {
      setPayError(serverReason(e, 'We could not save this payment. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Invoices sent by channel partners who use the app. When you enter the payment for an invoice,
        the next unpaid payment of that commission is also marked paid.
      </Typography>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Channel partner</TableCell>
              <TableCell>Customer</TableCell>
              <TableCell align="right">Amount to pay</TableCell>
              <TableCell>Status</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {bills.map((bill) => (
              <TableRow key={bill._id} hover>
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{brokerName(bill)}</Typography>
                  {bill.invoiceNumber && (
                    <Typography variant="caption" color="text.secondary">Invoice {bill.invoiceNumber}</Typography>
                  )}
                </TableCell>
                <TableCell>
                  <Typography variant="body2">{personName(bill.lead) || 'Not set'}</Typography>
                  {bill.sale?.bookingDate && (
                    <Typography variant="caption" color="text.secondary">
                      Booked {fmtDate(bill.sale.bookingDate)}
                      {bill.sale.salePrice ? ` · Price ${inr(bill.sale.salePrice)}` : ''}
                    </Typography>
                  )}
                </TableCell>
                <TableCell align="right">
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{inr(bill.netPayable)}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {inr(bill.baseAmount)} + GST {inr(bill.gstAmount)} − TDS {inr(bill.tdsAmount)}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Chip size="small" label={BILL_STATUS_LABEL[bill.status] || 'Not set'} color={BILL_STATUS_COLOR[bill.status] || 'default'} />
                  {bill.status === 'rejected' && bill.decisionNote && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      Reason: {bill.decisionNote}
                    </Typography>
                  )}
                  {bill.status === 'paid' && bill.paidAt && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {fmtDate(bill.paidAt)}
                      {bill.paymentReference ? ` · Ref ${bill.paymentReference}` : ''}
                    </Typography>
                  )}
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  {bill.status === 'submitted' && canDecide && (
                    <>
                      <Button
                        size="small"
                        onClick={() => { setRejectError(''); setRejectReason(''); setRejectTarget(bill); }}
                      >
                        Reject
                      </Button>
                      <Button size="small" variant="contained" sx={{ ml: 1 }} onClick={() => setApproveTarget(bill)}>
                        Approve
                      </Button>
                    </>
                  )}
                  {bill.status === 'approved' && canPay && (
                    <Button
                      size="small"
                      variant="contained"
                      onClick={() => { setPayError(''); setPayTarget(bill); }}
                    >
                      Enter payment
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <ConfirmDialog
        open={Boolean(approveTarget)}
        variant="info"
        title="Approve this invoice"
        message={approveTarget
          ? `Approve the invoice of ${inr(approveTarget.netPayable)} from ${brokerName(approveTarget)}? The channel partner is told. You enter the payment after this.`
          : ''}
        confirmLabel="Approve invoice"
        onConfirm={approve}
        onCancel={() => setApproveTarget(null)}
        loading={busy}
      />

      <Dialog open={Boolean(rejectTarget)} onClose={() => !busy && setRejectTarget(null)} fullWidth maxWidth="xs">
        <DialogTitle>Reject this invoice</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {rejectError && <Alert severity="error">{rejectError}</Alert>}
            <TextField
              autoFocus
              fullWidth
              required
              multiline
              minRows={2}
              label="Reason"
              helperText="The channel partner sees this and can correct the invoice."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRejectTarget(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" color="error" onClick={reject} disabled={busy}>
            {busy ? 'Saving…' : 'Reject invoice'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(payTarget)} onClose={() => !busy && setPayTarget(null)} fullWidth maxWidth="xs">
        <DialogTitle>
          Enter payment{payTarget ? ` — ${inr(payTarget.netPayable)} to ${brokerName(payTarget)}` : ''}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {payError && <Alert severity="error">{payError}</Alert>}
            <TextField
              select
              fullWidth
              label="Paid by"
              value={payForm.method}
              onChange={(e) => setPayForm((p) => ({ ...p, method: e.target.value }))}
            >
              {PAY_METHODS.map((m) => (
                <MenuItem key={m.value} value={m.value}>{m.label}</MenuItem>
              ))}
            </TextField>
            <TextField
              fullWidth
              required
              label="Payment reference"
              helperText="UTR, cheque number or receipt number."
              value={payForm.reference}
              onChange={(e) => setPayForm((p) => ({ ...p, reference: e.target.value }))}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPayTarget(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={pay} disabled={busy}>
            {busy ? 'Saving…' : 'Save payment'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CommissionBillsPanel;
