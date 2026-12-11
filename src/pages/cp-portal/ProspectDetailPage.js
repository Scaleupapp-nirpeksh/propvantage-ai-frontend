// File: src/pages/cp-portal/ProspectDetailPage.js
// SP4 — Prospect detail with Overview / Activities / Status & Push / Commission tabs.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box, Typography, Button, Paper, Tabs, Tab, Card, CardContent, Chip, Stack,
  Grid, Divider, CircularProgress, Alert, Dialog, DialogTitle, DialogContent,
  DialogActions, TextField, MenuItem, RadioGroup, FormControlLabel, Radio,
  Table, TableBody, TableCell, TableHead, TableRow, IconButton, Tooltip,
} from '@mui/material';
import {
  ArrowBack, Refresh, Add, Send, Edit, Cancel, MoneyOff,
} from '@mui/icons-material';
import { cpProspectsAPI, leadAPI, cpAnalyticsAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';
import { leadStageLabel } from '../../constants/statusConfig';
import CommissionInvoicePanel from '../../components/cp-portal/CommissionInvoicePanel';

// Canonical Prospect.status enum from models/prospectModel.js. We display
// friendly labels but submit the canonical values — the previous list shipped
// friendlier strings that the backend rejected ('Site Visit Done' →
// 'status must be one of: New, Contacted, Qualified, Site Visit Scheduled, …').
const PROSPECT_STATUSES = [
  { value: 'New',                  label: 'New' },
  { value: 'Contacted',            label: 'Contacted' },
  { value: 'Qualified',            label: 'Interested' },
  { value: 'Site Visit Scheduled', label: 'Site visit planned' },
  { value: 'Site Visit Completed', label: 'Site visit done' },
  { value: 'Negotiating',          label: 'Negotiating' },
  { value: 'Booked',               label: 'Booked' },
  { value: 'Lost',                 label: 'Lost' },
  { value: 'Unqualified',          label: 'Not a fit' },
];
const STATUS_LABEL = Object.fromEntries(PROSPECT_STATUSES.map((s) => [s.value, s.label]));
// Plain name for any stage value, including ones only the developer uses.
const stageLabel = (s) => (s ? (STATUS_LABEL[s] || leadStageLabel(s)) : '—');

const ACTIVITY_TYPES = [
  { value: 'call', label: 'Call' },
  { value: 'site_visit', label: 'Site visit' },
  { value: 'note', label: 'Note' },
  { value: 'follow_up_scheduled', label: 'Follow-up planned' },
];
const ACTIVITY_LABEL = {
  ...Object.fromEntries(ACTIVITY_TYPES.map((t) => [t.value, t.label])),
  status_change: 'Stage changed', system: 'Automatic',
};
const FOLLOW_UP_LABEL = { call: 'Call', site_visit: 'Site visit', meeting: 'Meeting', other: 'Other' };
const METHOD_LABEL = { bank_transfer: 'Bank transfer', cheque: 'Cheque', cash: 'Cash', upi: 'UPI', other: 'Other' };
const COMMISSION_LABEL = { pending: 'Not paid yet', partially_paid: 'Part paid', paid: 'Paid', written_off: 'Written off' };
const COMMISSION_TYPE_LABEL = { percentage: 'A percent of the flat price', flat: 'A fixed amount' };
const NOT_SET = 'Not set';

const FOLLOW_UP_TYPES = ['call', 'site_visit', 'meeting', 'other'];

const PAYMENT_METHODS = ['bank_transfer', 'cheque', 'cash', 'upi', 'other'];

// Keyed on the canonical enum values (matches PROSPECT_STATUSES above).
const STATUS_COLOR = {
  New: 'default',
  Contacted: 'info',
  Qualified: 'info',
  'Site Visit Scheduled': 'info',
  'Site Visit Completed': 'primary',
  Negotiating: 'warning',
  Booked: 'success',
  Lost: 'error',
  Unqualified: 'default',
};

const COMMISSION_COLOR = {
  pending: 'default',
  partially_paid: 'warning',
  paid: 'success',
  written_off: 'error',
};

const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const fmtMoney = (n, ccy = 'INR') =>
  (n === undefined || n === null || n === '') ? '—' : `${ccy === 'INR' ? '₹' : `${ccy} `}${Number(n).toLocaleString('en-IN')}`;

const isCpManagerOrOwner = (user, isOwner) => {
  if (isOwner) return true;
  const role = user?.role || '';
  return role === 'Channel Partner Manager' || role === 'Business Head';
};

const ProspectDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isOwner } = useAuth();
  const canWriteOff = isCpManagerOrOwner(user, isOwner);

  const [prospect, setProspect] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(0);
  const [snack, setSnack] = useState({ ok: '', err: '' });

  // Lead detail (for proposed-status visibility when pushed)
  const [pushedLead, setPushedLead] = useState(null);

  // 2026-05-24 lifecycle-repair (F7, F14): cross-org reconciliation state so
  // the CP can see the dev-side commission position inline on the Prospect
  // Commission tab. The reconciliation API joins CP-side Prospect.commission
  // with the dev-side CommissionRecord and reports the matched/mismatched/
  // cp_only/dev_only status with the discrepancy delta.
  const [reconciliation, setReconciliation] = useState(null);

  // Dialog state
  const [openActivity, setOpenActivity] = useState(false);
  const [activityForm, setActivityForm] = useState({
    type: 'note', note: '', followUpDate: '', followUpType: 'call',
  });
  const [activityBusy, setActivityBusy] = useState(false);

  const [openStatus, setOpenStatus] = useState(false);
  const [statusForm, setStatusForm] = useState({ status: '', note: '' });
  const [statusBusy, setStatusBusy] = useState(false);

  const [openExternalStatus, setOpenExternalStatus] = useState(false);
  const [externalStatusVal, setExternalStatusVal] = useState('');
  const [externalStatusBusy, setExternalStatusBusy] = useState(false);

  const [pushBusy, setPushBusy] = useState(false);
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  const [openBooking, setOpenBooking] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    bookedAt: '', unitInfo: '', salePrice: '', currency: 'INR', notes: '',
  });
  const [bookingBusy, setBookingBusy] = useState(false);

  const [openPayment, setOpenPayment] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    amount: '', receivedAt: '', method: 'bank_transfer', referenceNumber: '', notes: '',
  });
  const [paymentBusy, setPaymentBusy] = useState(false);

  const [openCommission, setOpenCommission] = useState(false);
  const [commissionForm, setCommissionForm] = useState({
    type: 'percentage', value: '', currency: 'INR', notes: '',
  });
  const [commissionBusy, setCommissionBusy] = useState(false);

  const [openWriteOff, setOpenWriteOff] = useState(false);
  const [writeOffReason, setWriteOffReason] = useState('');
  const [writeOffBusy, setWriteOffBusy] = useState(false);

  const loadProspect = useCallback(() => {
    setLoading(true);
    setError('');
    cpProspectsAPI.get(id)
      .then((res) => {
        const data = res.data?.data || res.data;
        setProspect(data);
      })
      .catch((err) => setError(serverReason(err, 'We could not open this lead. Check your internet and try again.')))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => { loadProspect(); }, [loadProspect]);

  // Lazy-fetch the pushed Lead when we have one (to see proposedStatusChange)
  useEffect(() => {
    const leadId = prospect?.pushedToLead?._id || prospect?.pushedToLead;
    if (!leadId || typeof leadId !== 'string') {
      setPushedLead(null);
      return;
    }
    leadAPI.getLead(leadId)
      .then((res) => {
        const data = res.data?.data || res.data;
        setPushedLead(data);
      })
      .catch(() => setPushedLead(null));
  }, [prospect?.pushedToLead]);

  // 2026-05-24 lifecycle-repair (F7): fetch reconciliation detail so the
  // Commission tab can show the dev-side commission state inline with the
  // CP's local ledger. Best-effort — if the API 404s (no Sale exists yet),
  // we silently fall back to the CP-ledger-only view.
  useEffect(() => {
    if (!id) {
      setReconciliation(null);
      return;
    }
    let cancelled = false;
    cpAnalyticsAPI.getReconciliationDetail(id)
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data || res.data;
        setReconciliation(data);
      })
      .catch(() => {
        if (!cancelled) setReconciliation(null);
      });
    return () => { cancelled = true; };
  }, [id, prospect?.commission?.payments?.length]);

  const showOk = (msg) => { setSnack({ ok: msg, err: '' }); };
  const showErr = (msg) => { setSnack({ ok: '', err: msg }); };

  // Pre-fill commission form when prospect loads
  useEffect(() => {
    if (prospect?.commissionAgreement) {
      setCommissionForm({
        type: prospect.commissionAgreement.type || 'percentage',
        value: prospect.commissionAgreement.value ?? '',
        currency: prospect.commissionAgreement.currency || 'INR',
        notes: prospect.commissionAgreement.notes || '',
      });
    }
  }, [prospect?.commissionAgreement]);

  // ────────────── Activity submit
  const submitActivity = async () => {
    if (!activityForm.note.trim()) { showErr('Write a note first.'); return; }
    setActivityBusy(true);
    try {
      const payload = { type: activityForm.type, note: activityForm.note.trim() };
      if (activityForm.type === 'follow_up_scheduled') {
        if (!activityForm.followUpDate) {
          showErr('Pick the follow-up date.');
          setActivityBusy(false);
          return;
        }
        payload.followUpDate = activityForm.followUpDate;
        payload.followUpType = activityForm.followUpType;
      }
      await cpProspectsAPI.addActivity(id, payload);
      setOpenActivity(false);
      setActivityForm({ type: 'note', note: '', followUpDate: '', followUpType: 'call' });
      showOk('Saved.');
      loadProspect();
    } catch (err) {
      showErr(serverReason(err, 'We could not save this. Check your internet and try again.'));
    } finally {
      setActivityBusy(false);
    }
  };

  // ────────────── External status update
  const submitExternalStatus = async () => {
    if (!externalStatusVal) { showErr('Pick a stage.'); return; }
    setExternalStatusBusy(true);
    try {
      await cpProspectsAPI.update(id, { status: externalStatusVal });
      setOpenExternalStatus(false);
      setExternalStatusVal('');
      showOk('Stage changed.');
      loadProspect();
    } catch (err) {
      showErr(serverReason(err, 'We could not change the stage. Try again.'));
    } finally {
      setExternalStatusBusy(false);
    }
  };

  // ────────────── Push to Developer
  const handlePush = async () => {
    if (!window.confirm('Send this lead to the developer? They will see it and can accept it.')) return;
    setPushBusy(true);
    try {
      await cpProspectsAPI.push(id);
      showOk('Lead sent to the developer.');
      loadProspect();
    } catch (err) {
      showErr(serverReason(err, 'We could not send this lead to the developer. Try again.'));
    } finally {
      setPushBusy(false);
    }
  };

  // ────────────── Propose status change
  const submitProposeStatus = async () => {
    if (!statusForm.status) { showErr('Pick a stage.'); return; }
    setStatusBusy(true);
    try {
      await cpProspectsAPI.proposeStatus(id, {
        status: statusForm.status,
        note: statusForm.note.trim() || undefined,
      });
      setOpenStatus(false);
      setStatusForm({ status: '', note: '' });
      showOk('Request sent to the developer.');
      loadProspect();
    } catch (err) {
      showErr(serverReason(err, 'We could not send your request. Try again.'));
    } finally {
      setStatusBusy(false);
    }
  };

  const handleWithdraw = async () => {
    if (!window.confirm('Take back your request to change the stage?')) return;
    setWithdrawBusy(true);
    try {
      await cpProspectsAPI.withdrawProposedStatus(id);
      showOk('Request taken back.');
      // Refresh lead state too
      const leadId = prospect?.pushedToLead?._id || prospect?.pushedToLead;
      if (leadId) {
        leadAPI.getLead(leadId).then((res) => setPushedLead(res.data?.data || res.data)).catch(() => {});
      }
      loadProspect();
    } catch (err) {
      showErr(serverReason(err, 'We could not take back your request. Try again.'));
    } finally {
      setWithdrawBusy(false);
    }
  };

  // ────────────── Booking submit
  const submitBooking = async () => {
    if (!bookingForm.bookedAt || !bookingForm.salePrice) {
      showErr('Enter the booking date and the flat price.');
      return;
    }
    setBookingBusy(true);
    try {
      await cpProspectsAPI.recordBooking(id, {
        bookedAt: bookingForm.bookedAt,
        unitInfo: bookingForm.unitInfo,
        salePrice: Number(bookingForm.salePrice),
        currency: bookingForm.currency || 'INR',
        notes: bookingForm.notes,
      });
      setOpenBooking(false);
      showOk('Booking saved.');
      loadProspect();
    } catch (err) {
      showErr(serverReason(err, 'We could not save this booking. Check your internet and try again.'));
    } finally {
      setBookingBusy(false);
    }
  };

  // ────────────── Payment submit
  const submitPayment = async () => {
    if (!paymentForm.amount || !paymentForm.receivedAt) {
      showErr('Enter the amount and the date.');
      return;
    }
    setPaymentBusy(true);
    try {
      await cpProspectsAPI.addPayment(id, {
        amount: Number(paymentForm.amount),
        receivedAt: paymentForm.receivedAt,
        method: paymentForm.method,
        referenceNumber: paymentForm.referenceNumber || undefined,
        notes: paymentForm.notes || undefined,
      });
      setOpenPayment(false);
      setPaymentForm({ amount: '', receivedAt: '', method: 'bank_transfer', referenceNumber: '', notes: '' });
      showOk('Payment saved.');
      loadProspect();
    } catch (err) {
      showErr(serverReason(err, 'We could not save this payment. Check your internet and try again.'));
    } finally {
      setPaymentBusy(false);
    }
  };

  // ────────────── Commission agreement
  const submitCommission = async () => {
    if (!commissionForm.value || Number(commissionForm.value) <= 0) {
      showErr('Enter a commission more than zero.');
      return;
    }
    setCommissionBusy(true);
    try {
      await cpProspectsAPI.updateCommission(id, {
        commissionAgreement: {
          type: commissionForm.type,
          value: Number(commissionForm.value),
          currency: commissionForm.currency || 'INR',
          notes: commissionForm.notes || undefined,
        },
      });
      setOpenCommission(false);
      showOk('Commission saved.');
      loadProspect();
    } catch (err) {
      showErr(serverReason(err, 'We could not save the commission. Try again.'));
    } finally {
      setCommissionBusy(false);
    }
  };

  // ────────────── Write off
  const submitWriteOff = async () => {
    if (!writeOffReason.trim()) { showErr('Write the reason.'); return; }
    setWriteOffBusy(true);
    try {
      await cpProspectsAPI.updateCommission(id, {
        status: 'written_off',
        writeOffReason: writeOffReason.trim(),
      });
      setOpenWriteOff(false);
      setWriteOffReason('');
      showOk('Commission written off.');
      loadProspect();
    } catch (err) {
      showErr(serverReason(err, 'We could not write off this commission. Try again.'));
    } finally {
      setWriteOffBusy(false);
    }
  };

  // ────────────── Derived
  const activities = useMemo(() => prospect?.activities || [], [prospect?.activities]);
  const sortedActivities = useMemo(
    () => [...activities].sort((a, b) => new Date(b.at) - new Date(a.at)),
    [activities],
  );
  const statusChanges = useMemo(
    () => activities.filter((a) => a.type === 'status_change'),
    [activities],
  );

  // SP4 — API returns commission fields nested under `commission.*`, not
  // flattened. Earlier code read flat `commissionPayments`/`commissionExpectedAmount`/
  // `commissionStatus` which are undefined on the response, so the Commission
  // tab always rendered ₹0 / pending even when the prospect had been paid.
  // (Phase L UI smoke finding #1.)
  const commission = prospect?.commission || {};
  const payments = commission.payments || [];
  const totalReceived = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const expected = Number(commission.expectedAmount || 0);
  const balance = Math.max(0, expected - totalReceived);
  const commissionCcy =
    prospect?.commissionAgreement?.currency || prospect?.booking?.currency || 'INR';
  const commissionStatus = commission.status || 'pending';

  const contextType = prospect?.developerContext?.type;
  const pushed = Boolean(prospect?.pushedToLead);
  const proposed = pushedLead?.proposedStatusChange || null;

  // ────────────── Render
  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }
  if (error || !prospect) {
    return (
      <Box>
        <Button startIcon={<ArrowBack />} onClick={() => navigate('/partner/prospects')} sx={{ mb: 2 }}>
          Back to my leads
        </Button>
        <Alert severity="error">{error || 'We could not find this lead.'}</Alert>
      </Box>
    );
  }

  const developerLabel = (() => {
    if (contextType === 'platform') {
      return prospect.developerContext?.partnership?.developerOrg?.name
        || 'Developer';
    }
    if (contextType === 'external') {
      return prospect.developerContext?.externalDeveloper?.name || 'Developer';
    }
    return '—';
  })();

  const projectLabel = (() => {
    const plat = prospect.project?.platform;
    if (plat) return typeof plat === 'object' ? plat.name : '—';
    return prospect.project?.external?.name || '—';
  })();

  const agentLabel = (() => {
    const a = prospect.assignedAgent;
    if (!a) return '—';
    if (typeof a === 'object') return `${a.firstName || ''} ${a.lastName || ''}`.trim() || a.email || '—';
    return '—';
  })();

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <IconButton aria-label="Back to my leads" onClick={() => navigate('/partner/prospects')}><ArrowBack /></IconButton>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>
            {`${prospect.firstName || ''} ${prospect.lastName || ''}`.trim() || 'Lead'}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {prospect.phone} {prospect.email ? `· ${prospect.email}` : ''}
          </Typography>
        </Box>
        <Tooltip title="Show latest"><IconButton aria-label="Show latest" onClick={loadProspect}><Refresh /></IconButton></Tooltip>
      </Box>

      {snack.ok && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSnack({ ok: '', err: '' })}>{snack.ok}</Alert>}
      {snack.err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setSnack({ ok: '', err: '' })}>{snack.err}</Alert>}

      <Paper sx={{ mb: 2 }}>
        <Tabs value={tab} onChange={(e, v) => setTab(v)} variant="scrollable" scrollButtons="auto">
          <Tab label="About" />
          <Tab label={`Calls and notes (${activities.length})`} />
          <Tab label="Stage" />
          <Tab label="Commission" />
        </Tabs>
      </Paper>

      {/* ── Tab 1: Overview ── */}
      {tab === 0 && (
        <Grid container spacing={2}>
          {/* 2026-05-24 lifecycle-repair (F14): deal-of-the-year banner. When
              the dev books the unit, the CP sees this prominent banner so they
              don't have to dig into the linked Lead to find out. */}
          {pushedLead?.status === 'Booked' && (
            <Grid item xs={12}>
              <Alert severity="success" sx={{ alignItems: 'center' }}>
                <Typography variant="body1" sx={{ fontWeight: 600 }}>
                  The developer has booked this lead.
                </Typography>
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                  You have now earned commission. When the buyer has paid 20% of the flat
                  price, we make a commission invoice for you. Check it and send it from the
                  Commission tab.
                </Typography>
              </Alert>
            </Grid>
          )}
          <Grid item xs={12} md={6}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Contact</Typography>
                <Typography variant="h6" sx={{ mt: 0.5 }}>
                  {`${prospect.firstName || ''} ${prospect.lastName || ''}`.trim() || '—'}
                </Typography>
                <Typography variant="body2">{prospect.phone || '—'}</Typography>
                {prospect.email && <Typography variant="body2" color="text.secondary">{prospect.email}</Typography>}
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={6}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Developer</Typography>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
                  <Chip size="small" label={contextType === 'platform' ? 'On PropVantage' : 'Other'}
                    color={contextType === 'platform' ? 'primary' : 'default'} />
                  <Typography variant="h6">{developerLabel}</Typography>
                </Stack>
                <Typography variant="body2" sx={{ mt: 1 }}>Project: {projectLabel}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={6}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Handled by</Typography>
                <Typography variant="body1" sx={{ mt: 0.5 }}>{agentLabel}</Typography>
                <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                  <Chip size="small" label={`Priority: ${prospect.priority || 'Medium'}`} />
                  <Chip size="small" label={stageLabel(prospect.status || 'New')} color={STATUS_COLOR[prospect.status] || 'default'} />
                  {/* SP4+ — CP-side prospect score */}
                  <Chip
                    size="small"
                    label={`Score: ${Math.round(prospect.score || 0)} · ${prospect.scoreGrade || 'Cold'}`}
                    color={
                      prospect.scoreGrade === 'Hot' ? 'error'
                      : prospect.scoreGrade === 'Warm' ? 'warning'
                      : 'default'
                    }
                    variant={prospect.scoreGrade === 'Hot' ? 'filled' : 'outlined'}
                  />
                  {prospect.devScore != null && (
                    <Chip
                      size="small"
                      label={`Developer's score: ${Math.round(prospect.devScore)}${prospect.devScoreGrade ? ` · ${prospect.devScoreGrade}` : ''}`}
                      variant="outlined"
                      color="info"
                    />
                  )}
                </Stack>
                {/* SP4+ — breakdown so the CP can see what's pushing the score up/down */}
                {prospect.scoreBreakdown && (
                  <Box sx={{ mt: 1.5 }}>
                    <Typography variant="caption" color="text.secondary">How the score is made</Typography>
                    {[
                      ['Budget', prospect.scoreBreakdown.budgetAlignment],
                      ['Interest shown', prospect.scoreBreakdown.engagementLevel],
                      ['How soon they will buy', prospect.scoreBreakdown.timelineUrgency],
                      ['Last contact', prospect.scoreBreakdown.recencyFactor],
                    ].filter(([, v]) => v && v.rawScore != null).map(([label, v]) => (
                      <Typography key={label} variant="caption" sx={{ display: 'block' }}>
                        <strong>{label}:</strong> {v.rawScore} out of 100{v.reasoning ? ` — ${v.reasoning}` : ''}
                      </Typography>
                    ))}
                  </Box>
                )}
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={6}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Budget and what they want</Typography>
                {prospect.budget && (
                  <Typography variant="body2" sx={{ mt: 0.5 }}>
                    Budget: {fmtMoney(prospect.budget.min, prospect.budget.currency || 'INR')}
                    {' – '}
                    {fmtMoney(prospect.budget.max, prospect.budget.currency || 'INR')}
                  </Typography>
                )}
                {/* SP4+ — requirements is now a structured object matching
                    Lead.requirements; render each populated subfield. */}
                {prospect.requirements && (() => {
                  const r = prospect.requirements;
                  const rows = [];
                  if (r.timeline) {
                    const TIMELINE_LABELS = {
                      'immediate': 'Right away',
                      '1-3_months': '1–3 months',
                      '3-6_months': '3–6 months',
                      '6-12_months': '6–12 months',
                      '12+_months': 'After 12 months',
                    };
                    rows.push(['When they want to buy', TIMELINE_LABELS[r.timeline] || NOT_SET]);
                  }
                  if (r.unitType) rows.push(['Flat type', r.unitType]);
                  if (r.floor?.preference && r.floor.preference !== 'any') {
                    const FLOOR_LABELS = { low: 'Lower floors', medium: 'Middle floors', high: 'Higher floors' };
                    rows.push(['Floor', FLOOR_LABELS[r.floor.preference] || NOT_SET]);
                  }
                  if (r.facing && r.facing !== 'Any') rows.push(['Facing', r.facing]);
                  if (Array.isArray(r.amenities) && r.amenities.length) {
                    rows.push(['Things they want', r.amenities.join(', ')]);
                  }
                  if (!rows.length && !r.specialRequirements) return null;
                  return (
                    <Box sx={{ mt: 1 }}>
                      {rows.map(([k, v]) => (
                        <Typography key={k} variant="body2">
                          <strong>{k}:</strong> {v}
                        </Typography>
                      ))}
                      {r.specialRequirements && (
                        <Typography variant="body2" sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>
                          <strong>Also asked for:</strong> {r.specialRequirements}
                        </Typography>
                      )}
                    </Box>
                  );
                })()}
                {prospect.notes && (
                  <>
                    <Divider sx={{ my: 1 }} />
                    <Typography variant="caption" color="text.secondary">Notes</Typography>
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{prospect.notes}</Typography>
                  </>
                )}
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12}>
            <Card variant="outlined">
              <CardContent>
                <Typography variant="overline" color="text.secondary">Stage changes</Typography>
                {statusChanges.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    The stage has not changed yet.
                  </Typography>
                ) : (
                  <Stack spacing={1} sx={{ mt: 1 }}>
                    {statusChanges.map((s, idx) => (
                      <Box key={idx} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        <Chip size="small" label={stageLabel(s.statusTo || s.status)} />
                        <Typography variant="caption" color="text.secondary">
                          {fmtDateTime(s.at)}
                        </Typography>
                        {s.note && <Typography variant="body2">— {s.note}</Typography>}
                      </Box>
                    ))}
                  </Stack>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* ── Tab 2: Activities ── */}
      {tab === 1 && (
        <Box>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
            <Button variant="contained" startIcon={<Add />} onClick={() => setOpenActivity(true)}>
              Add call or note
            </Button>
          </Box>
          {sortedActivities.length === 0 ? (
            <Alert severity="info">Nothing here yet. Add your first call or note.</Alert>
          ) : (
            <Stack spacing={1.5}>
              {sortedActivities.map((a, idx) => (
                <Card key={idx} variant="outlined">
                  <CardContent sx={{ py: 1.5 }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Chip size="small" label={ACTIVITY_LABEL[a.type] || 'Note'} />
                      <Typography variant="caption" color="text.secondary">
                        {fmtDateTime(a.at)}
                      </Typography>
                    </Stack>
                    {a.note && (
                      <Typography variant="body2" sx={{ mt: 1, whiteSpace: 'pre-wrap' }}>
                        {a.note}
                      </Typography>
                    )}
                    {a.followUpDate && (
                      <Typography variant="caption" color="primary" sx={{ display: 'block', mt: 0.5 }}>
                        Follow-up: {fmtDateTime(a.followUpDate)} ({FOLLOW_UP_LABEL[a.followUpType] || 'Call'})
                      </Typography>
                    )}
                  </CardContent>
                </Card>
              ))}
            </Stack>
          )}
        </Box>
      )}

      {/* ── Tab 3: Status & Push ── */}
      {tab === 2 && (
        <Box>
          {contextType === 'external' && (
            <Card variant="outlined" sx={{ mb: 2 }}>
              <CardContent>
                <Typography variant="overline" color="text.secondary">Stage</Typography>
                <Typography variant="body2" sx={{ mt: 1, mb: 2 }}>
                  This developer is not on PropVantage, so you change the stage yourself.
                </Typography>
                <Stack direction="row" spacing={1}>
                  <Button variant="contained" startIcon={<Edit />} onClick={() => setOpenExternalStatus(true)}>
                    Change stage
                  </Button>
                  <Button variant="outlined" startIcon={<Send />}
                    onClick={() => navigate('/partner/external-developers')}>
                    Invite the developer to PropVantage
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          )}

          {contextType === 'platform' && !pushed && (
            <Card variant="outlined" sx={{ mb: 2 }}>
              <CardContent>
                <Typography variant="overline" color="text.secondary">Send to the developer</Typography>
                <Typography variant="body2" sx={{ mt: 1, mb: 2 }}>
                  Send this lead to the developer so it is recorded in your name.
                </Typography>
                <Button variant="contained" startIcon={<Send />} onClick={handlePush} disabled={pushBusy}>
                  {pushBusy ? 'Sending…' : 'Send to developer'}
                </Button>
              </CardContent>
            </Card>
          )}

          {contextType === 'platform' && pushed && (
            <>
              <Alert severity="info" sx={{ mb: 2 }}>
                Sent to{' '}
                <strong>
                  {prospect.developerContext?.partnership?.developerOrg?.name || 'Developer'}
                </strong>
                {'. Stage with the developer: '}
                <strong>{stageLabel(pushedLead?.status || prospect.pushedToLead?.status)}</strong>
                {prospect.pushedAt && ` · ${fmtDateTime(prospect.pushedAt)}`}
              </Alert>

              {proposed ? (
                <Alert severity="warning" sx={{ mb: 2 }}
                  action={
                    <Button color="inherit" size="small" startIcon={<Cancel />}
                      onClick={handleWithdraw} disabled={withdrawBusy}>
                      {withdrawBusy ? 'Taking back…' : 'Take back'}
                    </Button>
                  }
                >
                  You asked to move this lead to <strong>{stageLabel(proposed.status)}</strong>. Waiting for the developer.
                  {proposed.note && <Box sx={{ mt: 1 }}>Your note: {proposed.note}</Box>}
                </Alert>
              ) : (
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="overline" color="text.secondary">Change the stage</Typography>
                    <Typography variant="body2" sx={{ mt: 1, mb: 2 }}>
                      The developer decides the stage. Ask them to change it.
                    </Typography>
                    <Button variant="contained" startIcon={<Edit />} onClick={() => setOpenStatus(true)}>
                      Ask to change stage
                    </Button>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </Box>
      )}

      {/* ── Tab 4: Commission ── */}
      {tab === 3 && (
        <Grid container spacing={2}>
          {/* 2026-05-24 lifecycle-repair (F7): cross-org reconciliation banner.
              Shows the dev-side commission state inline so the CP no longer has
              to navigate away to the Reconciliation Dashboard to find out what
              the developer has recorded. */}
          {reconciliation && (
            <Grid item xs={12}>
              <Card variant="outlined" sx={{ borderColor: (
                reconciliation.status === 'matched' ? 'success.light' :
                reconciliation.status === 'mismatched' ? 'warning.light' :
                reconciliation.status === 'cp_only' ? 'info.light' :
                reconciliation.status === 'dev_only' ? 'info.light' :
                'divider'
              ) }}>
                <CardContent>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                    <Typography variant="overline" color="text.secondary">
                      What the developer has entered
                    </Typography>
                    <Chip
                      size="small"
                      label={
                        reconciliation.status === 'matched' ? 'Matches your numbers' :
                        reconciliation.status === 'mismatched' ? `Differs by ₹${Math.abs(Number(reconciliation.discrepancy || 0)).toLocaleString('en-IN')}` :
                        reconciliation.status === 'cp_only' ? 'Only in your books' :
                        reconciliation.status === 'dev_only' ? 'Only with the developer' :
                        reconciliation.status === 'pending_trigger' ? 'Not booked yet' :
                        'Nothing entered yet'
                      }
                      color={
                        reconciliation.status === 'matched' ? 'success' :
                        reconciliation.status === 'mismatched' ? 'warning' :
                        'info'
                      }
                    />
                  </Stack>
                  {reconciliation.devRecord ? (
                    <Grid container spacing={2} sx={{ mt: 0.5 }}>
                      <Grid item xs={6} sm={3}>
                        <Typography variant="caption" color="text.secondary">Developer expects to pay</Typography>
                        <Typography variant="body1" fontWeight={600}>
                          {fmtMoney(reconciliation.devRecord.expected || reconciliation.devRecord.grossAmount || 0, 'INR')}
                        </Typography>
                      </Grid>
                      <Grid item xs={6} sm={3}>
                        <Typography variant="caption" color="text.secondary">Developer has paid</Typography>
                        <Typography variant="body1" fontWeight={600}>
                          {fmtMoney(reconciliation.devRecord.paid || reconciliation.devRecord.paidAmount || 0, 'INR')}
                        </Typography>
                      </Grid>
                      <Grid item xs={6} sm={3}>
                        <Typography variant="caption" color="text.secondary">You expect</Typography>
                        <Typography variant="body1" fontWeight={600}>
                          {fmtMoney(reconciliation.cpLedger?.expected || expected || 0, commissionCcy)}
                        </Typography>
                      </Grid>
                      <Grid item xs={6} sm={3}>
                        <Typography variant="caption" color="text.secondary">You received</Typography>
                        <Typography variant="body1" fontWeight={600}>
                          {fmtMoney(reconciliation.cpLedger?.received || totalReceived || 0, commissionCcy)}
                        </Typography>
                      </Grid>
                    </Grid>
                  ) : (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                      The developer has not entered any commission for this booking yet.
                      The numbers below are your own.
                    </Typography>
                  )}
                  {reconciliation.explanation && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                      {reconciliation.explanation}
                    </Typography>
                  )}
                  <Button
                    size="small"
                    sx={{ mt: 1 }}
                    onClick={() => navigate(`/partner/commission/reconciliation?prospectId=${id}`)}
                  >
                    Check commission with developers
                  </Button>
                </CardContent>
              </Card>
            </Grid>
          )}

          <Grid item xs={12} md={6}>
            <Card variant="outlined">
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="overline" color="text.secondary">Agreed commission</Typography>
                  <Button size="small" startIcon={<Edit />} onClick={() => setOpenCommission(true)}>
                    {prospect.commissionAgreement ? 'Edit' : 'Set'}
                  </Button>
                </Stack>
                {prospect.commissionAgreement ? (
                  <>
                    <Typography variant="body2">
                      Commission is: <strong>{COMMISSION_TYPE_LABEL[prospect.commissionAgreement.type] || 'Not set'}</strong>
                    </Typography>
                    <Typography variant="body2">
                      How much: <strong>
                        {prospect.commissionAgreement.type === 'percentage'
                          ? `${prospect.commissionAgreement.value}%`
                          : fmtMoney(prospect.commissionAgreement.value, prospect.commissionAgreement.currency || 'INR')}
                      </strong>
                    </Typography>
                    {prospect.commissionAgreement.notes && (
                      <Typography variant="caption" color="text.secondary">
                        {prospect.commissionAgreement.notes}
                      </Typography>
                    )}
                  </>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    No commission agreed yet. Set it here.
                  </Typography>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} md={6}>
            <Card variant="outlined">
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="overline" color="text.secondary">Booking</Typography>
                  <Button size="small" startIcon={<Edit />} onClick={() => {
                    if (prospect.booking) {
                      setBookingForm({
                        bookedAt: prospect.booking.bookedAt ? prospect.booking.bookedAt.split('T')[0] : '',
                        unitInfo: prospect.booking.unitInfo || '',
                        salePrice: prospect.booking.salePrice ?? '',
                        currency: prospect.booking.currency || 'INR',
                        notes: prospect.booking.notes || '',
                      });
                    }
                    setOpenBooking(true);
                  }}>
                    {prospect.booking ? 'Edit' : 'Enter booking'}
                  </Button>
                </Stack>
                {prospect.booking ? (
                  <>
                    <Typography variant="body2">Booked: {fmtDate(prospect.booking.bookedAt)}</Typography>
                    {prospect.booking.unitInfo && (
                      <Typography variant="body2">Flat: {prospect.booking.unitInfo}</Typography>
                    )}
                    <Typography variant="body2">
                      Flat price: <strong>{fmtMoney(prospect.booking.salePrice, prospect.booking.currency || 'INR')}</strong>
                    </Typography>
                    {prospect.booking.notes && (
                      <Typography variant="caption" color="text.secondary">{prospect.booking.notes}</Typography>
                    )}
                  </>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    No booking yet.
                  </Typography>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12}>
            <Card variant="outlined">
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="overline" color="text.secondary">Commission so far</Typography>
                  <Chip size="small" label={COMMISSION_LABEL[commissionStatus] || 'Not set'} color={COMMISSION_COLOR[commissionStatus] || 'default'} />
                </Stack>
                <Grid container spacing={2} sx={{ mt: 0.5 }}>
                  <Grid item xs={12} sm={4}>
                    <Typography variant="caption" color="text.secondary">Expected</Typography>
                    <Typography variant="h6">{fmtMoney(expected, commissionCcy)}</Typography>
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <Typography variant="caption" color="text.secondary">Received</Typography>
                    <Typography variant="h6">{fmtMoney(totalReceived, commissionCcy)}</Typography>
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <Typography variant="caption" color="text.secondary">Still to come</Typography>
                    <Typography variant="h6">{fmtMoney(balance, commissionCcy)}</Typography>
                  </Grid>
                </Grid>
                {prospect.writeOffReason && (
                  <Alert severity="error" sx={{ mt: 2 }}>
                    Written off: {prospect.writeOffReason}
                  </Alert>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12}>
            <Card variant="outlined">
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="overline" color="text.secondary">Commission payments received</Typography>
                  <Stack direction="row" spacing={1}>
                    {canWriteOff && commissionStatus !== 'paid' && commissionStatus !== 'written_off' && (
                      <Button size="small" color="error" startIcon={<MoneyOff />}
                        onClick={() => setOpenWriteOff(true)}>
                        Write off
                      </Button>
                    )}
                    <Button size="small" variant="contained" startIcon={<Add />}
                      onClick={() => setOpenPayment(true)}
                      disabled={commissionStatus === 'written_off'}>
                      Enter payment
                    </Button>
                  </Stack>
                </Stack>
                {payments.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No payments yet.</Typography>
                ) : (
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Amount</TableCell>
                        <TableCell>Received</TableCell>
                        <TableCell>Paid by</TableCell>
                        <TableCell>Reference no.</TableCell>
                        <TableCell>Notes</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {payments.map((p, idx) => (
                        <TableRow key={idx}>
                          <TableCell>{fmtMoney(p.amount, commissionCcy)}</TableCell>
                          <TableCell>{fmtDate(p.receivedAt)}</TableCell>
                          <TableCell>{METHOD_LABEL[p.method] || '—'}</TableCell>
                          <TableCell>{p.referenceNumber || '—'}</TableCell>
                          <TableCell>{p.notes || '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </Grid>

          {/* SP5+ — Commission invoice generation lives in its own card
              below the agreement + payments columns so it spans full width. */}
          <Grid item xs={12}>
            <CommissionInvoicePanel prospect={prospect} onChanged={loadProspect} />
          </Grid>
        </Grid>
      )}

      {/* Log Activity dialog */}
      <Dialog open={openActivity} onClose={() => !activityBusy && setOpenActivity(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add call or note</DialogTitle>
        <DialogContent dividers>
          <TextField select fullWidth size="small" label="What happened" sx={{ mb: 2 }}
            value={activityForm.type} onChange={(e) => setActivityForm((f) => ({ ...f, type: e.target.value }))}>
            {ACTIVITY_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
          </TextField>
          <TextField fullWidth size="small" multiline minRows={3} label="Note" sx={{ mb: 2 }}
            value={activityForm.note} onChange={(e) => setActivityForm((f) => ({ ...f, note: e.target.value }))} />
          {activityForm.type === 'follow_up_scheduled' && (
            <Stack direction="row" spacing={2}>
              <TextField fullWidth size="small" type="datetime-local" label="Follow-up date"
                InputLabelProps={{ shrink: true }}
                value={activityForm.followUpDate}
                onChange={(e) => setActivityForm((f) => ({ ...f, followUpDate: e.target.value }))} />
              <TextField select fullWidth size="small" label="Follow-up by"
                value={activityForm.followUpType}
                onChange={(e) => setActivityForm((f) => ({ ...f, followUpType: e.target.value }))}>
                {FOLLOW_UP_TYPES.map((t) => <MenuItem key={t} value={t}>{FOLLOW_UP_LABEL[t] || t}</MenuItem>)}
              </TextField>
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenActivity(false)} disabled={activityBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitActivity} disabled={activityBusy}>
            {activityBusy ? 'Saving…' : 'Save note'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Propose Status dialog */}
      <Dialog open={openStatus} onClose={() => !statusBusy && setOpenStatus(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Ask to change stage</DialogTitle>
        <DialogContent dividers>
          <TextField select fullWidth size="small" required label="New stage" sx={{ mb: 2 }}
            value={statusForm.status} onChange={(e) => setStatusForm((f) => ({ ...f, status: e.target.value }))}>
            {PROSPECT_STATUSES.map((s) => <MenuItem key={s.value} value={s.value}>{s.label}</MenuItem>)}
          </TextField>
          <TextField fullWidth size="small" multiline minRows={3} label="Note for the developer"
            value={statusForm.note} onChange={(e) => setStatusForm((f) => ({ ...f, note: e.target.value }))} />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenStatus(false)} disabled={statusBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitProposeStatus} disabled={statusBusy}>
            {statusBusy ? 'Sending…' : 'Send request'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* External status update */}
      <Dialog open={openExternalStatus} onClose={() => !externalStatusBusy && setOpenExternalStatus(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Change stage</DialogTitle>
        <DialogContent dividers>
          <TextField select fullWidth size="small" required label="Stage"
            value={externalStatusVal} onChange={(e) => setExternalStatusVal(e.target.value)}>
            {PROSPECT_STATUSES.map((s) => <MenuItem key={s.value} value={s.value}>{s.label}</MenuItem>)}
          </TextField>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenExternalStatus(false)} disabled={externalStatusBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitExternalStatus} disabled={externalStatusBusy}>
            {externalStatusBusy ? 'Saving…' : 'Save stage'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Booking dialog */}
      <Dialog open={openBooking} onClose={() => !bookingBusy && setOpenBooking(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{prospect.booking ? 'Edit booking' : 'Enter booking'}</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" required type="date" label="Booking date"
                InputLabelProps={{ shrink: true }}
                value={bookingForm.bookedAt}
                onChange={(e) => setBookingForm((f) => ({ ...f, bookedAt: e.target.value }))} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" label="Flat (tower, number)"
                value={bookingForm.unitInfo}
                onChange={(e) => setBookingForm((f) => ({ ...f, unitInfo: e.target.value }))} />
            </Grid>
            <Grid item xs={8}>
              <TextField fullWidth size="small" required type="number" label="Flat price"
                value={bookingForm.salePrice}
                onChange={(e) => setBookingForm((f) => ({ ...f, salePrice: e.target.value }))} />
            </Grid>
            <Grid item xs={4}>
              <TextField fullWidth size="small" label="Currency"
                value={bookingForm.currency}
                onChange={(e) => setBookingForm((f) => ({ ...f, currency: e.target.value }))} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth size="small" multiline minRows={2} label="Notes"
                value={bookingForm.notes}
                onChange={(e) => setBookingForm((f) => ({ ...f, notes: e.target.value }))} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenBooking(false)} disabled={bookingBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitBooking} disabled={bookingBusy}>
            {bookingBusy ? 'Saving…' : 'Save booking'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Payment dialog */}
      <Dialog open={openPayment} onClose={() => !paymentBusy && setOpenPayment(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Enter payment</DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2}>
            <Grid item xs={6}>
              <TextField fullWidth size="small" required type="number" label="Amount"
                value={paymentForm.amount}
                onChange={(e) => setPaymentForm((f) => ({ ...f, amount: e.target.value }))} />
            </Grid>
            <Grid item xs={6}>
              <TextField fullWidth size="small" required type="date" label="Date received"
                InputLabelProps={{ shrink: true }}
                value={paymentForm.receivedAt}
                onChange={(e) => setPaymentForm((f) => ({ ...f, receivedAt: e.target.value }))} />
            </Grid>
            <Grid item xs={6}>
              <TextField select fullWidth size="small" label="Paid by"
                value={paymentForm.method}
                onChange={(e) => setPaymentForm((f) => ({ ...f, method: e.target.value }))}>
                {PAYMENT_METHODS.map((m) => <MenuItem key={m} value={m}>{METHOD_LABEL[m] || m}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6}>
              <TextField fullWidth size="small" label="Reference no."
                value={paymentForm.referenceNumber}
                onChange={(e) => setPaymentForm((f) => ({ ...f, referenceNumber: e.target.value }))} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth size="small" multiline minRows={2} label="Notes"
                value={paymentForm.notes}
                onChange={(e) => setPaymentForm((f) => ({ ...f, notes: e.target.value }))} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenPayment(false)} disabled={paymentBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitPayment} disabled={paymentBusy}>
            {paymentBusy ? 'Saving…' : 'Save payment'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Commission agreement dialog */}
      <Dialog open={openCommission} onClose={() => !commissionBusy && setOpenCommission(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Agreed commission</DialogTitle>
        <DialogContent dividers>
          <RadioGroup row value={commissionForm.type}
            onChange={(e) => setCommissionForm((f) => ({ ...f, type: e.target.value }))} sx={{ mb: 1 }}>
            <FormControlLabel value="percentage" control={<Radio />} label="A percent of the flat price" />
            <FormControlLabel value="flat" control={<Radio />} label="A fixed amount" />
          </RadioGroup>
          <Grid container spacing={2}>
            <Grid item xs={8}>
              <TextField fullWidth size="small" required type="number" label={commissionForm.type === 'percentage' ? 'Percent' : 'Amount'}
                value={commissionForm.value}
                onChange={(e) => setCommissionForm((f) => ({ ...f, value: e.target.value }))} />
            </Grid>
            <Grid item xs={4}>
              <TextField fullWidth size="small" label="Currency"
                value={commissionForm.currency}
                onChange={(e) => setCommissionForm((f) => ({ ...f, currency: e.target.value }))}
                disabled={commissionForm.type === 'percentage'} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth size="small" multiline minRows={2} label="Notes"
                value={commissionForm.notes}
                onChange={(e) => setCommissionForm((f) => ({ ...f, notes: e.target.value }))} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenCommission(false)} disabled={commissionBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitCommission} disabled={commissionBusy}>
            {commissionBusy ? 'Saving…' : 'Save commission'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Write-off dialog */}
      <Dialog open={openWriteOff} onClose={() => !writeOffBusy && setOpenWriteOff(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Write off commission</DialogTitle>
        <DialogContent dividers>
          <Alert severity="warning" sx={{ mb: 2 }}>
            Use this when the rest of this commission will not be paid. We keep a note of who did this.
          </Alert>
          <TextField fullWidth multiline minRows={3} required label="Reason"
            value={writeOffReason} onChange={(e) => setWriteOffReason(e.target.value)} />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenWriteOff(false)} disabled={writeOffBusy}>Cancel</Button>
          <Button variant="contained" color="error" onClick={submitWriteOff} disabled={writeOffBusy}>
            {writeOffBusy ? 'Saving…' : 'Write off commission'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ProspectDetailPage;
