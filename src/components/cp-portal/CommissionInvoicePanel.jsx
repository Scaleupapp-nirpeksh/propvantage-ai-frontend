// File: src/components/cp-portal/CommissionInvoicePanel.jsx
// Description: SP5+ — CP-side commission-invoice card embedded in the
//   Prospect Detail Commission tab. Lists existing invoices for the
//   prospect, lets the CP create + submit + cancel a draft, and renders
//   each invoice's status with the dev's decision note if any.

import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Card, CardContent, Typography, Stack, Chip, Button, Skeleton, Alert,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, IconButton,
  Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Divider,
} from '@mui/material';
import { Receipt, Add, Edit, Send, Cancel, Description } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { cpCommissionInvoicesAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';

const fmtMoney = (v, ccy = 'INR') => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  if (ccy === 'INR') return `₹${Math.round(v).toLocaleString('en-IN')}`;
  return `${ccy} ${Math.round(v).toLocaleString('en-US')}`;
};

const STATUS_COLOR = {
  draft:     'default',
  submitted: 'info',
  approved:  'success',
  rejected:  'error',
  paid:      'success',
  cancelled: 'default',
};

// Plain words for each invoice status (the values themselves stay).
const STATUS_LABEL = {
  draft: 'Not sent yet', submitted: 'Sent to developer', approved: 'Approved',
  rejected: 'Sent back', paid: 'Paid', cancelled: 'Cancelled',
};

const CommissionInvoicePanel = ({ prospect, onChanged }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [invoices, setInvoices] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openForm, setOpenForm] = useState(false);
  const [editing, setEditing] = useState(null); // existing invoice or null = create
  const [busy, setBusy] = useState(false);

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

  // Default form state.
  const blankForm = {
    baseAmount: prospect?.commission?.expectedAmount || 0,
    gstPct: 18,
    tdsPct: 5,
    currency: prospect?.commissionAgreement?.currency || 'INR',
    cpParty: {
      legalName: '', gstin: '', pan: '',
      bankAccountName: '', bankAccountNumber: '', bankIfsc: '', bankName: '',
      address: '',
    },
    notes: '',
  };
  const [form, setForm] = useState(blankForm);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...blankForm });
    setOpenForm(true);
  };
  const openEdit = (inv) => {
    setEditing(inv);
    setForm({
      baseAmount: inv.baseAmount,
      gstPct: inv.gstPct,
      tdsPct: inv.tdsPct,
      currency: inv.currency,
      cpParty: { ...blankForm.cpParty, ...(inv.cpParty || {}) },
      notes: inv.notes || '',
    });
    setOpenForm(true);
  };

  const save = async (alsoSubmit) => {
    setBusy(true);
    try {
      let id = editing?._id;
      if (id) {
        await cpCommissionInvoicesAPI.update(id, form);
      } else {
        const r = await cpCommissionInvoicesAPI.create({
          prospectId: prospect._id,
          ...form,
        });
        id = r.data?.data?._id;
      }
      if (alsoSubmit && id) {
        await cpCommissionInvoicesAPI.submit(id);
      }
      enqueueSnackbar(alsoSubmit ? 'Invoice sent to the developer.' : 'Invoice saved. It is not sent yet.', { variant: 'success' });
      setOpenForm(false);
      load();
      if (onChanged) onChanged();
    } catch (err) {
      enqueueSnackbar(serverReason(err, 'We could not save this invoice. Check the details and try again.'), { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (inv) => {
    if (!window.confirm(inv.invoiceNumber ? `Cancel invoice ${inv.invoiceNumber}?` : 'Cancel this invoice?')) return;
    try {
      await cpCommissionInvoicesAPI.cancel(inv._id);
      enqueueSnackbar('Invoice cancelled.', { variant: 'success' });
      load();
    } catch (err) {
      enqueueSnackbar(serverReason(err, 'We could not cancel this invoice. Try again.'), { variant: 'error' });
    }
  };

  // Computed totals (so the user sees the math as they type).
  const base = Number(form.baseAmount) || 0;
  const gst  = Math.round(base * (Number(form.gstPct) || 0) * 100 / 100) / 100;
  const tds  = Math.round(base * (Number(form.tdsPct) || 0) * 100 / 100) / 100;
  const net  = Math.max(0, Math.round((base + gst - tds) * 100) / 100);

  // UI hints based on prospect state.
  const isPlatformProspect = prospect?.developerContext?.type === 'platform';
  const isPushed           = Boolean(prospect?.pushedToLead);
  const canCreate          = isPlatformProspect && isPushed;
  const openInvoice        = (invoices || []).find((i) => ['draft', 'submitted', 'approved'].includes(i.status));

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
          <Receipt sx={{ mr: 1, color: 'primary.main' }} fontSize="small" />
          <Typography variant="overline" color="text.secondary" sx={{ flexGrow: 1 }}>
            Commission invoice
          </Typography>
          {canCreate && !openInvoice && (
            <Button size="small" variant="contained" startIcon={<Add />} onClick={openCreate}>
              Make invoice
            </Button>
          )}
        </Stack>

        {!canCreate && (
          <Alert severity="info" variant="outlined" sx={{ mt: 1 }}>
            You can make a commission invoice after you send this lead to a developer on
            PropVantage and the developer books a flat.
          </Alert>
        )}

        {loading ? (
          <Skeleton variant="rectangular" height={80} sx={{ mt: 1 }} />
        ) : (invoices || []).length === 0 ? (
          canCreate && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              No invoice yet. Press <strong>Make invoice</strong> to start.
            </Typography>
          )
        ) : (
          <Table size="small" sx={{ mt: 1 }}>
            <TableHead>
              <TableRow>
                <TableCell>Invoice no.</TableCell>
                <TableCell align="right">Commission</TableCell>
                <TableCell align="right">You get</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right"></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {invoices.map((inv) => (
                <TableRow key={inv._id} hover>
                  <TableCell>
                    <Tooltip title={inv.invoiceNumber ? '' : 'The number comes when you send the invoice.'}>
                      <Typography variant="body2">{inv.invoiceNumber || 'No number yet'}</Typography>
                    </Tooltip>
                    {inv.decisionNote && inv.status === 'rejected' && (
                      <Typography variant="caption" color="error" sx={{ display: 'block' }}>
                        Reason: {inv.decisionNote}
                      </Typography>
                    )}
                    {inv.paymentReference && inv.status === 'paid' && (
                      <Typography variant="caption" color="success.main" sx={{ display: 'block' }}>
                        Payment reference: {inv.paymentReference}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right">{fmtMoney(inv.baseAmount, inv.currency)}</TableCell>
                  <TableCell align="right"><strong>{fmtMoney(inv.netPayable, inv.currency)}</strong></TableCell>
                  <TableCell><Chip size="small" label={STATUS_LABEL[inv.status] || 'Not set'} color={STATUS_COLOR[inv.status] || 'default'} /></TableCell>
                  <TableCell align="right">
                    {(inv.status === 'draft' || inv.status === 'rejected') && (
                      <Tooltip title="Edit"><IconButton size="small" aria-label="Edit invoice" onClick={() => openEdit(inv)}><Edit fontSize="small" /></IconButton></Tooltip>
                    )}
                    {inv.status === 'draft' && (
                      <Tooltip title="Send to developer">
                        <IconButton size="small" color="primary" aria-label="Send to developer" onClick={async () => {
                          try {
                            await cpCommissionInvoicesAPI.submit(inv._id);
                            enqueueSnackbar('Invoice sent to the developer.', { variant: 'success' });
                            load();
                          } catch (err) {
                            enqueueSnackbar(serverReason(err, 'We could not send this invoice. Try again.'), { variant: 'error' });
                          }
                        }}><Send fontSize="small" /></IconButton>
                      </Tooltip>
                    )}
                    {(inv.status === 'draft' || inv.status === 'submitted') && (
                      <Tooltip title="Cancel invoice"><IconButton size="small" color="error" aria-label="Cancel invoice" onClick={() => cancel(inv)}><Cancel fontSize="small" /></IconButton></Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      {/* Create / edit dialog */}
      <Dialog open={openForm} onClose={() => !busy && setOpenForm(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          <Stack direction="row" alignItems="center" spacing={1}>
            <Description fontSize="small" />
            {editing ? `Edit invoice ${editing.invoiceNumber || ''}`.trim() : 'Make commission invoice'}
          </Stack>
        </DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
          <Stack direction="row" spacing={2}>
            <TextField label="Commission amount" type="number" required fullWidth size="small"
              value={form.baseAmount}
              onChange={(e) => setForm((f) => ({ ...f, baseAmount: Number(e.target.value) }))} />
            <TextField label="Currency" fullWidth size="small" value={form.currency}
              onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))} />
          </Stack>
          <Stack direction="row" spacing={2}>
            <TextField label="GST %" type="number" fullWidth size="small" value={form.gstPct}
              onChange={(e) => setForm((f) => ({ ...f, gstPct: Number(e.target.value) }))} />
            <TextField label="TDS %" type="number" fullWidth size="small" value={form.tdsPct}
              onChange={(e) => setForm((f) => ({ ...f, tdsPct: Number(e.target.value) }))} />
          </Stack>

          <Box sx={{ bgcolor: 'action.hover', p: 1.5, borderRadius: 1 }}>
            <Stack direction="row" justifyContent="space-between"><Typography variant="caption">Commission</Typography><Typography variant="caption">{fmtMoney(base, form.currency)}</Typography></Stack>
            <Stack direction="row" justifyContent="space-between"><Typography variant="caption">+ GST ({form.gstPct}%)</Typography><Typography variant="caption">{fmtMoney(gst, form.currency)}</Typography></Stack>
            <Stack direction="row" justifyContent="space-between"><Typography variant="caption">− TDS ({form.tdsPct}%)</Typography><Typography variant="caption">{fmtMoney(tds, form.currency)}</Typography></Stack>
            <Divider sx={{ my: 0.5 }} />
            <Stack direction="row" justifyContent="space-between"><Typography variant="body2" fontWeight={700}>You get</Typography><Typography variant="body2" fontWeight={700}>{fmtMoney(net, form.currency)}</Typography></Stack>
          </Box>

          <Typography variant="overline" color="text.secondary" sx={{ mt: 1 }}>Your firm and bank details for this invoice</Typography>
          <Stack direction="row" spacing={2}>
            <TextField label="Firm name as registered" fullWidth size="small" value={form.cpParty.legalName}
              onChange={(e) => setForm((f) => ({ ...f, cpParty: { ...f.cpParty, legalName: e.target.value } }))} />
          </Stack>
          <Stack direction="row" spacing={2}>
            <TextField label="GSTIN" fullWidth size="small" value={form.cpParty.gstin}
              onChange={(e) => setForm((f) => ({ ...f, cpParty: { ...f.cpParty, gstin: e.target.value.toUpperCase() } }))} />
            <TextField label="PAN" fullWidth size="small" value={form.cpParty.pan}
              onChange={(e) => setForm((f) => ({ ...f, cpParty: { ...f.cpParty, pan: e.target.value.toUpperCase() } }))} />
          </Stack>
          <Stack direction="row" spacing={2}>
            <TextField label="Name on bank account" fullWidth size="small" value={form.cpParty.bankAccountName}
              onChange={(e) => setForm((f) => ({ ...f, cpParty: { ...f.cpParty, bankAccountName: e.target.value } }))} />
          </Stack>
          <Stack direction="row" spacing={2}>
            <TextField label="Account number" fullWidth size="small" value={form.cpParty.bankAccountNumber}
              onChange={(e) => setForm((f) => ({ ...f, cpParty: { ...f.cpParty, bankAccountNumber: e.target.value } }))} />
            <TextField label="IFSC code" fullWidth size="small" value={form.cpParty.bankIfsc}
              onChange={(e) => setForm((f) => ({ ...f, cpParty: { ...f.cpParty, bankIfsc: e.target.value.toUpperCase() } }))} />
            <TextField label="Bank name" fullWidth size="small" value={form.cpParty.bankName}
              onChange={(e) => setForm((f) => ({ ...f, cpParty: { ...f.cpParty, bankName: e.target.value } }))} />
          </Stack>
          <TextField label="Notes (optional)" fullWidth size="small" multiline minRows={2}
            value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenForm(false)} disabled={busy}>Cancel</Button>
          <Button onClick={() => save(false)} disabled={busy || !(base > 0)}>
            {busy ? 'Saving…' : 'Save, send later'}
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
