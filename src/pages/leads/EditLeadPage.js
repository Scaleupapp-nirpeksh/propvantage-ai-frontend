// File: src/pages/leads/EditLeadPage.js
// Description: Production-grade lead editing page — 3-tab wizard mirroring CreateLeadPage
// Version: 2.0 - 3-tab wizard aligned to the 2026-06 lead model refactor
// Location: src/pages/leads/EditLeadPage.js

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Stepper,
  Step,
  StepLabel,
  StepContent,
  Chip,
  FormControlLabel,
  Switch,
  InputAdornment,
  Alert,
  Paper,
  IconButton,
  CircularProgress,
  Autocomplete,
  Avatar,
  Breadcrumbs,
  Link,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import {
  ArrowBack,
  Person,
  Phone,
  Email,
  Business,
  Schedule,
  Save,
  CheckCircle,
  NavigateNext,
  Home,
  ContactPhone,
  ExpandMore,
  Delete,
  Warning,
  Edit,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';

import { useAuth } from '../../context/AuthContext';
import { leadAPI, projectAPI, amenityAPI, userAPI } from '../../services/api';
import ChannelPartnerAttributionFields from '../../components/channel-partners/ChannelPartnerAttributionFields';
import { BUDGET_RANGES, budgetRangeToNumbers, priorityFromTimeline } from '../../utils/leadForm';
import { serverReason } from '../../utils/plainError';

// =============================================================================
// CONSTANTS - ALIGNED WITH LEAD MODEL (2026-06 refactor) — mirrors CreateLeadPage
// =============================================================================

const LEAD_SOURCES = [
  'Channel Partner',
  'Management',
  'Direct',
  'Referral',
  'Marketing',
  'Cold Calling',
];

// Lead statuses — new 7-status set only (backend enforces valid transitions).
// 'Booked' is labelled "Booking" in the UI but the value sent stays 'Booked'.
const LEAD_STATUSES = [
  { value: 'New', label: 'New' },
  { value: 'Qualified', label: 'Qualified' },
  { value: 'Site Visit Completed', label: 'Site visit completed' },
  { value: 'Negotiating', label: 'Negotiating' },
  { value: 'Booked', label: 'Booking' },
  { value: 'Lost', label: 'Lost' },
  { value: 'Revived', label: 'Revived' },
];

// Plain names shown for lead sources (the saved values stay as they are).
const SOURCE_LABELS = { 'Channel Partner': 'Broker', 'Cold Calling': 'Cold call' };

const PROPERTY_TYPES = [
  '1 BHK',
  '2 BHK',
  '3 BHK',
  '4 BHK',
  '5+ BHK',
  'Studio',
  'Penthouse',
  'Villa',
  'Plot',
  'Commercial',
  'Office Space',
  'Retail',
  'Warehouse'
];

// Timeline options matching model enum exactly
const TIMELINE_OPTIONS = [
  { value: 'immediate', label: 'Within 1 month' },
  { value: '1-3_months', label: '1 to 3 months' },
  { value: '3-6_months', label: '3 to 6 months' },
  { value: '6-12_months', label: '6 to 12 months' },
  { value: '12+_months', label: 'After 12 months' }
];

// Floor preferences — category-only labels (no specific floor number)
const FLOOR_PREFERENCES = [
  { value: 'any', label: 'Any floor' },
  { value: 'low', label: 'Lower floors' },
  { value: 'medium', label: 'Middle floors' },
  { value: 'high', label: 'Higher floors' },
];

// Facing directions matching model
const FACING_DIRECTIONS = [
  'Any', 'North', 'South', 'East', 'West',
  'North-East', 'North-West', 'South-East', 'South-West'
];

// Budget source options matching model (2 options)
const BUDGET_SOURCES = [
  { value: 'self_funded', label: 'Own money' },
  { value: 'bank_loan', label: 'Bank loan' },
];

// Follow-up types — lowercase values (backend enum is lowercase)
const FOLLOW_UP_TYPES = [
  { value: 'call', label: 'Call' },
  { value: 'email', label: 'Email' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'text', label: 'Message' },
];

// Map derived priority → MUI color for the live badge
const PRIORITY_COLORS = {
  High: 'error',
  Medium: 'warning',
  Low: 'info',
  'Very Low': 'default',
};

// Form steps configuration (3 tabs)
const STEPS = [
  {
    label: 'Name and phone',
    description: 'Who the lead is and how they came',
    icon: <Person />,
  },
  {
    label: 'What they want',
    description: 'Project, budget and type of home',
    icon: <Home />,
  },
  {
    label: 'Check and save',
    description: 'Check the details and set a follow-up',
    icon: <Schedule />,
  },
];

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

// Map a lead's budget.min/max back to the matching BUDGET_RANGES label.
// Returns '' when nothing in the ladder matches (the min/max then display nothing).
const getBudgetRangeFromNumbers = (min, max) => {
  if (min === undefined || min === null || min === '') return '';
  const minNum = Number(min);
  const maxNum = max === undefined || max === null || max === '' ? null : Number(max);

  const match = BUDGET_RANGES.find((range) => {
    const nums = budgetRangeToNumbers(range);
    const rangeMax = nums.max === null ? null : Number(nums.max);
    if (Number(nums.min) !== minNum) return false;
    // Open-ended top of the ladder (50Cr+) has a null max.
    if (rangeMax === null) return maxNum === null;
    return maxNum !== null && rangeMax === maxNum;
  });

  return match || '';
};

// Determine qualification status based on form data
const determineQualificationStatus = (data) => {
  if (data.budget.min && data.requirements.timeline && data.requirements.unitType) {
    return 'Qualified';
  } else if (data.budget.budgetSource !== 'self_funded') {
    return 'In Progress';
  }
  return 'Not Qualified';
};

// Validation functions
const validateContactInfo = (data) => {
  const errors = {};

  if (!data.firstName?.trim()) {
    errors.firstName = 'Enter the first name';
  }

  if (!data.phone?.trim()) {
    errors.phone = 'Enter the phone number';
  } else if (!/^[+]?[\d\s\-()]{10,}$/.test(data.phone.trim())) {
    errors.phone = 'Enter a phone number with at least 10 digits';
  }

  if (data.email && !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(data.email)) {
    errors.email = 'Enter a full email, like name@example.com';
  }

  if (!data.source) {
    errors.source = 'Choose how this lead came to you';
  }

  // When the source is Channel Partner the sub-fields auto-show, so always
  // require a valid split (shares totalling 100%).
  if (data.source === 'Channel Partner') {
    const cpa = data.channelPartnerAttribution;
    const validPartners = (cpa?.partners || []).filter(
      (p) => p.channelPartner && Number(p.sharePct) > 0
    );
    const sum = validPartners.reduce((a, p) => a + Number(p.sharePct), 0);
    if (validPartners.length === 0 || Math.abs(sum - 100) > 0.01) {
      errors.channelPartner =
        'Choose at least one broker. The shares must add up to 100%.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};

const validateRequirements = (data) => {
  const errors = {};

  if (!data.project) {
    errors.project = 'Choose a project';
  }

  if (!data.interestedPropertyTypes?.length) {
    errors.interestedPropertyTypes = 'Choose at least one type';
  }

  if (!data.budgetRange) {
    errors.budgetRange = 'Choose a budget';
  }

  if (!data.requirements.timeline) {
    errors.timeline = 'Choose when they want to move in';
  }

  if (!data.assignedTo) {
    errors.assignedTo = 'Choose who will handle this lead';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};

// =============================================================================
// MAIN COMPONENT
// =============================================================================

const EditLeadPage = () => {
  const { leadId } = useParams();
  const navigate = useNavigate();
  const { user, canAccess } = useAuth();
  const { enqueueSnackbar } = useSnackbar();

  // Component state
  const [activeStep, setActiveStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [errors, setErrors] = useState({});
  const [projects, setProjects] = useState([]);
  const [salesTeam, setSalesTeam] = useState([]);
  const [catalogAmenities, setCatalogAmenities] = useState([]);
  const [originalLead, setOriginalLead] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  // Form data - initialized empty, will be populated from API
  const [formData, setFormData] = useState({
    // Contact Information
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    source: '',

    // Source detail toggle + structured source detail (per source)
    addSourceDetails: false,
    sourceDetail: {
      text: '',
      management: { contactName: '', note: '' },
    },

    // Budget Structure - matching model exactly
    budgetRange: '', // For display purposes; drives budget.min/max
    budget: {
      min: '',
      max: '',
      budgetSource: 'self_funded',
      currency: 'INR'
    },

    // Requirements Structure - matching model exactly
    requirements: {
      timeline: '',
      unitType: '',
      floor: {
        preference: 'any',
      },
      facing: 'Any',
      amenities: [],
    },

    // Additional fields for better capture
    interestedPropertyTypes: [],

    // Status (edit legitimately changes status — new 7-status set only)
    status: 'New',

    // Lead Details
    assignedTo: '',
    project: '',
    notes: '',

    // Follow-up (lowercase enum values)
    scheduleFollowUp: false,
    followUpDate: null,
    followUpType: 'call',
    followUpNotes: '',

    // AI enrichment research sources (optional)
    researchSources: {
      linkedinUrl: '',
      companyWebsite: '',
      articleUrls: [''],
    },

    // Channel partner attribution (optional)
    channelPartnerAttribution: { viaChannelPartner: false, partners: [] },
  });

  // Load initial data and lead details
  useEffect(() => {
    loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadId]);

  const loadInitialData = async () => {
    try {
      setInitialLoading(true);

      // Load projects, amenity catalog and lead data in parallel
      const [projectsResponse, amenitiesResponse, leadResponse] = await Promise.allSettled([
        projectAPI.getProjects(),
        amenityAPI.getAmenities(),
        leadAPI.getLead(leadId),
      ]);

      // Handle projects
      if (projectsResponse.status === 'fulfilled') {
        const projectsData = projectsResponse.value.data;
        setProjects(projectsData.data || projectsData || []);
      }

      // Handle amenity catalog
      if (amenitiesResponse.status === 'fulfilled') {
        const amenitiesData = amenitiesResponse.value.data;
        const list = amenitiesData?.data || amenitiesData || [];
        setCatalogAmenities(list.map((a) => a.name).filter(Boolean));
      }

      // Handle lead data
      if (leadResponse.status === 'fulfilled') {
        const leadData = leadResponse.value.data;
        const lead = leadData.data || leadData;

        console.log('📥 Loaded lead for editing:', lead);
        setOriginalLead(lead);
        populateFormFromLead(lead);
      } else {
        throw new Error('Failed to load lead data');
      }

      // Load assignable org members (sales managers/agents). Fall back to just the
      // current user if the users endpoint is unavailable.
      try {
        const usersRes = await userAPI.getUsers({ limit: 200 });
        const rawUsers =
          usersRes?.data?.data?.users ||
          usersRes?.data?.users ||
          (Array.isArray(usersRes?.data?.data) ? usersRes.data.data : null) ||
          (Array.isArray(usersRes?.data) ? usersRes.data : null) ||
          [];
        const team = (Array.isArray(rawUsers) ? rawUsers : [])
          .filter((u) => u && (u._id || u.id))
          .map((u) => ({ _id: u._id || u.id, firstName: u.firstName || '', lastName: u.lastName || '', role: u.role || '' }));
        if (team.length) {
          setSalesTeam(team);
        } else if (user) {
          setSalesTeam([{ _id: user._id || user.id, firstName: user.firstName || '', lastName: user.lastName || '', role: user.role || '' }]);
        }
      } catch (e) {
        // Non-fatal: keep the current user as the only option.
        if (user) setSalesTeam([{ _id: user._id || user.id, firstName: user.firstName || '', lastName: user.lastName || '', role: user.role || '' }]);
      }

    } catch (error) {
      console.error('❌ Error loading initial data:', error);
      enqueueSnackbar('We could not load this lead. Check your internet and try again.', { variant: 'error' });
      navigate('/leads');
    } finally {
      setInitialLoading(false);
    }
  };

  // Populate form from loaded lead data
  const populateFormFromLead = (lead) => {
    console.log('🔄 Populating form with lead data:', lead);

    // Extract interested property types from requirements or other fields
    const propertyTypes = lead.requirements?.propertyTypes ||
                         (lead.requirements?.unitType ? [lead.requirements.unitType] : []);

    // Determine budget range from min/max values (find the matching ladder entry)
    const budgetRange = getBudgetRangeFromNumbers(lead.budget?.min, lead.budget?.max);

    // Normalize the lead's channel-partner attribution into the editable shape.
    // partners[].channelPartner / agent may be populated objects or raw ids.
    const cpa = lead.channelPartnerAttribution;
    const normalizedCpa =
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

    // Structured source detail (per the new model).
    const sourceDetail = {
      text: lead.sourceDetail?.text || '',
      management: {
        contactName: lead.sourceDetail?.management?.contactName || '',
        note: lead.sourceDetail?.management?.note || '',
      },
    };

    // The "Add source details" toggle is ON when any source detail OR CP attribution exists.
    const addSourceDetails = Boolean(
      sourceDetail.text ||
      sourceDetail.management.contactName ||
      sourceDetail.management.note ||
      normalizedCpa.viaChannelPartner
    );

    // Pre-populate research sources from existing enrichment.sources (if any).
    const existingArticleUrls = lead.enrichment?.sources?.articleUrls;
    const researchSources = {
      linkedinUrl: lead.enrichment?.sources?.linkedinUrl || '',
      companyWebsite: lead.enrichment?.sources?.companyWebsite || '',
      articleUrls:
        Array.isArray(existingArticleUrls) && existingArticleUrls.length
          ? existingArticleUrls
          : [''],
    };

    setFormData({
      // Contact Information
      firstName: lead.firstName || '',
      lastName: lead.lastName || '',
      phone: lead.phone || '',
      email: lead.email || '',
      source: lead.source || '',

      // Source detail toggle + structured detail
      addSourceDetails,
      sourceDetail,

      // Budget
      budgetRange,
      budget: {
        min: lead.budget?.min ?? '',
        max: lead.budget?.max ?? '',
        budgetSource: lead.budget?.budgetSource || 'self_funded',
        currency: lead.budget?.currency || 'INR'
      },

      // Requirements
      requirements: {
        timeline: lead.requirements?.timeline || '',
        unitType: lead.requirements?.unitType || '',
        floor: {
          preference: lead.requirements?.floor?.preference || 'any',
        },
        facing: lead.requirements?.facing || 'Any',
        amenities: lead.requirements?.amenities || [],
      },

      // Additional fields
      interestedPropertyTypes: propertyTypes,

      // Status (new 7-status set; fall back to 'New' if the stored value is removed)
      status: LEAD_STATUSES.some((s) => s.value === lead.status) ? lead.status : 'New',

      // Lead Details
      assignedTo: lead.assignedTo?._id || lead.assignedTo || '',
      project: lead.project?._id || lead.project || '',
      notes: lead.notes || '',

      // Follow-up
      scheduleFollowUp: !!lead.followUpSchedule?.nextFollowUpDate,
      followUpDate: lead.followUpSchedule?.nextFollowUpDate ?
        new Date(lead.followUpSchedule.nextFollowUpDate) : null,
      followUpType: lead.followUpSchedule?.followUpType || 'call',
      followUpNotes: lead.followUpSchedule?.notes || '',

      // Research sources / enrichment
      researchSources,

      // Channel partner attribution
      channelPartnerAttribution: normalizedCpa,
    });
  };

  // Handle input changes
  const handleInputChange = (field) => (event) => {
    let value;
    if (event?.target) {
      value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    } else {
      value = event;
    }

    setFormData(prev => ({ ...prev, [field]: value }));

    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handleArrayFieldChange = (field, values) => {
    setFormData(prev => ({ ...prev, [field]: values }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  // Handle research source field changes (nested under researchSources)
  const handleResearchSourceChange = (key, value) => {
    setFormData(prev => ({
      ...prev,
      researchSources: { ...prev.researchSources, [key]: value },
    }));
  };

  const handleArticleUrlChange = (index, value) => {
    setFormData(prev => {
      const next = [...prev.researchSources.articleUrls];
      next[index] = value;
      return {
        ...prev,
        researchSources: { ...prev.researchSources, articleUrls: next },
      };
    });
  };

  const addArticleUrlField = () => {
    setFormData(prev => ({
      ...prev,
      researchSources: {
        ...prev.researchSources,
        articleUrls: [...prev.researchSources.articleUrls, ''],
      },
    }));
  };

  // Amenities: add a freeSolo value, creating it in the catalog if it's new.
  const handleAmenitiesChange = async (rawValues) => {
    // Normalize the "+ Add \"X\"" affordance back to its plain name, trim, dedupe.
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

    // Find any value that's not already in the catalog (a brand-new amenity).
    const known = new Set(catalogAmenities);
    const created = normalized.find((name) => !known.has(name));

    // Optimistically set the selection.
    setFormData(prev => ({
      ...prev,
      requirements: { ...prev.requirements, amenities: normalized },
    }));

    if (!created) return;

    try {
      const res = await amenityAPI.createAmenity(created);
      const saved = res.data?.data || res.data;
      const savedName = saved?.name || created;

      // Make sure the canonical name is in both the catalog and the selection.
      setCatalogAmenities(prev => (prev.includes(savedName) ? prev : [...prev, savedName]));
      setFormData(prev => {
        const amenities = prev.requirements.amenities.map((a) => (a === created ? savedName : a));
        return { ...prev, requirements: { ...prev.requirements, amenities } };
      });
    } catch (error) {
      console.error('Error creating amenity:', error);
      enqueueSnackbar('We added this amenity to the lead, but could not save it to the list for next time.', {
        variant: 'warning',
      });
    }
  };

  // Navigation handlers
  const handleNext = () => {
    let validation;
    if (activeStep === 0) {
      validation = validateContactInfo(formData);
    } else if (activeStep === 1) {
      validation = validateRequirements(formData);
    }

    if (validation && !validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setActiveStep(prev => prev + 1);
  };

  const handleBack = () => {
    setActiveStep(prev => prev - 1);
    setErrors({});
  };

  // Update lead - ALIGNED WITH LEAD MODEL
  const handleUpdate = async () => {
    const source = formData.source;

    // Validate the channel-partner commission split before submitting.
    const cpa = formData.channelPartnerAttribution;
    if (cpa?.viaChannelPartner) {
      const cpaValid = (cpa.partners || []).filter(
        (p) => p.channelPartner && Number(p.sharePct) > 0
      );
      const cpaSum = cpaValid.reduce((a, p) => a + Number(p.sharePct), 0);
      if (cpaValid.length === 0 || Math.abs(cpaSum - 100) > 0.01) {
        enqueueSnackbar(
          'The broker shares must add up to 100%.',
          { variant: 'error' }
        );
        return;
      }
    }

    setIsLoading(true);
    setErrors({});

    try {
      // AI enrichment research sources — only attached when at least one URL is given
      const enrichmentArticleUrls = formData.researchSources.articleUrls
        .map((u) => u.trim())
        .filter(Boolean);
      const enrichmentSources = {
        linkedinUrl: formData.researchSources.linkedinUrl.trim(),
        companyWebsite: formData.researchSources.companyWebsite.trim(),
        articleUrls: enrichmentArticleUrls,
      };
      const hasResearchSources = Boolean(
        enrichmentSources.linkedinUrl ||
        enrichmentSources.companyWebsite ||
        enrichmentArticleUrls.length
      );

      // Budget min/max derived from the selected range (max may be null for 50Cr+).
      const budgetNumbers = budgetRangeToNumbers(formData.budgetRange);

      // Structured source detail — only what's relevant to the chosen source.
      //  - Channel Partner: details flow through channelPartnerAttribution.
      //  - Management: contactName/note auto-show, so always read them.
      //  - Other sources: free-text, only when the "Add source details" toggle is on.
      let sourceDetailPayload;
      if (source === 'Channel Partner') {
        sourceDetailPayload = undefined;
      } else if (source === 'Management') {
        const contactName = formData.sourceDetail.management.contactName.trim();
        const note = formData.sourceDetail.management.note.trim();
        sourceDetailPayload =
          contactName || note
            ? {
                management: {
                  contactName: contactName || undefined,
                  note: note || undefined,
                },
              }
            : undefined;
      } else if (formData.addSourceDetails) {
        const text = formData.sourceDetail.text.trim();
        sourceDetailPayload = text ? { text } : undefined;
      }

      // Prepare updated lead data matching model structure exactly
      const updateData = {
        // Contact Information
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim() || undefined,
        source: formData.source,
        sourceDetail: sourceDetailPayload,

        // Status (sent only from the new 7-status set; edit legitimately changes it)
        status: formData.status,

        // Assignment (required — no `|| undefined`)
        assignedTo: formData.assignedTo,
        project: formData.project,

        // Budget structure matching model exactly (min/max derived from the range)
        budget: {
          min: budgetNumbers.min === '' ? undefined : budgetNumbers.min,
          max: budgetNumbers.max,
          budgetSource: formData.budget.budgetSource,
          currency: formData.budget.currency,
          lastUpdated: new Date(),
          updatedBy: user?.id || user?._id || undefined
        },

        // Requirements structure matching model exactly
        requirements: {
          timeline: formData.requirements.timeline || undefined,
          unitType: formData.requirements.unitType || undefined,
          floor: {
            preference: formData.requirements.floor.preference,
          },
          facing: formData.requirements.facing,
          amenities: formData.requirements.amenities,
        },

        // Notes
        notes: formData.notes.trim() || undefined,

        // Channel partner attribution (only when provided)
        ...((() => {
          const cpaInner = formData.channelPartnerAttribution;
          const validPartners = (cpaInner?.partners || []).filter(
            (p) => p.channelPartner && Number(p.sharePct) > 0
          );
          return cpaInner?.viaChannelPartner && validPartners.length > 0
            ? {
                channelPartnerAttribution: {
                  viaChannelPartner: true,
                  partners: validPartners.map((p) => ({
                    channelPartner: p.channelPartner,
                    agent: p.agent || null,
                    sharePct: Number(p.sharePct) || 0,
                  })),
                },
              }
            : {};
        })()),

        // AI enrichment research sources (only sent when at least one URL is provided)
        ...(hasResearchSources ? { enrichment: { sources: enrichmentSources } } : {}),

        // Follow-up schedule (lowercase enum values sent as-is)
        followUpSchedule: formData.scheduleFollowUp ? {
          nextFollowUpDate: formData.followUpDate,
          followUpType: formData.followUpType,
          notes: formData.followUpNotes.trim() || undefined,
          isOverdue: false,
          overdueBy: 0
        } : undefined,

        // Qualification status based on data completeness
        qualificationStatus: determineQualificationStatus(formData),
      };

      console.log('🔄 Updating lead with model-aligned data:', updateData);

      const response = await leadAPI.updateLead(leadId, updateData);

      console.log('✅ Lead updated successfully:', response.data);

      enqueueSnackbar('Lead saved', { variant: 'success' });
      navigate(`/leads/${leadId}`);

    } catch (error) {
      console.error('❌ Error updating lead:', error);

      const errorMessage = serverReason(error, 'We could not save this lead. Check the details and try again.');

      // Surface field-level errors (e.g. an illegal status transition → 400).
      if (error.response?.data?.errors) {
        setErrors(error.response.data.errors);
      } else if (error.response?.status === 400) {
        setErrors({ status: 'This lead may not be allowed to move to this stage.' });
      }

      enqueueSnackbar(errorMessage, { variant: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  // Delete lead
  const handleDelete = async () => {
    try {
      await leadAPI.deleteLead(leadId);
      enqueueSnackbar('Lead deleted', { variant: 'success' });
      navigate('/leads');
    } catch (error) {
      console.error('❌ Error deleting lead:', error);
      enqueueSnackbar(serverReason(error, 'We could not delete this lead. Try again.'), { variant: 'error' });
    }
    setDeleteDialogOpen(false);
  };

  // =============================================================================
  // RENDER FUNCTIONS
  // =============================================================================

  // The source-detail block.
  //  - Channel Partner / Management: sub-fields auto-show (no "Add source details"
  //    toggle), driven only by the selected source.
  //  - Other sources (Direct/Referral/Marketing/Cold Calling): keep the
  //    "Add source details" toggle that reveals a free-text detail box.
  const renderSourceDetailFields = () => {
    if (!formData.source) return null;

    if (formData.source === 'Channel Partner') {
      return (
        <Grid item xs={12}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
            Broker
          </Typography>
          <ChannelPartnerAttributionFields
            hideToggle
            value={formData.channelPartnerAttribution}
            onChange={(val) => {
              setFormData((prev) => ({ ...prev, channelPartnerAttribution: val }));
              if (errors.channelPartner) {
                setErrors((prev) => ({ ...prev, channelPartner: '' }));
              }
            }}
          />
          {errors.channelPartner && (
            <Typography variant="caption" color="error" sx={{ mt: 0.5, display: 'block' }}>
              {errors.channelPartner}
            </Typography>
          )}
        </Grid>
      );
    }

    if (formData.source === 'Management') {
      return (
        <>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Who in management sent this lead"
              placeholder="Their name"
              value={formData.sourceDetail.management.contactName}
              onChange={(e) => setFormData(prev => ({
                ...prev,
                sourceDetail: {
                  ...prev.sourceDetail,
                  management: { ...prev.sourceDetail.management, contactName: e.target.value },
                },
              }))}
              disabled={isLoading}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Note (optional)"
              value={formData.sourceDetail.management.note}
              onChange={(e) => setFormData(prev => ({
                ...prev,
                sourceDetail: {
                  ...prev.sourceDetail,
                  management: { ...prev.sourceDetail.management, note: e.target.value },
                },
              }))}
              disabled={isLoading}
            />
          </Grid>
        </>
      );
    }

    // Any other source → optional free-text source details behind a toggle.
    return (
      <>
        <Grid item xs={12}>
          <FormControlLabel
            control={
              <Switch
                checked={formData.addSourceDetails}
                onChange={handleInputChange('addSourceDetails')}
                disabled={isLoading}
              />
            }
            label="Add more about how they came"
          />
        </Grid>
        {formData.addSourceDetails && (
          <Grid item xs={12}>
            <TextField
              fullWidth
              label="How they came"
              value={formData.sourceDetail.text}
              onChange={(e) => setFormData(prev => ({
                ...prev,
                sourceDetail: { ...prev.sourceDetail, text: e.target.value },
              }))}
              disabled={isLoading}
              multiline
              rows={2}
              helperText="For example: 'Sent by Mr Shah' or 'Facebook ad'"
            />
          </Grid>
        )}
      </>
    );
  };

  const renderContactInformation = () => (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2, color: 'primary.main' }}>
          Name and phone
        </Typography>
      </Grid>

      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="First name"
          value={formData.firstName}
          onChange={handleInputChange('firstName')}
          error={!!errors.firstName}
          helperText={errors.firstName}
          disabled={isLoading}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Person color={errors.firstName ? 'error' : 'action'} />
              </InputAdornment>
            ),
          }}
        />
      </Grid>

      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="Last name (optional)"
          value={formData.lastName}
          onChange={handleInputChange('lastName')}
          error={!!errors.lastName}
          helperText={errors.lastName}
          disabled={isLoading}
        />
      </Grid>

      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="Phone number"
          value={formData.phone}
          onChange={handleInputChange('phone')}
          error={!!errors.phone}
          helperText={errors.phone}
          disabled={isLoading}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Phone color={errors.phone ? 'error' : 'action'} />
              </InputAdornment>
            ),
          }}
        />
      </Grid>

      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="Email (optional)"
          type="email"
          value={formData.email}
          onChange={handleInputChange('email')}
          error={!!errors.email}
          helperText={errors.email}
          disabled={isLoading}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Email color={errors.email ? 'error' : 'action'} />
              </InputAdornment>
            ),
          }}
        />
      </Grid>

      <Grid item xs={12} sm={6}>
        <FormControl fullWidth error={!!errors.source}>
          <InputLabel>How they came</InputLabel>
          <Select
            value={formData.source}
            onChange={handleInputChange('source')}
            label="How they came"
            disabled={isLoading}
          >
            {LEAD_SOURCES.map(source => (
              <MenuItem key={source} value={source}>
                {SOURCE_LABELS[source] || source}
              </MenuItem>
            ))}
          </Select>
          {errors.source && (
            <Typography variant="caption" color="error" sx={{ ml: 2, mt: 0.5 }}>
              {errors.source}
            </Typography>
          )}
        </FormControl>
      </Grid>

      {renderSourceDetailFields()}

      {/* Research Sources — moved here from the old Lead Details step */}
      <Grid item xs={12}>
        <Accordion>
          <AccordionSummary expandIcon={<ExpandMore />}>
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                Web links about this lead (optional)
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Add links and we will prepare a short note about this lead.
              </Typography>
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="LinkedIn link"
                  placeholder="https://www.linkedin.com/in/..."
                  value={formData.researchSources.linkedinUrl}
                  onChange={(e) => handleResearchSourceChange('linkedinUrl', e.target.value)}
                  disabled={isLoading}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Company website"
                  placeholder="https://company.com"
                  value={formData.researchSources.companyWebsite}
                  onChange={(e) => handleResearchSourceChange('companyWebsite', e.target.value)}
                  disabled={isLoading}
                />
              </Grid>
              {formData.researchSources.articleUrls.map((url, index) => (
                <Grid item xs={12} key={index}>
                  <TextField
                    fullWidth
                    label={`News link ${index + 1}`}
                    placeholder="https://..."
                    value={url}
                    onChange={(e) => handleArticleUrlChange(index, e.target.value)}
                    disabled={isLoading}
                  />
                </Grid>
              ))}
              <Grid item xs={12}>
                <Button size="small" onClick={addArticleUrlField} disabled={isLoading}>
                  Add another link
                </Button>
              </Grid>
            </Grid>
          </AccordionDetails>
        </Accordion>
      </Grid>
    </Grid>
  );

  const derivedPriority = priorityFromTimeline(formData.requirements.timeline);

  const renderRequirements = () => (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2, color: 'primary.main' }}>
          What they want
        </Typography>
      </Grid>

      {/* Primary Project — required */}
      <Grid item xs={12}>
        <FormControl fullWidth error={!!errors.project}>
          <Autocomplete
            options={projects}
            value={projects.find(project => project._id === formData.project) || null}
            onChange={(event, newValue) => handleInputChange('project')(newValue?._id || '')}
            getOptionLabel={(option) => option.name || ''}
            disabled={isLoading}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Project"
                error={!!errors.project}
                helperText={errors.project || 'The project this lead likes most.'}
              />
            )}
            renderOption={(props, option) => (
              <Box component="li" {...props}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, width: '100%' }}>
                  <Avatar sx={{ bgcolor: 'primary.main' }}>
                    <Business />
                  </Avatar>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>
                      {option.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {option.location?.city}, {option.location?.state}
                    </Typography>
                  </Box>
                </Box>
              </Box>
            )}
          />
        </FormControl>
      </Grid>

      {/* Property Types Selection */}
      <Grid item xs={12}>
        <FormControl fullWidth error={!!errors.interestedPropertyTypes}>
          <Autocomplete
            multiple
            options={PROPERTY_TYPES}
            value={formData.interestedPropertyTypes}
            onChange={(event, newValue) => {
              handleArrayFieldChange('interestedPropertyTypes', newValue);
              // Auto-set primary unitType from first selection
              if (newValue.length > 0 && !formData.requirements.unitType) {
                setFormData(prev => ({
                  ...prev,
                  requirements: {
                    ...prev.requirements,
                    unitType: newValue[0]
                  }
                }));
              }
            }}
            disabled={isLoading}
            renderTags={(value, getTagProps) =>
              value.map((option, index) => (
                <Chip
                  variant="outlined"
                  label={option}
                  {...getTagProps({ index })}
                  key={option}
                />
              ))
            }
            renderInput={(params) => (
              <TextField
                {...params}
                label="What they want to buy"
                placeholder="Choose one or more"
                error={!!errors.interestedPropertyTypes}
                helperText={errors.interestedPropertyTypes}
              />
            )}
          />
        </FormControl>
      </Grid>

      {/* Primary Unit Type Selection */}
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth>
          <InputLabel>Main choice</InputLabel>
          <Select
            value={formData.requirements.unitType}
            onChange={(e) => setFormData(prev => ({
              ...prev,
              requirements: {
                ...prev.requirements,
                unitType: e.target.value
              }
            }))}
            label="Main choice"
            disabled={isLoading}
          >
            {formData.interestedPropertyTypes.map(type => (
              <MenuItem key={type} value={type}>
                {type}
              </MenuItem>
            ))}
          </Select>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, ml: 2 }}>
            The one they want most.
          </Typography>
        </FormControl>
      </Grid>

      {/* Budget Range Selection */}
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth error={!!errors.budgetRange}>
          <InputLabel>Budget</InputLabel>
          <Select
            value={formData.budgetRange}
            onChange={(e) => {
              const range = e.target.value;
              const budgetNumbers = budgetRangeToNumbers(range);
              setFormData(prev => ({
                ...prev,
                budgetRange: range,
                budget: {
                  ...prev.budget,
                  min: budgetNumbers.min,
                  max: budgetNumbers.max,
                },
              }));
              if (errors.budgetRange) {
                setErrors(prev => ({ ...prev, budgetRange: '' }));
              }
            }}
            label="Budget"
            disabled={isLoading}
          >
            {BUDGET_RANGES.map(range => (
              <MenuItem key={range} value={range}>
                {range}
              </MenuItem>
            ))}
          </Select>
          {errors.budgetRange && (
            <Typography variant="caption" color="error" sx={{ ml: 2, mt: 0.5 }}>
              {errors.budgetRange}
            </Typography>
          )}
        </FormControl>
      </Grid>

      {/* Budget Source */}
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth>
          <InputLabel>How they will pay</InputLabel>
          <Select
            value={formData.budget.budgetSource}
            onChange={(e) => setFormData(prev => ({
              ...prev,
              budget: {
                ...prev.budget,
                budgetSource: e.target.value
              }
            }))}
            label="How they will pay"
            disabled={isLoading}
          >
            {BUDGET_SOURCES.map(source => (
              <MenuItem key={source.value} value={source.value}>
                {source.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Grid>

      {/* Floor Preferences */}
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth>
          <InputLabel>Floor</InputLabel>
          <Select
            value={formData.requirements.floor.preference}
            onChange={(e) => setFormData(prev => ({
              ...prev,
              requirements: {
                ...prev.requirements,
                floor: {
                  ...prev.requirements.floor,
                  preference: e.target.value
                }
              }
            }))}
            label="Floor"
            disabled={isLoading}
          >
            {FLOOR_PREFERENCES.map(option => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Grid>

      {/* Occupancy Timeline + live priority badge */}
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth error={!!errors.timeline}>
          <InputLabel>When they want to move in</InputLabel>
          <Select
            value={formData.requirements.timeline}
            onChange={(e) => {
              const value = e.target.value;
              setFormData(prev => ({
                ...prev,
                requirements: {
                  ...prev.requirements,
                  timeline: value
                }
              }));
              if (errors.timeline) {
                setErrors(prev => ({ ...prev, timeline: '' }));
              }
            }}
            label="When they want to move in"
            disabled={isLoading}
          >
            {TIMELINE_OPTIONS.map(option => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </Select>
          {errors.timeline && (
            <Typography variant="caption" color="error" sx={{ ml: 2, mt: 0.5 }}>
              {errors.timeline}
            </Typography>
          )}
        </FormControl>
        <Box sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
          <Chip
            size="small"
            label={`Priority: ${derivedPriority}`}
            color={PRIORITY_COLORS[derivedPriority] || 'default'}
          />
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
          Priority comes from how soon they want to move in.
        </Typography>
      </Grid>

      {/* Facing Direction */}
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth>
          <InputLabel>Facing</InputLabel>
          <Select
            value={formData.requirements.facing}
            onChange={(e) => setFormData(prev => ({
              ...prev,
              requirements: {
                ...prev.requirements,
                facing: e.target.value
              }
            }))}
            label="Facing"
            disabled={isLoading}
          >
            {FACING_DIRECTIONS.map(direction => (
              <MenuItem key={direction} value={direction}>
                {direction}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Grid>

      {/* Preferred Amenities — catalog autocomplete with "+ add" */}
      <Grid item xs={12}>
        <FormControl fullWidth>
          <Autocomplete
            multiple
            freeSolo
            options={catalogAmenities}
            value={formData.requirements.amenities}
            onChange={(event, newValue) => handleAmenitiesChange(newValue)}
            disabled={isLoading}
            filterOptions={(options, params) => {
              const filtered = options.filter((option) =>
                option.toLowerCase().includes(params.inputValue.toLowerCase())
              );
              const exists = options.some(
                (option) => option.toLowerCase() === params.inputValue.toLowerCase()
              );
              if (params.inputValue !== '' && !exists) {
                filtered.push(`+ Add "${params.inputValue}"`);
              }
              return filtered;
            }}
            getOptionLabel={(option) => {
              // Strip the "+ Add" affordance label when an option is committed.
              const match = /^\+ Add "(.*)"$/.exec(option);
              return match ? match[1] : option;
            }}
            renderTags={(value, getTagProps) =>
              value.map((option, index) => (
                <Chip
                  variant="outlined"
                  label={option}
                  {...getTagProps({ index })}
                  key={option}
                  size="small"
                />
              ))
            }
            renderInput={(params) => (
              <TextField
                {...params}
                label="Amenities they want (optional)"
                placeholder="Choose or type"
                helperText="Choose from the list, or type a new one and press Enter."
              />
            )}
          />
        </FormControl>
      </Grid>

      {/* Lead Status — edit legitimately changes status (new 7-status set) */}
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth error={!!errors.status}>
          <InputLabel>Stage</InputLabel>
          <Select
            value={formData.status}
            onChange={handleInputChange('status')}
            label="Stage"
            disabled={isLoading}
          >
            {LEAD_STATUSES.map(status => (
              <MenuItem key={status.value} value={status.value}>
                {status.label}
              </MenuItem>
            ))}
          </Select>
          <Typography variant="caption" color={errors.status ? 'error' : 'text.secondary'} sx={{ mt: 0.5, ml: 2 }}>
            {errors.status || 'A lead can only move to the next allowed stage.'}
          </Typography>
        </FormControl>
      </Grid>

      {/* Assign To — required */}
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth error={!!errors.assignedTo}>
          <Autocomplete
            options={salesTeam}
            value={salesTeam.find(member => member._id === formData.assignedTo) || null}
            onChange={(event, newValue) => handleInputChange('assignedTo')(newValue?._id || '')}
            getOptionLabel={(option) => `${option.firstName} ${option.lastName} (${option.role})`}
            disabled={isLoading}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Assign to"
                placeholder="Choose a team member"
                error={!!errors.assignedTo}
                helperText={errors.assignedTo || 'Who will handle this lead.'}
              />
            )}
            renderOption={(props, option) => (
              <Box component="li" {...props}>
                <Avatar sx={{ width: 32, height: 32, mr: 2 }}>
                  {option.firstName?.charAt(0)}{option.lastName?.charAt(0)}
                </Avatar>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {option.firstName} {option.lastName}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {option.role}
                  </Typography>
                </Box>
              </Box>
            )}
          />
        </FormControl>
      </Grid>

      {/* Notes — optional, at the bottom */}
      <Grid item xs={12}>
        <TextField
          fullWidth
          label="Notes"
          value={formData.notes}
          onChange={handleInputChange('notes')}
          disabled={isLoading}
          multiline
          rows={4}
          helperText="Anything useful from your talk with the lead."
        />
      </Grid>
    </Grid>
  );

  // Summary helpers
  const selectedProject = projects.find(p => p._id === formData.project);
  const assignee = salesTeam.find(member => member._id === formData.assignedTo);
  const sourceDetailSummary = () => {
    if (formData.source === 'Channel Partner') return 'Through a broker';
    if (formData.source === 'Management') return formData.sourceDetail.management.contactName;
    if (!formData.addSourceDetails) return '';
    return formData.sourceDetail.text;
  };

  const renderSummaryAndFollowUp = () => (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 2, color: 'primary.main' }}>
          Check and save
        </Typography>
      </Grid>

      {/* Read-only summary */}
      <Grid item xs={12}>
        <Paper sx={{ p: 3, bgcolor: 'primary.50', border: '1px solid', borderColor: 'primary.200' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2, color: 'primary.main' }}>
            <CheckCircle sx={{ mr: 1, verticalAlign: 'middle' }} />
            Lead details
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <Typography variant="body2" color="text.secondary">Lead:</Typography>
              <Typography variant="body1" sx={{ fontWeight: 500 }}>
                {formData.firstName} {formData.lastName}
              </Typography>
              <Typography variant="body2">
                {formData.phone} {formData.email && `• ${formData.email}`}
              </Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="body2" color="text.secondary">How they came:</Typography>
              <Typography variant="body1" sx={{ fontWeight: 500 }}>
                {SOURCE_LABELS[formData.source] || formData.source || 'Not set'}
              </Typography>
              {sourceDetailSummary() && (
                <Typography variant="body2">{sourceDetailSummary()}</Typography>
              )}
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="body2" color="text.secondary">Project:</Typography>
              <Typography variant="body1" sx={{ fontWeight: 500 }}>
                {selectedProject?.name || 'Not set'}
              </Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="body2" color="text.secondary">Budget:</Typography>
              <Typography variant="body1" sx={{ fontWeight: 500 }}>
                {formData.budgetRange || 'Not set'}
              </Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="body2" color="text.secondary">Move-in and priority:</Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {TIMELINE_OPTIONS.find(t => t.value === formData.requirements.timeline)?.label || 'Not set'}
                </Typography>
                <Chip
                  size="small"
                  label={derivedPriority}
                  color={PRIORITY_COLORS[derivedPriority] || 'default'}
                />
              </Box>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="body2" color="text.secondary">Stage:</Typography>
              <Typography variant="body1" sx={{ fontWeight: 500 }}>
                {LEAD_STATUSES.find(s => s.value === formData.status)?.label || formData.status}
              </Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant="body2" color="text.secondary">Assigned to:</Typography>
              <Typography variant="body1" sx={{ fontWeight: 500 }}>
                {assignee ? `${assignee.firstName} ${assignee.lastName}` : 'No one yet'}
              </Typography>
            </Grid>
            {formData.requirements.amenities.length > 0 && (
              <Grid item xs={12}>
                <Typography variant="body2" color="text.secondary">Amenities:</Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                  {formData.requirements.amenities.map((a) => (
                    <Chip key={a} size="small" variant="outlined" label={a} />
                  ))}
                </Box>
              </Grid>
            )}
          </Grid>
        </Paper>
      </Grid>

      <Grid item xs={12}>
        <Divider />
      </Grid>

      {/* Follow-up */}
      <Grid item xs={12}>
        <FormControlLabel
          control={
            <Switch
              checked={formData.scheduleFollowUp}
              onChange={handleInputChange('scheduleFollowUp')}
              disabled={isLoading}
            />
          }
          label="Set a follow-up"
        />
      </Grid>

      {formData.scheduleFollowUp && (
        <>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Follow-up date and time"
              type="datetime-local"
              value={formData.followUpDate ?
                new Date(formData.followUpDate.getTime() - formData.followUpDate.getTimezoneOffset() * 60000)
                  .toISOString().slice(0, 16) : ''
              }
              onChange={(e) => handleInputChange('followUpDate')(e.target.value ? new Date(e.target.value) : null)}
              disabled={isLoading}
              InputLabelProps={{
                shrink: true,
              }}
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <FormControl fullWidth>
              <InputLabel>How to follow up</InputLabel>
              <Select
                value={formData.followUpType}
                onChange={handleInputChange('followUpType')}
                label="How to follow up"
                disabled={isLoading}
              >
                {FOLLOW_UP_TYPES.map(type => (
                  <MenuItem key={type.value} value={type.value}>
                    {type.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12}>
            <TextField
              fullWidth
              label="What to talk about"
              value={formData.followUpNotes}
              onChange={handleInputChange('followUpNotes')}
              disabled={isLoading}
              multiline
              rows={3}
            />
          </Grid>
        </>
      )}
    </Grid>
  );

  if (initialLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <CircularProgress size={50} />
        <Typography variant="h6" sx={{ ml: 2 }}>Loading...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Breadcrumb */}
      <Breadcrumbs separator={<NavigateNext fontSize="small" />} sx={{ mb: 3 }}>
        <Link
          underline="hover"
          color="inherit"
          sx={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 0.5 }}
          onClick={() => navigate('/leads')}
        >
          <Person fontSize="small" />
          Leads
        </Link>
        <Link
          underline="hover"
          color="inherit"
          sx={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 0.5 }}
          onClick={() => navigate(`/leads/${leadId}`)}
        >
          <ContactPhone fontSize="small" />
          {originalLead?.firstName} {originalLead?.lastName}
        </Link>
        <Typography color="text.primary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <Edit fontSize="small" />
          Edit lead
        </Typography>
      </Breadcrumbs>

      {/* Header */}
      <Box sx={{ mb: 4 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <IconButton onClick={() => navigate(`/leads/${leadId}`)} sx={{ bgcolor: 'action.hover' }}>
              <ArrowBack />
            </IconButton>
            <Box>
              <Typography variant="h4" sx={{ fontWeight: 700 }}>
                Edit lead: {originalLead?.firstName} {originalLead?.lastName}
              </Typography>
              <Typography variant="body1" color="text.secondary">
                Change the details and save.
              </Typography>
            </Box>
          </Box>

          {/* Delete Button */}
          {canAccess.leadManagement() && (
            <Button
              variant="outlined"
              color="error"
              startIcon={<Delete />}
              onClick={() => setDeleteDialogOpen(true)}
            >
              Delete lead
            </Button>
          )}
        </Box>
      </Box>

      <Grid container spacing={3}>
        {/* Stepper */}
        <Grid item xs={12} md={3}>
          <Card sx={{ position: 'sticky', top: 24 }}>
            <CardContent>
              <Stepper activeStep={activeStep} orientation="vertical">
                {STEPS.map((step, index) => (
                  <Step key={step.label}>
                    <StepLabel
                      optional={index === activeStep ? (
                        <Typography variant="caption">{step.description}</Typography>
                      ) : null}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {step.icon}
                        {step.label}
                      </Box>
                    </StepLabel>
                    {index === activeStep && (
                      <StepContent>
                        <Typography variant="body2" color="text.secondary">
                          {step.description}
                        </Typography>
                      </StepContent>
                    )}
                  </Step>
                ))}
              </Stepper>
            </CardContent>
          </Card>
        </Grid>

        {/* Form Content */}
        <Grid item xs={12} md={9}>
          <Card>
            <CardContent sx={{ p: 4 }}>
              {Object.keys(errors).length > 0 && (
                <Alert severity="error" sx={{ mb: 3 }}>
                  Some details are missing or wrong. Fix the fields marked in red.
                </Alert>
              )}

              {/* Step Content */}
              {activeStep === 0 && renderContactInformation()}
              {activeStep === 1 && renderRequirements()}
              {activeStep === 2 && renderSummaryAndFollowUp()}

              {/* Navigation Buttons */}
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
                <Button
                  disabled={activeStep === 0 || isLoading}
                  onClick={handleBack}
                  variant="outlined"
                >
                  Back
                </Button>

                <Box sx={{ display: 'flex', gap: 2 }}>
                  {activeStep < STEPS.length - 1 ? (
                    <Button
                      variant="contained"
                      onClick={handleNext}
                      disabled={isLoading}
                      endIcon={<NavigateNext />}
                    >
                      Next
                    </Button>
                  ) : (
                    <Button
                      variant="contained"
                      onClick={handleUpdate}
                      disabled={isLoading}
                      startIcon={isLoading ? <CircularProgress size={20} /> : <Save />}
                      size="large"
                    >
                      {isLoading ? 'Saving...' : 'Save lead'}
                    </Button>
                  )}
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Warning color="error" />
          Delete this lead?
        </DialogTitle>
        <DialogContent>
          <Typography>
            This removes the lead for good. You cannot get it back.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Lead: <strong>{originalLead?.firstName} {originalLead?.lastName}</strong>
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Keep lead</Button>
          <Button onClick={handleDelete} color="error" variant="contained">
            Delete lead
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default EditLeadPage;
