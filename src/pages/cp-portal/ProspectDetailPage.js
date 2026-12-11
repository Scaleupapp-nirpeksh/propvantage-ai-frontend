// File: src/pages/cp-portal/ProspectDetailPage.js
// One prospect. Three tabs:
//   Overview    — where the prospect stands with the developer, and the next step
//   Activities  — calls, site visits, notes and follow-ups
//   Commission  — agreed commission, booking, invoice, payments received
//
// Opens on the Commission tab with ?tab=commission.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Box, Typography, Button, Paper, Tabs, Tab, Card, CardContent, Chip, Stack,
  Grid, Divider, CircularProgress, Alert, Dialog, DialogTitle, DialogContent,
  DialogActions, TextField, MenuItem, RadioGroup, FormControlLabel, Radio,
  Table, TableBody, TableCell, TableHead, TableRow, IconButton, Tooltip, Collapse, Link,
} from '@mui/material';
import {
  ArrowBack, Refresh, Add, Send, Edit, ExpandMore, ExpandLess,
} from '@mui/icons-material';
import { cpProspectsAPI, leadAPI, cpAnalyticsAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';
import CommissionInvoicePanel from '../../components/cp-portal/CommissionInvoicePanel';
import {
  PROSPECT_STATUSES, STATUS_COLOR, CONTEXT_LABEL, statusLabel,
  COMMISSION_STATUS_LABEL, COMMISSION_STATUS_COLOR, PAYMENT_METHODS, METHOD_LABEL,
  RECON_LABEL, RECON_COLOR, RECON_EXPLAIN, devTotals,
  fmtMoney, fmtDate, fmtDateTime, fullName, isCpManagerOrOwner, useIsPhone,
} from '../../components/cp-portal/cpFormat';

// Activity types a person can add (services/prospectService.js addActivity).
const ACTIVITY_TYPES = [
  { value: 'call', label: 'Call' },
  { value: 'site_visit', label: 'Site visit' },
  { value: 'note', label: 'Note' },
  { value: 'follow_up_scheduled', label: 'Follow-up' },
];
const ACTIVITY_LABEL = {
  ...Object.fromEntries(ACTIVITY_TYPES.map((t) => [t.value, t.label])),
  status_change: 'Status change', system: 'Update',
};
const FOLLOW_UP_TYPES = ['call', 'site_visit', 'meeting', 'other'];
const FOLLOW_UP_LABEL = { call: 'Call', site_visit: 'Site visit', meeting: 'Meeting', other: 'Other' };
const TIMELINE_LABEL = {
  immediate: 'Immediate', '1-3_months': '1–3 months', '3-6_months': '3–6 months',
  '6-12_months': '6–12 months', '12+_months': '12+ months',
};
const FLOOR_LABEL = { low: 'Lower floors', medium: 'Middle floors', high: 'Higher floors' };

const today = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// A "More details" switch used inside the forms, so each form opens with only
// what the server needs.
const MoreDetails = ({ open, onToggle, children }) => (
  <Box sx={{ mt: 1 }}>
    <Button size="small" onClick={onToggle} endIcon={open ? <ExpandLess /> : <ExpandMore />}>
      More details
    </Button>
    <Collapse in={open} unmountOnExit>
      <Box sx={{ mt: 1.5 }}>{children}</Box>
    </Collapse>
  </Box>
);

const Figure = ({ label, value, color }) => (
  <Box>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Typography variant="h6" sx={{ fontWeight: 700, color: color || 'text.primary' }}>{value}</Typography>
  </Box>
);

const ProspectDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isOwner, roleRef } = useAuth();
  const canWriteOff = isCpManagerOrOwner(user, roleRef, isOwner);
  const isPhone = useIsPhone();

  const [prospect, setProspect] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(searchParams.get('tab') === 'commission' ? 2 : 0);
  const [snack, setSnack] = useState({ ok: '', err: '' });

  // The developer's copy of this prospect (their lead), once it is registered.
  const [pushedLead, setPushedLead] = useState(null);
  // The developer's commission records next to yours.
  const [reconciliation, setReconciliation] = useState(null);
  const [showScore, setShowScore] = useState(false);

  // Forms
  const [openActivity, setOpenActivity] = useState(false);
  const [activityForm, setActivityForm] = useState({ type: 'call', note: '', followUpDate: '', followUpType: 'call' });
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
  const [bookingForm, setBookingForm] = useState({ bookedAt: '', unitInfo: '', salePrice: '', currency: 'INR', notes: '' });
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingMore, setBookingMore] = useState(false);

  const [openPayment, setOpenPayment] = useState(false);
  const [paymentForm, setPaymentForm] = useState({ amount: '', receivedAt: '', method: 'bank_transfer', referenceNumber: '', notes: '' });
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentMore, setPaymentMore] = useState(false);

  const [openCommission, setOpenCommission] = useState(false);
  const [commissionForm, setCommissionForm] = useState({ type: 'percentage', value: '', currency: 'INR', notes: '' });
  const [commissionBusy, setCommissionBusy] = useState(false);
  const [commissionMore, setCommissionMore] = useState(false);

  const [openWriteOff, setOpenWriteOff] = useState(false);
  const [writeOffReason, setWriteOffReason] = useState('');
  const [writeOffBusy, setWriteOffBusy] = useState(false);

  // An error raised inside an open form is shown inside that form.
  const [formError, setFormError] = useState('');

  const loadProspect = useCallback(() => {
    setLoading(true);
    setError('');
    cpProspectsAPI.get(id)
      .then((res) => setProspect(res.data?.data || res.data))
      .catch((err) => setError(serverReason(err, 'We could not open this prospect. Check your internet and try again.')))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => { loadProspect(); }, [loadProspect]);

  const leadId = prospect?.pushedToLead?._id || (typeof prospect?.pushedToLead === 'string' ? prospect.pushedToLead : null);

  // The developer's lead carries any status change you have proposed.
  const loadLead = useCallback(() => {
    if (!leadId) { setPushedLead(null); return; }
    leadAPI.getLead(leadId)
      .then((res) => setPushedLead(res.data?.data || res.data))
      .catch(() => setPushedLead(null));
  }, [leadId]);
  useEffect(() => { loadLead(); }, [loadLead]);

  // The developer's commission records exist only for a registered prospect.
  const paymentCount = prospect?.commission?.payments?.length || 0;
  useEffect(() => {
    if (!id || !leadId) { setReconciliation(null); return undefined; }
    let cancelled = false;
    cpAnalyticsAPI.getReconciliationDetail(id)
      .then((res) => { if (!cancelled) setReconciliation(res.data?.data || res.data); })
      .catch(() => { if (!cancelled) setReconciliation(null); });
    return () => { cancelled = true; };
  }, [id, leadId, paymentCount]);

  const showOk = (msg) => setSnack({ ok: msg, err: '' });
  const showErr = (msg) => setSnack({ ok: '', err: msg });

  // ─── Activity
  const openActivityForm = (type = 'call') => {
    setActivityForm({ type, note: '', followUpDate: '', followUpType: 'call' });
    setFormError('');
    setOpenActivity(true);
  };
  const submitActivity = async () => {
    const isFollowUp = activityForm.type === 'follow_up_scheduled';
    if (isFollowUp && !activityForm.followUpDate) { setFormError('Pick the follow-up date and time.'); return; }
    if (!isFollowUp && !activityForm.note.trim()) { setFormError('Write what happened.'); return; }
    setActivityBusy(true);
    setFormError('');
    try {
      const payload = { type: activityForm.type, note: activityForm.note.trim() };
      if (isFollowUp) {
        payload.followUpDate = new Date(activityForm.followUpDate).toISOString();
        payload.followUpType = activityForm.followUpType;
      }
      await cpProspectsAPI.addActivity(id, payload);
      setOpenActivity(false);
      showOk(isFollowUp ? 'Follow-up saved.' : 'Activity saved.');
      loadProspect();
    } catch (err) {
      setFormError(serverReason(err, 'We could not save this. Check your internet and try again.'));
    } finally {
      setActivityBusy(false);
    }
  };

  // ─── Status, for an off-platform developer
  const submitExternalStatus = async () => {
    if (!externalStatusVal) { setFormError('Pick a status.'); return; }
    setExternalStatusBusy(true);
    setFormError('');
    try {
      await cpProspectsAPI.update(id, { status: externalStatusVal });
      setOpenExternalStatus(false);
      setExternalStatusVal('');
      showOk('Status updated.');
      loadProspect();
    } catch (err) {
      setFormError(serverReason(err, 'We could not update the status. Try again.'));
    } finally {
      setExternalStatusBusy(false);
    }
  };

  // ─── Register with the developer
  const handlePush = async () => {
    if (!window.confirm('Register this prospect with the developer? They will see the customer’s name and phone, and can accept the lead.')) return;
    setPushBusy(true);
    try {
      await cpProspectsAPI.push(id);
      showOk('Registered with the developer. They will review it.');
      loadProspect();
    } catch (err) {
      showErr(serverReason(err, 'We could not register this prospect with the developer. Try again.'));
    } finally {
      setPushBusy(false);
    }
  };

  // ─── Propose a status change to the developer
  const submitProposeStatus = async () => {
    if (!statusForm.status) { setFormError('Pick a status.'); return; }
    setStatusBusy(true);
    setFormError('');
    try {
      await cpProspectsAPI.proposeStatus(id, {
        status: statusForm.status,
        note: statusForm.note.trim() || undefined,
      });
      setOpenStatus(false);
      setStatusForm({ status: '', note: '' });
      showOk('Sent to the developer for approval.');
      loadProspect();
      loadLead();
    } catch (err) {
      setFormError(serverReason(err, 'We could not send this to the developer. Try again.'));
    } finally {
      setStatusBusy(false);
    }
  };

  const handleWithdraw = async () => {
    if (!window.confirm('Withdraw the status change you proposed?')) return;
    setWithdrawBusy(true);
    try {
      await cpProspectsAPI.withdrawProposedStatus(id);
      showOk('Proposal withdrawn.');
      loadProspect();
      loadLead();
    } catch (err) {
      showErr(serverReason(err, 'We could not withdraw the proposal. Try again.'));
    } finally {
      setWithdrawBusy(false);
    }
  };

  // ─── Booking
  const openBookingForm = () => {
    const b = prospect?.booking;
    setBookingForm(b?.bookedAt ? {
      bookedAt: String(b.bookedAt).split('T')[0],
      unitInfo: b.unitInfo || '',
      salePrice: b.salePrice ?? '',
      currency: b.currency || 'INR',
      notes: b.notes || '',
    } : { bookedAt: today(), unitInfo: '', salePrice: '', currency: 'INR', notes: '' });
    setBookingMore(Boolean(b?.notes || (b?.currency && b.currency !== 'INR')));
    setFormError('');
    setOpenBooking(true);
  };
  const submitBooking = async () => {
    if (!bookingForm.bookedAt || bookingForm.salePrice === '' || Number(bookingForm.salePrice) < 0) {
      setFormError('Enter the booking date and the agreement value.');
      return;
    }
    setBookingBusy(true);
    setFormError('');
    try {
      await cpProspectsAPI.recordBooking(id, {
        bookedAt: bookingForm.bookedAt,
        unitInfo: bookingForm.unitInfo,
        salePrice: Number(bookingForm.salePrice),
        currency: bookingForm.currency || 'INR',
        notes: bookingForm.notes,
      });
      setOpenBooking(false);
      showOk('Booking saved. Status is now Booked.');
      loadProspect();
    } catch (err) {
      setFormError(serverReason(err, 'We could not save this booking. Check your internet and try again.'));
    } finally {
      setBookingBusy(false);
    }
  };

  // ─── Payment received
  const openPaymentForm = () => {
    setPaymentForm({ amount: '', receivedAt: today(), method: 'bank_transfer', referenceNumber: '', notes: '' });
    setPaymentMore(false);
    setFormError('');
    setOpenPayment(true);
  };
  const submitPayment = async () => {
    if (!(Number(paymentForm.amount) > 0) || !paymentForm.receivedAt) {
      setFormError('Enter the amount received and the date.');
      return;
    }
    setPaymentBusy(true);
    setFormError('');
    try {
      await cpProspectsAPI.addPayment(id, {
        amount: Number(paymentForm.amount),
        receivedAt: paymentForm.receivedAt,
        method: paymentForm.method,
        referenceNumber: paymentForm.referenceNumber || undefined,
        notes: paymentForm.notes || undefined,
      });
      setOpenPayment(false);
      showOk('Payment recorded.');
      loadProspect();
    } catch (err) {
      setFormError(serverReason(err, 'We could not record this payment. Check your internet and try again.'));
    } finally {
      setPaymentBusy(false);
    }
  };

  // ─── Commission agreement
  const openCommissionForm = () => {
    const a = prospect?.commissionAgreement;
    setCommissionForm({
      type: a?.type || 'percentage',
      value: a?.value ?? '',
      currency: a?.currency || 'INR',
      notes: a?.notes || '',
    });
    setCommissionMore(Boolean(a?.notes));
    setFormError('');
    setOpenCommission(true);
  };
  const submitCommission = async () => {
    const value = Number(commissionForm.value);
    if (!(value > 0)) { setFormError('Enter the commission.'); return; }
    if (commissionForm.type === 'percentage' && value > 100) { setFormError('The percentage cannot be more than 100.'); return; }
    setCommissionBusy(true);
    setFormError('');
    try {
      await cpProspectsAPI.updateCommission(id, {
        commissionAgreement: {
          type: commissionForm.type,
          value,
          currency: commissionForm.currency || 'INR',
          notes: commissionForm.notes || undefined,
        },
      });
      setOpenCommission(false);
      showOk('Commission agreement saved.');
      loadProspect();
    } catch (err) {
      setFormError(serverReason(err, 'We could not save the commission agreement. Try again.'));
    } finally {
      setCommissionBusy(false);
    }
  };

  // ─── Write off
  const submitWriteOff = async () => {
    if (!writeOffReason.trim()) { setFormError('Write the reason.'); return; }
    setWriteOffBusy(true);
    setFormError('');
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
      setFormError(serverReason(err, 'We could not write off this commission. Try again.'));
    } finally {
      setWriteOffBusy(false);
    }
  };

  // ─── Derived
  const activities = useMemo(() => prospect?.activities || [], [prospect?.activities]);
  const sortedActivities = useMemo(
    () => [...activities].sort((a, b) => new Date(b.at) - new Date(a.at)),
    [activities],
  );
  const statusChanges = useMemo(
    () => sortedActivities.filter((a) => a.type === 'status_change'),
    [sortedActivities],
  );

  if (loading && !prospect) {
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
          Back to prospects
        </Button>
        <Alert severity="error">{error || 'We could not find this prospect.'}</Alert>
      </Box>
    );
  }

  // Commission figures are kept under prospect.commission on the server.
  const commission = prospect.commission || {};
  const payments = commission.payments || [];
  const totalReceived = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const expected = Number(commission.expectedAmount || 0);
  const balance = Math.max(0, expected - totalReceived);
  const agreement = prospect.commissionAgreement?.type ? prospect.commissionAgreement : null;
  const booking = prospect.booking?.bookedAt ? prospect.booking : null;
  const commissionCcy = agreement?.currency || booking?.currency || 'INR';
  const commissionStatus = commission.status || 'pending';

  const contextType = prospect.developerContext?.type;
  const registered = Boolean(prospect.pushedToLead);
  const devStatus = pushedLead?.status
    || (typeof prospect.pushedToLead === 'object' ? prospect.pushedToLead?.status : undefined);
  const proposed = pushedLead?.proposedStatusChange?.status ? pushedLead.proposedStatusChange : null;

  const developerName = contextType === 'platform'
    ? (prospect.developerContext?.partnership?.developerOrg?.name || 'the developer')
    : (prospect.developerContext?.externalDeveloper?.name || 'the developer');
  const plat = prospect.project?.platform;
  const projectName = plat
    ? ((typeof plat === 'object' ? plat.name : null) || '—')
    : (prospect.project?.external?.name || '—');
  const agent = prospect.assignedAgent;
  const agentName = agent && typeof agent === 'object' ? (fullName(agent) || agent.email || '—') : '—';
  const name = fullName(prospect) || 'Prospect';

  const req = prospect.requirements || {};
  const reqRows = [];
  if (prospect.budget && (prospect.budget.min != null || prospect.budget.max != null)) {
    const ccy = prospect.budget.currency || 'INR';
    reqRows.push(['Budget', `${fmtMoney(prospect.budget.min, ccy)} – ${fmtMoney(prospect.budget.max, ccy)}`]);
  }
  if (req.timeline) reqRows.push(['Timeline', TIMELINE_LABEL[req.timeline] || 'Not set']);
  if (req.unitType) reqRows.push(['Unit type', req.unitType]);
  if (req.floor?.preference && req.floor.preference !== 'any') reqRows.push(['Floor preference', FLOOR_LABEL[req.floor.preference] || 'Not set']);
  if (req.facing && req.facing !== 'Any') reqRows.push(['Facing', req.facing]);
  if (Array.isArray(req.amenities) && req.amenities.length) reqRows.push(['Preferred amenities', req.amenities.join(', ')]);
  if (req.specialRequirements) reqRows.push(['Special requirements', req.specialRequirements]);

  const scoreRows = prospect.scoreBreakdown ? [
    ['Budget', prospect.scoreBreakdown.budgetAlignment],
    ['Engagement', prospect.scoreBreakdown.engagementLevel],
    ['Timeline', prospect.scoreBreakdown.timelineUrgency],
    ['Last contact', prospect.scoreBreakdown.recencyFactor],
  ].filter(([, v]) => v && v.rawScore != null) : [];

  const dev = devTotals(reconciliation?.devRecords);
  const proposeOptions = PROSPECT_STATUSES.filter((s) => s !== devStatus);

  // ─── Where this prospect stands with the developer ──────────────────────
  const renderStanding = () => {
    if (contextType === 'external') {
      return (
        <Alert severity="info" icon={false}>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            <strong>{developerName}</strong> is an off-platform developer, so you keep the status up to date yourself.
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <Button variant="contained" size="small" startIcon={<Edit />}
              onClick={() => { setExternalStatusVal(prospect.status || ''); setFormError(''); setOpenExternalStatus(true); }}>
              Update status
            </Button>
            <Button size="small" onClick={() => navigate('/partner/external-developers')}>
              Invite this developer to PropVantage
            </Button>
          </Stack>
        </Alert>
      );
    }
    if (contextType !== 'platform') return null;

    if (!registered) {
      return (
        <Alert severity="warning" icon={false}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Not registered with {developerName} yet
          </Typography>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            Register this prospect so the developer records the lead under your firm.
          </Typography>
          <Button variant="contained" startIcon={<Send />} onClick={handlePush} disabled={pushBusy}>
            {pushBusy ? 'Registering…' : 'Register with developer'}
          </Button>
        </Alert>
      );
    }

    const since = prospect.pushedAt ? ` on ${fmtDate(prospect.pushedAt)}` : '';
    if (devStatus === 'pending') {
      return (
        <Alert severity="info">
          <Typography variant="body2" sx={{ fontWeight: 600 }}>Waiting for {developerName} to accept</Typography>
          <Typography variant="body2">
            Registered{since}. The developer has to accept the lead before it counts as yours.
          </Typography>
        </Alert>
      );
    }
    if (devStatus === 'Lost') {
      return (
        <Alert severity="warning" icon={false}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{developerName} has marked this lead as Lost</Typography>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            A lead the developer does not accept also shows as Lost. If the customer is still interested, you can register it again.
          </Typography>
          <Button variant="contained" size="small" startIcon={<Send />} onClick={handlePush} disabled={pushBusy}>
            {pushBusy ? 'Registering…' : 'Register again'}
          </Button>
        </Alert>
      );
    }
    return (
      <Alert severity={devStatus === 'Booked' ? 'success' : 'info'} icon={false}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          Registered with {developerName}{since}
        </Typography>
        <Typography variant="body2">
          Developer’s status: <strong>{statusLabel(devStatus)}</strong>
        </Typography>
        {devStatus === 'Booked' && (
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            The unit is booked. Once the customer has paid the share the developer has set (usually
            20% of the agreement value), a draft commission invoice is prepared for you. Check it and
            send it from the Commission tab.
          </Typography>
        )}
        {proposed ? (
          <Box sx={{ mt: 1.5 }}>
            <Typography variant="body2">
              You proposed changing the status to <strong>{statusLabel(proposed.status)}</strong>. Waiting for the developer to approve.
            </Typography>
            {proposed.note && <Typography variant="body2" color="text.secondary">Your note: {proposed.note}</Typography>}
            <Button size="small" sx={{ mt: 1 }} onClick={handleWithdraw} disabled={withdrawBusy}>
              {withdrawBusy ? 'Withdrawing…' : 'Withdraw proposal'}
            </Button>
          </Box>
        ) : devStatus !== 'Booked' && (
          <Box sx={{ mt: 1.5 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              The developer sets the status of a registered lead. You can propose a change.
            </Typography>
            <Button variant="outlined" size="small" startIcon={<Edit />}
              onClick={() => { setStatusForm({ status: '', note: '' }); setFormError(''); setOpenStatus(true); }}>
              Propose status change
            </Button>
          </Box>
        )}
      </Alert>
    );
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <IconButton aria-label="Back to prospects" onClick={() => navigate('/partner/prospects')}><ArrowBack /></IconButton>
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography variant="h5" sx={{ fontWeight: 700 }} noWrap>{name}</Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {developerName === 'the developer' ? 'Developer' : developerName} · {projectName}
          </Typography>
        </Box>
        <Tooltip title="Show latest"><IconButton aria-label="Show latest" onClick={() => { loadProspect(); loadLead(); }}><Refresh /></IconButton></Tooltip>
      </Box>

      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 2, ml: { sm: 6 } }}>
        <Chip size="small" label={statusLabel(prospect.status || 'New')} color={STATUS_COLOR[prospect.status] || 'default'} />
        {prospect.phone && <Link href={`tel:${prospect.phone}`} underline="hover" variant="body2">{prospect.phone}</Link>}
        {prospect.email && <Link href={`mailto:${prospect.email}`} underline="hover" variant="body2">{prospect.email}</Link>}
      </Stack>

      {snack.ok && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSnack({ ok: '', err: '' })}>{snack.ok}</Alert>}
      {snack.err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setSnack({ ok: '', err: '' })}>{snack.err}</Alert>}

      <Paper variant="outlined" sx={{ mb: 2 }}>
        <Tabs value={tab} onChange={(e, v) => setTab(v)} variant="fullWidth">
          <Tab label="Overview" sx={{ textTransform: 'none' }} />
          <Tab label={`Activities (${activities.length})`} sx={{ textTransform: 'none' }} />
          <Tab label="Commission" sx={{ textTransform: 'none' }} />
        </Tabs>
      </Paper>

      {/* ── Overview ── */}
      {tab === 0 && (
        <Grid container spacing={2}>
          <Grid item xs={12}>{renderStanding()}</Grid>

          <Grid item xs={12} md={6}>
            <Card variant="outlined" sx={{ height: '100%' }}>
              <CardContent>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Details</Typography>
                <Stack spacing={0.75}>
                  <Typography variant="body2"><strong>Developer:</strong> {developerName === 'the developer' ? '—' : developerName} ({CONTEXT_LABEL[contextType] || '—'})</Typography>
                  <Typography variant="body2"><strong>Project:</strong> {projectName}</Typography>
                  <Typography variant="body2"><strong>Handled by:</strong> {agentName}</Typography>
                  <Typography variant="body2"><strong>Priority:</strong> {prospect.priority || 'Medium'}</Typography>
                  <Typography variant="body2">
                    <strong>Next follow-up:</strong>{' '}
                    {prospect.followUp?.nextDate
                      ? `${fmtDateTime(prospect.followUp.nextDate)} (${FOLLOW_UP_LABEL[prospect.followUp.type] || 'Call'})`
                      : 'Not planned'}
                  </Typography>
                  <Typography variant="body2">
                    <strong>Score:</strong> {Math.round(prospect.score || 0)} · {prospect.scoreGrade || 'Cold'}
                    {prospect.devScore != null && ` · Developer’s score: ${Math.round(prospect.devScore)}${prospect.devScoreGrade ? ` (${prospect.devScoreGrade})` : ''}`}
                  </Typography>
                </Stack>
                <Stack direction="row" spacing={1} sx={{ mt: 1.5 }} flexWrap="wrap" useFlexGap>
                  <Button size="small" variant="outlined" onClick={() => openActivityForm('follow_up_scheduled')}>
                    Plan follow-up
                  </Button>
                  {scoreRows.length > 0 && (
                    <Button size="small" onClick={() => setShowScore((v) => !v)}
                      endIcon={showScore ? <ExpandLess /> : <ExpandMore />}>
                      How the score is worked out
                    </Button>
                  )}
                </Stack>
                <Collapse in={showScore} unmountOnExit>
                  <Box sx={{ mt: 1 }}>
                    {scoreRows.map(([label, v]) => (
                      <Typography key={label} variant="caption" sx={{ display: 'block' }}>
                        <strong>{label}:</strong> {v.rawScore} out of 100{v.reasoning ? ` — ${v.reasoning}` : ''}
                      </Typography>
                    ))}
                  </Box>
                </Collapse>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} md={6}>
            <Card variant="outlined" sx={{ height: '100%' }}>
              <CardContent>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Requirements</Typography>
                {reqRows.length === 0 && !prospect.notes ? (
                  <Typography variant="body2" color="text.secondary">No requirements noted.</Typography>
                ) : (
                  <Stack spacing={0.75}>
                    {reqRows.map(([k, v]) => (
                      <Typography key={k} variant="body2" sx={{ whiteSpace: 'pre-wrap' }}><strong>{k}:</strong> {v}</Typography>
                    ))}
                  </Stack>
                )}
                {prospect.notes && (
                  <>
                    <Divider sx={{ my: 1.5 }} />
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
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Status history</Typography>
                {statusChanges.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">The status has not changed yet.</Typography>
                ) : (
                  <Stack spacing={1}>
                    {statusChanges.map((s, idx) => (
                      <Box key={idx}>
                        <Typography variant="body2">{s.note || 'Status changed'}</Typography>
                        <Typography variant="caption" color="text.secondary">{fmtDateTime(s.at)}</Typography>
                      </Box>
                    ))}
                  </Stack>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* ── Activities ── */}
      {tab === 1 && (
        <Box>
          <Stack direction="row" spacing={1} sx={{ mb: 2 }} flexWrap="wrap" useFlexGap>
            <Button variant="contained" startIcon={<Add />} onClick={() => openActivityForm('call')}>
              Add activity
            </Button>
            <Button variant="outlined" onClick={() => openActivityForm('follow_up_scheduled')}>
              Plan follow-up
            </Button>
          </Stack>
          {prospect.followUp?.nextDate && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Next follow-up: {fmtDateTime(prospect.followUp.nextDate)} ({FOLLOW_UP_LABEL[prospect.followUp.type] || 'Call'})
              {prospect.followUp.note ? ` — ${prospect.followUp.note}` : ''}
            </Alert>
          )}
          {sortedActivities.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No activities yet. Add a call, site visit or note after you speak to the customer.
            </Typography>
          ) : (
            <Stack spacing={1}>
              {sortedActivities.map((a, idx) => (
                <Card key={idx} variant="outlined">
                  <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Chip size="small" label={ACTIVITY_LABEL[a.type] || 'Note'} />
                      <Typography variant="caption" color="text.secondary">{fmtDateTime(a.at)}</Typography>
                    </Stack>
                    {a.note && (
                      <Typography variant="body2" sx={{ mt: 1, whiteSpace: 'pre-wrap' }}>{a.note}</Typography>
                    )}
                  </CardContent>
                </Card>
              ))}
            </Stack>
          )}
        </Box>
      )}

      {/* ── Commission ── */}
      {tab === 2 && (
        <Grid container spacing={2}>
          <Grid item xs={12}>
            <Card variant="outlined">
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Commission on this prospect</Typography>
                  <Chip size="small" label={COMMISSION_STATUS_LABEL[commissionStatus] || 'Not set'}
                    color={COMMISSION_STATUS_COLOR[commissionStatus] || 'default'} />
                </Stack>
                <Grid container spacing={2}>
                  <Grid item xs={4}><Figure label="Earned" value={fmtMoney(expected, commissionCcy)} /></Grid>
                  <Grid item xs={4}><Figure label="Paid" value={fmtMoney(totalReceived, commissionCcy)} color="success.main" /></Grid>
                  <Grid item xs={4}><Figure label="Pending" value={fmtMoney(balance, commissionCcy)} color={balance > 0 ? 'warning.main' : undefined} /></Grid>
                </Grid>
                {!agreement && (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Set the agreed commission below to see what you earn on this booking.
                  </Typography>
                )}
                {agreement?.type === 'percentage' && !booking && (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    Record the booking below. The commission is worked out from the agreement value.
                  </Typography>
                )}
                {commission.writeOffReason && commissionStatus === 'written_off' && (
                  <Alert severity="error" sx={{ mt: 2 }}>Written off: {commission.writeOffReason}</Alert>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} md={6}>
            <Card variant="outlined" sx={{ height: '100%' }}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Commission agreement</Typography>
                  <Button size="small" variant={agreement ? 'text' : 'contained'} onClick={openCommissionForm}>
                    {agreement ? 'Edit' : 'Set commission'}
                  </Button>
                </Stack>
                {agreement ? (
                  <>
                    <Typography variant="body2">
                      {agreement.type === 'percentage'
                        ? <><strong>{agreement.value}%</strong> of the agreement value</>
                        : <><strong>{fmtMoney(agreement.value, agreement.currency || 'INR')}</strong> fixed amount</>}
                    </Typography>
                    {agreement.notes && (
                      <Typography variant="caption" color="text.secondary">{agreement.notes}</Typography>
                    )}
                  </>
                ) : (
                  <Typography variant="body2" color="text.secondary">Not set yet.</Typography>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} md={6}>
            <Card variant="outlined" sx={{ height: '100%' }}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Booking</Typography>
                  <Button size="small" variant={booking ? 'text' : 'contained'} onClick={openBookingForm}>
                    {booking ? 'Edit' : 'Record booking'}
                  </Button>
                </Stack>
                {booking ? (
                  <>
                    <Typography variant="body2">Booked on {fmtDate(booking.bookedAt)}</Typography>
                    {booking.unitInfo && <Typography variant="body2">Unit: {booking.unitInfo}</Typography>}
                    <Typography variant="body2">
                      Agreement value: <strong>{fmtMoney(booking.salePrice, booking.currency || 'INR')}</strong>
                    </Typography>
                    {booking.notes && (
                      <Typography variant="caption" color="text.secondary">{booking.notes}</Typography>
                    )}
                  </>
                ) : (
                  <Typography variant="body2" color="text.secondary">No booking recorded yet.</Typography>
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12}>
            <CommissionInvoicePanel prospect={prospect} onChanged={loadProspect} />
          </Grid>

          <Grid item xs={12}>
            <Card variant="outlined">
              <CardContent>
                <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between"
                  alignItems={{ sm: 'center' }} spacing={1} sx={{ mb: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Payments received</Typography>
                  <Stack direction="row" spacing={1}>
                    <Button size="small" variant="outlined" startIcon={<Add />}
                      onClick={openPaymentForm} disabled={commissionStatus === 'written_off'}>
                      Record payment
                    </Button>
                    {canWriteOff && commissionStatus !== 'paid' && commissionStatus !== 'written_off' && expected > 0 && (
                      <Button size="small" color="error"
                        onClick={() => { setWriteOffReason(''); setFormError(''); setOpenWriteOff(true); }}>
                        Write off
                      </Button>
                    )}
                  </Stack>
                </Stack>
                {payments.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No payments received yet.</Typography>
                ) : isPhone ? (
                  <Stack spacing={1} divider={<Divider flexItem />}>
                    {payments.map((p, idx) => (
                      <Box key={idx}>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{fmtMoney(p.amount, commissionCcy)}</Typography>
                          <Typography variant="body2">{fmtDate(p.receivedAt)}</Typography>
                        </Stack>
                        <Typography variant="caption" color="text.secondary">
                          {[METHOD_LABEL[p.method], p.referenceNumber, p.notes].filter(Boolean).join(' · ')}
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                ) : (
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Amount</TableCell>
                        <TableCell>Received on</TableCell>
                        <TableCell>Method</TableCell>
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

          {/* The developer's commission records next to yours. */}
          {reconciliation && (
            <Grid item xs={12}>
              <Card variant="outlined">
                <CardContent>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }} spacing={1}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Developer’s records</Typography>
                    <Chip size="small" label={RECON_LABEL[reconciliation.status] || 'Not set'}
                      color={RECON_COLOR[reconciliation.status] || 'default'} />
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    {RECON_EXPLAIN[reconciliation.status] || ''}
                  </Typography>
                  {dev.count > 0 && (
                    <Grid container spacing={2} sx={{ mt: 0.5 }}>
                      <Grid item xs={6} sm={3}>
                        <Typography variant="caption" color="text.secondary">Developer’s commission</Typography>
                        <Typography variant="body1" fontWeight={600}>{fmtMoney(dev.expected, 'INR')}</Typography>
                      </Grid>
                      <Grid item xs={6} sm={3}>
                        <Typography variant="caption" color="text.secondary">Developer has paid</Typography>
                        <Typography variant="body1" fontWeight={600}>{fmtMoney(dev.paid, 'INR')}</Typography>
                      </Grid>
                      <Grid item xs={6} sm={3}>
                        <Typography variant="caption" color="text.secondary">Your commission</Typography>
                        <Typography variant="body1" fontWeight={600}>{fmtMoney(reconciliation.cpLedger?.expectedAmount ?? expected, commissionCcy)}</Typography>
                      </Grid>
                      <Grid item xs={6} sm={3}>
                        <Typography variant="caption" color="text.secondary">You received</Typography>
                        <Typography variant="body1" fontWeight={600}>{fmtMoney(reconciliation.cpLedger?.receivedAmount ?? totalReceived, commissionCcy)}</Typography>
                      </Grid>
                    </Grid>
                  )}
                  <Button size="small" sx={{ mt: 1 }} onClick={() => navigate('/partner/commission/reconciliation')}>
                    Open reconciliation
                  </Button>
                </CardContent>
              </Card>
            </Grid>
          )}
        </Grid>
      )}

      {/* Add activity / plan follow-up */}
      <Dialog open={openActivity} onClose={() => !activityBusy && setOpenActivity(false)} maxWidth="sm" fullWidth fullScreen={isPhone}>
        <DialogTitle>{activityForm.type === 'follow_up_scheduled' ? 'Plan follow-up' : 'Add activity'}</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <TextField select fullWidth size="small" label="Type" sx={{ mb: 2 }}
            value={activityForm.type} onChange={(e) => setActivityForm((f) => ({ ...f, type: e.target.value }))}>
            {ACTIVITY_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
          </TextField>
          {activityForm.type === 'follow_up_scheduled' && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
              <TextField fullWidth size="small" required type="datetime-local" label="Follow-up date and time"
                InputLabelProps={{ shrink: true }}
                value={activityForm.followUpDate}
                onChange={(e) => setActivityForm((f) => ({ ...f, followUpDate: e.target.value }))} />
              <TextField select fullWidth size="small" label="Follow-up type"
                value={activityForm.followUpType}
                onChange={(e) => setActivityForm((f) => ({ ...f, followUpType: e.target.value }))}>
                {FOLLOW_UP_TYPES.map((t) => <MenuItem key={t} value={t}>{FOLLOW_UP_LABEL[t]}</MenuItem>)}
              </TextField>
            </Stack>
          )}
          <TextField fullWidth size="small" multiline minRows={3}
            required={activityForm.type !== 'follow_up_scheduled'}
            label={activityForm.type === 'follow_up_scheduled' ? 'Note (optional)' : 'What happened'}
            value={activityForm.note} onChange={(e) => setActivityForm((f) => ({ ...f, note: e.target.value }))} />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenActivity(false)} disabled={activityBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitActivity} disabled={activityBusy}>
            {activityBusy ? 'Saving…' : activityForm.type === 'follow_up_scheduled' ? 'Save follow-up' : 'Save activity'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Propose status change */}
      <Dialog open={openStatus} onClose={() => !statusBusy && setOpenStatus(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Propose status change</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            The developer’s status is {statusLabel(devStatus)}. The developer has to approve the change.
          </Typography>
          <TextField select fullWidth size="small" required label="New status" sx={{ mb: 2 }}
            value={statusForm.status} onChange={(e) => setStatusForm((f) => ({ ...f, status: e.target.value }))}>
            {proposeOptions.map((s) => <MenuItem key={s} value={s}>{statusLabel(s)}</MenuItem>)}
          </TextField>
          <TextField fullWidth size="small" multiline minRows={2} label="Note for the developer (optional)"
            value={statusForm.note} onChange={(e) => setStatusForm((f) => ({ ...f, note: e.target.value }))} />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenStatus(false)} disabled={statusBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitProposeStatus} disabled={statusBusy}>
            {statusBusy ? 'Sending…' : 'Send to developer'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Update status (off-platform developer) */}
      <Dialog open={openExternalStatus} onClose={() => !externalStatusBusy && setOpenExternalStatus(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Update status</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <TextField select fullWidth size="small" required label="Status"
            value={externalStatusVal} onChange={(e) => setExternalStatusVal(e.target.value)}>
            {PROSPECT_STATUSES.map((s) => <MenuItem key={s} value={s}>{statusLabel(s)}</MenuItem>)}
          </TextField>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenExternalStatus(false)} disabled={externalStatusBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitExternalStatus} disabled={externalStatusBusy}>
            {externalStatusBusy ? 'Saving…' : 'Save status'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Booking */}
      <Dialog open={openBooking} onClose={() => !bookingBusy && setOpenBooking(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{booking ? 'Edit booking' : 'Record booking'}</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" required type="date" label="Booking date"
                InputLabelProps={{ shrink: true }}
                value={bookingForm.bookedAt}
                onChange={(e) => setBookingForm((f) => ({ ...f, bookedAt: e.target.value }))} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" required type="number" label="Agreement value"
                value={bookingForm.salePrice}
                onChange={(e) => setBookingForm((f) => ({ ...f, salePrice: e.target.value }))} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth size="small" label="Unit" placeholder="e.g. 3BHK, Tower A, 1204"
                value={bookingForm.unitInfo}
                onChange={(e) => setBookingForm((f) => ({ ...f, unitInfo: e.target.value }))} />
            </Grid>
          </Grid>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            Saving a booking sets the status to Booked.
          </Typography>
          <MoreDetails open={bookingMore} onToggle={() => setBookingMore((v) => !v)}>
            <Stack spacing={2}>
              <TextField fullWidth size="small" label="Currency"
                value={bookingForm.currency}
                onChange={(e) => setBookingForm((f) => ({ ...f, currency: e.target.value }))} />
              <TextField fullWidth size="small" multiline minRows={2} label="Notes"
                value={bookingForm.notes}
                onChange={(e) => setBookingForm((f) => ({ ...f, notes: e.target.value }))} />
            </Stack>
          </MoreDetails>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenBooking(false)} disabled={bookingBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitBooking} disabled={bookingBusy}>
            {bookingBusy ? 'Saving…' : 'Save booking'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Payment received */}
      <Dialog open={openPayment} onClose={() => !paymentBusy && setOpenPayment(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Record payment received</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" required type="number" label="Amount received"
                value={paymentForm.amount}
                onChange={(e) => setPaymentForm((f) => ({ ...f, amount: e.target.value }))} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" required type="date" label="Received on"
                InputLabelProps={{ shrink: true }}
                value={paymentForm.receivedAt}
                onChange={(e) => setPaymentForm((f) => ({ ...f, receivedAt: e.target.value }))} />
            </Grid>
          </Grid>
          <MoreDetails open={paymentMore} onToggle={() => setPaymentMore((v) => !v)}>
            <Stack spacing={2}>
              <TextField select fullWidth size="small" label="Method"
                value={paymentForm.method}
                onChange={(e) => setPaymentForm((f) => ({ ...f, method: e.target.value }))}>
                {PAYMENT_METHODS.map((m) => <MenuItem key={m} value={m}>{METHOD_LABEL[m]}</MenuItem>)}
              </TextField>
              <TextField fullWidth size="small" label="Reference no." placeholder="UTR or cheque number"
                value={paymentForm.referenceNumber}
                onChange={(e) => setPaymentForm((f) => ({ ...f, referenceNumber: e.target.value }))} />
              <TextField fullWidth size="small" multiline minRows={2} label="Notes"
                value={paymentForm.notes}
                onChange={(e) => setPaymentForm((f) => ({ ...f, notes: e.target.value }))} />
            </Stack>
          </MoreDetails>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenPayment(false)} disabled={paymentBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitPayment} disabled={paymentBusy}>
            {paymentBusy ? 'Saving…' : 'Record payment'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Commission agreement */}
      <Dialog open={openCommission} onClose={() => !commissionBusy && setOpenCommission(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Commission agreement</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <RadioGroup value={commissionForm.type}
            onChange={(e) => setCommissionForm((f) => ({ ...f, type: e.target.value }))} sx={{ mb: 1 }}>
            <FormControlLabel value="percentage" control={<Radio />} label="Percentage of the agreement value" />
            <FormControlLabel value="flat" control={<Radio />} label="Fixed amount" />
          </RadioGroup>
          <TextField fullWidth size="small" required type="number"
            label={commissionForm.type === 'percentage' ? 'Commission %' : 'Commission amount'}
            value={commissionForm.value}
            onChange={(e) => setCommissionForm((f) => ({ ...f, value: e.target.value }))} />
          <MoreDetails open={commissionMore} onToggle={() => setCommissionMore((v) => !v)}>
            <Stack spacing={2}>
              <TextField fullWidth size="small" label="Currency"
                value={commissionForm.currency}
                onChange={(e) => setCommissionForm((f) => ({ ...f, currency: e.target.value }))} />
              <TextField fullWidth size="small" multiline minRows={2} label="Notes"
                value={commissionForm.notes}
                onChange={(e) => setCommissionForm((f) => ({ ...f, notes: e.target.value }))} />
            </Stack>
          </MoreDetails>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenCommission(false)} disabled={commissionBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitCommission} disabled={commissionBusy}>
            {commissionBusy ? 'Saving…' : 'Save commission'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Write off */}
      <Dialog open={openWriteOff} onClose={() => !writeOffBusy && setOpenWriteOff(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Write off commission</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Alert severity="warning" sx={{ mb: 2 }}>
            Use this when the pending commission of {fmtMoney(balance, commissionCcy)} will not be paid.
            This cannot be changed back, and your name is kept with it.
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
