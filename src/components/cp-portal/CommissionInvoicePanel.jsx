// File: src/components/cp-portal/CommissionInvoicePanel.jsx
// The commission invoice for one prospect, on the prospect's Commission tab.
// Raise an invoice, send it to the developer, and see whether it is approved
// and paid.
//
// Server rules this follows (services/commissionInvoiceService.js):
//   • an invoice needs a prospect registered with a developer on PropVantage
//     and a booking made by that developer
//   • one open invoice (draft / submitted / approved) per booking
//   • only a draft or rejected invoice can be edited; only a draft can be sent
//   • a draft or submitted invoice can be cancelled
//   • the developer can pay an invoice in parts; each payment comes with its
//     date, mode and reference, and the invoice says what is still to come
//   • the invoice carries the developer's own figure for this commission and
//     one sentence on how it was worked out (commissionRecord.rateUsed.label)

import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Card, CardContent, Typography, Stack, Chip, Button, Skeleton, Alert,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, Divider, Collapse, Grid,
} from '@mui/material';
import { Add, ExpandMore, ExpandLess } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { cpCommissionInvoicesAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';
import SendForSigningButton from '../esign/SendForSigningButton';
import {
  fmtMoney, fmtDate, INVOICE_STATUS_HINT, METHOD_LABEL, useIsPhone,
  invoiceMoney, invoiceChip, partPaidLine,
} from './cpFormat';
import { cpCan, CP_PERMS } from './cpAccess';

const EMPTY_PARTY = {
  legalName: '', gstin: '', pan: '',
  bankAccountName: '', bankAccountNumber: '', bankIfsc: '', bankName: '',
  address: '',
};
const partyHasDetails = (p) => Boolean(p && (p.legalName || p.bankAccountNumber || p.pan || p.gstin));
const round2 = (n) => Math.round(n * 100) / 100;

const CommissionInvoicePanel = ({ prospect, onChanged }) => {
  const { enqueueSnackbar } = useSnackbar();
  const isPhone = useIsPhone();
  // Raising, editing, sending and cancelling need cp_commission_invoices:manage.
  const canManage = cpCan(useAuth())(CP_PERMS.INVOICES_MANAGE);
  const [invoices, setInvoices] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openForm, setOpenForm] = useState(false);
  const [editing, setEditing] = useState(null); // existing invoice, or null when raising a new one
  const [busy, setBusy] = useState(false);
  const [rowBusy, setRowBusy] = useState('');
  const [showParty, setShowParty] = useState(false);
  const [showMore, setShowMore] = useState(false);

  const load = useCallback(async () => {
    if (!prospect?._id) return;
    setLoading(true);
    try {
      const r = await cpCommissionInvoicesAPI.list({ prospectId: prospect._id });
      setInvoices(r.data?.data || []);
    } catch {
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  }, [prospect?._id]);
  useEffect(() => { load(); }, [load]);

  const blankForm = () => ({
    baseAmount: prospect?.commission?.expectedAmount ? String(prospect.commission.expectedAmount) : '',
    gstPct: '18',
    tdsPct: '5',
    currency: prospect?.commissionAgreement?.currency || 'INR',
    cpParty: { ...EMPTY_PARTY },
    notes: '',
  });
  const [form, setForm] = useState(blankForm);

  const openCreate = async () => {
    setEditing(null);
    const next = blankForm();
    setForm(next);
    setShowMore(false);
    setShowParty(true);
    setOpenForm(true);
    // Save retyping: start from the firm and bank details on your latest invoice.
    try {
      const r = await cpCommissionInvoicesAPI.list({ limit: 20 });
      const last = (r.data?.data || []).find((i) => partyHasDetails(i.cpParty));
      if (last) {
        setForm((f) => (partyHasDetails(f.cpParty) ? f : { ...f, cpParty: { ...EMPTY_PARTY, ...last.cpParty } }));
        setShowParty(false);
      }
    } catch {
      // No earlier invoice to copy from — the details are typed in.
    }
  };

  const openEdit = (inv) => {
    setEditing(inv);
    setForm({
      baseAmount: String(inv.baseAmount ?? ''),
      gstPct: String(inv.gstPct ?? 18),
      tdsPct: String(inv.tdsPct ?? 5),
      currency: inv.currency || 'INR',
      cpParty: { ...EMPTY_PARTY, ...(inv.cpParty || {}) },
      notes: inv.notes || '',
    });
    setShowMore(false);
    setShowParty(!partyHasDetails(inv.cpParty));
    setOpenForm(true);
  };

  const setParty = (k, upper) => (e) => {
    const v = upper ? e.target.value.toUpperCase() : e.target.value;
    setForm((f) => ({ ...f, cpParty: { ...f.cpParty, [k]: v } }));
  };

  // Same sums the server does when it saves the invoice.
  const base = Number(form.baseAmount) || 0;
  const gstPct = Number(form.gstPct) || 0;
  const tdsPct = Number(form.tdsPct) || 0;
  const gst = round2(base * gstPct / 100);
  const tds = round2(base * tdsPct / 100);
  const net = Math.max(0, round2(base + gst - tds));

  const save = async (alsoSend) => {
    setBusy(true);
    try {
      const payload = {
        baseAmount: base,
        gstPct,
        tdsPct,
        currency: (form.currency || 'INR').toUpperCase(),
        cpParty: form.cpParty,
        notes: form.notes,
      };
      let id = editing?._id;
      if (id) {
        await cpCommissionInvoicesAPI.update(id, payload);
      } else {
        const r = await cpCommissionInvoicesAPI.create({ prospectId: prospect._id, ...payload });
        id = r.data?.data?._id;
      }
      if (alsoSend && id) await cpCommissionInvoicesAPI.submit(id);
      enqueueSnackbar(
        alsoSend ? 'Invoice sent to the developer.' : 'Draft saved. It is not sent yet.',
        { variant: 'success' },
      );
      setOpenForm(false);
      load();
      if (onChanged) onChanged();
    } catch (err) {
      enqueueSnackbar(
        serverReason(err, 'We could not save this invoice. Check the amount and try again.'),
        { variant: 'error' },
      );
      load();
    } finally {
      setBusy(false);
    }
  };

  const send = async (inv) => {
    setRowBusy(inv._id);
    try {
      await cpCommissionInvoicesAPI.submit(inv._id);
      enqueueSnackbar('Invoice sent to the developer.', { variant: 'success' });
      load();
      if (onChanged) onChanged();
    } catch (err) {
      enqueueSnackbar(serverReason(err, 'We could not send this invoice. Try again.'), { variant: 'error' });
    } finally {
      setRowBusy('');
    }
  };

  const cancel = async (inv) => {
    if (!window.confirm(inv.invoiceNumber ? `Cancel invoice ${inv.invoiceNumber}?` : 'Cancel this draft invoice?')) return;
    setRowBusy(inv._id);
    try {
      await cpCommissionInvoicesAPI.cancel(inv._id);
      enqueueSnackbar('Invoice cancelled.', { variant: 'success' });
      load();
      if (onChanged) onChanged();
    } catch (err) {
      enqueueSnackbar(serverReason(err, 'We could not cancel this invoice. Try again.'), { variant: 'error' });
    } finally {
      setRowBusy('');
    }
  };

  // ─── Can an invoice be raised for this prospect? ────────────────────────
  const isPlatform = prospect?.developerContext?.type === 'platform';
  const isRegistered = Boolean(prospect?.pushedToLead);
  // The developer's status for the lead comes with the prospect. When it is
  // not there we let the server decide.
  const devStatus = typeof prospect?.pushedToLead === 'object' ? prospect.pushedToLead?.status : undefined;
  const isBooked = devStatus === undefined || devStatus === 'Booked';
  const canRaise = isPlatform && isRegistered && isBooked;
  // An invoice still in progress. A rejected one is corrected and resent, not replaced.
  const openInvoice = (invoices || []).find((i) => ['draft', 'submitted', 'approved', 'rejected'].includes(i.status));

  const whyNot = !isPlatform
    ? 'Commission invoices are for developers on PropVantage. For a developer who is not on PropVantage, record the payments you receive under Payments received.'
    : !isRegistered
      ? 'Register this client with the developer first. You can raise the invoice after the developer books a unit.'
      : 'You can raise the invoice after the developer books a unit for this customer.';

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, flexGrow: 1 }}>
            Commission invoice
          </Typography>
          {canManage && canRaise && !openInvoice && !loading && (
            <Button size="small" variant="contained" startIcon={<Add />} onClick={openCreate}>
              Raise invoice
            </Button>
          )}
        </Stack>

        {!canRaise && (invoices || []).length === 0 && !loading && (
          <Typography variant="body2" color="text.secondary">{whyNot}</Typography>
        )}

        {loading ? (
          <Skeleton variant="rectangular" height={80} />
        ) : (invoices || []).length === 0 ? (
          canRaise && (
            <Typography variant="body2" color="text.secondary">
              {canManage
                ? 'No invoice yet. Raise one to claim your commission from the developer.'
                : 'No invoice has been raised yet.'}
            </Typography>
          )
        ) : (
          <Stack spacing={1.5} divider={<Divider flexItem />}>
            {invoices.map((inv) => {
              const working = rowBusy === inv._id;
              const money = invoiceMoney(inv);
              const chip = invoiceChip(inv);
              const payments = Array.isArray(inv.payments) ? inv.payments : [];
              const record = inv.commissionRecord && typeof inv.commissionRecord === 'object' ? inv.commissionRecord : null;
              const rateSentence = record?.rateUsed?.label || '';
              return (
                <Box key={inv._id}>
                  <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
                    <Typography variant="body1" sx={{ fontWeight: 600 }}>
                      {inv.invoiceNumber || 'Draft invoice'}
                    </Typography>
                    <Chip size="small" label={chip.label} color={chip.color} />
                  </Stack>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {money.partlyPaid
                      ? 'Approved. The developer has paid part of it.'
                      : (INVOICE_STATUS_HINT[inv.status] || '')}
                    {inv.status === 'submitted' && inv.submittedAt ? ` Sent on ${fmtDate(inv.submittedAt)}.` : ''}
                    {inv.status === 'paid' && inv.paidAt ? ` Paid on ${fmtDate(inv.paidAt)}.` : ''}
                  </Typography>
                  {money.partlyPaid && (
                    <Alert severity="warning" icon={false} sx={{ mt: 1 }}>{partPaidLine(inv)}</Alert>
                  )}
                  {inv.status === 'rejected' && inv.decisionNote && (
                    <Alert severity="error" sx={{ mt: 1 }}>Developer’s reason: {inv.decisionNote}</Alert>
                  )}
                  <Grid container spacing={1} sx={{ mt: 0.5 }}>
                    <Grid item xs={6} sm={3}>
                      <Typography variant="caption" color="text.secondary">Commission</Typography>
                      <Typography variant="body2">{fmtMoney(inv.baseAmount, inv.currency)}</Typography>
                    </Grid>
                    <Grid item xs={6} sm={3}>
                      <Typography variant="caption" color="text.secondary">GST ({inv.gstPct}%)</Typography>
                      <Typography variant="body2">+ {fmtMoney(inv.gstAmount, inv.currency)}</Typography>
                    </Grid>
                    <Grid item xs={6} sm={3}>
                      <Typography variant="caption" color="text.secondary">TDS ({inv.tdsPct}%)</Typography>
                      <Typography variant="body2">− {fmtMoney(inv.tdsAmount, inv.currency)}</Typography>
                    </Grid>
                    <Grid item xs={6} sm={3}>
                      <Typography variant="caption" color="text.secondary">Net payable</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{fmtMoney(inv.netPayable, inv.currency)}</Typography>
                    </Grid>
                  </Grid>
                  {(rateSentence || record) && (
                    <Box sx={{ mt: 1.5 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        How this commission is worked out
                      </Typography>
                      {rateSentence && <Typography variant="body2">{rateSentence}</Typography>}
                      {record && Number(record.grossAmount) > 0 && (
                        <Typography variant="body2" color="text.secondary">
                          Developer’s figure: {fmtMoney(record.grossAmount, inv.currency)}
                          {Number(record.sharePct) > 0 && Number(record.sharePct) < 100 ? ` (your ${record.sharePct}% share of this booking)` : ''}
                          {Number(record.tdsAmount) > 0 ? `, less TDS ${fmtMoney(record.tdsAmount, inv.currency)} = ${fmtMoney(record.netAmount, inv.currency)}` : ''}
                          .
                        </Typography>
                      )}
                    </Box>
                  )}
                  {payments.length > 0 ? (
                    <Box sx={{ mt: 1.5 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Payments from the developer
                      </Typography>
                      <Stack spacing={0.5} sx={{ mt: 0.5 }}>
                        {payments.map((pay, i) => (
                          <Box key={i} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {fmtMoney(pay.amount, inv.currency)}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {[
                                pay.paidAt && fmtDate(pay.paidAt),
                                METHOD_LABEL[pay.method],
                                pay.reference && `Ref. ${pay.reference}`,
                              ].filter(Boolean).join(' · ')}
                            </Typography>
                          </Box>
                        ))}
                      </Stack>
                    </Box>
                  ) : inv.status === 'paid' && inv.paymentReference && (
                    <Typography variant="caption" color="success.main" sx={{ display: 'block', mt: 0.5 }}>
                      Payment reference: {inv.paymentReference}
                    </Typography>
                  )}
                  {canManage && ['draft', 'rejected', 'submitted'].includes(inv.status) && (
                    <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
                      {inv.status === 'draft' && (
                        <Button size="small" variant="contained" disabled={working} onClick={() => send(inv)}>
                          Send to developer
                        </Button>
                      )}
                      {(inv.status === 'draft' || inv.status === 'rejected') && (
                        <Button size="small" variant={inv.status === 'rejected' ? 'contained' : 'outlined'}
                          disabled={working} onClick={() => openEdit(inv)}>
                          {inv.status === 'rejected' ? 'Correct and resend' : 'Edit invoice'}
                        </Button>
                      )}
                      {(inv.status === 'draft' || inv.status === 'submitted') && (
                        <Button size="small" color="error" disabled={working} onClick={() => cancel(inv)}>
                          Cancel invoice
                        </Button>
                      )}
                    </Stack>
                  )}
                  {/* Ask the developer to sign this brokerage invoice (owner / esign:send only) */}
                  {['submitted', 'approved', 'paid'].includes(inv.status) && (
                    <Box sx={{ mt: 1 }}>
                      <SendForSigningButton linkedKind="commission_invoice" linkedId={inv._id} label="Send for signing" />
                    </Box>
                  )}
                </Box>
              );
            })}
          </Stack>
        )}
      </CardContent>

      {/* Raise / edit invoice */}
      <Dialog open={openForm} onClose={() => !busy && setOpenForm(false)} maxWidth="sm" fullWidth fullScreen={isPhone}>
        <DialogTitle>
          {editing ? `Edit invoice ${editing.invoiceNumber || ''}`.trim() : 'Raise commission invoice'}
        </DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <TextField label="Commission amount (before tax)" type="number" required fullWidth size="small"
            value={form.baseAmount}
            onChange={(e) => setForm((f) => ({ ...f, baseAmount: e.target.value }))} />
          <Stack direction="row" spacing={2}>
            <TextField label="GST %" type="number" fullWidth size="small" value={form.gstPct}
              onChange={(e) => setForm((f) => ({ ...f, gstPct: e.target.value }))} />
            <TextField label="TDS %" type="number" fullWidth size="small" value={form.tdsPct}
              onChange={(e) => setForm((f) => ({ ...f, tdsPct: e.target.value }))} />
          </Stack>

          <Box sx={{ bgcolor: 'action.hover', p: 1.5, borderRadius: 1 }}>
            <Stack direction="row" justifyContent="space-between"><Typography variant="body2">Commission</Typography><Typography variant="body2">{fmtMoney(base, form.currency)}</Typography></Stack>
            <Stack direction="row" justifyContent="space-between"><Typography variant="body2">Add GST ({gstPct}%)</Typography><Typography variant="body2">{fmtMoney(gst, form.currency)}</Typography></Stack>
            <Stack direction="row" justifyContent="space-between"><Typography variant="body2">Less TDS ({tdsPct}%)</Typography><Typography variant="body2">{fmtMoney(tds, form.currency)}</Typography></Stack>
            <Divider sx={{ my: 0.5 }} />
            <Stack direction="row" justifyContent="space-between"><Typography variant="body1" fontWeight={700}>Net payable to you</Typography><Typography variant="body1" fontWeight={700}>{fmtMoney(net, form.currency)}</Typography></Stack>
          </Box>

          <Box>
            <Button onClick={() => setShowParty((v) => !v)} endIcon={showParty ? <ExpandLess /> : <ExpandMore />}>
              Your firm and bank details
            </Button>
            {!showParty && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', ml: 1 }}>
                {partyHasDetails(form.cpParty)
                  ? [form.cpParty.legalName, form.cpParty.bankName, form.cpParty.bankAccountNumber && `A/c ${form.cpParty.bankAccountNumber}`].filter(Boolean).join(' · ')
                  : 'Not added. The developer needs these to pay you.'}
              </Typography>
            )}
            <Collapse in={showParty} unmountOnExit>
              <Grid container spacing={2} sx={{ mt: 0 }}>
                <Grid item xs={12}>
                  <TextField label="Firm name (as registered)" fullWidth size="small"
                    value={form.cpParty.legalName} onChange={setParty('legalName')} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField label="GSTIN" fullWidth size="small"
                    value={form.cpParty.gstin} onChange={setParty('gstin', true)} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField label="PAN" fullWidth size="small"
                    value={form.cpParty.pan} onChange={setParty('pan', true)} />
                </Grid>
                <Grid item xs={12}>
                  <TextField label="Bank account holder name" fullWidth size="small"
                    value={form.cpParty.bankAccountName} onChange={setParty('bankAccountName')} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField label="Account number" fullWidth size="small"
                    value={form.cpParty.bankAccountNumber} onChange={setParty('bankAccountNumber')} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField label="IFSC code" fullWidth size="small"
                    value={form.cpParty.bankIfsc} onChange={setParty('bankIfsc', true)} />
                </Grid>
                <Grid item xs={12}>
                  <TextField label="Bank name" fullWidth size="small"
                    value={form.cpParty.bankName} onChange={setParty('bankName')} />
                </Grid>
                <Grid item xs={12}>
                  <TextField label="Firm address" fullWidth size="small"
                    value={form.cpParty.address} onChange={setParty('address')} />
                </Grid>
              </Grid>
            </Collapse>
          </Box>

          <Box>
            <Button onClick={() => setShowMore((v) => !v)} endIcon={showMore ? <ExpandLess /> : <ExpandMore />}>
              More details
            </Button>
            <Collapse in={showMore} unmountOnExit>
              <Stack spacing={2} sx={{ mt: 1 }}>
                <TextField label="Currency" fullWidth size="small" value={form.currency}
                  onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))} />
                <TextField label="Notes for the developer" fullWidth size="small" multiline minRows={2}
                  value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
              </Stack>
            </Collapse>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2, flexWrap: 'wrap', gap: 1 }}>
          <Button onClick={() => setOpenForm(false)} disabled={busy}>Close</Button>
          <Button onClick={() => save(false)} disabled={busy || !(base > 0)}>
            {busy ? 'Saving…' : 'Save draft'}
          </Button>
          <Button variant="contained" onClick={() => save(true)} disabled={busy || !(base > 0)}>
            {busy ? 'Sending…' : 'Send to developer'}
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
};

export default CommissionInvoicePanel;
