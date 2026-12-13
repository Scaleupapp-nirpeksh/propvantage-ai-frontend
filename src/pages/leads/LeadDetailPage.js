// File: src/pages/leads/LeadDetailPage.js
// Description: Lead page. Everyday things come first: the stage, the phone
//   number with a Call button, the next follow-up and the call and meeting
//   notes. Details, what they want, and the research and AI calls sit in the
//   tabs after that.
// Location: src/pages/leads/LeadDetailPage.js

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  Button,
  IconButton,
  Avatar,
  Chip,
  Paper,
  Stack,
  Alert,
  CircularProgress,
  Tooltip,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Tab,
  Tabs,
  Breadcrumbs,
  Link,
  List,
  ListItem,
  ListItemAvatar,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  Autocomplete,
} from '@mui/material';
import {
  ArrowBack,
  Edit,
  MoreVert,
  Phone,
  Email,
  WhatsApp,
  Schedule,
  Assignment,
  Person,
  LocationOn,
  Star,
  TrendingUp,
  CheckCircle,
  Message,
  Event,
  Psychology,
  History,
  Add,
  NavigateNext,
  Home,
  ContactPhone,
  InsertComment,
  Refresh,
  Handshake,
  Chat as ChatIcon,
  ShoppingCart,
  SwapHoriz,
  PersonAdd,
} from '@mui/icons-material';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { useSnackbar } from 'notistack';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { leadAPI, aiAPI, leadRegistrationsAPI, userAPI } from '../../services/api';
import { statusLabel } from '../../utils/leadStatusMachine';
import ChangeStageDialog from './ChangeStageDialog';
import LeadEnrichmentCard from '../../components/leads/LeadEnrichmentCard';
import VoiceCallsPanel from '../../components/leads/VoiceCallsPanel';
import { BuyerProfileCard } from '../../components/imported/SourceRecordCards';
import IdentityChecksCard from '../../components/kyc/IdentityChecksCard';
import ChannelPartnerAttributionSummary from '../../components/channel-partners/ChannelPartnerAttributionSummary';
import DevCommissionInvoiceCard from '../../components/leads/DevCommissionInvoiceCard';
import { serverReason } from '../../utils/plainError';
import AddToCalendarButton from '../../components/calendar/AddToCalendarButton';
import WhatsAppButton from '../../components/whatsapp/WhatsAppButton';
import SigningPanel from '../../components/esign/SigningPanel';

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

// Plain names shown for saved values (the saved values stay as they are).
const SOURCE_LABELS = { 'Channel Partner': 'Channel partner', 'Cold Calling': 'Cold calling' };
const PRIORITY_LABELS = { High: 'High', Medium: 'Medium', Low: 'Low', 'Very Low': 'Very low' };
const DIRECTION_LABELS = { Outbound: 'Outgoing', Inbound: 'Incoming' };
const FOLLOW_UP_LABELS = { call: 'Call', email: 'Email', meeting: 'Meeting', text: 'Message', site_visit: 'Site visit', whatsapp: 'WhatsApp' };

const formatCurrency = (amount) => {
  if (!amount) return '₹0';
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(1)} Cr`;
  } else if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(1)} lakh`;
  } else if (amount >= 1000) {
    return `₹${(amount / 1000).toFixed(1)}K`;
  }
  return `₹${amount?.toLocaleString('en-IN') || 0}`;
};

const formatDate = (dateString) => {
  if (!dateString) return 'Not set';
  try {
    return new Date(dateString).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return 'Not set';
  }
};

const getStatusColor = (status) => {
  switch (status?.toLowerCase()) {
    case 'new': return 'default';
    case 'contacted': return 'info';
    case 'qualified': return 'primary';
    case 'site visit scheduled': return 'warning';
    case 'site visit completed': return 'info';
    case 'negotiating': return 'warning';
    case 'booked': return 'success';
    case 'lost': return 'error';
    case 'unqualified': return 'error';
    case 'revived': return 'secondary';
    default: return 'default';
  }
};

const getPriorityColor = (priority) => {
  switch (priority?.toLowerCase()) {
    case 'critical': return 'error';
    case 'high': return 'error';
    case 'medium': return 'warning';
    case 'low': return 'info';
    case 'very low': return 'default';
    default: return 'default';
  }
};

// Human label for the assignee object (handles populated user or bare id).
const userLabel = (u) => {
  if (!u || typeof u !== 'object') return '';
  const name = `${u.firstName || ''} ${u.lastName || ''}`.trim();
  return name || u.email || '';
};

// =============================================================================
// ASSIGN / REASSIGN DIALOG
// =============================================================================

const AssignLeadDialog = ({ open, lead, onClose, onRefresh }) => {
  const { enqueueSnackbar } = useSnackbar();
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [saving, setSaving] = useState(false);

  // Load org members (same robust envelope handling as the lead wizard), then
  // preselect the current assignee. Falls back to the current user if the
  // users endpoint is unavailable.
  useEffect(() => {
    if (!open) return;
    let active = true;
    (async () => {
      setLoadingUsers(true);
      let team = [];
      try {
        const usersRes = await userAPI.getUsers({ limit: 200 });
        const rawUsers =
          usersRes?.data?.data?.users ||
          usersRes?.data?.users ||
          (Array.isArray(usersRes?.data?.data) ? usersRes.data.data : null) ||
          (Array.isArray(usersRes?.data) ? usersRes.data : null) ||
          [];
        team = (Array.isArray(rawUsers) ? rawUsers : [])
          .filter((u) => u && (u._id || u.id))
          .map((u) => ({ _id: u._id || u.id, firstName: u.firstName || '', lastName: u.lastName || '', email: u.email || '', role: u.role || '' }));
      } catch {
        // Non-fatal — keep the current user as the only option below.
      }
      if (!team.length && user) {
        team = [{ _id: user._id || user.id, firstName: user.firstName || '', lastName: user.lastName || '', email: user.email || '', role: user.role || '' }];
      }
      if (!active) return;
      setUsers(team);
      // Preselect the current assignee if present in the list.
      const currentId = lead?.assignedTo?._id || lead?.assignedTo?.id || lead?.assignedTo;
      setSelected(team.find((u) => u._id === currentId) || null);
      setLoadingUsers(false);
    })();
    return () => { active = false; };
  }, [open, lead, user]);

  const handleSave = async () => {
    if (!selected?._id) return;
    try {
      setSaving(true);
      await leadAPI.assignLead(lead._id, selected._id);
      enqueueSnackbar(`Lead assigned to ${userLabel(selected) || 'them'}.`, { variant: 'success' });
      onClose();
      onRefresh();
    } catch (error) {
      enqueueSnackbar(
        serverReason(error, 'We could not assign this lead. Try again.'),
        { variant: 'error' }
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Assign lead</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Autocomplete
            options={users}
            loading={loadingUsers}
            value={selected}
            onChange={(e, value) => setSelected(value)}
            isOptionEqualToValue={(option, value) => option._id === value._id}
            getOptionLabel={(option) => {
              const name = userLabel(option);
              return option.role ? `${name} (${option.role})` : name;
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Assign to"
                placeholder="Choose a team member"
                InputProps={{
                  ...params.InputProps,
                  endAdornment: (
                    <>
                      {loadingUsers ? <CircularProgress color="inherit" size={16} /> : null}
                      {params.InputProps.endAdornment}
                    </>
                  ),
                }}
              />
            )}
          />
          {lead?.assignedTo && (
            <Typography variant="caption" color="text.secondary">
              Now with: {userLabel(lead.assignedTo) || 'Not known'}
            </Typography>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          onClick={handleSave}
          variant="contained"
          disabled={!selected?._id || saving}
          startIcon={saving ? <CircularProgress size={16} /> : null}
        >
          Assign lead
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// =============================================================================
// LEAD HEADER COMPONENT (top bar)
// =============================================================================

const LeadHeader = ({ lead, onRefresh, isLoading }) => {
  const { canAccess } = useAuth();
  const { openEntityConversation } = useChat();
  const navigate = useNavigate();
  const [anchorEl, setAnchorEl] = useState(null);
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);

  const handleMenuClick = (event) => setAnchorEl(event.currentTarget);
  const handleMenuClose = () => setAnchorEl(null);

  const canManage = canAccess.leadManagement();

  return (
    <Paper sx={{ p: { xs: 2, sm: 3 }, mb: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flex: 1, minWidth: 0 }}>
          <Avatar sx={{ width: 56, height: 56, bgcolor: 'primary.main', fontSize: '1.25rem', display: { xs: 'none', sm: 'flex' } }}>
            {lead?.firstName?.charAt(0)}{lead?.lastName?.charAt(0)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h5" sx={{ fontWeight: 700, mb: 0.5, wordBreak: 'break-word' }}>
              {lead?.firstName} {lead?.lastName}
            </Typography>

            {/* Stage first, then priority and how they came */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Chip
                label={statusLabel(lead?.status) || 'Not set'}
                color={getStatusColor(lead?.status)}
                size="small"
              />
              {['Site Visit Completed'].includes(lead?.status) && (lead?.statusChangedAt || lead?.updatedAt) && (() => {
                const days = Math.max(0, Math.floor((Date.now() - new Date(lead.statusChangedAt || lead.updatedAt).getTime()) / 86400000));
                const color = days >= 10 ? 'error' : days >= 5 ? 'warning' : days >= 2 ? 'info' : 'success';
                const label = days === 0 ? 'Visited today' : `${days} days since visit`;
                const tip = 'Days since the site visit. The lead has not moved ahead.';
                return (
                  <Tooltip title={tip}>
                    <Chip label={label} color={color} size="small" variant="outlined" />
                  </Tooltip>
                );
              })()}
              {lead?.priority && (
                <Chip
                  label={`${PRIORITY_LABELS[lead.priority] || lead.priority} priority`}
                  color={getPriorityColor(lead.priority)}
                  size="small"
                  variant="outlined"
                />
              )}
              <Chip
                label={lead?.attribution?.source
                  ? `From ${lead.attribution.source}${lead.attribution.campaign ? ` · ${lead.attribution.campaign}` : ''}`
                  : SOURCE_LABELS[lead?.source] || lead?.source || 'Source not set'}
                size="small"
                variant="outlined"
              />
            </Box>
          </Box>
        </Box>

        {/* Small actions */}
        <Box sx={{ display: 'flex', flexShrink: 0 }}>
          <Tooltip title="Chat about this lead">
            <IconButton onClick={async () => {
              try {
                const conv = await openEntityConversation('Lead', lead?._id);
                if (conv?._id) navigate(`/chat/${conv._id}`);
              } catch { /* ignore */ }
            }}>
              <ChatIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title="Refresh">
            <span>
              <IconButton onClick={() => onRefresh()} disabled={isLoading}>
                <Refresh />
              </IconButton>
            </span>
          </Tooltip>
          {canManage && (
            <IconButton onClick={handleMenuClick} aria-label="More actions">
              <MoreVert />
            </IconButton>
          )}

          <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleMenuClose}>
            <MenuItem onClick={() => { handleMenuClose(); navigate(`/leads/${lead._id}/edit`); }}>
              <ListItemIcon><Edit fontSize="small" /></ListItemIcon>
              <ListItemText>Edit lead</ListItemText>
            </MenuItem>
            <MenuItem onClick={() => { handleMenuClose(); setStatusDialogOpen(true); }}>
              <ListItemIcon><SwapHoriz fontSize="small" /></ListItemIcon>
              <ListItemText>Change stage</ListItemText>
            </MenuItem>
            <MenuItem onClick={() => { handleMenuClose(); setAssignDialogOpen(true); }}>
              <ListItemIcon><PersonAdd fontSize="small" /></ListItemIcon>
              <ListItemText>Assign lead</ListItemText>
            </MenuItem>
          </Menu>
        </Box>
      </Box>

      {/* Phone with Call, then the everyday actions */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', mt: 2 }}>
        {lead?.phone ? (
          <>
            <Typography variant="h6" sx={{ fontWeight: 600 }}>{lead.phone}</Typography>
            <Button
              variant="contained"
              startIcon={<Phone />}
              component="a"
              href={`tel:${lead.phone}`}
            >
              Call
            </Button>
          </>
        ) : (
          <Typography variant="body2" color="text.secondary">No phone number</Typography>
        )}

        {/* WhatsApp opens with a ready message; the person presses Send. */}
        {lead?._id && (
          <WhatsAppButton type="lead" id={lead._id} onPrepared={() => onRefresh({ silent: true })} />
        )}

        {/* A lead sent by a channel partner and already accepted or refused:
            tell the channel partner on WhatsApp. */}
        {lead?._id && lead?.sourceProspect && lead?.status && lead.status !== 'pending' && (
          <WhatsAppButton
            type="cp_registration"
            id={lead._id}
            label="Message the channel partner"
            variant="text"
          />
        )}

        {canManage && (
          <Button variant="outlined" startIcon={<SwapHoriz />} onClick={() => setStatusDialogOpen(true)}>
            Change stage
          </Button>
        )}

        {/* "New booking": only for people who can make a booking, and only
            while the lead is still open. /sales/create?leadId= fills in the
            customer and the channel partner from this lead. */}
        {canAccess.salesPipeline() && lead?.status &&
          !['pending', 'Booked', 'Lost'].includes(lead.status) && (
          <Button
            variant="outlined"
            color="success"
            startIcon={<ShoppingCart />}
            onClick={() => navigate(`/sales/create?leadId=${lead._id}`)}
          >
            New booking
          </Button>
        )}
      </Box>

      {lead?.email && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1.5 }}>
          <Email fontSize="small" color="action" />
          <Link href={`mailto:${lead.email}`} variant="body2" underline="hover" sx={{ wordBreak: 'break-all' }}>
            {lead.email}
          </Link>
        </Box>
      )}

      <ChangeStageDialog
        open={statusDialogOpen}
        lead={lead}
        onClose={() => setStatusDialogOpen(false)}
        onRefresh={() => onRefresh()}
      />
      <AssignLeadDialog
        open={assignDialogOpen}
        lead={lead}
        onClose={() => setAssignDialogOpen(false)}
        onRefresh={() => onRefresh()}
      />
    </Paper>
  );
};

// =============================================================================
// TIPS FOR THIS LEAD — shown only when the tips service gives real tips
// =============================================================================

const tipList = (value) => (Array.isArray(value) ? value.filter((t) => typeof t === 'string' && t.trim()) : []);

const AIInsights = ({ lead }) => {
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchInsights = useCallback(async () => {
    try {
      setLoading(true);
      const response = await aiAPI.getLeadInsights(lead._id);
      const data = response.data?.insights || response.data?.data || response.data;
      setInsights(data && typeof data === 'object' ? data : null);
    } catch (error) {
      // No tips is better than made-up tips: hide the block.
      setInsights(null);
    } finally {
      setLoading(false);
    }
  }, [lead._id]);

  useEffect(() => {
    if (lead._id) {
      fetchInsights();
    }
  }, [fetchInsights, lead._id]);

  const talkingPoints = tipList(insights?.talkingPoints);
  const objectionHandling = tipList(insights?.objectionHandling);
  const nextBestActions = tipList(insights?.nextBestActions);

  if (talkingPoints.length + objectionHandling.length + nextBestActions.length === 0) {
    return null;
  }

  const sections = [
    { title: 'What to talk about', items: talkingPoints, icon: <Star color="primary" fontSize="small" /> },
    { title: 'If they have doubts', items: objectionHandling, icon: <CheckCircle color="success" fontSize="small" /> },
    { title: 'What to do next', items: nextBestActions, icon: <TrendingUp color="warning" fontSize="small" /> },
  ].filter((section) => section.items.length > 0);

  return (
    <Grid item xs={12}>
      <Card>
        <CardContent>
          <Typography variant="h6" sx={{ fontWeight: 600, mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
            <Psychology color="primary" />
            Tips for this lead
          </Typography>

          {sections.map((section) => (
            <Box key={section.title} sx={{ mb: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                {section.title}
              </Typography>
              <List dense>
                {section.items.map((item, index) => (
                  <ListItem key={index}>
                    <ListItemIcon>{section.icon}</ListItemIcon>
                    <ListItemText primary={item} />
                  </ListItem>
                ))}
              </List>
            </Box>
          ))}

          <Button
            variant="outlined"
            startIcon={<Refresh />}
            onClick={fetchInsights}
            disabled={loading}
            size="small"
          >
            {loading ? 'Preparing...' : 'Get new tips'}
          </Button>
        </CardContent>
      </Card>
    </Grid>
  );
};

// =============================================================================
// OVERVIEW TAB — lead-management essentials + CP percentage card + AI insights
// =============================================================================

const LeadOverview = ({ lead }) => {
  return (
    <Grid container spacing={3}>
      {/* Lead Management */}
      <Grid item xs={12} md={6}>
        <Card sx={{ height: '100%' }}>
          <CardContent>
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
              <Assignment color="primary" />
              About this lead
            </Typography>
            <Stack spacing={2}>
              <Box>
                <Typography variant="body2" color="text.secondary">Assigned to</Typography>
                {lead?.assignedTo ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
                    <Avatar sx={{ width: 24, height: 24, fontSize: '0.75rem' }}>
                      {lead?.assignedTo?.firstName?.charAt(0)}
                    </Avatar>
                    <Typography variant="body1" sx={{ fontWeight: 500 }}>
                      {userLabel(lead.assignedTo) || 'Not known'}
                    </Typography>
                  </Box>
                ) : (
                  <Typography variant="body1" color="text.secondary">Unassigned</Typography>
                )}
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">Added on</Typography>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {formatDate(lead?.createdAt)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">Last changed</Typography>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {formatDate(lead?.updatedAt)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">Source</Typography>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {SOURCE_LABELS[lead?.source] || lead?.source || 'Not set'}
                </Typography>
                {(lead?.sourceDetail?.text || lead?.sourceDetail?.management?.contactName || lead?.sourceDetail?.management?.note) && (
                  <Typography variant="body2" color="text.secondary">
                    {[lead.sourceDetail.text, lead.sourceDetail.management?.contactName, lead.sourceDetail.management?.note].filter(Boolean).join(' - ')}
                  </Typography>
                )}
              </Box>
            </Stack>
          </CardContent>
        </Card>
      </Grid>

      {/* Channel Partner — the ONLY place CP appears now */}
      <Grid item xs={12} md={6}>
        <Card sx={{ height: '100%' }}>
          <CardContent>
            <Typography
              variant="h6"
              sx={{ fontWeight: 600, mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}
            >
              <Handshake color="primary" />
              Channel partner
            </Typography>
            <ChannelPartnerAttributionSummary attribution={lead?.channelPartnerAttribution} />
          </CardContent>
        </Card>
      </Grid>

      {/* Buyer profile, KYC and co-applicants — renders only when the client has them */}
      {(lead?.profile?.company || lead?.profile?.category || lead?.profile?.dateOfBirth || lead?.kyc?.pan || lead?.kyc?.aadhaarLast4 || lead?.coApplicants?.length > 0 || lead?.address || lead?.lostReason) && (
        <Grid item xs={12}>
          <BuyerProfileCard lead={lead} />
        </Grid>
      )}

      {/* Identity checks: PAN, Aadhaar and GST for the buyer and co-applicants */}
      {lead?._id && (
        <Grid item xs={12}>
          <IdentityChecksCard subject={{ type: 'lead', id: lead._id }} />
        </Grid>
      )}

      {/* Tips: the block shows only when there are real tips */}
      <AIInsights lead={lead} />

      {/* SP5+ — Commission Invoices submitted by the CP for this lead.
          The card auto-hides if there are no invoices, so direct dev leads
          (no CP attribution) get no empty card. */}
      <Grid item xs={12}>
        <DevCommissionInvoiceCard leadId={lead?._id} />
      </Grid>

      {/* Sign documents sent from this lead (booking application, letters, any PDF) */}
      {lead?._id && (
        <Grid item xs={12}>
          <SigningPanel linkedKind="lead" linkedId={lead._id} />
        </Grid>
      )}

      {/* Additional Notes */}
      {lead?.notes && (
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ fontWeight: 600, mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                <InsertComment color="primary" />
                Notes
              </Typography>
              <Typography variant="body1">{lead.notes}</Typography>
            </CardContent>
          </Card>
        </Grid>
      )}
    </Grid>
  );
};

// =============================================================================
// PROPERTY REQUIREMENTS TAB
// =============================================================================

const PropertyRequirements = ({ lead }) => {
  // Read from the actual Lead.requirements shape ({timeline, unitType, floor,
  // facing, amenities, specialRequirements}) + top-level .budget / .project.
  const TIMELINE_LABELS = {
    'immediate': 'Within 1 month',
    '1-3_months': '1–3 months',
    '3-6_months': '3–6 months',
    '6-12_months': '6–12 months',
    '12+_months': '12+ months',
  };
  const FLOOR_LABELS = { low: 'Lower floors', medium: 'Middle floors', high: 'Higher floors', any: 'Any' };
  const r = lead?.requirements || {};
  const hasBudget = lead?.budget?.min || lead?.budget?.max;

  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Card>
          <CardContent>
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
              <Home color="primary" />
              Requirements
            </Typography>
            <Grid container spacing={3}>
              <Grid item xs={12} md={4}>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Budget
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 600 }}>
                  {hasBudget
                    ? `${formatCurrency(lead.budget.min || 0)} – ${formatCurrency(lead.budget.max || 0)}`
                    : 'Not set'}
                </Typography>
                {lead?.budget?.currency && hasBudget && (
                  <Typography variant="caption" color="text.secondary">
                    {lead.budget.currency}
                  </Typography>
                )}
              </Grid>
              <Grid item xs={12} md={4}>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Unit type
                </Typography>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {r.unitType || 'Not set'}
                </Typography>
              </Grid>
              <Grid item xs={12} md={4}>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Project
                </Typography>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {lead?.project?.name || '—'}
                </Typography>
              </Grid>
              <Grid item xs={12} md={4}>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Plans to buy
                </Typography>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {r.timeline ? (TIMELINE_LABELS[r.timeline] || r.timeline) : 'Not set'}
                </Typography>
              </Grid>
              <Grid item xs={12} md={4}>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Floor
                </Typography>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {r.floor?.preference && r.floor.preference !== 'any'
                    ? (FLOOR_LABELS[r.floor.preference] || r.floor.preference)
                    : 'Any'}
                  {r.floor?.specific ? ` (floor ${r.floor.specific})` : ''}
                </Typography>
              </Grid>
              <Grid item xs={12} md={4}>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Facing
                </Typography>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  {r.facing && r.facing !== 'Any' ? r.facing : 'Any'}
                </Typography>
              </Grid>
              <Grid item xs={12} md={4}>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  Amenities they want
                </Typography>
                {Array.isArray(r.amenities) && r.amenities.length > 0 ? (
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    {r.amenities.map((a, i) => (
                      <Chip key={i} label={a} color="primary" size="small" variant="outlined" />
                    ))}
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">Not set</Typography>
                )}
              </Grid>
              {r.specialRequirements && (
                <Grid item xs={12}>
                  <Typography variant="body2" color="text.secondary" gutterBottom>
                    Other needs
                  </Typography>
                  <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap' }}>
                    {r.specialRequirements}
                  </Typography>
                </Grid>
              )}
            </Grid>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
};

// =============================================================================
// INTERACTIONS (nested inside the Follow-up tab)
// =============================================================================

const Interactions = ({ lead }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [interactions, setInteractions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [addingInteraction, setAddingInteraction] = useState(false);
  const [newInteraction, setNewInteraction] = useState({
    type: 'Call',
    content: '',
    outcome: '',
  });

  const fetchInteractions = useCallback(async () => {
    try {
      setLoading(true);
      const response = await leadAPI.getInteractions(lead._id);

      let interactionData = [];
      if (response.data.success && response.data.data) {
        interactionData = response.data.data.interactions || response.data.data || [];
      } else if (response.data.data) {
        interactionData = response.data.data;
      } else if (Array.isArray(response.data)) {
        interactionData = response.data;
      }

      setInteractions(interactionData);
    } catch (error) {
      // 404 (none yet) / 403 (no access) / network — all degrade to empty list.
      setInteractions([]);
    } finally {
      setLoading(false);
    }
  }, [lead._id]);

  useEffect(() => {
    fetchInteractions();
  }, [fetchInteractions]);

  const handleAddInteraction = async () => {
    try {
      setAddingInteraction(true);

      if (!newInteraction.content.trim()) {
        enqueueSnackbar('Write what was said before saving.', { variant: 'warning' });
        return;
      }

      const interactionPayload = {
        type: newInteraction.type,
        content: newInteraction.content.trim(),
        outcome: newInteraction.outcome.trim(),
        direction: 'Outbound',
      };

      await leadAPI.addInteraction(lead._id, interactionPayload);

      setNewInteraction({ type: 'Call', content: '', outcome: '' });
      fetchInteractions();
    } catch (error) {
      enqueueSnackbar(serverReason(error, 'We could not save this note. Try again.'), { variant: 'error' });
    } finally {
      setAddingInteraction(false);
    }
  };

  const getInteractionIcon = (type) => {
    switch (type?.toLowerCase()) {
      case 'call': return <Phone />;
      case 'email': return <Email />;
      case 'whatsapp': return <WhatsApp />;
      case 'meeting': return <Event />;
      case 'site visit': return <LocationOn />;
      default: return <Message />;
    }
  };

  return (
    <Grid container spacing={3}>
      {/* Add New Interaction */}
      <Grid item xs={12}>
        <Card>
          <CardContent>
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 2 }}>
              Add a call or meeting note
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} md={3}>
                <FormControl fullWidth size="small">
                  <InputLabel>Type</InputLabel>
                  <Select
                    value={newInteraction.type}
                    onChange={(e) => setNewInteraction(prev => ({ ...prev, type: e.target.value }))}
                    label="Type"
                  >
                    <MenuItem value="Call">Phone call</MenuItem>
                    <MenuItem value="Email">Email</MenuItem>
                    <MenuItem value="WhatsApp">WhatsApp</MenuItem>
                    <MenuItem value="Site Visit">Site visit</MenuItem>
                    <MenuItem value="Meeting">Meeting</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  size="small"
                  label="What was said"
                  value={newInteraction.content}
                  onChange={(e) => setNewInteraction(prev => ({ ...prev, content: e.target.value }))}
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <TextField
                  fullWidth
                  size="small"
                  label="Result"
                  value={newInteraction.outcome}
                  onChange={(e) => setNewInteraction(prev => ({ ...prev, outcome: e.target.value }))}
                />
              </Grid>
              <Grid item xs={12} md={2}>
                <Button
                  fullWidth
                  variant="contained"
                  onClick={handleAddInteraction}
                  disabled={addingInteraction || !newInteraction.content.trim()}
                  startIcon={addingInteraction ? <CircularProgress size={16} /> : <Add />}
                >
                  Add note
                </Button>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>

      {/* Interactions History */}
      <Grid item xs={12}>
        <Card>
          <CardContent>
            <Typography variant="h6" sx={{ fontWeight: 600, mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
              <History color="primary" />
              Calls and meetings ({interactions.length})
            </Typography>

            {loading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
                <CircularProgress />
                <Typography variant="body2" sx={{ ml: 2 }}>
                  Loading...
                </Typography>
              </Box>
            ) : interactions.length === 0 ? (
              <Alert severity="info">
                No calls or meetings yet. Add the first note above.
              </Alert>
            ) : (
              <List>
                {interactions.map((interaction, index) => (
                  <React.Fragment key={interaction._id || index}>
                    <ListItem alignItems="flex-start">
                      <ListItemAvatar>
                        <Avatar sx={{ bgcolor: 'primary.main' }}>
                          {getInteractionIcon(interaction.type)}
                        </Avatar>
                      </ListItemAvatar>
                      <ListItemText
                        primary={
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                              {interaction.type}
                            </Typography>
                            {interaction.outcome && (
                              <Chip label={interaction.outcome} size="small" color="info" variant="outlined" />
                            )}
                            {interaction.direction && (
                              <Chip
                                label={DIRECTION_LABELS[interaction.direction] || interaction.direction}
                                size="small"
                                color={interaction.direction === 'Inbound' ? 'success' : 'default'}
                                variant="outlined"
                              />
                            )}
                          </Box>
                        }
                        secondary={
                          <Box>
                            <Typography variant="body2" sx={{ mb: 0.5 }}>
                              {interaction.content || interaction.notes || 'No details'}
                            </Typography>
                            {(interaction.location || interaction.attendedBy) && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                {[interaction.location && `At ${interaction.location}`, interaction.attendedBy && `Attended by ${interaction.attendedBy}`].filter(Boolean).join(' • ')}
                              </Typography>
                            )}
                            <Typography variant="caption" color="text.secondary">
                              {formatDate(interaction.occurredAt || interaction.createdAt)} • By {
                                interaction.user?.firstName
                                  ? `${interaction.user.firstName} ${interaction.user.lastName || ''}`
                                  : interaction.createdBy?.firstName
                                    ? `${interaction.createdBy.firstName} ${interaction.createdBy.lastName || ''}`
                                    : 'Not known'
                              }
                            </Typography>
                          </Box>
                        }
                      />
                    </ListItem>
                    {index < interactions.length - 1 && <Divider variant="inset" component="li" />}
                  </React.Fragment>
                ))}
              </List>
            )}
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
};

// =============================================================================
// FOLLOW-UP TAB (follow-up management + nested interactions)
// =============================================================================

const FollowUpManagement = ({ lead, onRefresh, openScheduleOnLoad = false }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [followUpDialog, setFollowUpDialog] = useState(openScheduleOnLoad);
  const [newFollowUp, setNewFollowUp] = useState({
    date: new Date(),
    type: 'call',
    notes: '',
  });

  const handleScheduleFollowUp = async () => {
    try {
      await leadAPI.updateLead(lead._id, {
        followUpSchedule: {
          nextFollowUpDate: newFollowUp.date,
          followUpType: newFollowUp.type,
          notes: newFollowUp.notes,
        }
      });

      setFollowUpDialog(false);
      enqueueSnackbar('Follow-up saved.', { variant: 'success' });
      onRefresh();
    } catch (error) {
      console.error('Error scheduling follow-up:', error);
      enqueueSnackbar(serverReason(error, 'We could not save this follow-up. Try again.'), { variant: 'error' });
    }
  };

  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Card>
          <CardContent>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}>
                <Schedule color="primary" />
                Follow-up
              </Typography>
              <Button
                variant="contained"
                startIcon={<Schedule />}
                onClick={() => setFollowUpDialog(true)}
              >
                Set follow-up
              </Button>
            </Box>

            {/* Current Follow-up Status */}
            {lead?.followUpSchedule?.nextFollowUpDate ? (
              <Alert
                severity={lead.followUpSchedule.isOverdue ? 'error' : 'info'}
                sx={{ mb: 2 }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                  {lead.followUpSchedule.isOverdue ? 'Follow-up overdue' : 'Next follow-up'}
                </Typography>
                <Typography variant="body2">
                  {FOLLOW_UP_LABELS[lead.followUpSchedule.followUpType] || lead.followUpSchedule.followUpType} on {formatDate(lead.followUpSchedule.nextFollowUpDate)}
                </Typography>
                {lead.followUpSchedule.notes && (
                  <Typography variant="body2" sx={{ mt: 1 }}>
                    Notes: {lead.followUpSchedule.notes}
                  </Typography>
                )}
                {!['Booked', 'Lost', 'pending'].includes(lead.status) && (
                  <Box sx={{ mt: 1.5 }}>
                    <AddToCalendarButton type="lead" id={lead._id} />
                  </Box>
                )}
              </Alert>
            ) : (
              <Alert severity="warning">
                No follow-up set for this lead.
              </Alert>
            )}
          </CardContent>
        </Card>
      </Grid>

      {/* Interactions — nested in the same tab */}
      <Grid item xs={12}>
        <Interactions lead={lead} />
      </Grid>

      {/* Schedule Follow-up Dialog */}
      <Dialog open={followUpDialog} onClose={() => setFollowUpDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Set follow-up</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <LocalizationProvider dateAdapter={AdapterDateFns}>
                <DateTimePicker
                  label="Follow-up date and time"
                  value={newFollowUp.date}
                  onChange={(value) => setNewFollowUp(prev => ({ ...prev, date: value }))}
                  renderInput={(params) => <TextField {...params} fullWidth />}
                />
              </LocalizationProvider>
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>How to follow up</InputLabel>
                <Select
                  value={newFollowUp.type}
                  onChange={(e) => setNewFollowUp(prev => ({ ...prev, type: e.target.value }))}
                  label="How to follow up"
                >
                  <MenuItem value="call">Phone call</MenuItem>
                  <MenuItem value="email">Email</MenuItem>
                  <MenuItem value="meeting">Meeting</MenuItem>
                  <MenuItem value="text">Message</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Notes"
                value={newFollowUp.notes}
                onChange={(e) => setNewFollowUp(prev => ({ ...prev, notes: e.target.value }))}
                multiline
                rows={3}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFollowUpDialog(false)}>Cancel</Button>
          <Button onClick={handleScheduleFollowUp} variant="contained">Save follow-up</Button>
        </DialogActions>
      </Dialog>
    </Grid>
  );
};

// =============================================================================
// MAIN LEAD DETAIL PAGE COMPONENT
// =============================================================================

const LeadDetailPage = () => {
  const { leadId } = useParams();
  const navigate = useNavigate();
  const { checkPerm } = useAuth();

  // State management
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // Opened from the leads list "Schedule Follow-up" action: /leads/:id?tab=followup&schedule=1
  const [searchParams] = useSearchParams();
  // The follow-up tab is the first tab, so it opens by default; ?schedule=1 also opens the dialog.
  const openFollowUp = searchParams.get('tab') === 'followup';
  const [activeTab, setActiveTab] = useState(0);

  // SP4: proposal decision state
  const [proposalRejectMode, setProposalRejectMode] = useState(false);
  const [proposalRejectNote, setProposalRejectNote] = useState('');
  const [proposalBusy, setProposalBusy] = useState(false);
  const [proposalError, setProposalError] = useState('');

  // Fetch lead data
  const fetchLead = useCallback(async (opts = {}) => {
    const { silent = false } = opts;
    try {
      if (!silent) {
        setLoading(true);
        setError(null);
      }

      const response = await leadAPI.getLead(leadId);

      let leadData;
      if (response.data.data) {
        leadData = response.data.data;
      } else if (response.data.lead) {
        leadData = response.data.lead;
      } else {
        leadData = response.data;
      }

      setLead(leadData);

    } catch (error) {
      console.error('❌ Error fetching lead:', error);
      if (!silent) {
        setError('We could not load this lead. Check your internet and try again.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [leadId]);

  // Initial data load
  useEffect(() => {
    if (leadId) {
      fetchLead();
    }
  }, [fetchLead, leadId]);

  // Poll while AI enrichment is running.
  // Depends on `lead` (not just the status string) on purpose: each silent
  // refetch replaces the `lead` reference, re-running this effect to schedule
  // the next poll. It self-terminates once the status becomes terminal.
  useEffect(() => {
    const status = lead?.enrichment?.status;
    if (status === 'pending' || status === 'researching') {
      const timer = setTimeout(() => fetchLead({ silent: true }), 5000);
      return () => clearTimeout(timer);
    }
  }, [lead, fetchLead]);

  const handleTabChange = (event, newValue) => {
    setActiveTab(newValue);
  };

  // SP4: accept / reject CP-proposed status change
  const handleProposalDecision = async (action, note) => {
    setProposalBusy(true);
    setProposalError('');
    try {
      await leadRegistrationsAPI.decideProposal(leadId, { action, note: note || undefined });
      setProposalRejectMode(false);
      setProposalRejectNote('');
      await fetchLead({ silent: true });
    } catch (err) {
      setProposalError(serverReason(err, 'We could not save your answer. Try again.'));
    } finally {
      setProposalBusy(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <CircularProgress size={50} />
        <Typography variant="h6" sx={{ ml: 2 }}>
          Loading lead...
        </Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={fetchLead}>
            Try again
          </Button>
        }
      >
        {error}
      </Alert>
    );
  }

  if (!lead) {
    return (
      <Alert severity="warning">
        We could not find this lead.
      </Alert>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Breadcrumb Navigation */}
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
        <Typography color="text.primary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <ContactPhone fontSize="small" />
          {lead.firstName} {lead.lastName}
        </Typography>
      </Breadcrumbs>

      {/* Back Button */}
      <Box sx={{ mb: 3 }}>
        <Button
          startIcon={<ArrowBack />}
          onClick={() => navigate('/leads')}
          variant="outlined"
        >
          Back to leads
        </Button>
      </Box>

      {/* SP4: CP-proposed status banner (kept — distinct, actionable element) */}
      {lead.proposedStatusChange && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          <Box>
            {(() => {
              const partner = lead.channelPartnerAttribution?.partners?.[0];
              const agent = partner?.agentUser;
              const agentName = agent && typeof agent === 'object'
                ? `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || agent.email
                : 'An agent';
              const cpOrg = (partner?.channelPartner && typeof partner.channelPartner === 'object'
                ? partner.channelPartner.firmName : null) || lead.cpOrgName || 'a channel partner';
              return (
                <Typography variant="body2" sx={{ mb: 1 }}>
                  <strong>{agentName}</strong> from <strong>{cpOrg}</strong> wants to move this lead to <strong>{statusLabel(lead.proposedStatusChange.status)}</strong>.
                </Typography>
              );
            })()}
            {lead.proposedStatusChange.note && (
              <Typography variant="body2" sx={{ mb: 1 }}>
                Note: {lead.proposedStatusChange.note}
              </Typography>
            )}
            {proposalError && (
              <Typography variant="body2" color="error" sx={{ mb: 1 }}>{proposalError}</Typography>
            )}
            {checkPerm && checkPerm('leads:update') && (
              !proposalRejectMode ? (
                <Stack direction="row" spacing={1}>
                  <Button size="small" variant="contained" color="success"
                    onClick={() => handleProposalDecision('accept')} disabled={proposalBusy}>
                    Yes, move it
                  </Button>
                  <Button size="small" variant="outlined" color="error"
                    onClick={() => setProposalRejectMode(true)} disabled={proposalBusy}>
                    No, keep it here
                  </Button>
                </Stack>
              ) : (
                <Box>
                  <TextField fullWidth size="small" multiline minRows={2} sx={{ mt: 1, mb: 1 }}
                    placeholder="Reason (optional)"
                    value={proposalRejectNote} onChange={(e) => setProposalRejectNote(e.target.value)} />
                  <Stack direction="row" spacing={1}>
                    <Button size="small" variant="contained" color="error"
                      onClick={() => handleProposalDecision('reject', proposalRejectNote)} disabled={proposalBusy}>
                      Do not move
                    </Button>
                    <Button size="small" onClick={() => { setProposalRejectMode(false); setProposalRejectNote(''); }} disabled={proposalBusy}>
                      Go back
                    </Button>
                  </Stack>
                </Box>
              )
            )}
          </Box>
        </Alert>
      )}

      {/* Top bar */}
      <LeadHeader
        lead={lead}
        onRefresh={fetchLead}
        isLoading={loading}
      />

      {/* Tabs: everyday work first */}
      <Paper sx={{ mb: 3 }}>
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab label="Follow-up and notes" />
          <Tab label="About" />
          <Tab label="Requirements" />
          <Tab label="Research and AI calls" />
        </Tabs>
      </Paper>

      {/* Tab Content */}
      {activeTab === 0 && (
        <FollowUpManagement
          lead={lead}
          onRefresh={fetchLead}
          openScheduleOnLoad={openFollowUp && searchParams.get('schedule') === '1'}
        />
      )}
      {activeTab === 1 && <LeadOverview lead={lead} />}
      {activeTab === 2 && <PropertyRequirements lead={lead} />}
      {activeTab === 3 && (
        <Stack spacing={3}>
          {/* Short note prepared from the web links */}
          <LeadEnrichmentCard lead={lead} onRefresh={() => fetchLead({ silent: true })} />
          {/* AI calls: place a call and read what was said */}
          <VoiceCallsPanel lead={lead} onLeadChanged={() => fetchLead({ silent: true })} />
        </Stack>
      )}
    </Box>
  );
};

export default LeadDetailPage;
