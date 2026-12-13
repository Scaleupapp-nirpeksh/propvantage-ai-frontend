// File: src/components/leads/DevCommissionInvoiceCard.jsx
// Description: SP5+ — dev-side card on LeadDetail showing CP-submitted
//   commission invoices for this lead. Lets the dev approve / reject /
//   enter a payment (in full or in part).

import React, { useEffect, useState, useCallback } from 'react';
import {
  Card, CardContent, Typography, Stack, Chip, Button, Skeleton, Alert,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
  Table, TableBody, TableCell, TableHead, TableRow,
  Accordion, AccordionSummary, AccordionDetails,
} from '@mui/material';
import {
  Receipt, CheckCircle, Cancel, Payment, ExpandMore, AccountBalance,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { devCommissionInvoicesAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';
import CommissionPaymentDialog, { PAY_METHOD_LABEL } from '../channel-partners/CommissionPaymentDialog';
import WhatsAppButton from '../whatsapp/WhatsAppButton';

const fmtMoney = (v, ccy = 'INR') => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  if (ccy === 'INR') return `₹${Math.round(v).toLocaleString('en-IN')}`;
  return `${ccy} ${Math.round(v).toLocaleString('en-US')}`;
};

const STATUS_COLOR = {
  draft: 'default', submitted: 'info', approved: 'success',
  rejected: 'error', paid: 'success', cancelled: 'default',
};

const PAYOUT_DETAILS_HINT = 'The bank account number, PAN and GSTIN are shown in part. People who handle commission payments see them in full.';

// Plain words for values the server uses.
const STATUS_LABELS = {
  draft: 'Draft', submitted: 'Pending approval', approved: 'Approved',
  rejected: 'Rejected', paid: 'Paid', cancelled: 'Cancelled',
};
const fmtDate = (d) => {
  const date = new Date(d);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const DevCommissionInvoiceCard = ({ leadId, onChanged }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [invoices, setInvoices] = useState(null);
  const [loading, setLoading] = useState(true);
  const [decideTarget, setDecideTarget] = useState(null);   // { invoice, action }
  const [decideNote, setDecideNote] = useState('');
  const [decideBusy, setDecideBusy] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState(null); // invoice

  const load = useCallback(async () => {
    if (!leadId) return;
    setLoading(true);
    try {
      const r = await devCommissionInvoicesAPI.list({ leadId });
      setInvoices(r.data?.data || []);
    } catch {
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  }, [leadId]);
  useEffect(() => { load(); }, [load]);

  const openDecide = (invoice, action) => {
    setDecideTarget({ invoice, action });
    setDecideNote('');
  };
  const submitDecide = async () => {
    if (decideTarget.action === 'reject' && !decideNote.trim()) {
      enqueueSnackbar('Write why you are rejecting this invoice.', { variant: 'warning' });
      return;
    }
    setDecideBusy(true);
    try {
      if (decideTarget.action === 'approve') {
        await devCommissionInvoicesAPI.approve(decideTarget.invoice._id, { note: decideNote });
      } else {
        await devCommissionInvoicesAPI.reject(decideTarget.invoice._id, { note: decideNote });
      }
      enqueueSnackbar(decideTarget.action === 'approve' ? 'Invoice approved' : 'Invoice rejected', { variant: 'success' });
      setDecideTarget(null);
      load();
      if (onChanged) onChanged();
    } catch (err) {
      enqueueSnackbar(serverReason(err, 'We could not save this. Check your internet and try again.'), { variant: 'error' });
    } finally {
      setDecideBusy(false);
    }
  };

  // A payment settles this invoice's share of the commission. Errors show in the form.
  const submitPayment = async ({ amount, date, method, reference }) => {
    await devCommissionInvoicesAPI.recordPayment(paymentTarget._id, { amount, paidAt: date, method, reference });
    enqueueSnackbar('Payment saved', { variant: 'success' });
    setPaymentTarget(null);
    load();
    if (onChanged) onChanged();
  };

  // Don't render the card at all if the lead has no invoices (avoids
  // empty cards on direct dev leads with no CP attribution).
  if (!loading && (invoices || []).length === 0) return null;

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
          <Receipt color="primary" />
          Commission invoices from channel partners
        </Typography>

        {loading ? (
          <Skeleton variant="rectangular" height={120} />
        ) : (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Invoice</TableCell>
                <TableCell>Sent by</TableCell>
                <TableCell align="right">Commission</TableCell>
                <TableCell align="right">To pay</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right" />
              </TableRow>
            </TableHead>
            <TableBody>
              {invoices.map((inv) => (
                <React.Fragment key={inv._id}>
                  <TableRow hover>
                    <TableCell>
                      <Typography variant="body2"><strong>{inv.invoiceNumber || 'No number yet'}</strong></Typography>
                      <Typography variant="caption" color="text.secondary">
                        {inv.cpOrg?.name || 'Channel partner'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {inv.submittedBy
                          ? `${inv.submittedBy.firstName || ''} ${inv.submittedBy.lastName || ''}`.trim()
                          : '—'}
                      </Typography>
                      {inv.submittedAt && (
                        <Typography variant="caption" color="text.secondary">
                          {fmtDate(inv.submittedAt)}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">{fmtMoney(inv.baseAmount, inv.currency)}</TableCell>
                    <TableCell align="right"><strong>{fmtMoney(inv.netPayable, inv.currency)}</strong></TableCell>
                    <TableCell><Chip size="small" label={STATUS_LABELS[inv.status] || 'Not set'} color={STATUS_COLOR[inv.status] || 'default'} /></TableCell>
                    <TableCell align="right">
                      {inv.status === 'submitted' && (
                        <>
                          <Button size="small" color="success" startIcon={<CheckCircle />} onClick={() => openDecide(inv, 'approve')}>
                            Approve
                          </Button>
                          <Button size="small" color="error" startIcon={<Cancel />} onClick={() => openDecide(inv, 'reject')}>
                            Reject
                          </Button>
                        </>
                      )}
                      {inv.status === 'approved' && (
                        <Button size="small" variant="contained" startIcon={<Payment />} onClick={() => setPaymentTarget(inv)}>
                          Enter payment
                        </Button>
                      )}
                      {(inv.status === 'approved' || inv.status === 'paid') && (
                        <WhatsAppButton type="commission_invoice" id={inv._id} variant="icon" size="small" />
                      )}
                    </TableCell>
                  </TableRow>
                  {(inv.status === 'submitted' || inv.status === 'approved') && (inv.cpParty?.bankAccountNumber || inv.cpParty?.gstin) && (
                    <TableRow>
                      <TableCell colSpan={6} sx={{ py: 0, borderBottom: 0 }}>
                        <Accordion variant="outlined" sx={{ boxShadow: 'none', '&:before': { display: 'none' } }}>
                          <AccordionSummary expandIcon={<ExpandMore />} sx={{ minHeight: 36, '& .MuiAccordionSummary-content': { my: 0.5 } }}>
                            <Typography variant="caption" color="text.secondary">
                              <AccountBalance sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'middle' }} />
                              GST and bank details
                            </Typography>
                          </AccordionSummary>
                          <AccordionDetails sx={{ pt: 0, pb: 1 }}>
                            <Stack spacing={0.5}>
                              {inv.cpParty?.legalName && <Typography variant="caption">Name on invoice: <strong>{inv.cpParty.legalName}</strong></Typography>}
                              {inv.cpParty?.gstin && <Typography variant="caption">GSTIN: <strong>{inv.cpParty.gstin}</strong></Typography>}
                              {inv.cpParty?.pan && <Typography variant="caption">PAN: <strong>{inv.cpParty.pan}</strong></Typography>}
                              {inv.cpParty?.bankAccountName && (
                                <Typography variant="caption">
                                  Bank: <strong>{inv.cpParty.bankAccountName}</strong> · {inv.cpParty.bankAccountNumber} · {inv.cpParty.bankIfsc} ({inv.cpParty.bankName})
                                </Typography>
                              )}
                              {(inv.payoutDetailsHidden || inv.cpParty?.payoutDetailsHidden) && (
                                <Typography variant="caption" color="text.secondary">{PAYOUT_DETAILS_HINT}</Typography>
                              )}
                            </Stack>
                          </AccordionDetails>
                        </Accordion>
                      </TableCell>
                    </TableRow>
                  )}
                  {inv.status === 'rejected' && inv.decisionNote && (
                    <TableRow>
                      <TableCell colSpan={6} sx={{ py: 1, borderBottom: 0 }}>
                        <Alert severity="warning" variant="outlined" sx={{ py: 0 }}>
                          Why it was rejected: {inv.decisionNote}
                        </Alert>
                      </TableCell>
                    </TableRow>
                  )}
                  {(inv.paymentStatus === 'partly_paid' || (inv.payments || []).length > 0) && (
                    <TableRow>
                      <TableCell colSpan={6} sx={{ py: 1, borderBottom: 0 }}>
                        {inv.paymentStatus === 'partly_paid' && (
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            Partly paid: {fmtMoney(inv.amountPaid, inv.currency)} paid, {fmtMoney(inv.outstandingAmount, inv.currency)} outstanding
                          </Typography>
                        )}
                        {(inv.payments || []).map((line, i) => (
                          <Typography key={i} variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            {[
                              fmtDate(line.paidAt),
                              fmtMoney(line.amount, inv.currency),
                              PAY_METHOD_LABEL[line.method] || '',
                              line.reference ? `UTR or cheque no. ${line.reference}` : '',
                            ].filter(Boolean).join(' · ')}
                          </Typography>
                        ))}
                      </TableCell>
                    </TableRow>
                  )}
                  {inv.status === 'paid' && (inv.payments || []).length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} sx={{ py: 1, borderBottom: 0 }}>
                        <Typography variant="caption" color="success.main">
                          Paid on {fmtDate(inv.paidAt)}{inv.paymentReference ? ` · UTR or cheque no. ${inv.paymentReference}` : ''}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </React.Fragment>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      {/* Approve / Reject dialog */}
      <Dialog open={!!decideTarget} onClose={() => !decideBusy && setDecideTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle>
          {decideTarget?.action === 'approve' ? 'Approve invoice' : 'Reject invoice'}
          {decideTarget?.invoice?.invoiceNumber ? ` ${decideTarget.invoice.invoiceNumber}` : ''}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Typography variant="body2">
              {decideTarget?.action === 'approve'
                ? `Approve this invoice? You will pay ${fmtMoney(decideTarget?.invoice?.netPayable, decideTarget?.invoice?.currency)}.`
                : 'Reject this invoice? The channel partner will see your reason.'}
            </Typography>
            <TextField
              label={decideTarget?.action === 'approve' ? 'Note (optional)' : 'Why are you rejecting it?'}
              fullWidth multiline minRows={3} size="small"
              value={decideNote} onChange={(e) => setDecideNote(e.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setDecideTarget(null)} disabled={decideBusy}>Cancel</Button>
          <Button
            variant="contained"
            color={decideTarget?.action === 'approve' ? 'success' : 'error'}
            onClick={submitDecide}
            disabled={decideBusy}
          >
            {decideBusy ? 'Saving…' : (decideTarget?.action === 'approve' ? 'Approve invoice' : 'Reject invoice')}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Enter payment: amount, date, mode and reference */}
      <CommissionPaymentDialog
        open={!!paymentTarget}
        title={`Enter payment${paymentTarget?.invoiceNumber ? ` for invoice ${paymentTarget.invoiceNumber}` : ''}`}
        intro="This payment settles this invoice's share of the commission. Enter a smaller amount if only part of it was paid."
        outstanding={paymentTarget
          ? (typeof paymentTarget.outstandingAmount === 'number' ? paymentTarget.outstandingAmount : paymentTarget.netPayable)
          : 0}
        onSave={submitPayment}
        onClose={() => setPaymentTarget(null)}
      />
    </Card>
  );
};

export default DevCommissionInvoiceCard;
