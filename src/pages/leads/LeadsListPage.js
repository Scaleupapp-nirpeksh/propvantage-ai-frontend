import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box, Avatar, Chip, IconButton, Tooltip, Menu, MenuItem,
  ListItemIcon, ListItemText, Divider, Alert, Typography, Button, Collapse,
  useTheme, useMediaQuery,
} from '@mui/material';
import {
  Add, Phone, Email, Visibility, Edit, Warning,
  Person, Refresh, Event, LocationOn, MoreVert, ExpandMore, ExpandLess,
} from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { leadAPI, projectAPI, channelPartnerAPI } from '../../services/api';
import { PageHeader, FilterBar, DataTable, StatusChip } from '../../components/common';
import { LEAD_STATUS, LEAD_PRIORITY } from '../../constants/statusConfig';
import { LEAD_SCORE_HELP } from '../../utils/leadForm';

// Constants
const LEAD_STATUSES = Object.keys(LEAD_STATUS);
const LEAD_SOURCES = [
  'Channel Partner', 'Management', 'Direct', 'Referral', 'Marketing', 'Cold Calling',
];
const PRIORITIES = ['High', 'Medium', 'Low', 'Very Low'];
// Plain names shown for lead sources (the saved values stay as they are).
const SOURCE_LABELS = { 'Channel Partner': 'Channel partner', 'Cold Calling': 'Cold calling' };
const FOLLOW_UP_LABELS = { call: 'Call', email: 'Email', meeting: 'Meeting', text: 'Message', whatsapp: 'WhatsApp', site_visit: 'Site visit' };
// The filters that are always on show, and the ones behind "More filters".
const MAIN_FILTERS = ['search', 'status'];
const MORE_FILTERS = ['priority', 'source', 'project', 'channelPartner'];

// The score with a short note saying what the number means.
const ScoreChip = ({ score }) => (
  <Tooltip title={LEAD_SCORE_HELP} enterTouchDelay={0}>
    <Chip label={`Score ${score || 0}`} size="small" sx={{ fontWeight: 600 }} />
  </Tooltip>
);

// Helpers
const getTimeAgo = (date) => {
  if (!date) return 'Never';
  const diffMs = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(diffMs / 3600000);
  const days = Math.floor(diffMs / 86400000);
  if (mins < 60) return `${mins} min ago`;
  if (hrs < 24) return `${hrs} hr ago`;
  return `${days} days ago`;
};

// Lead Action Menu (reused for both desktop and mobile)
const LeadActionMenu = ({ lead, anchorEl, onClose, onAction }) => (
  <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={onClose} onClick={(e) => e.stopPropagation()}>
    <MenuItem onClick={() => { onAction('view', lead); onClose(); }}>
      <ListItemIcon><Visibility fontSize="small" /></ListItemIcon>
      <ListItemText>Open lead</ListItemText>
    </MenuItem>
    <MenuItem onClick={() => { onAction('call', lead); onClose(); }}>
      <ListItemIcon><Phone fontSize="small" /></ListItemIcon>
      <ListItemText>Call</ListItemText>
    </MenuItem>
    <MenuItem onClick={() => { onAction('email', lead); onClose(); }}>
      <ListItemIcon><Email fontSize="small" /></ListItemIcon>
      <ListItemText>Send email</ListItemText>
    </MenuItem>
    <MenuItem onClick={() => { onAction('schedule', lead); onClose(); }}>
      <ListItemIcon><Event fontSize="small" /></ListItemIcon>
      <ListItemText>Set follow-up</ListItemText>
    </MenuItem>
    <Divider />
    <MenuItem onClick={() => { onAction('edit', lead); onClose(); }}>
      <ListItemIcon><Edit fontSize="small" /></ListItemIcon>
      <ListItemText>Edit lead</ListItemText>
    </MenuItem>
  </Menu>
);

// Mobile card renderer for DataTable
const LeadMobileCard = ({ lead, onAction }) => {
  const [anchorEl, setAnchorEl] = useState(null);

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', minWidth: 0 }}>
          <Avatar sx={{ width: 36, height: 36, bgcolor: 'primary.main', fontSize: '0.813rem' }}>
            {lead.firstName?.charAt(0)}{lead.lastName?.charAt(0)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }} noWrap>
              {lead.firstName} {lead.lastName}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {lead.phone}
            </Typography>
          </Box>
        </Box>
        <IconButton size="small" onClick={(e) => { e.stopPropagation(); setAnchorEl(e.currentTarget); }}>
          <MoreVert fontSize="small" />
        </IconButton>
        <LeadActionMenu lead={lead} anchorEl={anchorEl} onClose={() => setAnchorEl(null)} onAction={onAction} />
      </Box>

      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mb: 1 }}>
        <StatusChip status={lead.status} type="lead" size="small" />
        <ScoreChip score={lead.score} />
        <Chip label={`${(LEAD_PRIORITY[lead.priority] || LEAD_PRIORITY['Very Low']).label} priority`} color={(LEAD_PRIORITY[lead.priority] || {}).color || 'default'} size="small" variant="outlined" sx={{ fontSize: '0.688rem', height: 22 }} />
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="caption" color="text.secondary" noWrap sx={{ maxWidth: '60%' }}>
          {lead.project?.name || 'No project'}
          {lead.project?.location?.city && ` · ${lead.project.location.city}`}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {getTimeAgo(lead.createdAt)}
        </Typography>
      </Box>

      {lead.followUpSchedule?.isOverdue && (
        <Chip
          label={`Overdue by ${lead.followUpSchedule.overdueBy} days`}
          color="error"
          size="small"
          icon={<Warning sx={{ fontSize: 14 }} />}
          sx={{ mt: 0.75, height: 22, fontSize: '0.688rem' }}
        />
      )}
    </Box>
  );
};

// Main page component
const LeadsListPage = () => {
  const navigate = useNavigate();
  useAuth();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [searchParams, setSearchParams] = useSearchParams();

  // State
  const [leads, setLeads] = useState([]);
  const [projects, setProjects] = useState([]);
  const [channelPartners, setChannelPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [menuState, setMenuState] = useState({ anchorEl: null, lead: null });
  // "More filters" starts open only when one of them is already in use (for example from a link).
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(
    () => MORE_FILTERS.some((k) => Boolean(searchParams.get(k)))
  );

  const [filters, setFilters] = useState({
    search: searchParams.get('search') || '',
    status: searchParams.get('status') || '',
    source: searchParams.get('source') || '',
    priority: searchParams.get('priority') || '',
    project: searchParams.get('project') || '',
    channelPartner: searchParams.get('channelPartner') || '',
    sortBy: searchParams.get('sortBy') || 'score',
    sortOrder: searchParams.get('sortOrder') || 'desc',
  });

  // Fetch leads
  const fetchLeads = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = { page: page + 1, limit: rowsPerPage, ...filters };
      Object.keys(params).forEach(k => { if (!params[k]) delete params[k]; });
      const response = await leadAPI.getLeads(params);
      if (response.data.success) {
        setLeads(response.data.data.leads || []);
        setTotalCount(response.data.data.pagination?.total || 0);
      }
    } catch (err) {
      setError('We could not load leads. Check your internet and try again.');
      setLeads([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [page, rowsPerPage, filters]);

  // Fetch projects for filter dropdown
  const fetchProjects = useCallback(async () => {
    try {
      const response = await projectAPI.getProjects();
      if (response.data.success) setProjects(response.data.data || []);
    } catch (err) { /* silent */ }
  }, []);

  // Fetch channel partners for filter dropdown
  const fetchChannelPartners = useCallback(async () => {
    try {
      const response = await channelPartnerAPI.getChannelPartners({ status: 'active' });
      setChannelPartners(response.data?.data || []);
    } catch (err) { /* silent */ }
  }, []);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);
  useEffect(() => { fetchProjects(); }, [fetchProjects]);
  useEffect(() => { fetchChannelPartners(); }, [fetchChannelPartners]);

  // Sync filters → URL
  useEffect(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, v); });
    setSearchParams(params);
  }, [filters, setSearchParams]);

  // Handlers
  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPage(0);
  };

  const clearFilters = () => {
    setFilters({ search: '', status: '', source: '', priority: '', project: '', channelPartner: '', sortBy: 'score', sortOrder: 'desc' });
    setPage(0);
  };

  const handleAction = (action, lead) => {
    switch (action) {
      case 'view': navigate(`/leads/${lead._id}`); break;
      case 'call': window.open(`tel:${lead.phone}`); break;
      case 'email': if (lead.email) window.open(`mailto:${lead.email}`); break;
      case 'schedule': navigate(`/leads/${lead._id}?tab=followup&schedule=1`); break;
      case 'edit': navigate(`/leads/${lead._id}/edit`); break;
      default: break;
    }
  };

  // True when the user has typed a search or picked a filter (sorting is not a filter)
  const hasActiveFilters = [...MAIN_FILTERS, ...MORE_FILTERS].some(k => Boolean(filters[k]));
  // Only the real filters (not the sort order) go to the filter bar, so "Clear" shows only when one is set.
  const filterValues = [...MAIN_FILTERS, ...MORE_FILTERS].reduce((acc, k) => ({ ...acc, [k]: filters[k] }), {});
  const moreFiltersCount = MORE_FILTERS.filter((k) => Boolean(filters[k])).length;

  // FilterBar config
  const filterConfig = [
    { key: 'search', type: 'search', label: 'Leads', placeholder: 'Search leads' },
    { key: 'status', type: 'select', label: 'Stage', options: LEAD_STATUSES.filter(s => s !== 'pending').map(s => ({ value: s, label: LEAD_STATUS[s]?.label || s })) },
    { key: 'priority', type: 'select', label: 'Priority', options: PRIORITIES.map(p => ({ value: p, label: p })) },
    { key: 'source', type: 'select', label: 'Source', options: LEAD_SOURCES.map(s => ({ value: s, label: SOURCE_LABELS[s] || s })) },
    { key: 'project', type: 'select', label: 'Project', options: projects.map(p => ({ value: p._id, label: p.name })) },
    { key: 'channelPartner', type: 'select', label: 'Channel partner', options: channelPartners.map(cp => ({ value: cp._id, label: cp.firmName })) },
  ];

  // DataTable columns
  const columns = [
    {
      id: 'name', label: 'Lead', sortable: false,
      render: (_, lead) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: '0.75rem' }}>
            {lead.firstName?.charAt(0)}{lead.lastName?.charAt(0)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
              {lead.firstName} {lead.lastName}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {lead.phone} {lead.email ? `· ${lead.email}` : ''}
            </Typography>
            {lead.attribution?.source && (
              <Typography variant="caption" color="text.secondary" noWrap display="block">
                From {lead.attribution.source}{lead.attribution.campaign ? ` · ${lead.attribution.campaign}` : ''}
              </Typography>
            )}
          </Box>
        </Box>
      ),
    },
    {
      id: 'score', label: 'Score and priority', sortable: true, width: 190,
      render: (_, lead) => (
        <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', flexWrap: 'wrap' }}>
          <ScoreChip score={lead.score} />
          <Chip label={(LEAD_PRIORITY[lead.priority] || LEAD_PRIORITY['Very Low']).label} color={(LEAD_PRIORITY[lead.priority] || {}).color || 'default'} size="small" />
        </Box>
      ),
    },
    {
      id: 'status', label: 'Stage', sortable: false, width: 160,
      render: (_, lead) => {
        // 2026-05-25 — aging indicator for stuck site-visit stages.
        // Shows "X days at this status" beneath the StatusChip when the lead
        // is in 'Site Visit Completed' (visit done but status hasn't progressed).
        // Color-coded so the dev's eye is drawn to the leads going cold.
        const SITE_VISIT_AGING_STATUSES = ['Site Visit Completed'];
        const showAging = SITE_VISIT_AGING_STATUSES.includes(lead.status);
        let agingNode = null;
        if (showAging) {
          const since = lead.statusChangedAt || lead.updatedAt;
          if (since) {
            const days = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 86400000));
            const color = days >= 10 ? 'error' : days >= 5 ? 'warning' : days >= 2 ? 'info' : 'success';
            const label = days === 0 ? 'Visited today' : `${days} days since visit`;
            agingNode = (
              <Tooltip
                title='Days since the site visit. The lead has not moved ahead.'
              >
                <Chip
                  size="small"
                  color={color}
                  variant="outlined"
                  label={label}
                  sx={{ height: 18, fontSize: '0.65rem', mt: 0.5, '& .MuiChip-label': { px: 0.75 } }}
                />
              </Tooltip>
            );
          }
        }
        return (
          <Box>
            <StatusChip status={lead.status} type="lead" size="small" />
            {agingNode}
          </Box>
        );
      },
    },
    {
      id: 'project', label: 'Project', sortable: false, hideOnMobile: true,
      render: (_, lead) => (
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>
            {lead.project?.name || 'No project'}
          </Typography>
          {lead.project?.location?.city && (
            <Typography variant="caption" color="text.secondary" noWrap>
              <LocationOn sx={{ fontSize: 11, mr: 0.25, verticalAlign: 'text-bottom' }} />
              {lead.project.location.city}
            </Typography>
          )}
        </Box>
      ),
    },
    {
      id: 'channelPartner', label: 'Channel partner', sortable: false, hideOnMobile: true,
      render: (_, row) => {
        const a = row.channelPartnerAttribution;
        if (!a || !a.viaChannelPartner || !(a.partners || []).length) {
          return <Typography variant="body2" color="text.secondary">—</Typography>;
        }
        const first = (a.partners[0]?.channelPartner?.firmName) || 'Channel partner';
        const extra = a.partners.length > 1 ? ` +${a.partners.length - 1}` : '';
        return <Chip size="small" label={`${first}${extra}`} />;
      },
    },
    {
      id: 'assignedTo', label: 'Assigned to', sortable: false, hideOnMobile: true, width: 140,
      render: (_, lead) => lead.assignedTo ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Avatar sx={{ width: 22, height: 22, fontSize: '0.688rem' }}>
            {lead.assignedTo.firstName?.charAt(0)}
          </Avatar>
          <Typography variant="body2" noWrap>
            {lead.assignedTo.firstName} {lead.assignedTo.lastName}
          </Typography>
        </Box>
      ) : (
        <Typography variant="body2" color="text.secondary">Unassigned</Typography>
      ),
    },
    {
      id: 'followUp', label: 'Follow-up', sortable: false, hideOnMobile: true, width: 150,
      render: (_, lead) => {
        if (!lead.followUpSchedule?.nextFollowUpDate) {
          return <Typography variant="caption" color="text.disabled">Not set</Typography>;
        }
        if (lead.followUpSchedule.isOverdue) {
          return (
            <Chip
              label={`Overdue by ${lead.followUpSchedule.overdueBy} days`}
              color="error" size="small" icon={<Warning sx={{ fontSize: 14 }} />}
              sx={{ height: 22, fontSize: '0.688rem' }}
            />
          );
        }
        return (
          <Box>
            <Typography variant="caption" color="text.secondary">
              {new Date(lead.followUpSchedule.nextFollowUpDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
            </Typography>
            <Typography variant="caption" color="primary" sx={{ display: 'block' }}>
              {FOLLOW_UP_LABELS[lead.followUpSchedule.followUpType] || 'Follow-up'}
            </Typography>
          </Box>
        );
      },
    },
    {
      id: 'created', label: 'Added', sortable: false, hideOnMobile: true, width: 100,
      render: (_, lead) => (
        <Typography variant="caption" color="text.secondary">{getTimeAgo(lead.createdAt)}</Typography>
      ),
    },
    {
      id: 'actions', label: '', sortable: false, width: 48, align: 'right',
      render: (_, lead) => (
        <IconButton size="small" onClick={(e) => { e.stopPropagation(); setMenuState({ anchorEl: e.currentTarget, lead }); }}>
          <MoreVert fontSize="small" />
        </IconButton>
      ),
    },
  ];

  return (
    <Box>
      {/* Header */}
      <PageHeader
        title="Leads"
        subtitle="Everyone who has asked about buying"
        icon={Person}
        actions={
          <>
            <Tooltip title="Refresh">
              <IconButton onClick={fetchLeads} disabled={loading}>
                <Refresh />
              </IconButton>
            </Tooltip>
            <Button
              variant="contained"
              size="small"
              startIcon={<Add />}
              onClick={() => navigate('/leads/create')}
              sx={{ borderRadius: 2, fontWeight: 600 }}
            >
              {!isMobile && 'Add lead'}
            </Button>
          </>
        }
      />

      {/* Filters: search and stage, with the rest behind "More filters".
          On a phone the filter bar already keeps everything but search in its own sheet. */}
      {isMobile ? (
        <FilterBar
          filters={filterConfig}
          values={filterValues}
          onChange={handleFilterChange}
          onClear={clearFilters}
        />
      ) : (
        <>
          <FilterBar
            filters={filterConfig.filter((f) => MAIN_FILTERS.includes(f.key))}
            values={filterValues}
            onChange={handleFilterChange}
            onClear={clearFilters}
            extraActions={
              <Button
                size="small"
                onClick={() => setMoreFiltersOpen((open) => !open)}
                endIcon={moreFiltersOpen ? <ExpandLess /> : <ExpandMore />}
              >
                {moreFiltersCount > 0 ? `More filters (${moreFiltersCount})` : 'More filters'}
              </Button>
            }
          />
          <Collapse in={moreFiltersOpen} unmountOnExit>
            <FilterBar
              filters={filterConfig.filter((f) => MORE_FILTERS.includes(f.key))}
              values={filterValues}
              onChange={handleFilterChange}
            />
          </Collapse>
        </>
      )}

      {/* Error Alert */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Data Table */}
      <DataTable
        columns={columns}
        rows={leads}
        loading={loading}
        onRowClick={(lead) => navigate(`/leads/${lead._id}`)}
        currentSort={{ field: filters.sortBy, direction: filters.sortOrder }}
        onSort={(field) => {
          const dir = filters.sortBy === field && filters.sortOrder === 'desc' ? 'asc' : 'desc';
          handleFilterChange('sortBy', field);
          handleFilterChange('sortOrder', dir);
        }}
        pagination={{
          page,
          rowsPerPage,
          total: totalCount,
          onPageChange: (p) => setPage(p),
          onRowsPerPageChange: (rpp) => { setRowsPerPage(rpp); setPage(0); },
        }}
        emptyState={{
          icon: Person,
          title: hasActiveFilters ? 'No leads found' : 'No leads yet',
          description: hasActiveFilters
            ? 'No leads match your search. Change or clear the filters.'
            : 'Add your first lead.',
          action: hasActiveFilters
            ? { label: 'Clear filters', onClick: clearFilters }
            : { label: 'Add lead', onClick: () => navigate('/leads/create') },
        }}
        mobileCardRenderer={(lead) => <LeadMobileCard lead={lead} onAction={handleAction} />}
        responsive="card"
      />

      {/* Shared action menu for desktop rows */}
      <LeadActionMenu
        lead={menuState.lead}
        anchorEl={menuState.anchorEl}
        onClose={() => setMenuState({ anchorEl: null, lead: null })}
        onAction={handleAction}
      />
    </Box>
  );
};

export default LeadsListPage;
