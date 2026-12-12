// File: src/components/cp-portal/CommissionRecoveriesCard.jsx
// Commission to return: commission the developer had already paid on a booking
// that was later cancelled (cause 'booking_cancelled'), or that this firm was
// later removed from (cause 'attribution_removed' — the booking itself stands,
// so there is no cancellation date). Read only — the developer records what
// has been returned (GET /cp/commission-recoveries).
//
// A notice about one of these opens /partner/commission#to-return; the card
// then scrolls into view.
//
// Shows nothing at all when there is no such entry, so the card only appears
// for the few firms it concerns.
//   prospectId  only entries for this client (the Commission tab of a client)

import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Box, Card, CardContent, Typography, Stack, Chip, Divider,
} from '@mui/material';
import { cpCommissionRecoveriesAPI } from '../../services/api';
import {
  fmtMoney, fmtDate, fullName, METHOD_LABEL,
  RECOVERY_STATUS_LABEL, RECOVERY_STATUS_COLOR,
} from './cpFormat';

const Amount = ({ label, value }) => (
  <Box sx={{ minWidth: 110 }}>
    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{label}</Typography>
    <Typography variant="body2" sx={{ fontWeight: 600 }}>{value}</Typography>
  </Box>
);

const wasRemoved = (row) => row?.cause === 'attribution_removed';

/** The opening sentence, by what happened to the bookings listed. */
export const recoveriesIntro = (rows) => {
  const one = rows.length === 1;
  const removed = rows.filter(wasRemoved).length;
  if (removed === 0) {
    return `Commission was paid to you on ${one ? 'a booking that was' : 'these bookings that were'} later cancelled.`;
  }
  if (removed === rows.length) {
    return `Commission was paid to you on ${one ? 'a booking' : 'these bookings'} that you were later removed from.`;
  }
  return 'Commission was paid to you on these bookings. Since then each was cancelled, or you were removed from it.';
};

/** What happened to one booking, and when. */
export const recoveryCauseLine = (row) => {
  if (wasRemoved(row)) {
    return row.createdAt ? `you were removed from this booking on ${fmtDate(row.createdAt)}` : 'you were removed from this booking';
  }
  const on = row?.bookingCancelledAt || row?.sale?.cancelledAt;
  return on ? `cancelled on ${fmtDate(on)}` : 'cancelled';
};

const CommissionRecoveriesCard = ({ prospectId, sx }) => {
  const [state, setState] = useState({ rows: [], summary: null });
  const cardRef = useRef(null);
  const { hash } = useLocation();

  useEffect(() => {
    let cancelled = false;
    const params = prospectId ? { prospectId } : {};
    cpCommissionRecoveriesAPI.list(params)
      .then((res) => {
        if (cancelled) return;
        const rows = Array.isArray(res.data?.data) ? res.data.data : [];
        setState({ rows, summary: res.data?.summary || null });
      })
      // Nothing to show when it cannot be read; the rest of the page still works.
      .catch(() => { if (!cancelled) setState({ rows: [], summary: null }); });
    return () => { cancelled = true; };
  }, [prospectId]);

  const { rows, summary } = state;

  // Opened from a notice: bring the card into view once it has something to show.
  useEffect(() => {
    if (hash === '#to-return' && rows.length > 0 && cardRef.current?.scrollIntoView) {
      cardRef.current.scrollIntoView({ block: 'start' });
    }
  }, [hash, rows.length]);

  if (rows.length === 0) return null;

  const openCount = summary?.toRecoverCount || 0;
  const ccy = rows[0]?.currency || 'INR';

  return (
    <Card variant="outlined" sx={sx} ref={cardRef} id="to-return">
      <CardContent>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          Commission to return
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          {recoveriesIntro(rows)} The developer records here what has been returned.
          {openCount > 0
            ? ` Still to return: ${fmtMoney(summary.toRecoverAmount, ccy)}${openCount > 1 ? ` across ${openCount} bookings` : ''}.`
            : ' Nothing is still to be returned.'}
        </Typography>

        <Stack spacing={1.5} divider={<Divider flexItem />}>
          {rows.map((r) => {
            const client = fullName(r.prospect);
            const where = [r.developer?.name, r.sale?.project?.name].filter(Boolean).join(' · ');
            return (
              <Box key={r._id}>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                  <Box sx={{ minWidth: 0 }}>
                    {!prospectId && client && (
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{client}</Typography>
                    )}
                    {where && <Typography variant="body2" color={prospectId ? 'text.primary' : 'text.secondary'}>{where}</Typography>}
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {[
                        r.sale?.bookingDate && `Booked on ${fmtDate(r.sale.bookingDate)}`,
                        recoveryCauseLine(r),
                      ].filter(Boolean).join(', ')}
                    </Typography>
                  </Box>
                  <Chip size="small" label={RECOVERY_STATUS_LABEL[r.status] || 'Not set'}
                    color={RECOVERY_STATUS_COLOR[r.status] || 'default'} />
                </Stack>

                <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                  <Amount label="Commission paid" value={fmtMoney(r.amount, r.currency)} />
                  <Amount label="Returned so far" value={fmtMoney(r.amountRecovered, r.currency)} />
                  <Amount label="Still to return" value={fmtMoney(r.outstandingAmount, r.currency)} />
                </Stack>

                {r.reason && (
                  <Typography variant="body2" sx={{ mt: 1 }}>Reason: {r.reason}</Typography>
                )}

                {(r.recoveries || []).length > 0 && (
                  <Box sx={{ mt: 1 }}>
                    <Typography variant="caption" color="text.secondary">Returned</Typography>
                    {r.recoveries.map((x, i) => (
                      <Typography key={i} variant="body2">
                        {[
                          fmtMoney(x.amount, r.currency),
                          x.recoveredOn && fmtDate(x.recoveredOn),
                          METHOD_LABEL[x.method],
                          x.reference && `Ref. ${x.reference}`,
                        ].filter(Boolean).join(' · ')}
                      </Typography>
                    ))}
                  </Box>
                )}

                {r.status === 'written_off' && r.writeOff && (
                  <Typography variant="body2" sx={{ mt: 1 }}>
                    The developer has written off
                    {r.writeOff.amount != null ? ` ${fmtMoney(r.writeOff.amount, r.currency)}` : ' the rest'}
                    {r.writeOff.at ? ` on ${fmtDate(r.writeOff.at)}` : ''}
                    . Nothing more is due from you.
                    {r.writeOff.reason ? ` Reason: ${r.writeOff.reason}` : ''}
                  </Typography>
                )}
              </Box>
            );
          })}
        </Stack>
      </CardContent>
    </Card>
  );
};

export default CommissionRecoveriesCard;
