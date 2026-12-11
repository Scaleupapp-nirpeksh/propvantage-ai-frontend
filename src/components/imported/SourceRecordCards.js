// File: src/components/imported/SourceRecordCards.js
// Description: Read-only cards for the richer detail a developer's own registers carry —
//   buyer profile & KYC on a client, area split / hold / waitlist on an apartment, and the
//   booking-desk checklist on a booking. Each card renders nothing when its data is absent,
//   so records created inside the platform look exactly as before.

import React, { useState } from 'react';
import { Card, CardContent, Typography, Grid, Box, Chip, Stack, IconButton, Tooltip, Divider, Alert } from '@mui/material';
import { Badge, Visibility, VisibilityOff, SquareFoot, PauseCircleOutline, FactCheck, CompareArrows } from '@mui/icons-material';

const has = (o) => !!o && Object.values(o).some((v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length));
const fmtDate = (d) => { if (!d) return null; try { return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return null; } };
const fmtINR = (n) => (n || n === 0 ? `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 })}` : null);
const fmtCr = (n) => (n ? `₹${(Number(n) / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 2 })} Cr` : null);
const maskPan = (p) => (p && p.length >= 4 ? `${'•'.repeat(Math.max(0, p.length - 4))}${p.slice(-4)}` : p);

const Field = ({ label, value, md = 4 }) => (value === null || value === undefined || value === '' ? null : (
  <Grid item xs={6} md={md}>
    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{label}</Typography>
    <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>{value}</Typography>
  </Grid>
));

const Title = ({ icon: Icon, children }) => (
  <Typography variant="h6" sx={{ fontWeight: 600, mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}><Icon color="primary" />{children}</Typography>
);

/* ── Client: buyer profile, KYC (masked) and co-applicants ─────────────────── */
const Pan = ({ value }) => {
  const [show, setShow] = useState(false);
  if (!value) return null;
  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
      <span style={{ fontFamily: 'monospace' }}>{show ? value : maskPan(value)}</span>
      <Tooltip title={show ? 'Hide' : 'Show'}><IconButton size="small" aria-label={show ? 'Hide PAN' : 'Show PAN'} onClick={() => setShow((s) => !s)}>{show ? <VisibilityOff sx={{ fontSize: 16 }} /> : <Visibility sx={{ fontSize: 16 }} />}</IconButton></Tooltip>
    </Box>
  );
};

export const BuyerProfileCard = ({ lead }) => {
  const co = lead?.coApplicants || [];
  if (!lead || !(has(lead.profile) || has(lead.kyc) || co.length || lead.address || lead.alternatePhone || lead.lostReason)) return null;
  return (
    <Card>
      <CardContent>
        <Title icon={Badge}>More about this person</Title>
        <Grid container spacing={2}>
          <Field label="Company or work" value={lead.profile?.company} />
          <Field label="Category" value={lead.profile?.category} />
          <Field label="Date of birth" value={fmtDate(lead.profile?.dateOfBirth)} />
          <Field label="Anniversary" value={fmtDate(lead.profile?.anniversaryDate)} />
          <Field label="Other phone" value={lead.alternatePhone} />
          <Field label="PAN" value={lead.kyc?.pan ? <Pan value={lead.kyc.pan} /> : null} />
          <Field label="Aadhaar" value={lead.kyc?.aadhaarLast4 ? `•••• •••• ${lead.kyc.aadhaarLast4}` : null} />
          <Field label="ID papers" value={lead.kyc?.status ? <Chip size="small" label={lead.kyc.status} color={/complete/i.test(lead.kyc.status) ? 'success' : 'default'} variant="outlined" /> : null} />
          <Field label="Address" value={lead.address} md={12} />
          <Field label="Why the lead was lost" value={lead.lostReason} md={12} />
        </Grid>
        {co.length > 0 && (
          <>
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Joint buyers</Typography>
            <Stack spacing={1.5}>
              {co.map((c, i) => (
                <Grid container spacing={2} key={`${c.name}${i}`}>
                  <Field label="Name" value={c.name} />
                  <Field label="Relation" value={c.relation} />
                  <Field label="Date of birth" value={fmtDate(c.dateOfBirth)} />
                  <Field label="Phone" value={c.phone} />
                  <Field label="Email" value={c.email} />
                  <Field label="PAN" value={c.pan ? <Pan value={c.pan} /> : null} />
                  <Field label="Aadhaar" value={c.aadhaarLast4 ? `•••• •••• ${c.aadhaarLast4}` : null} />
                </Grid>
              ))}
            </Stack>
          </>
        )}
      </CardContent>
    </Card>
  );
};

/* ── Apartment: area split, parking, hold, waitlist ─────────────────────────── */
export const UnitSourceDetailCard = ({ unit }) => {
  if (!unit) return null;
  const a = unit.areaBreakdown || {}; const hold = unit.hold || {}; const wait = unit.waitlist || [];
  const any = has(a) || has(unit.parkingSplit) || hold.type || wait.length || unit.remarks || unit.habitableFloor || unit.typology || unit.heightMeters || unit.pricing?.estimated;
  if (!any) return null;
  const sqm = (v) => (v ? `${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })} sq m` : null);
  return (
    <Card>
      <CardContent>
        <Title icon={SquareFoot}>More about this flat</Title>
        {unit.pricing?.estimated && <Alert severity="warning" sx={{ mb: 2 }}>No rate was given for this flat, so its price is a guess based on other flats sold in this tower. Change it when you have the real rate.</Alert>}
        <Grid container spacing={2}>
          <Field label="Floor people live on" value={unit.habitableFloor} />
          <Field label="Flat type" value={unit.isRefuge ? 'Refuge floor' : unit.typology} />
          <Field label="Floor height" value={unit.heightMeters ? `${unit.heightMeters} m` : null} />
          <Field label="Total area" value={sqm(a.totalSqm)} />
          <Field label="RERA carpet" value={sqm(a.reraCarpetSqm)} />
          <Field label="Deck" value={sqm(a.deckSqm)} />
          <Field label="Utility area" value={sqm(a.utilitySqm)} />
          <Field label="Servant room" value={sqm(a.servantSqm)} />
          <Field label="Drying area" value={sqm(a.dryingSqm)} />
          <Field label="Parking" value={has(unit.parkingSplit) ? [unit.parkingSplit.single ? `${unit.parkingSplit.single} single` : null, unit.parkingSplit.tandem ? `${unit.parkingSplit.tandem} tandem` : null].filter(Boolean).join(' · ') : null} />
          <Field label="Agreement rate" value={unit.pricing?.agreementPsf ? `${fmtINR(unit.pricing.agreementPsf)} per sq ft${unit.pricing.estimated ? ' (guess)' : ''}` : null} />
          <Field label="Rate with all charges" value={unit.pricing?.allInPsf ? `${fmtINR(unit.pricing.allInPsf)} per sq ft` : null} />
          <Field label="Notes" value={unit.remarks} md={12} />
        </Grid>
        {hold.type && (
          <>
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}><PauseCircleOutline fontSize="small" color="warning" />On hold · {hold.type === 'EOI' ? 'Someone has shown interest' : hold.type}</Typography>
            <Grid container spacing={2}>
              <Field label="Held for" value={hold.clientName || (hold.lead?.firstName ? `${hold.lead.firstName} ${hold.lead.lastName || ''}` : null)} />
              <Field label="Since" value={fmtDate(hold.since)} />
              <Field label="Token received" value={fmtINR(hold.tokenAmount)} />
              <Field label="Price agreed" value={fmtCr(hold.agreedValue)} />
              <Field label="Handled by" value={hold.closingManagerName} />
              <Field label="Notes" value={hold.remarks} md={12} />
            </Grid>
          </>
        )}
        {wait.length > 0 && (
          <>
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Others waiting for this flat</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>{wait.map((w, i) => <Chip key={i} size="small" variant="outlined" label={[w.name, w.note].filter(Boolean).join(' — ')} />)}</Box>
          </>
        )}
      </CardContent>
    </Card>
  );
};

/* ── Booking: desk checklist, deal detail, sales-vs-audit status ────────────── */
const STEPS = [
  ['costSheet', 'Cost sheet'], ['bookingForm', 'Booking form'], ['kyc', 'ID papers'], ['token', 'Token money'], ['gstOnToken', 'GST on token'], ['bookingAmount', 'Booking amount'],
  ['gstOnBookingAmount', 'GST on booking amount'], ['reversePayment', 'Money returned'], ['registration', 'Registration'], ['erpUpload', 'Entered in accounts software'],
];
const stepColor = (v) => (/^y/i.test(v) ? 'success' : /^n\/?a/i.test(v) ? 'default' : /^n/i.test(v) ? 'warning' : 'default');

export const BookingTrackerCard = ({ sale }) => {
  if (!sale) return null;
  const t = sale.processTracker || {}; const ext = sale.externalStatus || {};
  const deal = { tokenAmount: sale.tokenAmount, allInValue: sale.allInValue, stampDuty: sale.stampDuty, agreementValuePsf: sale.agreementValuePsf, closing: sale.closingManagerName, sourcing: sale.sourcingManagerName, sourceType: sale.sourceType };
  if (!(has(t) || has(ext) || has(deal))) return null;
  const done = STEPS.filter(([k]) => /^y/i.test(t[k] || '')).length; const tracked = STEPS.filter(([k]) => t[k]).length;
  const mismatch = ext.sales && ext.audit && ext.sales.toLowerCase() !== ext.audit.toLowerCase();
  return (
    <Card>
      <CardContent>
        <Title icon={FactCheck}>Booking steps{tracked ? ` · ${done} of ${tracked} done` : ''}</Title>
        {tracked > 0 && <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 2 }}>{STEPS.filter(([k]) => t[k]).map(([k, label]) => <Chip key={k} size="small" color={stepColor(t[k])} variant={/^y/i.test(t[k]) ? 'filled' : 'outlined'} label={`${label}: ${/^y/i.test(t[k]) ? 'Yes' : /^n\/?a/i.test(t[k]) ? 'Not needed' : /^n/i.test(t[k]) ? 'Not done' : t[k]}`} />)}</Box>}
        <Grid container spacing={2}>
          <Field label="In the system" value={t.systemLive} />
          <Field label="Waiting on" value={t.dependency} />
          <Field label="Came from" value={[sale.sourceType, sale.sourceName].filter(Boolean).join(' · ')} />
          <Field label="Booking handled by" value={sale.closingManagerName} />
          <Field label="Lead brought by" value={sale.sourcingManagerName} />
          <Field label="Token amount" value={fmtINR(sale.tokenAmount)} />
          <Field label="Value with all charges" value={fmtCr(sale.allInValue)} />
          <Field label="Stamp duty" value={fmtINR(sale.stampDuty)} />
          <Field label="Agreement rate" value={sale.agreementValuePsf ? `${fmtINR(sale.agreementValuePsf)} per sq ft` : null} />
          <Field label="Sales team notes" value={t.salesRemarks} md={6} />
          <Field label="Buyer care team notes" value={t.crmRemarks} md={6} />
        </Grid>
        {(ext.sales || ext.audit) && (
          <>
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}><CompareArrows fontSize="small" color={mismatch ? 'warning' : 'action'} />Do the two files agree?</Typography>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Chip size="small" label={`Sales file: ${ext.sales || '—'}`} /><Chip size="small" label={`Audit file: ${ext.audit || '—'}`} color={mismatch ? 'warning' : 'default'} />
              {mismatch && <Typography variant="caption" color="warning.main">The two files do not agree</Typography>}
            </Stack>
            {ext.auditRemarks && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{ext.auditRemarks}</Typography>}
          </>
        )}
      </CardContent>
    </Card>
  );
};
