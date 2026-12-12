// File: src/pages/cp-portal/ProspectDetailPage.js
// One client (prospect). Three tabs:
//   Overview    — where the client stands with the developer, step by step,
//                 and what is waiting on whom; the client's details (editable)
//   Activities  — calls, site visits, notes and follow-ups
//   Commission  — agreed commission, booking, invoice, payments received
//
// Opens on the Commission tab with ?tab=commission.
//
// The developer's side of the picture comes from the channel partner's view of
// the lead (server utils/cpLeadView.js). The server sends it with the client
// itself, as `leadView`, to every CP role that may open the client. Only when
// a server does not send `leadView` at all is the older GET /leads/:id call
// used (CP Managers and CP Agents are refused there, and the steps are then
// worked out from the client itself).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Box, Typography, Button, Paper, Tabs, Tab, Card, CardContent, Chip, Stack,
  Grid, Divider, CircularProgress, Alert, Dialog, DialogTitle, DialogContent,
  DialogActions, TextField, MenuItem, RadioGroup, FormControlLabel, Radio,
  Table, TableBody, TableCell, TableHead, TableRow, IconButton, Tooltip, Collapse, Link,
} from '@mui/material';
import {
  ArrowBack, Refresh, Add, Send, Edit, ExpandMore, ExpandLess,
  CheckCircle, HourglassEmpty, RadioButtonUnchecked, Cancel,
} from '@mui/icons-material';
import {
  cpProspectsAPI, leadAPI, cpAnalyticsAPI, cpPortalAPI, portfolioAPI,
} from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';
import CommissionInvoicePanel from '../../components/cp-portal/CommissionInvoicePanel';
import CommissionRecoveriesCard from '../../components/cp-portal/CommissionRecoveriesCard';
import { buildStanding, proposeOptions as allowedProposals } from '../../components/cp-portal/cpStanding';
import { cpCan, CP_PERMS, isCpAgentRole } from '../../components/cp-portal/cpAccess';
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
const TIMELINE_VALUES = Object.keys(TIMELINE_LABEL);

// How each step of the client's journey with the developer is drawn.
const STEP_LOOK = {
  done: { Icon: CheckCircle, color: 'success.main', when: '' },
  waiting: { Icon: HourglassEmpty, color: 'warning.main', when: 'Waiting' },
  upcoming: { Icon: RadioButtonUnchecked, color: 'text.disabled', when: 'Not yet' },
  stopped: { Icon: Cancel, color: 'error.main', when: '' },
};
const WAITING_SEVERITY = { you: 'warning', developer: 'info', nobody: 'success' };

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
  const auth = useAuth();
  const { user, isOwner, roleRef } = auth;
  const can = cpCan(auth);
  // What this person may do here (server: routes/prospectRoutes.js).
  const canManage = can(CP_PERMS.PROSPECTS_MANAGE);
  const canWriteOff = canManage && isCpManagerOrOwner(user, roleRef, isOwner);
  // Only owners and managers may hand a client to someone else, and they need
  // the team list to choose from.
  const canHandOver = canManage && !isCpAgentRole(roleRef) && can(CP_PERMS.TEAM_VIEW);
  const canSeeExternalDevelopers = can(CP_PERMS.EXTERNAL_DEVELOPERS);
  const canSeeRecoveries = can(CP_PERMS.INVOICES_VIEW);
  const isPhone = useIsPhone();

  const [prospect, setProspect] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(searchParams.get('tab') === 'commission' ? 2 : 0);
  const [snack, setSnack] = useState({ ok: '', err: '' });

  // The developer's side of this client (their lead), once it is registered.
  const [pushedLead, setPushedLead] = useState(null);
  // True when the server told us a proposed status change is already waiting
  // but we could not read which one.
  const [proposalHeld, setProposalHeld] = useState(false);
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

  // Edit client details
  const [openEdit, setOpenEdit] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editProjects, setEditProjects] = useState(null); // null = not asked yet
  const [editProjectsNote, setEditProjectsNote] = useState('');

  // Hand over to a team member
  const [openHandOver, setOpenHandOver] = useState(false);
  const [team, setTeam] = useState(null);
  const [handOverTo, setHandOverTo] = useState('');
  const [handOverBusy, setHandOverBusy] = useState(false);

  const [deleteBusy, setDeleteBusy] = useState(false);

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

  // True once the server has sent the developer's side with the client.
  const leadViewSent = useRef(false);

  const loadProspect = useCallback(() => {
    setLoading(true);
    setError('');
    cpProspectsAPI.get(id)
      .then((res) => {
        const data = res.data?.data || res.data;
        // `leadView` is null for a client that is not registered (or that the
        // developer no longer shows this firm); it is missing only on a server
        // that does not send it.
        const sent = Boolean(data) && typeof data === 'object' && data.leadView !== undefined;
        leadViewSent.current = sent;
        if (sent) {
          setPushedLead(data.leadView && typeof data.leadView === 'object' ? data.leadView : null);
          setProposalHeld(false);
        }
        setProspect(data);
      })
      .catch((err) => setError(serverReason(err, 'We could not open this client. Check your internet and try again.')))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => { loadProspect(); }, [loadProspect]);

  const leadId = prospect?.pushedToLead?._id || (typeof prospect?.pushedToLead === 'string' ? prospect.pushedToLead : null);

  // The developer's side: acceptance, status dates, site visits, booking and
  // any status change you have proposed. It normally arrives with the client
  // (see loadProspect). This older call is used only when it did not; when the
  // server refuses it to the signed-in role, what we already know is kept.
  const loadLead = useCallback(() => {
    if (!leadId || leadViewSent.current) return;
    leadAPI.getLead(leadId)
      .then((res) => {
        const view = res.data?.data || res.data;
        if (view && typeof view === 'object') { setPushedLead(view); setProposalHeld(false); }
      })
      .catch(() => {});
  }, [leadId]);
  useEffect(() => {
    // Nothing to fetch when the developer's side came with the client.
    if (leadViewSent.current) return;
    setPushedLead(null);
    setProposalHeld(false);
    loadLead();
  }, [loadLead]);

  // "Propose" and "withdraw" reply with the developer's side as it now stands
  // (without site visits or booking). Every CP role gets this reply.
  const takeLeadView = (view) => {
    if (!view || typeof view !== 'object') return;
    setPushedLead((prev) => (prev
      ? { ...prev, status: view.status ?? prev.status, proposedStatusChange: view.proposedStatusChange || null }
      : view));
  };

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
    if (!window.confirm('Register this client with the developer? They will see the client’s name, phone, email, budget, requirements and notes, and can accept the client as yours.')) return;
    setPushBusy(true);
    try {
      await cpProspectsAPI.push(id);
      showOk('Registered with the developer. They will review it.');
      loadProspect();
    } catch (err) {
      showErr(serverReason(err, 'We could not register this client with the developer. Try again.'));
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
      const res = await cpProspectsAPI.proposeStatus(id, {
        status: statusForm.status,
        note: statusForm.note.trim() || undefined,
      });
      takeLeadView(res.data?.data?.lead);
      setProposalHeld(false);
      setOpenStatus(false);
      setStatusForm({ status: '', note: '' });
      showOk('Sent to the developer for approval.');
      loadProspect();
      loadLead();
    } catch (err) {
      // The server refuses a second proposal while one is waiting. Show that
      // state, with the way to withdraw, instead of the form.
      if (err?.response?.status === 409 && /already pending|already have a status request/i.test(err.response?.data?.message || '')) {
        setProposalHeld(true);
        setOpenStatus(false);
        showErr('You already have a status change waiting with the developer. Withdraw it before you propose another.');
      } else {
        setFormError(serverReason(err, 'We could not send this to the developer. Try again.'));
      }
    } finally {
      setStatusBusy(false);
    }
  };

  const handleWithdraw = async () => {
    if (!window.confirm('Withdraw the status change you proposed?')) return;
    setWithdrawBusy(true);
    try {
      const res = await cpProspectsAPI.withdrawProposedStatus(id);
      takeLeadView(res.data?.data?.lead);
      setProposalHeld(false);
      showOk('Your proposed status change is withdrawn.');
      loadProspect();
      loadLead();
    } catch (err) {
      // Nothing was waiting after all (the developer has already decided).
      if (err?.response?.status === 409) setProposalHeld(false);
      showErr(serverReason(err, 'We could not withdraw the status change. Try again.'));
    } finally {
      setWithdrawBusy(false);
    }
  };

  // ─── Edit client details (PUT /cp/prospects/:id)
  const isRegistered = Boolean(prospect?.pushedToLead);
  const isPlatformClient = prospect?.developerContext?.type === 'platform';
  const partnerDeveloperOrg = prospect?.developerContext?.partnership?.developerOrg;
  const partnerDeveloperOrgId = partnerDeveloperOrg && typeof partnerDeveloperOrg === 'object'
    ? partnerDeveloperOrg._id : partnerDeveloperOrg;
  const currentPlatformProject = prospect?.project?.platform;
  const currentPlatformProjectId = currentPlatformProject && typeof currentPlatformProject === 'object'
    ? currentPlatformProject._id : currentPlatformProject;

  const openEditForm = () => {
    const r = prospect?.requirements || {};
    setEditForm({
      firstName: prospect?.firstName || '',
      lastName: prospect?.lastName || '',
      phone: prospect?.phone || '',
      email: prospect?.email || '',
      platformProject: currentPlatformProjectId ? String(currentPlatformProjectId) : '',
      externalProjectName: prospect?.project?.external?.name || '',
      budgetMin: prospect?.budget?.min ?? '',
      budgetMax: prospect?.budget?.max ?? '',
      unitType: r.unitType || '',
      timeline: r.timeline || '',
      specialRequirements: r.specialRequirements || '',
      notes: prospect?.notes || '',
    });
    setFormError('');
    setOpenEdit(true);
    // The projects this developer has opened to your firm — needed only while
    // the project can still be changed (before registering).
    if (isPlatformClient && !isRegistered && partnerDeveloperOrgId) {
      setEditProjects(null);
      setEditProjectsNote('');
      portfolioAPI.getPortfolio(partnerDeveloperOrgId)
        .then((res) => setEditProjects((res.data?.data || res.data || {}).projects || []))
        .catch((err) => {
          setEditProjects([]);
          setEditProjectsNote(serverReason(err, 'We could not show this developer’s projects. You can still save the other details.'));
        });
    }
  };
  const setEdit = (k) => (e) => setEditForm((f) => ({ ...f, [k]: e.target.value }));

  const submitEdit = async () => {
    const f = editForm;
    if (!f.firstName.trim() || !f.phone.trim()) { setFormError('Enter the first name and phone number.'); return; }
    if (f.budgetMin !== '' && f.budgetMax !== '' && Number(f.budgetMin) > Number(f.budgetMax)) {
      setFormError('The lowest budget cannot be more than the highest budget.');
      return;
    }
    const payload = {
      firstName: f.firstName.trim(),
      lastName: f.lastName.trim(),
      phone: f.phone.trim(),
      email: f.email.trim(),
      notes: f.notes.trim(),
    };
    const hadBudget = prospect?.budget && (prospect.budget.min != null || prospect.budget.max != null);
    if (f.budgetMin !== '' || f.budgetMax !== '' || hadBudget) {
      payload.budget = {
        min: f.budgetMin === '' ? null : Number(f.budgetMin),
        max: f.budgetMax === '' ? null : Number(f.budgetMax),
        currency: prospect?.budget?.currency || 'INR',
      };
    }
    // The server replaces the whole requirements block, so the parts this form
    // does not show (floor, facing, amenities) are sent back as they are.
    const requirements = {
      ...(prospect?.requirements || {}),
      unitType: f.unitType.trim(),
      specialRequirements: f.specialRequirements.trim(),
    };
    if (f.timeline) requirements.timeline = f.timeline; else delete requirements.timeline;
    payload.requirements = requirements;

    if (isPlatformClient) {
      // The project can be changed only before the client is registered.
      if (!isRegistered && f.platformProject && f.platformProject !== String(currentPlatformProjectId || '')) {
        payload.project = { platform: f.platformProject };
      }
    } else {
      if (!f.externalProjectName.trim()) { setFormError('Enter the project name.'); return; }
      if (f.externalProjectName.trim() !== (prospect?.project?.external?.name || '')) {
        payload.project = { external: { ...(prospect?.project?.external || {}), name: f.externalProjectName.trim() } };
      }
    }

    setEditBusy(true);
    setFormError('');
    try {
      await cpProspectsAPI.update(id, payload);
      setOpenEdit(false);
      showOk('Client details saved.');
      loadProspect();
    } catch (err) {
      setFormError(serverReason(err, 'We could not save these details. Check your internet and try again.'));
    } finally {
      setEditBusy(false);
    }
  };

  // ─── Hand over to a team member (PUT /cp/prospects/:id { assignedAgent })
  const currentAgentId = prospect?.assignedAgent && typeof prospect.assignedAgent === 'object'
    ? prospect.assignedAgent._id : prospect?.assignedAgent;
  const openHandOverForm = () => {
    setHandOverTo('');
    setFormError('');
    setOpenHandOver(true);
    if (team === null) {
      cpPortalAPI.getTeam()
        .then((res) => {
          const data = res.data?.data || res.data || [];
          setTeam(Array.isArray(data) ? data : (data.members || data.team || []));
        })
        .catch((err) => {
          setTeam([]);
          setFormError(serverReason(err, 'We could not show your team. Check your internet and try again.'));
        });
    }
  };
  const submitHandOver = async () => {
    if (!handOverTo) { setFormError('Pick the team member.'); return; }
    setHandOverBusy(true);
    setFormError('');
    try {
      await cpProspectsAPI.update(id, { assignedAgent: handOverTo });
      const person = (team || []).find((m) => String(m._id) === String(handOverTo));
      setOpenHandOver(false);
      showOk(`This client is now handled by ${fullName(person) || person?.email || 'the team member you picked'}.`);
      loadProspect();
    } catch (err) {
      setFormError(serverReason(err, 'We could not hand over this client. Try again.'));
    } finally {
      setHandOverBusy(false);
    }
  };

  // ─── Delete (only before the client is registered with a developer)
  const handleDelete = async () => {
    const who = fullName(prospect) || 'this client';
    if (!window.confirm(`Delete ${who}? Their details, activities and follow-ups will be removed. This cannot be undone.`)) return;
    setDeleteBusy(true);
    try {
      await cpProspectsAPI.delete(id);
      navigate('/partner/prospects');
    } catch (err) {
      showErr(serverReason(err, 'We could not delete this client. Try again.'));
      setDeleteBusy(false);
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
          Back to clients
        </Button>
        <Alert severity="error">{error || 'We could not find this client.'}</Alert>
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
  const name = fullName(prospect) || 'Client';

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
  // Only statuses the developer's side accepts (see cpStanding.js).
  const proposeOptions = allowedProposals(devStatus);
  const standing = buildStanding({ prospect, lead: pushedLead, developerName });
  // Team members a client can be handed to: active people other than the current one.
  const handOverChoices = (team || []).filter((m) => m.isActive !== false
    && m.invitationStatus !== 'pending' && String(m._id) !== String(currentAgentId || ''));
  // The project list for the edit form, always including the current project.
  const editProjectChoices = (() => {
    const list = (editProjects || []).map((pr) => ({
      id: String(pr.id || pr._id),
      label: pr.name + ([pr.location?.area, pr.location?.city].filter(Boolean).length
        ? ` — ${[pr.location?.area, pr.location?.city].filter(Boolean).join(', ')}` : ''),
    }));
    const current = currentPlatformProjectId ? String(currentPlatformProjectId) : '';
    if (current && !list.some((x) => x.id === current)) {
      list.unshift({ id: current, label: projectName === '—' ? 'Current project' : projectName });
    }
    return list;
  })();

  // ─── Where this client stands with the developer ───────────────────────
  const renderStanding = () => {
    if (contextType === 'external') {
      return (
        <Alert severity="info" icon={false}>
          <Typography variant="body2" sx={{ mb: canManage ? 1.5 : 0 }}>
            <strong>{developerName}</strong> is not on PropVantage, so you keep the status up to date yourself.
          </Typography>
          {canManage && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <Button variant="contained" startIcon={<Edit />}
                onClick={() => { setExternalStatusVal(prospect.status || ''); setFormError(''); setOpenExternalStatus(true); }}>
                Update status
              </Button>
              {canSeeExternalDevelopers && (
                <Button onClick={() => navigate('/partner/external-developers')}>
                  Invite this developer to PropVantage
                </Button>
              )}
            </Stack>
          )}
        </Alert>
      );
    }
    if (contextType !== 'platform') return null;

    const canRegisterAgain = registered && !standing.steps.some((x) => x.key === 'booked' && x.state !== 'upcoming')
      && (standing.registration === 'rejected' || devStatus === 'Lost');
    const accepted = standing.registration === 'approved';
    const settled = devStatus === 'Booked' || devStatus === 'Lost'
      || standing.steps.some((x) => x.key === 'booked' && x.state !== 'upcoming');
    const waitingProposal = Boolean(proposed) || proposalHeld;

    return (
      <Card variant="outlined">
        <CardContent>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            Where this client stands with {developerName}
          </Typography>

          <Stack spacing={1.25}>
            {standing.steps.map((step) => {
              const look = STEP_LOOK[step.state] || STEP_LOOK.upcoming;
              const when = step.date ? fmtDate(step.date) : look.when;
              return (
                <Stack key={step.key} direction="row" spacing={1.5} alignItems="flex-start">
                  <look.Icon fontSize="small" sx={{ color: look.color, mt: '2px' }} />
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Stack direction="row" justifyContent="space-between" spacing={1}>
                      <Typography variant="body2"
                        sx={{ fontWeight: step.state === 'upcoming' ? 400 : 600, color: step.state === 'upcoming' ? 'text.secondary' : 'text.primary' }}>
                        {step.label}
                      </Typography>
                      {when && (
                        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{when}</Typography>
                      )}
                    </Stack>
                    {step.note && <Typography variant="caption" color="text.secondary">{step.note}</Typography>}
                  </Box>
                </Stack>
              );
            })}
          </Stack>

          <Alert severity={WAITING_SEVERITY[standing.waiting.on] || 'info'} icon={false} sx={{ mt: 2 }}>
            <Typography variant="body2">{standing.waiting.text}</Typography>
            {standing.registration === 'rejected' && (
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                {standing.rejectionReason
                  ? <>Reason from {developerName}: <strong>{standing.rejectionReason}</strong></>
                  : `${developerName} did not write a reason. You can call them to ask.`}
              </Typography>
            )}
            {registered && devStatus && devStatus !== 'pending' && (
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                Developer’s status: <strong>{statusLabel(devStatus)}</strong>
              </Typography>
            )}
            {devStatus === 'Booked' && (
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                Once the customer has paid the developer the share of the agreement value the developer
                has set, a draft commission invoice is prepared for you. Check it and send it from the
                Commission tab.
              </Typography>
            )}
          </Alert>

          {/* A status change you proposed, waiting for the developer */}
          {registered && waitingProposal && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="body2">
                {proposed
                  ? <>You proposed changing the status to <strong>{statusLabel(proposed.status)}</strong>{proposed.proposedAt ? ` on ${fmtDate(proposed.proposedAt)}` : ''}. The developer has not answered yet.</>
                  : 'You have a proposed status change waiting with the developer.'}
              </Typography>
              {proposed?.note && <Typography variant="body2" color="text.secondary">Your note: {proposed.note}</Typography>}
              {canManage && (
                <Button variant="outlined" sx={{ mt: 1 }} onClick={handleWithdraw} disabled={withdrawBusy}>
                  {withdrawBusy ? 'Withdrawing…' : 'Withdraw proposed status change'}
                </Button>
              )}
            </Box>
          )}

          {canManage && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 2 }}>
              {!registered && (
                <Button variant="contained" startIcon={<Send />} onClick={handlePush} disabled={pushBusy}>
                  {pushBusy ? 'Registering…' : 'Register with developer'}
                </Button>
              )}
              {canRegisterAgain && (
                <Button variant="contained" startIcon={<Send />} onClick={handlePush} disabled={pushBusy}>
                  {pushBusy ? 'Registering…' : 'Register again'}
                </Button>
              )}
              {registered && accepted && !settled && !waitingProposal && (
                <Button variant="outlined" startIcon={<Edit />}
                  onClick={() => { setStatusForm({ status: '', note: '' }); setFormError(''); setOpenStatus(true); }}>
                  Propose status change
                </Button>
              )}
            </Stack>
          )}
          {registered && accepted && !settled && !waitingProposal && canManage && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              The developer sets the status of a registered client. You can propose a change; they approve it.
            </Typography>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <IconButton aria-label="Back to clients" onClick={() => navigate('/partner/prospects')}><ArrowBack /></IconButton>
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
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Client details</Typography>
                <Stack spacing={0.75}>
                  <Typography variant="body2"><strong>Name:</strong> {name}</Typography>
                  <Typography variant="body2"><strong>Phone:</strong> {prospect.phone || 'Not set'}</Typography>
                  <Typography variant="body2"><strong>Email:</strong> {prospect.email || 'Not set'}</Typography>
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
                  {canManage && (
                    <Button variant="contained" startIcon={<Edit />} onClick={openEditForm}>
                      Edit client details
                    </Button>
                  )}
                  {canManage && (
                    <Button variant="outlined" onClick={() => openActivityForm('follow_up_scheduled')}>
                      Plan follow-up
                    </Button>
                  )}
                  {canHandOver && (
                    <Button variant="outlined" onClick={openHandOverForm}>
                      Hand over to a team member
                    </Button>
                  )}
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

          {/* The server deletes a client only before it is registered with a developer. */}
          {canManage && !registered && (
            <Grid item xs={12}>
              <Button color="error" onClick={handleDelete} disabled={deleteBusy}>
                {deleteBusy ? 'Deleting…' : 'Delete this client'}
              </Button>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                A client can be deleted only before it is registered with a developer.
              </Typography>
            </Grid>
          )}
        </Grid>
      )}

      {/* ── Activities ── */}
      {tab === 1 && (
        <Box>
          {canManage && (
            <Stack direction="row" spacing={1} sx={{ mb: 2 }} flexWrap="wrap" useFlexGap>
              <Button variant="contained" startIcon={<Add />} onClick={() => openActivityForm('call')}>
                Add activity
              </Button>
              <Button variant="outlined" onClick={() => openActivityForm('follow_up_scheduled')}>
                Plan follow-up
              </Button>
            </Stack>
          )}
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
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Commission on this client</Typography>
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
                  {canManage && (
                    <Button size="small" variant={agreement ? 'text' : 'contained'} onClick={openCommissionForm}>
                      {agreement ? 'Edit commission' : 'Set commission'}
                    </Button>
                  )}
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
                  {canManage && (
                    <Button size="small" variant={booking ? 'text' : 'contained'} onClick={openBookingForm}>
                      {booking ? 'Edit booking' : 'Record booking'}
                    </Button>
                  )}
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
            <Stack spacing={2}>
              {/* Shown only when a booking of this client was cancelled after commission was paid. */}
              {registered && canSeeRecoveries && <CommissionRecoveriesCard prospectId={id} />}
              <CommissionInvoicePanel prospect={prospect} onChanged={loadProspect} />
            </Stack>
          </Grid>

          <Grid item xs={12}>
            <Card variant="outlined">
              <CardContent>
                <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between"
                  alignItems={{ sm: 'center' }} spacing={1} sx={{ mb: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Payments received</Typography>
                  <Stack direction="row" spacing={1}>
                    {canManage && commissionStatus !== 'written_off' && (
                      <Button size="small" variant="outlined" startIcon={<Add />} onClick={openPaymentForm}>
                        Record payment
                      </Button>
                    )}
                    {canWriteOff && commissionStatus !== 'paid' && commissionStatus !== 'written_off' && expected > 0 && (
                      <Button size="small" color="error"
                        onClick={() => { setWriteOffReason(''); setFormError(''); setOpenWriteOff(true); }}>
                        Write off commission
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
      <Dialog open={openStatus} onClose={() => !statusBusy && setOpenStatus(false)} maxWidth="sm" fullWidth fullScreen={isPhone}>
        <DialogTitle>Propose status change</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            The developer’s status is {statusLabel(devStatus)}. Pick the status you think is right; the
            developer has to approve it before it changes.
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
      <Dialog open={openExternalStatus} onClose={() => !externalStatusBusy && setOpenExternalStatus(false)} maxWidth="xs" fullWidth fullScreen={isPhone}>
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

      {/* Edit client details */}
      <Dialog open={openEdit} onClose={() => !editBusy && setOpenEdit(false)} maxWidth="sm" fullWidth fullScreen={isPhone}>
        <DialogTitle>Edit client details</DialogTitle>
        {editForm && (
          <DialogContent dividers>
            {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
            {registered && (
              <Alert severity="info" sx={{ mb: 2 }}>
                This client is registered with {developerName}. What you change here is saved in your own
                list; {developerName} keeps the details sent when you registered. If the phone number
                has changed, tell the developer as well.
              </Alert>
            )}
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth required label="First name" value={editForm.firstName} onChange={setEdit('firstName')} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Last name" value={editForm.lastName} onChange={setEdit('lastName')} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth required type="tel" label="Phone" value={editForm.phone} onChange={setEdit('phone')} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth type="email" label="Email" value={editForm.email} onChange={setEdit('email')} />
              </Grid>

              <Grid item xs={12}>
                {contextType !== 'platform' ? (
                  <TextField fullWidth required label="Project name"
                    value={editForm.externalProjectName} onChange={setEdit('externalProjectName')} />
                ) : registered ? (
                  <TextField fullWidth label="Project" value={projectName} disabled
                    helperText={`Registered with ${developerName} for this project, so the project cannot be changed here.`} />
                ) : (
                  <TextField select fullWidth label="Project" value={editForm.platformProject}
                    onChange={setEdit('platformProject')} disabled={editProjects === null}
                    helperText={editProjects === null ? 'Getting projects…'
                      : editProjectsNote || (editProjects.length === 0 ? 'No projects are open to you with this developer yet.' : '')}>
                    {editProjectChoices.length === 0 && (
                      <MenuItem value="" disabled>No projects are open to you with this developer yet.</MenuItem>
                    )}
                    {editProjectChoices.map((pr) => <MenuItem key={pr.id} value={pr.id}>{pr.label}</MenuItem>)}
                  </TextField>
                )}
              </Grid>

              <Grid item xs={12}>
                <Typography variant="subtitle2">Requirement</Typography>
              </Grid>
              <Grid item xs={6}>
                <TextField fullWidth type="number" label="Budget from (₹)" value={editForm.budgetMin} onChange={setEdit('budgetMin')} />
              </Grid>
              <Grid item xs={6}>
                <TextField fullWidth type="number" label="Budget up to (₹)" value={editForm.budgetMax} onChange={setEdit('budgetMax')} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Unit type" placeholder="e.g. 3BHK, 4BHK, Villa"
                  value={editForm.unitType} onChange={setEdit('unitType')} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField select fullWidth label="Timeline" value={editForm.timeline} onChange={setEdit('timeline')}
                  SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
                  <MenuItem value="">Not set</MenuItem>
                  {TIMELINE_VALUES.map((t) => <MenuItem key={t} value={t}>{TIMELINE_LABEL[t]}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12}>
                <TextField fullWidth multiline minRows={2} label="Special requirements"
                  value={editForm.specialRequirements} onChange={setEdit('specialRequirements')} />
              </Grid>
              <Grid item xs={12}>
                <TextField fullWidth multiline minRows={2} label="Notes"
                  value={editForm.notes} onChange={setEdit('notes')} />
              </Grid>
            </Grid>
          </DialogContent>
        )}
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenEdit(false)} disabled={editBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitEdit} disabled={editBusy}>
            {editBusy ? 'Saving…' : 'Save client details'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Hand over to a team member */}
      <Dialog open={openHandOver} onClose={() => !handOverBusy && setOpenHandOver(false)} maxWidth="xs" fullWidth fullScreen={isPhone}>
        <DialogTitle>Hand over to a team member</DialogTitle>
        <DialogContent dividers>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Now handled by {agentName === '—' ? 'nobody' : agentName}. The person you pick will see this
            client and work on it from now on.
          </Typography>
          <TextField select fullWidth required label="Hand over to" value={handOverTo}
            onChange={(e) => setHandOverTo(e.target.value)} disabled={team === null}
            helperText={team === null ? 'Getting your team…'
              : handOverChoices.length === 0 ? 'There is no other active team member. Invite one under My Team.' : ''}>
            {handOverChoices.length === 0 && <MenuItem value="" disabled>No other team member</MenuItem>}
            {handOverChoices.map((m) => (
              <MenuItem key={m._id} value={m._id}>{fullName(m) || m.email}</MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenHandOver(false)} disabled={handOverBusy}>Cancel</Button>
          <Button variant="contained" onClick={submitHandOver} disabled={handOverBusy || !handOverTo}>
            {handOverBusy ? 'Saving…' : 'Hand over client'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Booking */}
      <Dialog open={openBooking} onClose={() => !bookingBusy && setOpenBooking(false)} maxWidth="sm" fullWidth fullScreen={isPhone}>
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
      <Dialog open={openPayment} onClose={() => !paymentBusy && setOpenPayment(false)} maxWidth="sm" fullWidth fullScreen={isPhone}>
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
      <Dialog open={openCommission} onClose={() => !commissionBusy && setOpenCommission(false)} maxWidth="sm" fullWidth fullScreen={isPhone}>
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
      <Dialog open={openWriteOff} onClose={() => !writeOffBusy && setOpenWriteOff(false)} maxWidth="sm" fullWidth fullScreen={isPhone}>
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
