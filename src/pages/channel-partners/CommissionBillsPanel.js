// File: src/pages/channel-partners/CommissionBillsPanel.js
// Description: "Invoices" tab of the Commission screen. Channel partners who
//   use the app send an invoice for their commission; here you approve it,
//   send it back with a reason, or enter a payment (in full or in part).
//   Server: /api/commission-invoices (approve, reject, payment).

import React, { useState } from 'react';
import {
  Box, Typography, Table, TableBody, TableCell, TableHead, TableRow, Alert,
  Button, TextField, Stack, Dialog, DialogTitle, DialogContent,
  DialogActions, TableContainer, Chip,
} from '@mui/material';
import { devCommissionInvoicesAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import CommissionPaymentDialog, { PAY_METHOD_LABEL } from '../../components/channel-partners/CommissionPaymentDialog';
import { serverReason } from '../../utils/plainError';
import SendForSigningButton from '../../components/esign/SendForSigningButton';
import { inr, fmtDate, personName } from './commissionText';
import WhatsAppButton from '../../components/whatsapp/WhatsAppButton';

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

export const PAYOUT_DETAILS_HINT = 'The bank account number, PAN and GSTIN are shown in part. People who handle commission payments see them in full.';

// What is still to be paid on an invoice. Older invoices carry no figure.
const outstandingOn = (bill) =>
  typeof bill.outstandingAmount === 'number' ? bill.outstandingAmount : Number(bill.netPayable) || 0;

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

  // A payment settles this invoice's share of the commission. Errors show in the form.
  const pay = async ({ amount, date, method, reference }) => {
    await devCommissionInvoicesAPI.recordPayment(payTarget._id, { amount, paidAt: date, method, reference });
    setPayTarget(null);
    await onChanged();
  };

  const payParty = payTarget?.cpParty || {};
  const payTo = [
    payParty.bankAccountName,
    payParty.bankAccountNumber ? `A/c ${payParty.bankAccountNumber}` : '',
    payParty.bankIfsc ? `IFSC ${payParty.bankIfsc}` : '',
    payParty.bankName,
  ].filter(Boolean).join(' · ');

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Invoices sent by channel partners who use the app. A payment you enter on an invoice settles
        that invoice's share of the commission. You can enter part of the amount; the invoice stays
        open until nothing is outstanding.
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
                  {bill.paymentStatus === 'partly_paid' && (
                    <Typography variant="caption" sx={{ display: 'block', fontWeight: 600 }}>
                      Partly paid: {inr(bill.amountPaid)} paid, {inr(bill.outstandingAmount)} outstanding
                    </Typography>
                  )}
                  {(bill.payments || []).length > 0 ? (
                    bill.payments.map((line, i) => (
                      <Typography key={i} variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        {[
                          fmtDate(line.paidAt),
                          inr(line.amount),
                          PAY_METHOD_LABEL[line.method] || '',
                          line.reference ? `Ref ${line.reference}` : '',
                        ].filter(Boolean).join(' · ')}
                      </Typography>
                    ))
                  ) : (
                    bill.status === 'paid' && bill.paidAt && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        {fmtDate(bill.paidAt)}
                        {bill.paymentReference ? ` · Ref ${bill.paymentReference}` : ''}
                      </Typography>
                    )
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
                      onClick={() => setPayTarget(bill)}
                    >
                      Enter payment
                    </Button>
                  )}
                  {/* Tell the channel partner the invoice is approved or paid */}
                  {(bill.status === 'approved' || bill.status === 'paid') && (
                    <WhatsAppButton type="commission_invoice" id={bill._id} variant="icon" size="small" sx={{ ml: 0.5 }} />
                  )}
                  {/* Brokerage invoice acceptance — shows only with esign:send */}
                  {bill.status !== 'draft' && bill.status !== 'cancelled' && (
                    <SendForSigningButton linkedKind="commission_invoice" linkedId={bill._id} sx={{ ml: 1 }} />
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

      <CommissionPaymentDialog
        open={Boolean(payTarget)}
        title={`Enter payment${payTarget ? ` — ${brokerName(payTarget)}` : ''}`}
        intro={payTarget ? (
          <>
            {payTarget.invoiceNumber ? `Invoice ${payTarget.invoiceNumber}. ` : ''}
            This payment settles this invoice's share of the commission.
            {payTo && <Box component="span" sx={{ display: 'block', mt: 0.5 }}>Pay to: {payTo}</Box>}
            {payTo && (payTarget.payoutDetailsHidden || payParty.payoutDetailsHidden) && (
              <Box component="span" sx={{ display: 'block' }}>{PAYOUT_DETAILS_HINT}</Box>
            )}
          </>
        ) : ''}
        outstanding={payTarget ? outstandingOn(payTarget) : 0}
        onSave={pay}
        onClose={() => setPayTarget(null)}
      />
    </Box>
  );
};

export default CommissionBillsPanel;
