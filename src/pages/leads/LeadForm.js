// File: src/pages/leads/LeadForm.js
// The one lead form. Add lead and Edit lead both render this, so the two can
// never drift apart. One short screen: name, phone, project, what they want,
// budget and how they came. Everything else sits under "More details".
//
// What the server needs (propvantage-ai-backend controllers/leadController.js):
//   create: project, firstName, phone, assignedTo. Everything else is optional.
//   update: nothing is required; the stage is NOT changed here (see ChangeStageDialog).

import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Grid, Stack, Typography, Button, TextField, FormControl, InputLabel,
  Select, MenuItem, Chip, FormControlLabel, Switch, Alert, CircularProgress,
  Autocomplete, Accordion, AccordionSummary, AccordionDetails, FormHelperText,
} from '@mui/material';
import { ExpandMore, Save } from '@mui/icons-material';
import { useSnackbar } from 'notistack';

import { useAuth } from '../../context/AuthContext';
import { useProjectContext } from '../../context/ProjectContext';
import { leadAPI, projectAPI, amenityAPI, userAPI } from '../../services/api';
import ChannelPartnerAttributionFields from '../../components/channel-partners/ChannelPartnerAttributionFields';
import {
  BUDGET_RANGES, budgetRangeToNumbers, budgetRangeFromNumbers,
  splitName, joinName, phoneDigits, leadHasMoreDetails,
} from '../../utils/leadForm';
import { serverReason } from '../../utils/plainError';
import ConfirmDialog from '../../components/common/ConfirmDialog';

// Saved values stay exactly as the server has them; only the labels are ours.
const LEAD_SOURCES = ['Channel Partner', 'Management', 'Direct', 'Referral', 'Marketing', 'Cold Calling'];
const SOURCE_LABELS = { 'Channel Partner': 'Channel partner', 'Cold Calling': 'Cold calling' };

const FLAT_TYPES = [
  '1 BHK', '2 BHK', '3 BHK', '4 BHK', '5+ BHK', 'Studio', 'Penthouse', 'Villa',
  'Plot', 'Commercial', 'Office Space', 'Retail', 'Warehouse',
];

const TIMELINE_OPTIONS = [
  { value: 'immediate', label: 'Within 1 month' },
  { value: '1-3_months', label: '1 to 3 months' },
  { value: '3-6_months', label: '3 to 6 months' },
  { value: '6-12_months', label: '6 to 12 months' },
  { value: '12+_months', label: 'After 12 months' },
];

const FLOOR_PREFERENCES = [
  { value: 'any', label: 'Any floor' },
  { value: 'low', label: 'Lower floors' },
  { value: 'medium', label: 'Middle floors' },
  { value: 'high', label: 'Higher floors' },
];

const FACING_DIRECTIONS = [
  'Any', 'North', 'South', 'East', 'West',
  'North-East', 'North-West', 'South-East', 'South-West',
];

const BUDGET_SOURCES = [
  { value: 'self_funded', label: 'Self-funded' },
  { value: 'bank_loan', label: 'Bank loan' },
];

const FOLLOW_UP_TYPES = [
  { value: 'call', label: 'Call' },
  { value: 'email', label: 'Email' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'text', label: 'Message' },
];

// A saved budget that is not one of the ladder choices is kept as it is.
const KEEP_BUDGET = '__keep__';

const formatRupees = (amount) => {
  const n = Number(amount);
  if (!n) return '';
  if (n >= 10000000) return `₹${Number((n / 10000000).toFixed(2))} Cr`;
  if (n >= 100000) return `₹${Number((n / 100000).toFixed(2))} lakh`;
  return `₹${n.toLocaleString('en-IN')}`;
};

const toLocalInput = (date) =>
  date
    ? new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    : '';

const sameMoment = (a, b) => {
  const ta = a ? new Date(a).getTime() : null;
  const tb = b ? new Date(b).getTime() : null;
  return ta === tb;
};

// Broker rows that count: a broker is chosen and has a share.
const validBrokerRows = (cpa) =>
  (cpa?.partners || []).filter((p) => p.channelPartner && Number(p.sharePct) > 0);

const brokerKey = (cpa) =>
  JSON.stringify(
    validBrokerRows(cpa).map((p) => [String(p.channelPartner), p.agent ? String(p.agent) : null, Number(p.sharePct)])
  );

const normalizeBrokers = (cpa) =>
  cpa?.viaChannelPartner === true
    ? {
        viaChannelPartner: true,
        partners: (cpa.partners || [])
          .filter((p) => p && p.channelPartner)
          .map((p) => ({
            channelPartner: p.channelPartner?._id || p.channelPartner,
            agent: p.agent?._id || p.agent || null,
            sharePct: Number(p.sharePct) || 0,
          })),
      }
    : { viaChannelPartner: false, partners: [] };

const buildInitialForm = (lead, currentUserId) => {
  if (!lead) {
    return {
      name: '', phone: '', project: '', unitType: '', budgetRange: '', source: '',
      channelPartnerAttribution: { viaChannelPartner: false, partners: [] },
      email: '', timeline: '', budgetSource: 'self_funded', floor: 'any', facing: 'Any',
      amenities: [], assignedTo: currentUserId || '', notes: '',
      sourceText: '', managementContact: '', managementNote: '',
      scheduleFollowUp: false, followUpDate: null, followUpType: 'call', followUpNotes: '',
      linkedinUrl: '', companyWebsite: '', articleUrls: [''],
    };
  }

  const hasBudget = lead.budget?.min || lead.budget?.max;
  const ladder = budgetRangeFromNumbers(lead.budget?.min, lead.budget?.max);

  return {
    name: joinName(lead.firstName, lead.lastName),
    phone: lead.phone || '',
    project: lead.project?._id || lead.project || '',
    unitType: lead.requirements?.unitType || '',
    budgetRange: ladder || (hasBudget ? KEEP_BUDGET : ''),
    source: lead.source || '',
    channelPartnerAttribution: normalizeBrokers(lead.channelPartnerAttribution),
    email: lead.email || '',
    timeline: lead.requirements?.timeline || '',
    budgetSource: lead.budget?.budgetSource || 'self_funded',
    floor: lead.requirements?.floor?.preference || 'any',
    facing: lead.requirements?.facing || 'Any',
    amenities: lead.requirements?.amenities || [],
    assignedTo: lead.assignedTo?._id || lead.assignedTo || '',
    notes: lead.notes || '',
    sourceText: lead.sourceDetail?.text || '',
    managementContact: lead.sourceDetail?.management?.contactName || '',
    managementNote: lead.sourceDetail?.management?.note || '',
    scheduleFollowUp: Boolean(lead.followUpSchedule?.nextFollowUpDate),
    followUpDate: lead.followUpSchedule?.nextFollowUpDate
      ? new Date(lead.followUpSchedule.nextFollowUpDate)
      : null,
    followUpType: lead.followUpSchedule?.followUpType || 'call',
    followUpNotes: lead.followUpSchedule?.notes || '',
    linkedinUrl: '', companyWebsite: '', articleUrls: [''],
  };
};

// Errors that sit inside "More details" (so we can open it for the person).
const MORE_FIELDS = ['email', 'assignedTo', 'followUpDate'];

const LeadForm = ({ lead = null, onSaved }) => {
  const isEdit = Boolean(lead);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { activeProjectId } = useProjectContext();
  const { enqueueSnackbar } = useSnackbar();
  const currentUserId = user?._id || user?.id || '';

  const [form, setForm] = useState(() => buildInitialForm(lead, currentUserId));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [duplicateLead, setDuplicateLead] = useState(null);
  const [moreOpen, setMoreOpen] = useState(() => leadHasMoreDetails(lead));
  const [projects, setProjects] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [team, setTeam] = useState([]);
  const [catalogAmenities, setCatalogAmenities] = useState([]);
  const [samePhoneLead, setSamePhoneLead] = useState(null);

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: '' } : prev));
  };

  // Lists for the pickers. The form is usable while these load.
  useEffect(() => {
    let active = true;
    const me = user
      ? [{ _id: currentUserId, firstName: user.firstName || '', lastName: user.lastName || '', role: user.role || '' }]
      : [];

    (async () => {
      const [projectsRes, amenitiesRes, usersRes] = await Promise.allSettled([
        projectAPI.getProjects(),
        amenityAPI.getAmenities(),
        userAPI.getUsers({ limit: 200 }),
      ]);
      if (!active) return;

      if (projectsRes.status === 'fulfilled') {
        const body = projectsRes.value.data;
        const list = body?.data || body || [];
        setProjects(Array.isArray(list) ? list : []);
      }
      setLoadingProjects(false);

      if (amenitiesRes.status === 'fulfilled') {
        const body = amenitiesRes.value.data;
        const list = body?.data || body || [];
        setCatalogAmenities((Array.isArray(list) ? list : []).map((a) => a.name).filter(Boolean));
      }

      let members = [];
      if (usersRes.status === 'fulfilled') {
        const res = usersRes.value;
        const raw =
          res?.data?.data?.users ||
          res?.data?.users ||
          (Array.isArray(res?.data?.data) ? res.data.data : null) ||
          (Array.isArray(res?.data) ? res.data : null) ||
          [];
        members = (Array.isArray(raw) ? raw : [])
          .filter((u) => u && (u._id || u.id))
          .map((u) => ({ _id: u._id || u.id, firstName: u.firstName || '', lastName: u.lastName || '', role: u.role || '' }));
      }
      // If the team list is not available, the person can still assign to themselves.
      setTeam(members.length ? members : me);
    })();

    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // New lead: fill the project when there is only one, or one is chosen in the top bar.
  useEffect(() => {
    if (isEdit || form.project || projects.length === 0) return;
    const chosen = activeProjectId && projects.find((p) => p._id === activeProjectId);
    const prefill = chosen ? chosen._id : projects.length === 1 ? projects[0]._id : '';
    if (prefill) setForm((prev) => (prev.project ? prev : { ...prev, project: prefill }));
  }, [isEdit, form.project, projects, activeProjectId]);

  // Tell the person if this phone number is already on another lead. This only
  // warns; they can still save.
  const checkSamePhone = async () => {
    const digits = phoneDigits(form.phone);
    if (digits.length < 10 || (isEdit && digits === phoneDigits(lead.phone))) {
      setSamePhoneLead(null);
      return;
    }
    try {
      const res = await leadAPI.getLeads({ search: digits, limit: 5 });
      const found = (res.data?.data?.leads || []).find(
        (l) => phoneDigits(l.phone) === digits && l._id !== lead?._id
      );
      setSamePhoneLead(found || null);
    } catch {
      setSamePhoneLead(null);
    }
  };

  // Amenities: pick from the list or type a new one (a new one is added to the list).
  const handleAmenitiesChange = async (rawValues) => {
    const normalized = [];
    const seen = new Set();
    rawValues.forEach((val) => {
      const match = typeof val === 'string' ? /^\+ Add "(.*)"$/.exec(val) : null;
      const name = (match ? match[1] : val).trim();
      if (name && !seen.has(name)) {
        seen.add(name);
        normalized.push(name);
      }
    });

    const known = new Set(catalogAmenities);
    const created = normalized.find((name) => !known.has(name));
    setField('amenities', normalized);
    if (!created) return;

    try {
      const res = await amenityAPI.createAmenity(created);
      const saved = res.data?.data || res.data;
      const savedName = saved?.name || created;
      setCatalogAmenities((prev) => (prev.includes(savedName) ? prev : [...prev, savedName]));
      setForm((prev) => ({
        ...prev,
        amenities: prev.amenities.map((a) => (a === created ? savedName : a)),
      }));
    } catch (error) {
      console.error('Error creating amenity:', error);
      enqueueSnackbar('We added this amenity to the lead, but could not save it to the list for next time.', {
        variant: 'warning',
      });
    }
  };

  const validate = () => {
    const next = {};
    const phone = form.phone.trim();

    if (!form.name.trim()) next.name = 'Enter the name';

    // An old lead brought in from a file may have no phone; do not block editing it.
    const phoneNeeded = !isEdit || Boolean(lead.phone);
    if (!phone) {
      if (phoneNeeded) next.phone = 'Enter the phone number';
    } else if (!/^[+]?[\d\s\-()]{10,}$/.test(phone)) {
      next.phone = 'Enter a phone number with at least 10 digits';
    }

    if (!form.project) next.project = 'Choose a project';
    if (!form.source) next.source = 'Choose the lead source';

    // A saved broker lead whose brokers were not touched here is left as it is.
    const brokersUntouched = isEdit && lead.source === 'Channel Partner' &&
      brokerKey(form.channelPartnerAttribution) === brokerKey(normalizeBrokers(lead.channelPartnerAttribution));
    if (form.source === 'Channel Partner' && !brokersUntouched) {
      const rows = validBrokerRows(form.channelPartnerAttribution);
      const sum = rows.reduce((a, p) => a + Number(p.sharePct), 0);
      if (rows.length === 0 || Math.abs(sum - 100) > 0.01) {
        next.channelPartner = 'Choose at least one channel partner. The shares must add up to 100%.';
      }
    }

    if (form.email.trim() && !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(form.email.trim())) {
      next.email = 'Enter a full email, like name@example.com';
    }
    // The server asks for this on a new lead. It starts as you.
    if (!isEdit && !form.assignedTo) next.assignedTo = 'Choose who will handle this lead';
    if (form.scheduleFollowUp && !form.followUpDate) next.followUpDate = 'Choose the follow-up date and time';

    return next;
  };

  const buildPayload = () => {
    const typedName = form.name.trim();
    const nameUnchanged = isEdit && typedName === joinName(lead.firstName, lead.lastName);
    const { firstName, lastName } = nameUnchanged
      ? { firstName: lead.firstName, lastName: lead.lastName || '' }
      : splitName(typedName);

    // Budget: a ladder choice gives min and max; "keep" leaves the saved numbers alone.
    const budget = {
      budgetSource: form.budgetSource,
      currency: (isEdit && lead.budget?.currency) || 'INR',
      isValidated: (isEdit && lead.budget?.isValidated) || false,
      lastUpdated: new Date(),
      updatedBy: currentUserId || undefined,
    };
    if (form.budgetRange === KEEP_BUDGET) {
      budget.min = lead.budget?.min;
      budget.max = lead.budget?.max;
    } else if (form.budgetRange) {
      const numbers = budgetRangeToNumbers(form.budgetRange);
      budget.min = numbers.min;
      budget.max = numbers.max;
    } else if (isEdit) {
      budget.min = null;
      budget.max = null;
    }
    const hasBudget = Boolean(budget.min || budget.max);

    // More about the source. Broker details travel in channelPartnerAttribution.
    let sourceDetail;
    if (form.source === 'Management') {
      const contactName = form.managementContact.trim();
      const note = form.managementNote.trim();
      const had = isEdit && (lead.sourceDetail?.management?.contactName || lead.sourceDetail?.management?.note);
      if (contactName || note || had) sourceDetail = { management: { contactName, note } };
    } else if (form.source !== 'Channel Partner') {
      const text = form.sourceText.trim();
      if (text || (isEdit && lead.sourceDetail?.text)) sourceDetail = { text };
    }

    const requirements = {
      timeline: form.timeline || undefined,
      unitType: form.unitType || undefined,
      floor: { preference: form.floor },
      facing: form.facing,
      amenities: form.amenities,
    };
    if (isEdit && lead.requirements?.specialRequirements) {
      requirements.specialRequirements = lead.requirements.specialRequirements;
    }

    let qualificationStatus = 'Not Qualified';
    if (hasBudget && form.timeline && form.unitType) qualificationStatus = 'Qualified';
    else if (form.budgetSource !== 'self_funded') qualificationStatus = 'In Progress';

    const payload = {
      project: form.project,
      firstName,
      lastName,
      phone: form.phone.trim(),
      email: form.email.trim() || (isEdit ? '' : undefined),
      source: form.source,
      sourceDetail,
      budget,
      requirements,
      notes: form.notes.trim() || (isEdit ? '' : undefined),
      qualificationStatus,
    };

    // A lead with no one assigned (an old imported lead) stays that way unless someone is chosen.
    if (form.assignedTo) payload.assignedTo = form.assignedTo;

    // Brokers: send only when the source is Broker, and on edit only when something changed,
    // so the saved broker history is not written over.
    if (form.source === 'Channel Partner') {
      const changed = !isEdit ||
        brokerKey(form.channelPartnerAttribution) !== brokerKey(normalizeBrokers(lead.channelPartnerAttribution));
      if (changed) {
        payload.channelPartnerAttribution = {
          viaChannelPartner: true,
          partners: validBrokerRows(form.channelPartnerAttribution).map((p) => ({
            channelPartner: p.channelPartner,
            agent: p.agent || null,
            sharePct: Number(p.sharePct) || 0,
          })),
        };
      }
    }

    // Follow-up: on edit, send only when it was changed here.
    if (form.scheduleFollowUp && form.followUpDate) {
      const saved = isEdit ? lead.followUpSchedule : null;
      const changed = !saved ||
        !sameMoment(saved.nextFollowUpDate, form.followUpDate) ||
        (saved.followUpType || 'call') !== form.followUpType ||
        (saved.notes || '') !== form.followUpNotes.trim();
      if (changed) {
        payload.followUpSchedule = {
          nextFollowUpDate: form.followUpDate,
          followUpType: form.followUpType,
          notes: form.followUpNotes.trim() || undefined,
          isOverdue: false,
          overdueBy: 0,
          remindersSent: 0,
        };
      }
    }

    // Web links (new lead only; on a saved lead they are changed from the lead page).
    if (!isEdit) {
      const articleUrls = form.articleUrls.map((u) => u.trim()).filter(Boolean);
      const sources = {
        linkedinUrl: form.linkedinUrl.trim(),
        companyWebsite: form.companyWebsite.trim(),
        articleUrls,
      };
      if (sources.linkedinUrl || sources.companyWebsite || articleUrls.length) {
        payload.enrichment = { sources };
      }
    }

    return payload;
  };

  const handleSubmit = async (event, allowDuplicate = false) => {
    if (event && event.preventDefault) event.preventDefault();
    if (saving) return;

    const found = validate();
    if (Object.keys(found).length > 0) {
      setErrors(found);
      if (MORE_FIELDS.some((f) => found[f])) setMoreOpen(true);
      return;
    }

    setSaving(true);
    setErrors({});
    try {
      const payload = buildPayload();
      // The lead is saved, but the server may add a caution, for example a
      // channel partner who is not approved for this project. Keep it on
      // screen long enough to read.
      const showWarnings = (response) => {
        const warnings = response?.data?.warnings;
        (Array.isArray(warnings) ? warnings : []).forEach((w) => {
          if (w?.message) enqueueSnackbar(w.message, { variant: 'warning', autoHideDuration: 12000 });
        });
      };
      if (isEdit) {
        const response = await leadAPI.updateLead(lead._id, payload);
        enqueueSnackbar('Lead saved', { variant: 'success' });
        showWarnings(response);
        onSaved(lead._id);
      } else {
        const response = await leadAPI.createLead(allowDuplicate ? { ...payload, allowDuplicate: true } : payload);
        const created = response.data?.data || response.data;
        enqueueSnackbar('Lead added', { variant: 'success' });
        showWarnings(response);
        onSaved(created?._id || created?.id);
      }
    } catch (error) {
      // The server found another lead with this phone number: ask before adding a second one.
      if (error?.response?.status === 409 && error.response.data?.code === 'DUPLICATE_PHONE') {
        setDuplicateLead(error.response.data.existingLead || {});
        return;
      }
      console.error('Error saving lead:', error);
      enqueueSnackbar(
        serverReason(error, 'We could not save this lead. Check the details and try again.'),
        { variant: 'error', autoHideDuration: 6000 }
      );
    } finally {
      setSaving(false);
    }
  };

  const hasErrors = Object.values(errors).some(Boolean);
  const selectedProject = projects.find((p) => p._id === form.project) || null;
  const selectedAssignee = team.find((m) => m._id === form.assignedTo) || null;
  // Keep a saved flat type that is not in our list, so editing never loses it.
  const flatTypes = form.unitType && !FLAT_TYPES.includes(form.unitType)
    ? [form.unitType, ...FLAT_TYPES]
    : FLAT_TYPES;
  const savedBudgetLabel = isEdit && form.budgetRange === KEEP_BUDGET
    ? [formatRupees(lead.budget?.min), formatRupees(lead.budget?.max)].filter(Boolean).join(' - ')
    : '';

  return (
    <Box component="form" onSubmit={handleSubmit} noValidate>
      <Stack spacing={2}>
        {hasErrors && (
          <Alert severity="error">Some details are missing or wrong. Fix the fields marked in red.</Alert>
        )}

        <TextField
          fullWidth
          label="Name"
          value={form.name}
          onChange={(e) => setField('name', e.target.value)}
          error={!!errors.name}
          helperText={errors.name}
          disabled={saving}
          autoFocus={!isEdit}
          autoComplete="off"
        />

        <TextField
          fullWidth
          label="Phone number"
          type="tel"
          value={form.phone}
          onChange={(e) => setField('phone', e.target.value)}
          onBlur={checkSamePhone}
          error={!!errors.phone}
          helperText={errors.phone}
          disabled={saving}
          autoComplete="off"
        />

        {samePhoneLead && (
          <Alert
            severity="warning"
            action={
              <Button color="inherit" size="small" onClick={() => navigate(`/leads/${samePhoneLead._id}`)}>
                Open lead
              </Button>
            }
          >
            This phone number is already on another lead: {joinName(samePhoneLead.firstName, samePhoneLead.lastName)}.
          </Alert>
        )}

        <Autocomplete
          options={projects}
          value={selectedProject}
          onChange={(event, value) => setField('project', value?._id || '')}
          getOptionLabel={(option) => option.name || ''}
          isOptionEqualToValue={(option, value) => option._id === value._id}
          loading={loadingProjects}
          disabled={saving}
          noOptionsText="No projects found"
          renderInput={(params) => (
            <TextField
              {...params}
              label="Project"
              error={!!errors.project}
              helperText={errors.project}
            />
          )}
        />

        <FormControl fullWidth>
          <InputLabel id="lead-flat-type-label">Unit type (optional)</InputLabel>
          <Select
            labelId="lead-flat-type-label"
            value={form.unitType}
            label="Unit type (optional)"
            onChange={(e) => setField('unitType', e.target.value)}
            disabled={saving}
          >
            <MenuItem value="">Not set</MenuItem>
            {flatTypes.map((type) => (
              <MenuItem key={type} value={type}>{type}</MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl fullWidth>
          <InputLabel id="lead-budget-label">Budget (optional)</InputLabel>
          <Select
            labelId="lead-budget-label"
            value={form.budgetRange}
            label="Budget (optional)"
            onChange={(e) => setField('budgetRange', e.target.value)}
            disabled={saving}
          >
            <MenuItem value="">Not set</MenuItem>
            {savedBudgetLabel && <MenuItem value={KEEP_BUDGET}>{savedBudgetLabel}</MenuItem>}
            {BUDGET_RANGES.map((range) => (
              <MenuItem key={range} value={range}>{range}</MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl fullWidth error={!!errors.source}>
          <InputLabel id="lead-source-label">Source</InputLabel>
          <Select
            labelId="lead-source-label"
            value={form.source}
            label="Source"
            onChange={(e) => {
              setField('source', e.target.value);
              setErrors((prev) => (prev.channelPartner ? { ...prev, channelPartner: '' } : prev));
            }}
            disabled={saving}
          >
            {LEAD_SOURCES.map((source) => (
              <MenuItem key={source} value={source}>{SOURCE_LABELS[source] || source}</MenuItem>
            ))}
          </Select>
          {errors.source && <FormHelperText>{errors.source}</FormHelperText>}
        </FormControl>

        {form.source === 'Channel Partner' && (
          <Box>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>Channel partner</Typography>
            <ChannelPartnerAttributionFields
              hideToggle
              value={form.channelPartnerAttribution}
              onChange={(value) => setField('channelPartnerAttribution', value)}
            />
            {errors.channelPartner && (
              <Typography variant="caption" color="error" sx={{ mt: 0.5, display: 'block' }}>
                {errors.channelPartner}
              </Typography>
            )}
          </Box>
        )}

        <Accordion
          expanded={moreOpen}
          onChange={(event, open) => setMoreOpen(open)}
          disableGutters
          variant="outlined"
        >
          <AccordionSummary expandIcon={<ExpandMore />}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>More details</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  fullWidth
                  label="Email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setField('email', e.target.value)}
                  error={!!errors.email}
                  helperText={errors.email}
                  disabled={saving}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <Autocomplete
                  options={team}
                  value={selectedAssignee}
                  onChange={(event, value) => setField('assignedTo', value?._id || '')}
                  getOptionLabel={(option) => {
                    const name = joinName(option.firstName, option.lastName);
                    return option.role ? `${name} (${option.role})` : name;
                  }}
                  isOptionEqualToValue={(option, value) => option._id === value._id}
                  disabled={saving}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Assign to"
                      error={!!errors.assignedTo}
                      helperText={errors.assignedTo}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel id="lead-timeline-label">When they plan to buy</InputLabel>
                  <Select
                    labelId="lead-timeline-label"
                    value={form.timeline}
                    label="When they plan to buy"
                    onChange={(e) => setField('timeline', e.target.value)}
                    disabled={saving}
                  >
                    <MenuItem value="">Not set</MenuItem>
                    {TIMELINE_OPTIONS.map((option) => (
                      <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                    ))}
                  </Select>
                  <FormHelperText>The sooner they plan to buy, the higher the priority.</FormHelperText>
                </FormControl>
              </Grid>

              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel id="lead-pay-label">How they will pay</InputLabel>
                  <Select
                    labelId="lead-pay-label"
                    value={form.budgetSource}
                    label="How they will pay"
                    onChange={(e) => setField('budgetSource', e.target.value)}
                    disabled={saving}
                  >
                    {BUDGET_SOURCES.map((option) => (
                      <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel id="lead-floor-label">Floor</InputLabel>
                  <Select
                    labelId="lead-floor-label"
                    value={form.floor}
                    label="Floor"
                    onChange={(e) => setField('floor', e.target.value)}
                    disabled={saving}
                  >
                    {FLOOR_PREFERENCES.map((option) => (
                      <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel id="lead-facing-label">Facing</InputLabel>
                  <Select
                    labelId="lead-facing-label"
                    value={form.facing}
                    label="Facing"
                    onChange={(e) => setField('facing', e.target.value)}
                    disabled={saving}
                  >
                    {FACING_DIRECTIONS.map((direction) => (
                      <MenuItem key={direction} value={direction}>{direction}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid item xs={12}>
                <Autocomplete
                  multiple
                  freeSolo
                  options={catalogAmenities}
                  value={form.amenities}
                  onChange={(event, value) => handleAmenitiesChange(value)}
                  disabled={saving}
                  filterOptions={(options, params) => {
                    const typed = params.inputValue.toLowerCase();
                    const filtered = options.filter((option) => option.toLowerCase().includes(typed));
                    const exists = options.some((option) => option.toLowerCase() === typed);
                    if (params.inputValue !== '' && !exists) filtered.push(`+ Add "${params.inputValue}"`);
                    return filtered;
                  }}
                  getOptionLabel={(option) => {
                    const match = /^\+ Add "(.*)"$/.exec(option);
                    return match ? match[1] : option;
                  }}
                  renderTags={(value, getTagProps) =>
                    value.map((option, index) => (
                      <Chip variant="outlined" size="small" label={option} {...getTagProps({ index })} key={option} />
                    ))
                  }
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Amenities they want"
                      helperText="Choose from the list, or type a new one and press Enter."
                    />
                  )}
                />
              </Grid>

              {form.source === 'Management' && (
                <>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      label="Who in management sent this lead"
                      value={form.managementContact}
                      onChange={(e) => setField('managementContact', e.target.value)}
                      disabled={saving}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      label="Note about who sent them"
                      value={form.managementNote}
                      onChange={(e) => setField('managementNote', e.target.value)}
                      disabled={saving}
                    />
                  </Grid>
                </>
              )}

              {form.source && form.source !== 'Management' && form.source !== 'Channel Partner' && (
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Source details"
                    value={form.sourceText}
                    onChange={(e) => setField('sourceText', e.target.value)}
                    disabled={saving}
                    helperText="For example, who sent them or which advertisement they saw."
                  />
                </Grid>
              )}

              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Notes"
                  value={form.notes}
                  onChange={(e) => setField('notes', e.target.value)}
                  disabled={saving}
                  multiline
                  rows={3}
                />
              </Grid>

              <Grid item xs={12}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={form.scheduleFollowUp}
                      onChange={(e) => setField('scheduleFollowUp', e.target.checked)}
                      disabled={saving || (isEdit && Boolean(lead.followUpSchedule?.nextFollowUpDate))}
                    />
                  }
                  label="Set a follow-up"
                />
              </Grid>

              {form.scheduleFollowUp && (
                <>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      label="Follow-up date and time"
                      type="datetime-local"
                      value={toLocalInput(form.followUpDate)}
                      onChange={(e) => setField('followUpDate', e.target.value ? new Date(e.target.value) : null)}
                      error={!!errors.followUpDate}
                      helperText={errors.followUpDate}
                      disabled={saving}
                      InputLabelProps={{ shrink: true }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControl fullWidth>
                      <InputLabel id="lead-followup-type-label">How to follow up</InputLabel>
                      <Select
                        labelId="lead-followup-type-label"
                        value={form.followUpType}
                        label="How to follow up"
                        onChange={(e) => setField('followUpType', e.target.value)}
                        disabled={saving}
                      >
                        {/* Keep an older saved value (for example a site visit) selectable. */}
                        {!FOLLOW_UP_TYPES.some((t) => t.value === form.followUpType) && (
                          <MenuItem value={form.followUpType}>
                            {form.followUpType === 'site_visit' ? 'Site visit' : form.followUpType === 'whatsapp' ? 'WhatsApp' : 'Other'}
                          </MenuItem>
                        )}
                        {FOLLOW_UP_TYPES.map((type) => (
                          <MenuItem key={type.value} value={type.value}>{type.label}</MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="What to talk about"
                      value={form.followUpNotes}
                      onChange={(e) => setField('followUpNotes', e.target.value)}
                      disabled={saving}
                      multiline
                      rows={2}
                    />
                  </Grid>
                </>
              )}

              {!isEdit && (
                <>
                  <Grid item xs={12}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                      Web links about this lead
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Add links and we will prepare a short note about this lead.
                    </Typography>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      label="LinkedIn link"
                      value={form.linkedinUrl}
                      onChange={(e) => setField('linkedinUrl', e.target.value)}
                      disabled={saving}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      label="Company website"
                      value={form.companyWebsite}
                      onChange={(e) => setField('companyWebsite', e.target.value)}
                      disabled={saving}
                    />
                  </Grid>
                  {form.articleUrls.map((url, index) => (
                    <Grid item xs={12} key={index}>
                      <TextField
                        fullWidth
                        label={`News link ${index + 1}`}
                        value={url}
                        onChange={(e) => {
                          const next = [...form.articleUrls];
                          next[index] = e.target.value;
                          setField('articleUrls', next);
                        }}
                        disabled={saving}
                      />
                    </Grid>
                  ))}
                  <Grid item xs={12}>
                    <Button size="small" onClick={() => setField('articleUrls', [...form.articleUrls, ''])} disabled={saving}>
                      Add another link
                    </Button>
                  </Grid>
                </>
              )}
            </Grid>
          </AccordionDetails>
        </Accordion>

        <Box sx={{ display: 'flex', gap: 1.5, flexDirection: { xs: 'column-reverse', sm: 'row' }, justifyContent: 'flex-end' }}>
          <Button onClick={() => navigate(isEdit ? `/leads/${lead._id}` : '/leads')} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={saving}
            startIcon={saving ? <CircularProgress size={20} /> : <Save />}
          >
            {saving ? 'Saving...' : 'Save lead'}
          </Button>
        </Box>
      </Stack>
      <ConfirmDialog
        open={!!duplicateLead}
        variant="warning"
        title="This phone number is already on a lead"
        message={`${[duplicateLead?.firstName, duplicateLead?.lastName].filter(Boolean).join(' ') || 'Another lead'} already has this phone number. Add this lead anyway?`}
        confirmLabel="Add anyway"
        cancelLabel="Go back"
        onConfirm={() => { setDuplicateLead(null); handleSubmit(null, true); }}
        onCancel={() => setDuplicateLead(null)}
      />
    </Box>
  );
};

export default LeadForm;
