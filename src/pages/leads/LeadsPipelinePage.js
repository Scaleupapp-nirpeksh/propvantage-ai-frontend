// File: src/pages/leads/LeadsPipelinePage.js
// Description: Lead stages board. Each stage loads its own first few leads
//   (with "Show more"), and a lead can only be moved to a stage the server
//   allows (utils/leadStatusMachine), whether by dragging or from the dialog.
// Location: src/pages/leads/LeadsPipelinePage.js

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Alert,
  CircularProgress,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  Zoom,
  useTheme,
  useMediaQuery,
  LinearProgress,
  ToggleButtonGroup,
  ToggleButton,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Stack,
  Autocomplete,
} from '@mui/material';
import {
  Add,
  Search,
  MoreVert,
  Phone,
  Person,
  Business,
  Warning,
  CheckCircle,
  Star,
  LocationOn,
  Edit,
  Refresh,
  Analytics,
  DragIndicator,
  SwapHoriz,
  SwapVert,
  PersonAdd,
  Clear,
  ViewKanban,
  TableRows,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';

import { useAuth } from '../../context/AuthContext';
import { leadAPI, projectAPI, userAPI } from '../../services/api';
import { LEAD_PRIORITY } from '../../constants/statusConfig';
import { statusLabel, stageMoveRefusal } from '../../utils/leadStatusMachine';
import { LEAD_SCORE_HELP } from '../../utils/leadForm';
import ChangeStageDialog from './ChangeStageDialog';
import { serverReason } from '../../utils/plainError';

// Build a display name for an org user / assignee object.
const userLabel = (u) => {
  if (!u) return '';
  return `${u.firstName || ''} ${u.lastName || ''}`.trim();
};

// Pipeline stage configuration
const PIPELINE_STAGES = [
  {
    id: 'New',
    title: statusLabel('New'),
    color: '#2196F3',
    icon: <Person />,
    description: 'Not called yet',
  },
  {
    id: 'Qualified',
    title: statusLabel('Qualified'),
    color: '#4CAF50',
    icon: <CheckCircle />,
    description: 'Wants to buy',
  },
  {
    id: 'Site Visit Completed',
    title: statusLabel('Site Visit Completed'),
    color: '#673AB7',
    icon: <LocationOn />,
    description: 'Has seen the site',
  },
  {
    id: 'Negotiating',
    title: statusLabel('Negotiating'),
    color: '#FF5722',
    icon: <SwapHoriz />,
    description: 'Talking about price',
  },
  {
    id: 'Booked',
    title: statusLabel('Booked'),
    color: '#4CAF50',
    icon: <Star />,
    description: 'Has booked a flat',
  },
  {
    id: 'Lost',
    title: statusLabel('Lost'),
    color: '#757575',
    icon: <Warning />,
    description: 'Not buying',
  },
  {
    id: 'Revived',
    title: statusLabel('Revived'),
    color: '#9C27B0',
    icon: <Refresh />,
    description: 'Was lost, now interested again',
  },
];

// How many leads each stage loads at a time.
const PER_STAGE = 30;

const emptyBoard = () =>
  PIPELINE_STAGES.reduce((acc, s) => ({ ...acc, [s.id]: { leads: [], total: 0, page: 1 } }), {});

const getScoreColor = (score) => {
  if (score >= 90) return '#f44336'; // 90+
  if (score >= 75) return '#ff9800'; // 75+
  if (score >= 50) return '#2196f3'; // 50+
  return '#9e9e9e'; // <50
};

// Lead Card Component
const LeadCard = ({ lead, onCardClick, onMenuAction }) => {
  const theme = useTheme();
  const [anchorEl, setAnchorEl] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const projectName = lead.project?.name || lead.projectName || '';

  const handleMenuClick = (event) => {
    event.stopPropagation();
    setAnchorEl(event.currentTarget);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
  };

  const handleAction = (action) => {
    handleMenuClose();
    onMenuAction(action, lead);
  };

  // Drag handlers
  const handleDragStart = (e) => {
    setIsDragging(true);
    e.dataTransfer.setData('leadId', lead._id);
    e.dataTransfer.setData('currentStatus', lead.status);
  };

  const handleDragEnd = () => {
    setIsDragging(false);
  };

  return (
    <Zoom in timeout={300}>
      <Card
        draggable
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onClick={() => onCardClick(lead._id)}
        sx={{
          mb: 2,
          cursor: 'pointer',
          opacity: isDragging ? 0.5 : 1,
          transform: isDragging ? 'rotate(5deg)' : 'none',
          transition: 'all 0.2s ease-in-out',
          '&:hover': {
            boxShadow: theme.shadows[6],
            transform: 'translateY(-2px)',
            borderColor: theme.palette.primary.main,
          },
          border: `2px solid transparent`,
        }}
      >
        <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
          {/* Card Header: avatar + name, score chip, three-dots */}
          <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', mb: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
              <Avatar sx={{ width: 32, height: 32, fontSize: '0.875rem' }}>
                {lead.firstName?.charAt(0)}{lead.lastName?.charAt(0)}
              </Avatar>
              <Typography variant="subtitle2" sx={{ fontWeight: 600, lineHeight: 1.2 }} noWrap>
                {lead.firstName} {lead.lastName}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
              <Tooltip title={LEAD_SCORE_HELP}>
                <Chip
                  size="small"
                  label={lead.score || 0}
                  sx={{
                    bgcolor: getScoreColor(lead.score),
                    color: 'white',
                    fontWeight: 600,
                    minWidth: 35,
                    height: 20,
                    fontSize: '0.7rem',
                  }}
                />
              </Tooltip>
              <IconButton size="small" onClick={handleMenuClick}>
                <MoreVert fontSize="small" />
              </IconButton>
            </Box>
          </Box>

          {/* Priority */}
          <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mb: 1 }}>
            <Chip
              label={`${(LEAD_PRIORITY[lead.priority] || {}).label || lead.priority || 'Very low'} priority`}
              color={(LEAD_PRIORITY[lead.priority] || {}).color || 'default'}
              size="small"
              variant="outlined"
              sx={{ height: 18, fontSize: '0.7rem' }}
            />
          </Box>

          {/* Project & Phone */}
          <Box>
            {projectName && (
              <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                <Business sx={{ fontSize: 12 }} />
                <strong>{projectName}</strong>
              </Typography>
            )}
            {lead.phone && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <Phone sx={{ fontSize: 12 }} />
                {lead.phone}
              </Typography>
            )}
          </Box>

          {/* Drag Indicator */}
          <Box sx={{ display: 'flex', justifyContent: 'center', mt: 1, opacity: 0.3 }}>
            <DragIndicator fontSize="small" />
          </Box>
        </CardContent>

        {/* Action Menu */}
        <Menu
          anchorEl={anchorEl}
          open={Boolean(anchorEl)}
          onClose={handleMenuClose}
          onClick={(e) => e.stopPropagation()}
        >
          <MenuItem onClick={() => handleAction('edit')}>
            <ListItemIcon><Edit fontSize="small" /></ListItemIcon>
            <ListItemText>Edit lead</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => handleAction('status')}>
            <ListItemIcon><SwapVert fontSize="small" /></ListItemIcon>
            <ListItemText>Change stage</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => handleAction('assign')}>
            <ListItemIcon><PersonAdd fontSize="small" /></ListItemIcon>
            <ListItemText>Assign lead</ListItemText>
          </MenuItem>
        </Menu>
      </Card>
    </Zoom>
  );
};

// Assign / Reassign Dialog — Autocomplete of org users (robust envelope
// handling), preselected to the current assignee. Saves via leadAPI.assignLead
// then refreshes the board.
const AssignLeadDialog = ({ open, lead, onClose, onRefresh }) => {
  const { enqueueSnackbar } = useSnackbar();
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [saving, setSaving] = useState(false);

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
          .map((u) => ({ _id: u._id || u.id, firstName: u.firstName || '', lastName: u.lastName || '', role: u.role || '' }));
      } catch {
        // Non-fatal — keep the current user as the only option below.
      }
      if (!team.length && user) {
        team = [{ _id: user._id || user.id, firstName: user.firstName || '', lastName: user.lastName || '', role: user.role || '' }];
      }
      if (!active) return;
      setUsers(team);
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

// One "Show more" button for a stage that has more leads than are loaded.
const ShowMore = ({ shown, total, loading, onClick }) => {
  if (shown >= total) return null;
  return (
    <Box sx={{ textAlign: 'center', py: 1 }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
        Showing {shown} of {total}
      </Typography>
      <Button size="small" onClick={onClick} disabled={loading}>
        {loading ? 'Loading...' : 'Show more'}
      </Button>
    </Box>
  );
};

// Shared drop handling for a stage.
const useStageDrop = (stage, onDrop) => {
  const [isDragOver, setIsDragOver] = useState(false);
  return {
    isDragOver,
    dropProps: {
      onDragOver: (e) => { e.preventDefault(); setIsDragOver(true); },
      onDragLeave: () => setIsDragOver(false),
      onDrop: (e) => {
        e.preventDefault();
        setIsDragOver(false);
        const leadId = e.dataTransfer.getData('leadId');
        const currentStatus = e.dataTransfer.getData('currentStatus');
        if (leadId && currentStatus !== stage.id) onDrop(leadId, currentStatus, stage.id);
      },
    },
  };
};

// Pipeline Column Component
const PipelineColumn = ({ stage, data, grandTotal, loadingMore, onShowMore, onDrop, onCardClick, onMenuAction }) => {
  const { isDragOver, dropProps } = useStageDrop(stage, onDrop);
  const stageLeads = data.leads;

  return (
    <Paper
      {...dropProps}
      sx={{
        p: 2,
        height: 'calc(100vh - 250px)',
        minHeight: 600,
        maxHeight: 800,
        overflow: 'hidden',
        border: isDragOver ? `2px dashed ${stage.color}` : '1px solid',
        borderColor: isDragOver ? stage.color : 'divider',
        bgcolor: isDragOver ? `${stage.color}10` : 'background.paper',
        transition: 'all 0.2s ease-in-out',
      }}
    >
      {/* Column Header */}
      <Box sx={{ mb: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Box
            sx={{
              width: 32,
              height: 32,
              borderRadius: 1,
              bgcolor: stage.color,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
            }}
          >
            {stage.icon}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              {stage.title}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {stage.description}
            </Typography>
          </Box>
          <Chip
            label={data.total}
            size="small"
            sx={{ fontWeight: 600, bgcolor: stage.color, color: 'white' }}
          />
        </Box>

        {/* Share of all leads */}
        <LinearProgress
          variant="determinate"
          value={Math.min((data.total / (grandTotal || 1)) * 100, 100)}
          sx={{
            height: 4,
            borderRadius: 2,
            bgcolor: 'grey.200',
            '& .MuiLinearProgress-bar': {
              bgcolor: stage.color,
            },
          }}
        />
      </Box>

      {/* Column Content */}
      <Box
        sx={{
          height: 'calc(100% - 90px)',
          overflowY: 'auto',
          overflowX: 'hidden',
          '&::-webkit-scrollbar': { width: 4 },
          '&::-webkit-scrollbar-track': { bgcolor: 'grey.100' },
          '&::-webkit-scrollbar-thumb': { bgcolor: 'grey.300', borderRadius: 2 },
        }}
      >
        {stageLeads.length === 0 ? (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              height: 200,
              color: 'text.disabled',
            }}
          >
            {stage.icon}
            <Typography variant="body2" sx={{ mt: 1, textAlign: 'center' }}>
              No leads here
            </Typography>
          </Box>
        ) : (
          <>
            {stageLeads.map((lead) => (
              <LeadCard
                key={lead._id}
                lead={lead}
                onCardClick={onCardClick}
                onMenuAction={onMenuAction}
              />
            ))}
            <ShowMore
              shown={stageLeads.length}
              total={data.total}
              loading={loadingMore}
              onClick={() => onShowMore(stage.id)}
            />
          </>
        )}
      </Box>
    </Paper>
  );
};

// Vertical layout: full-width section per stage, leads in a responsive grid
const VerticalPipelineColumn = ({ stage, data, loadingMore, onShowMore, onCardClick, onMenuAction, onDrop }) => {
  const { isDragOver, dropProps } = useStageDrop(stage, onDrop);
  const stageLeads = data.leads;
  if (stageLeads.length === 0) return null;

  return (
    <Box
      {...dropProps}
      sx={{
        mb: 4,
        border: `2px dashed ${isDragOver ? stage.color : 'transparent'}`,
        borderRadius: 2,
        bgcolor: isDragOver ? `${stage.color}08` : 'transparent',
        p: isDragOver ? 1 : 0,
        transition: 'all 0.2s ease',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          mb: 2,
          pb: 1.5,
          borderBottom: `2px solid ${stage.color}55`,
        }}
      >
        <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: stage.color, flexShrink: 0 }} />
        <Typography variant="subtitle1" fontWeight={700}>{stage.title}</Typography>
        <Chip
          label={data.total}
          size="small"
          sx={{ height: 20, fontSize: '0.688rem', fontWeight: 600, bgcolor: `${stage.color}22`, color: stage.color }}
        />
      </Box>
      <Grid container spacing={2}>
        {stageLeads.map((lead) => (
          <Grid item xs={12} sm={6} md={4} lg={3} key={lead._id}>
            <LeadCard
              lead={lead}
              onCardClick={onCardClick}
              onMenuAction={onMenuAction}
            />
          </Grid>
        ))}
      </Grid>
      <ShowMore
        shown={stageLeads.length}
        total={data.total}
        loading={loadingMore}
        onClick={() => onShowMore(stage.id)}
      />
    </Box>
  );
};

// Main Pipeline Page Component
const LeadsPipelinePage = () => {
  const navigate = useNavigate();
  useAuth();
  const { enqueueSnackbar } = useSnackbar();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('lg'));

  // Kanban orientation: 'horizontal' | 'vertical' (persisted)
  const [orientation, setOrientation] = useState(
    () => localStorage.getItem('kanbanOrientation') || 'horizontal'
  );
  const handleOrientationChange = (_, value) => {
    if (!value) return;
    setOrientation(value);
    localStorage.setItem('kanbanOrientation', value);
  };
  const effectiveOrientation = isMobile ? 'vertical' : orientation;

  // State management
  const [board, setBoard] = useState(emptyBoard);
  const [projects, setProjects] = useState([]);
  const [firstLoad, setFirstLoad] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMoreStage, setLoadingMoreStage] = useState('');
  const [error, setError] = useState(null);
  const [updating, setUpdating] = useState(false);
  const requestId = useRef(0);

  // Three-dots dialogs (shared page-level state, opened with the selected lead).
  const [statusDialog, setStatusDialog] = useState({ open: false, lead: null });
  const [assignDialog, setAssignDialog] = useState({ open: false, lead: null });

  // Filters. `searchText` is what is typed; `filters.search` follows a moment later.
  const [searchText, setSearchText] = useState('');
  const [filters, setFilters] = useState({
    search: '',
    project: '',
    priority: '',
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) => (prev.search === searchText.trim() ? prev : { ...prev, search: searchText.trim() }));
    }, 400);
    return () => clearTimeout(timer);
  }, [searchText]);

  // GET /leads takes status, limit and page, so each stage asks for its own
  // first page instead of one request for every lead.
  const stageParams = useCallback((stageId, page) => {
    const params = { status: stageId, limit: PER_STAGE, page, ...filters };
    Object.keys(params).forEach((key) => {
      if (params[key] === '' || params[key] === null || params[key] === undefined) delete params[key];
    });
    return params;
  }, [filters]);

  const fetchLeads = useCallback(async () => {
    const thisRequest = ++requestId.current;
    try {
      setLoading(true);
      setError(null);

      const responses = await Promise.all(
        PIPELINE_STAGES.map((stage) => leadAPI.getLeads(stageParams(stage.id, 1)))
      );
      if (thisRequest !== requestId.current) return;

      const next = emptyBoard();
      PIPELINE_STAGES.forEach((stage, index) => {
        const data = responses[index].data?.data || {};
        const leads = data.leads || [];
        next[stage.id] = { leads, total: data.pagination?.total ?? leads.length, page: 1 };
      });
      setBoard(next);
    } catch (err) {
      if (thisRequest !== requestId.current) return;
      console.error('Error fetching leads for the stages board:', err);
      setError('We could not load leads. Check your internet and try again.');
      setBoard(emptyBoard());
    } finally {
      if (thisRequest === requestId.current) {
        setLoading(false);
        setFirstLoad(false);
      }
    }
  }, [stageParams]);

  const handleShowMore = async (stageId) => {
    const nextPage = (board[stageId]?.page || 1) + 1;
    try {
      setLoadingMoreStage(stageId);
      const response = await leadAPI.getLeads(stageParams(stageId, nextPage));
      const data = response.data?.data || {};
      const more = data.leads || [];
      setBoard((prev) => {
        const current = prev[stageId];
        const have = new Set(current.leads.map((l) => l._id));
        return {
          ...prev,
          [stageId]: {
            leads: [...current.leads, ...more.filter((l) => !have.has(l._id))],
            total: data.pagination?.total ?? current.total,
            page: nextPage,
          },
        };
      });
    } catch (err) {
      enqueueSnackbar('We could not load more leads. Try again.', { variant: 'error' });
    } finally {
      setLoadingMoreStage('');
    }
  };

  // Fetch projects for filter dropdown
  const fetchProjects = useCallback(async () => {
    try {
      const response = await projectAPI.getProjects();
      if (response.data.success) {
        setProjects(response.data.data || []);
      }
    } catch (error) {
      console.error('Error fetching projects:', error);
    }
  }, []);

  // Initial data load
  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  // Dragging a lead to another stage follows the same rule as the dialog.
  const handleDrop = async (leadId, fromStatus, newStatus) => {
    const refusal = stageMoveRefusal(fromStatus, newStatus);
    if (refusal) {
      enqueueSnackbar(refusal, { variant: 'warning' });
      return;
    }

    const lead = (board[fromStatus]?.leads || []).find((l) => l._id === leadId);
    if (!lead) return;

    try {
      setUpdating(true);

      // Show the move straight away
      setBoard((prev) => ({
        ...prev,
        [fromStatus]: {
          ...prev[fromStatus],
          leads: prev[fromStatus].leads.filter((l) => l._id !== leadId),
          total: Math.max(0, prev[fromStatus].total - 1),
        },
        [newStatus]: {
          ...prev[newStatus],
          leads: [{ ...lead, status: newStatus }, ...prev[newStatus].leads],
          total: prev[newStatus].total + 1,
        },
      }));

      await leadAPI.changeStatus(leadId, newStatus);

      enqueueSnackbar(`Lead moved to "${statusLabel(newStatus)}".`, {
        variant: 'success',
        autoHideDuration: 3000,
      });
    } catch (err) {
      console.error('Error moving lead to another stage:', err);
      // Put the board back as the server has it
      fetchLeads();
      enqueueSnackbar(serverReason(err, 'We could not move this lead. Try again.'), {
        variant: 'error',
      });
    } finally {
      setUpdating(false);
    }
  };

  // Handle card click
  const handleCardClick = (leadId) => {
    navigate(`/leads/${leadId}`);
  };

  // Handle three-dots menu actions: Edit lead, Change stage, Assign lead.
  const handleMenuAction = (action, lead) => {
    switch (action) {
      case 'edit':
        navigate(`/leads/${lead._id}/edit`);
        break;
      case 'status':
        setStatusDialog({ open: true, lead });
        break;
      case 'assign':
        setAssignDialog({ open: true, lead });
        break;
      default:
        break;
    }
  };

  // Filter handlers
  const handleFilterChange = (field, value) => {
    setFilters(prev => ({ ...prev, [field]: value }));
  };

  const clearFilters = () => {
    setSearchText('');
    setFilters({ search: '', project: '', priority: '' });
  };

  const grandTotal = PIPELINE_STAGES.reduce((sum, stage) => sum + (board[stage.id]?.total || 0), 0);
  const hasFilters = Boolean(searchText || filters.project || filters.priority);

  if (firstLoad && loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <CircularProgress size={50} />
        <Typography variant="h6" sx={{ ml: 2 }}>
          Loading leads...
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      {/* Header */}
      <Box sx={{ mb: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 1.5, mb: 2 }}>
          <Box>
            <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
              Lead stages
            </Typography>
            <Typography variant="body1" color="text.secondary">
              {isMobile
                ? 'Tap the three dots on a lead to change its stage.'
                : 'Drag a lead to another column to change its stage.'}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            {!isMobile && (
              <Tooltip title={orientation === 'horizontal' ? 'Show as rows' : 'Show as columns'}>
                <ToggleButtonGroup value={orientation} exclusive onChange={handleOrientationChange} size="small">
                  <ToggleButton value="horizontal"><ViewKanban sx={{ fontSize: 18 }} /></ToggleButton>
                  <ToggleButton value="vertical"><TableRows sx={{ fontSize: 18 }} /></ToggleButton>
                </ToggleButtonGroup>
              </Tooltip>
            )}
            <Tooltip title="Refresh">
              <span>
                <IconButton onClick={fetchLeads} disabled={loading || updating}>
                  <Refresh />
                </IconButton>
              </span>
            </Tooltip>
            <Button
              variant="outlined"
              startIcon={<Analytics />}
              onClick={() => navigate('/analytics/leads')}
            >
              Reports
            </Button>
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={() => navigate('/leads/create')}
            >
              Add lead
            </Button>
          </Box>
        </Box>

        {/* Filters */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 2 }}>
          <TextField
            size="small"
            placeholder="Search leads"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search />
                </InputAdornment>
              ),
            }}
            sx={{ minWidth: { xs: '100%', sm: 250 } }}
          />

          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Project</InputLabel>
            <Select
              value={filters.project}
              onChange={(e) => handleFilterChange('project', e.target.value)}
              label="Project"
            >
              <MenuItem value="">All projects</MenuItem>
              {projects.map(project => (
                <MenuItem key={project._id} value={project._id}>
                  {project.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Priority</InputLabel>
            <Select
              value={filters.priority}
              onChange={(e) => handleFilterChange('priority', e.target.value)}
              label="Priority"
            >
              <MenuItem value="">All</MenuItem>
              <MenuItem value="High">High</MenuItem>
              <MenuItem value="Medium">Medium</MenuItem>
              <MenuItem value="Low">Low</MenuItem>
              <MenuItem value="Very Low">Very low</MenuItem>
            </Select>
          </FormControl>

          {hasFilters && (
            <Button
              startIcon={<Clear />}
              onClick={clearFilters}
              size="small"
            >
              Clear filters
            </Button>
          )}
        </Box>
      </Box>

      {/* Error Alert */}
      {error && (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          action={<Button color="inherit" size="small" onClick={fetchLeads}>Try again</Button>}
        >
          {error}
        </Alert>
      )}

      {/* Loading Overlay */}
      {(updating || loading) && (
        <Box sx={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 9999 }}>
          <LinearProgress />
        </Box>
      )}

      {/* Pipeline Board */}
      {effectiveOrientation === 'vertical' ? (
        <Box sx={{ mt: 2 }}>
          {PIPELINE_STAGES.map((stage) => (
            <VerticalPipelineColumn
              key={stage.id}
              stage={stage}
              data={board[stage.id]}
              loadingMore={loadingMoreStage === stage.id}
              onShowMore={handleShowMore}
              onCardClick={handleCardClick}
              onMenuAction={handleMenuAction}
              onDrop={handleDrop}
            />
          ))}
          {grandTotal === 0 && !loading && !error && (
            <Box sx={{ textAlign: 'center', py: 8, color: 'text.secondary' }}>
              <Typography>
                {hasFilters ? 'No leads found. Change or clear the filters.' : 'No leads yet. Add your first lead.'}
              </Typography>
            </Box>
          )}
        </Box>
      ) : (
        <Box
          sx={{
            display: 'flex',
            gap: 2,
            overflowX: 'auto',
            overflowY: 'hidden',
            pb: 2,
            '&::-webkit-scrollbar': { height: 8 },
            '&::-webkit-scrollbar-track': { bgcolor: 'grey.100' },
            '&::-webkit-scrollbar-thumb': { bgcolor: 'grey.300', borderRadius: 4 },
          }}
        >
          {PIPELINE_STAGES.map((stage) => (
            <Box key={stage.id} sx={{ minWidth: 280, maxWidth: 300 }}>
              <PipelineColumn
                stage={stage}
                data={board[stage.id]}
                grandTotal={grandTotal}
                loadingMore={loadingMoreStage === stage.id}
                onShowMore={handleShowMore}
                onDrop={handleDrop}
                onCardClick={handleCardClick}
                onMenuAction={handleMenuAction}
              />
            </Box>
          ))}
        </Box>
      )}

      {/* Three-dots: Change stage / Assign dialogs (the board reloads after a change) */}
      <ChangeStageDialog
        open={statusDialog.open}
        lead={statusDialog.lead}
        onClose={() => setStatusDialog({ open: false, lead: null })}
        onRefresh={() => fetchLeads()}
      />
      <AssignLeadDialog
        open={assignDialog.open}
        lead={assignDialog.lead}
        onClose={() => setAssignDialog({ open: false, lead: null })}
        onRefresh={() => fetchLeads()}
      />
    </Box>
  );
};

export default LeadsPipelinePage;
