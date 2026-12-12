// File: src/pages/channel-partners/CommissionRecoveriesPanel.js
// Description: "To recover" tab of the Commission screen. Commission that was
//   already paid to a channel partner on a booking that was later cancelled
//   (cause 'booking_cancelled'), or that the channel partner was later removed
//   from (cause 'attribution_removed' — the booking itself stands, so there is
//   no cancellation date). Here you record what came back (amount, date, mode, reference) or write
//   off what could not be recovered (with a reason).
//   Server: /api/channel-partners/commission-recoveries (recover, write-off).

import React, { useState } from 'react';
import {
  Box, Typography, Table, TableBody, TableCell, TableHead, TableRow, Alert,
  Button, TextField, Stack, Dialog, DialogTitle, DialogContent, DialogActions,
  TableContainer, Chip,
} from '@mui/material';
import { channelPartnerAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import EmptyState from '../../components/common/EmptyState';
import CommissionPaymentDialog, { PAY_METHOD_LABEL } from '../../components/channel-partners/CommissionPaymentDialog';
import { serverReason } from '../../utils/plainError';
import { inr, fmtDate } from './commissionText';

const STATUS_LABEL = { to_recover: 'To recover', recovered: 'Recovered', written_off: 'Written off' };
const STATUS_COLOR = { to_recover: 'warning', recovered: 'success', written_off: 'default' };

const firmName = (entry) => entry.channelPartner?.firmName || 'Channel partner';

// Why the commission is to be recovered. Entries saved before the cause was
// kept are all cancelled bookings.
const wasRemoved = (entry) => entry?.cause === 'attribution_removed';

/** One line: what happened to the booking, and when. */
export const recoveryCause = (entry) => {
  if (wasRemoved(entry)) {
    const on = fmtDate(entry.createdAt);
    return on ? `Channel partner removed from this booking on ${on}` : 'Channel partner removed from this booking';
  }
  const on = fmtDate(entry?.bookingCancelledAt);
  return on ? `Booking cancelled on ${on}` : 'Booking cancelled';
};

// The customer on the booking (the developer's own lead), when the server sends it.
const customerName = (sale) => {
  const lead = sale?.lead && typeof sale.lead === 'object' ? sale.lead : null;
  return lead ? [lead.firstName, lead.lastName].filter(Boolean).join(' ').trim() : '';
};

const CommissionRecoveriesPanel = ({ recoveries = [], onChanged }) => {
  const { checkPerm } = useAuth();
  const canRecover = checkPerm('channel_partners:manage_commissions');
  // checkPerm is also true for the owner.
  const canWriteOff = checkPerm('channel_partners:write_off_commission_recovery');

  const [recoverTarget, setRecoverTarget] = useState(null);
  const [writeOffTarget, setWriteOffTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [writeOffError, setWriteOffError] = useState('');
  const [busy, setBusy] = useState(false);

  const saveRecovery = async ({ amount, date, method, reference }) => {
    await channelPartnerAPI.recordCommissionRecovery(recoverTarget._id, {
      amount, recoveredOn: date, method, reference,
    });
    setRecoverTarget(null);
    await onChanged();
  };

  const writeOff = async () => {
    const why = reason.trim();
    if (why.length < 3) {
      setWriteOffError('Write why this amount is being written off.');
      return;
    }
    setBusy(true);
    setWriteOffError('');
    try {
      await channelPartnerAPI.writeOffCommissionRecovery(writeOffTarget._id, { reason: why });
      setWriteOffTarget(null);
      setReason('');
      await onChanged();
    } catch (e) {
      setWriteOffError(serverReason(e, 'We could not write this amount off. Check your internet and try again.'));
    } finally {
      setBusy(false);
    }
  };

  if (recoveries.length === 0) {
    return (
      <EmptyState
        title="Nothing to recover"
        description="When a booking is cancelled after its commission was paid, or a channel partner is removed from a booking after being paid, the paid amount shows here so you can recover it from the channel partner."
      />
    );
  }

  const open = recoveries.filter((e) => e.status === 'to_recover');
  const openTotal = open.reduce((a, e) => a + (Number(e.outstandingAmount) || 0), 0);

  return (
    <Box>
      <Typography variant="body2" sx={{ mb: 1 }}>
        {open.length > 0 ? (
          <>
            <strong>{inr(openTotal)}</strong> to recover on {open.length}{' '}
            {open.length === 1 ? 'booking' : 'bookings'}.{' '}
          </>
        ) : 'Nothing is outstanding now. '}
        This is commission that was paid before the booking was cancelled, or before the channel partner was
        removed from the booking. The channel partner sees the same list.
      </Typography>

      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Channel partner</TableCell>
              <TableCell>Customer and booking</TableCell>
              <TableCell>Why</TableCell>
              <TableCell align="right">Commission paid</TableCell>
              <TableCell align="right">Recovered so far</TableCell>
              <TableCell align="right">Outstanding</TableCell>
              <TableCell>Status</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {recoveries.map((entry) => {
              const sale = entry.sale && typeof entry.sale === 'object' ? entry.sale : {};
              const unit = sale.unit?.unitNumber ? `Unit ${sale.unit.unitNumber}` : '';
              const isOpen = entry.status === 'to_recover';
              const customer = customerName(sale);
              return (
                <TableRow key={entry._id} hover>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{firmName(entry)}</Typography>
                  </TableCell>
                  <TableCell>
                    {customer && (
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{customer}</Typography>
                    )}
                    <Typography variant="body2">
                      {[unit, sale.project?.name].filter(Boolean).join(' · ') || 'Booking'}
                    </Typography>
                    {(sale.bookingDate || sale.salePrice) && (
                      <Typography variant="caption" color="text.secondary">
                        {[
                          sale.bookingDate ? `Booked ${fmtDate(sale.bookingDate)}` : '',
                          sale.salePrice ? `Price ${inr(sale.salePrice)}` : '',
                        ].filter(Boolean).join(' · ')}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>{recoveryCause(entry)}</TableCell>
                  <TableCell align="right">{inr(entry.amount)}</TableCell>
                  <TableCell align="right">
                    <Typography variant="body2">{inr(entry.amountRecovered || 0)}</Typography>
                    {(entry.recoveries || []).map((line, i) => (
                      <Typography key={i} variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        {[
                          fmtDate(line.recoveredOn),
                          inr(line.amount),
                          PAY_METHOD_LABEL[line.method] || '',
                          line.reference ? `Ref ${line.reference}` : '',
                        ].filter(Boolean).join(' · ')}
                      </Typography>
                    ))}
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{inr(entry.outstandingAmount || 0)}</Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={STATUS_LABEL[entry.status] || 'Not set'}
                      color={STATUS_COLOR[entry.status] || 'default'}
                    />
                    {entry.status === 'written_off' && entry.writeOff?.reason && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        {entry.writeOff.amount ? `${inr(entry.writeOff.amount)} written off. ` : ''}
                        Reason: {entry.writeOff.reason}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {isOpen && canWriteOff && (
                      <Button
                        size="small"
                        onClick={() => { setWriteOffError(''); setReason(''); setWriteOffTarget(entry); }}
                      >
                        Write off
                      </Button>
                    )}
                    {isOpen && canRecover && (
                      <Button size="small" variant="contained" sx={{ ml: 1 }} onClick={() => setRecoverTarget(entry)}>
                        Record recovery
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      <CommissionPaymentDialog
        open={Boolean(recoverTarget)}
        title="Record recovery"
        intro={recoverTarget
          ? `Commission received back from ${firmName(recoverTarget)} for ${wasRemoved(recoverTarget) ? 'a booking they were removed from' : 'a cancelled booking'}. Do this only after the money has reached you.`
          : ''}
        outstanding={recoverTarget?.outstandingAmount}
        amountLabel="Amount recovered"
        dateLabel="Date recovered"
        saveLabel="Save recovery"
        fallbackError="We could not save this recovery. Check your internet and try again."
        onSave={saveRecovery}
        onClose={() => setRecoverTarget(null)}
      />

      <Dialog open={Boolean(writeOffTarget)} onClose={() => !busy && setWriteOffTarget(null)} fullWidth maxWidth="xs">
        <DialogTitle>Write off commission</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              {writeOffTarget
                ? `${inr(writeOffTarget.outstandingAmount)} from ${firmName(writeOffTarget)} will no longer be recovered. This cannot be changed back.`
                : ''}
            </Typography>
            {writeOffError && <Alert severity="error">{writeOffError}</Alert>}
            <TextField
              autoFocus
              fullWidth
              required
              multiline
              minRows={2}
              label="Reason"
              helperText="The channel partner is told the amount was written off."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setWriteOffTarget(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" color="error" onClick={writeOff} disabled={busy}>
            {busy ? 'Saving…' : 'Write off amount'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CommissionRecoveriesPanel;
