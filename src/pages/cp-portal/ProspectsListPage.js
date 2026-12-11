// File: src/pages/cp-portal/ProspectsListPage.js
// SP4 — CP-side prospects list with filter bar + create dialog.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, Button, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Chip, CircularProgress, Alert, TextField, MenuItem,
  Dialog, DialogTitle, DialogContent, DialogActions, Grid, FormControl,
  InputLabel, Select, RadioGroup, FormControlLabel, Radio, Divider, Stack,
  IconButton, Tooltip,
} from '@mui/material';
import { Add, Refresh, Search } from '@mui/icons-material';
import {
  cpProspectsAPI, cpExternalDevelopersAPI, cpPortalAPI, partnershipAPI, portfolioAPI,
} from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';
import { leadStageLabel } from '../../constants/statusConfig';

// The stage values the server stores, with the plain name shown for each.
const STATUS_LABEL = {
  New: 'New',
  Contacted: 'Contacted',
  Qualified: 'Interested',
  'Site Visit Scheduled': 'Site visit planned',
  'Site Visit Completed': 'Site visit done',
  Negotiating: 'Negotiating',
  Booked: 'Booked',
  Lost: 'Lost',
  Unqualified: 'Not a fit',
};
const PROSPECT_STATUSES = Object.keys(STATUS_LABEL);
const stageLabel = (s) => STATUS_LABEL[s] || leadStageLabel(s);

const PRIORITIES = ['Low', 'Medium', 'High'];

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

const fmtRelative = (d) => {
  if (!d) return '—';
  const date = new Date(d);
  const diff = Date.now() - date.getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return day === 1 ? 'yesterday' : `${day} days ago`;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const isCpManagerOrOwner = (user, isOwner) => {
  if (isOwner) return true;
  const role = user?.role || '';
  return role === 'Channel Partner Manager' || role === 'Business Head';
};

const initialForm = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  contextType: 'platform', // 'platform' | 'external'
  partnership: '',
  platformProject: '',
  externalDeveloper: '',
  externalProjectName: '',
  externalProjectLocation: '',
  externalProjectType: '',
  assignedAgent: '',
  priority: 'Medium',
  budgetMin: '',
  budgetMax: '',
  budgetCurrency: 'INR',
  // SP4+ — structured requirements (mirrors Lead.requirements on dev side).
  reqTimeline: '',
  reqUnitType: '',
  reqFloorPreference: 'any',
  reqFacing: 'Any',
  reqAmenities: '', // comma-separated in the form; split on submit
  reqSpecialRequirements: '',
  // SP4+ — research sources for dev-side enrichment pipeline (optional).
  enrichLinkedinUrl: '',
  enrichCompanyWebsite: '',
  notes: '',
  creationNote: '',
};

const TIMELINE_OPTIONS = [
  { value: '', label: 'Not set' },
  { value: 'immediate', label: 'Right away' },
  { value: '1-3_months', label: '1–3 months' },
  { value: '3-6_months', label: '3–6 months' },
  { value: '6-12_months', label: '6–12 months' },
  { value: '12+_months', label: 'After 12 months' },
];
const FLOOR_PREF_OPTIONS = [
  { value: 'any', label: 'Any' },
  { value: 'low', label: 'Lower floors' },
  { value: 'medium', label: 'Middle floors' },
  { value: 'high', label: 'Higher floors' },
];
const FACING_OPTIONS = [
  'Any', 'North', 'South', 'East', 'West',
  'North-East', 'North-West', 'South-East', 'South-West',
];

const ProspectsListPage = () => {
  const navigate = useNavigate();
  const { user, isOwner } = useAuth();
  const canPickAgent = isCpManagerOrOwner(user, isOwner);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [filterStatus, setFilterStatus] = useState([]); // array
  const [filterAgent, setFilterAgent] = useState('');
  const [filterContext, setFilterContext] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterSearch, setFilterSearch] = useState('');

  // Team for agent picker
  const [team, setTeam] = useState([]);

  // Create dialog
  const [openCreate, setOpenCreate] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // Reference data for the dialog
  const [activePartnerships, setActivePartnerships] = useState([]);
  const [externalDevelopers, setExternalDevelopers] = useState([]);
  const [projectsForPartnership, setProjectsForPartnership] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [refsLoaded, setRefsLoaded] = useState(false);

  // Quick-create external developer sub-dialog
  const [openQuickExt, setOpenQuickExt] = useState(false);
  const [quickExtName, setQuickExtName] = useState('');
  const [quickExtCity, setQuickExtCity] = useState('');
  const [quickExtBusy, setQuickExtBusy] = useState(false);
  const [quickExtError, setQuickExtError] = useState('');

  const loadList = useCallback(() => {
    setLoading(true);
    setError('');
    const params = {};
    if (filterStatus.length === 1) params.status = filterStatus[0];
    if (filterAgent) params.assignedAgent = filterAgent;
    if (filterContext) params.developerContextType = filterContext;
    if (filterPriority) params.priority = filterPriority;
    if (filterSearch) params.search = filterSearch;
    cpProspectsAPI.list(params)
      .then((res) => {
        const data = res.data?.data || res.data || [];
        const list = Array.isArray(data) ? data : (data.items || []);
        // If multi-select status filter, apply client-side filter for remaining
        const filtered = filterStatus.length > 1
          ? list.filter((p) => filterStatus.includes(p.status))
          : list;
        setItems(filtered);
      })
      .catch((err) => setError(serverReason(err, 'We could not show your leads. Check your internet and try again.')))
      .finally(() => setLoading(false));
  }, [filterStatus, filterAgent, filterContext, filterPriority, filterSearch]);

  useEffect(() => { loadList(); }, [loadList]);

  // Load team for filter + assigned-agent picker
  useEffect(() => {
    cpPortalAPI.getTeam()
      .then((res) => {
        const data = res.data?.data || res.data || [];
        const list = Array.isArray(data) ? data : (data.members || data.team || []);
        setTeam(list);
      })
      .catch(() => setTeam([]));
  }, []);

  const loadRefs = useCallback(() => {
    setRefsLoaded(false);
    Promise.all([
      partnershipAPI.list({ status: 'active' }).catch(() => ({ data: { data: [] } })),
      cpExternalDevelopersAPI.list().catch(() => ({ data: { data: [] } })),
    ]).then(([pRes, eRes]) => {
      const partnerships = pRes.data?.data || pRes.data || [];
      const externals = eRes.data?.data || eRes.data || [];
      setActivePartnerships(Array.isArray(partnerships) ? partnerships.filter((p) => p.status === 'active') : []);
      setExternalDevelopers(Array.isArray(externals) ? externals : []);
      setRefsLoaded(true);
    });
  }, []);

  const openCreateDialog = () => {
    setForm({
      ...initialForm,
      assignedAgent: canPickAgent ? '' : (user?._id || ''),
    });
    setCreateError('');
    setProjectsForPartnership([]);
    setOpenCreate(true);
    if (!refsLoaded) loadRefs();
  };

  // When partnership changes, load that developer's projects
  useEffect(() => {
    if (!openCreate) return;
    if (form.contextType !== 'platform' || !form.partnership) {
      setProjectsForPartnership([]);
      return;
    }
    const partnership = activePartnerships.find((p) => p._id === form.partnership);
    const developerOrgId = partnership?.developerOrg?._id;
    if (!developerOrgId) {
      setProjectsForPartnership([]);
      return;
    }
    setLoadingProjects(true);
    portfolioAPI.getPortfolio(developerOrgId)
      .then((res) => {
        const portfolio = res.data?.data || res.data || {};
        setProjectsForPartnership(portfolio.projects || []);
      })
      .catch(() => setProjectsForPartnership([]))
      .finally(() => setLoadingProjects(false));
  }, [form.partnership, form.contextType, activePartnerships, openCreate]);

  const setField = (k) => (e) => {
    const v = e?.target?.value !== undefined ? e.target.value : e;
    setForm((f) => ({ ...f, [k]: v }));
  };

  const handleQuickCreateExt = async () => {
    if (!quickExtName.trim()) {
      setQuickExtError('Enter the developer name.');
      return;
    }
    setQuickExtBusy(true);
    setQuickExtError('');
    try {
      const res = await cpExternalDevelopersAPI.create({
        name: quickExtName.trim(),
        city: quickExtCity.trim() || undefined,
      });
      const created = res.data?.data || res.data;
      const newId = created?._id;
      // Refresh list and select the new one
      const listRes = await cpExternalDevelopersAPI.list();
      const list = listRes.data?.data || listRes.data || [];
      setExternalDevelopers(Array.isArray(list) ? list : []);
      if (newId) setForm((f) => ({ ...f, externalDeveloper: newId }));
      setOpenQuickExt(false);
      setQuickExtName('');
      setQuickExtCity('');
    } catch (err) {
      setQuickExtError(serverReason(err, 'We could not add this developer. Check your internet and try again.'));
    } finally {
      setQuickExtBusy(false);
    }
  };

  const handleCreate = async () => {
    if (!form.firstName.trim() || !form.phone.trim()) {
      setCreateError('Enter the first name and phone number.');
      return;
    }
    if (form.contextType === 'platform' && !form.partnership) {
      setCreateError('Pick the developer.');
      return;
    }
    if (form.contextType === 'platform' && !form.platformProject) {
      setCreateError('Pick the project.');
      return;
    }
    if (form.contextType === 'external' && !form.externalDeveloper) {
      setCreateError('Pick the developer.');
      return;
    }
    if (form.contextType === 'external' && !form.externalProjectName.trim()) {
      setCreateError('Enter the project name.');
      return;
    }
    const assignedAgent = canPickAgent ? form.assignedAgent : (user?._id || '');
    if (!assignedAgent) {
      setCreateError('Pick who will handle this lead.');
      return;
    }
    setCreating(true);
    setCreateError('');
    try {
      const payload = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim() || undefined,
        email: form.email.trim() || undefined,
        phone: form.phone.trim(),
        assignedAgent,
        priority: form.priority,
      };
      if (form.contextType === 'platform') {
        payload.developerContext = { type: 'platform', partnership: form.partnership };
        payload.project = { platform: form.platformProject };
      } else {
        payload.developerContext = { type: 'external', externalDeveloper: form.externalDeveloper };
        payload.project = {
          external: {
            name: form.externalProjectName.trim(),
            location: form.externalProjectLocation.trim() || undefined,
            type: form.externalProjectType.trim() || undefined,
          },
        };
      }
      if (form.budgetMin || form.budgetMax) {
        payload.budget = {
          min: form.budgetMin ? Number(form.budgetMin) : undefined,
          max: form.budgetMax ? Number(form.budgetMax) : undefined,
          currency: form.budgetCurrency || 'INR',
        };
      }
      // SP4+ — structured requirements (matches Lead.requirements on dev side).
      // Only include the object if at least one subfield is meaningfully set,
      // so we don't write defaults-only on empty submissions.
      const amenitiesList = form.reqAmenities
        .split(',').map((s) => s.trim()).filter(Boolean);
      const reqObj = {};
      if (form.reqTimeline) reqObj.timeline = form.reqTimeline;
      if (form.reqUnitType.trim()) reqObj.unitType = form.reqUnitType.trim();
      if (form.reqFloorPreference && form.reqFloorPreference !== 'any') {
        reqObj.floor = { preference: form.reqFloorPreference };
      }
      if (form.reqFacing && form.reqFacing !== 'Any') reqObj.facing = form.reqFacing;
      if (amenitiesList.length) reqObj.amenities = amenitiesList;
      if (form.reqSpecialRequirements.trim()) {
        reqObj.specialRequirements = form.reqSpecialRequirements.trim();
      }
      if (Object.keys(reqObj).length) payload.requirements = reqObj;

      // SP4+ — research sources for dev-side enrichment, if supplied.
      const linkedin = form.enrichLinkedinUrl.trim();
      const companyWeb = form.enrichCompanyWebsite.trim();
      if (linkedin || companyWeb) {
        payload.enrichment = {
          sources: {
            linkedinUrl: linkedin || undefined,
            companyWebsite: companyWeb || undefined,
          },
        };
      }

      if (form.notes.trim()) payload.notes = form.notes.trim();
      if (form.creationNote.trim()) payload.creationNote = form.creationNote.trim();

      const res = await cpProspectsAPI.create(payload);
      const created = res.data?.data || res.data;
      const newId = created?._id;
      setOpenCreate(false);
      if (newId) navigate(`/partner/prospects/${newId}`);
      else loadList();
    } catch (err) {
      setCreateError(serverReason(err, 'We could not save this lead. Check your internet and try again.'));
    } finally {
      setCreating(false);
    }
  };

  const renderDeveloperCell = (p) => {
    const type = p.developerContext?.type;
    let name = '—';
    if (type === 'platform') {
      name = p.developerContext?.partnership?.developerOrg?.name
        || p.developerContext?.partnership?.developerOrg
        || 'Developer';
      if (typeof name !== 'string') name = name?.name || 'Developer';
    } else if (type === 'external') {
      const ext = p.developerContext?.externalDeveloper;
      name = (typeof ext === 'object' ? ext?.name : null) || 'Developer';
    }
    return (
      <Stack direction="row" spacing={1} alignItems="center">
        <Chip size="small" label={type === 'platform' ? 'On PropVantage' : 'Other'}
          color={type === 'platform' ? 'primary' : 'default'} variant="outlined" />
        <Typography variant="body2" noWrap>{name}</Typography>
      </Stack>
    );
  };

  const renderProjectCell = (p) => {
    const plat = p.project?.platform;
    if (plat) {
      if (typeof plat === 'object') return plat.name || '—';
      return '—';
    }
    return p.project?.external?.name || '—';
  };

  const renderAgentCell = (p) => {
    const a = p.assignedAgent;
    if (!a) return '—';
    if (typeof a === 'object') return `${a.firstName || ''} ${a.lastName || ''}`.trim() || a.email || '—';
    return '—';
  };

  const renderLastActivity = (p) => {
    const acts = p.activities || [];
    if (acts.length === 0) return '—';
    return fmtRelative(acts[acts.length - 1]?.at);
  };

  const renderFollowUp = (p) => {
    if (!p.nextFollowUp?.at) return '—';
    const date = new Date(p.nextFollowUp.at);
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const teamForFilter = useMemo(() => team || [], [team]);

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>My leads</Typography>
          <Typography variant="body2" color="text.secondary">
            Everyone you are talking to, for all your developers.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Tooltip title="Show latest">
            <IconButton aria-label="Show latest" onClick={loadList}><Refresh /></IconButton>
          </Tooltip>
          <Button variant="contained" startIcon={<Add />} onClick={openCreateDialog}>
            Add lead
          </Button>
        </Stack>
      </Box>

      {/* Filter bar */}
      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth size="small">
              <InputLabel>Stage</InputLabel>
              <Select
                multiple
                value={filterStatus}
                onChange={(e) => setFilterStatus(typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value)}
                label="Stage"
                renderValue={(sel) => sel.map(stageLabel).join(', ')}
              >
                {PROSPECT_STATUSES.map((s) => (
                  <MenuItem key={s} value={s}>{stageLabel(s)}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          {canPickAgent && (
            <Grid item xs={12} sm={6} md={3}>
              <TextField select fullWidth size="small" label="Handled by"
                value={filterAgent} onChange={(e) => setFilterAgent(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                {teamForFilter.map((m) => (
                  <MenuItem key={m._id} value={m._id}>
                    {`${m.firstName || ''} ${m.lastName || ''}`.trim() || m.email}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
          )}
          <Grid item xs={12} sm={6} md={2}>
            <TextField select fullWidth size="small" label="Developer type"
              value={filterContext} onChange={(e) => setFilterContext(e.target.value)}>
              <MenuItem value="">All</MenuItem>
              <MenuItem value="platform">On PropVantage</MenuItem>
              <MenuItem value="external">Other</MenuItem>
            </TextField>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <TextField select fullWidth size="small" label="Priority"
              value={filterPriority} onChange={(e) => setFilterPriority(e.target.value)}>
              <MenuItem value="">All</MenuItem>
              {PRIORITIES.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={12} sm={6} md={canPickAgent ? 2 : 5}>
            <TextField fullWidth size="small" label="Find a lead" placeholder="Name or phone"
              value={filterSearch} onChange={(e) => setFilterSearch(e.target.value)}
              InputProps={{ startAdornment: <Search fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} /> }}
            />
          </Grid>
        </Grid>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Paper variant="outlined">
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
        ) : items.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center' }}>
            <Typography color="text.secondary">No leads found. Clear the filters above, or add a lead.</Typography>
          </Box>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Phone</TableCell>
                  <TableCell>Developer</TableCell>
                  <TableCell>Project</TableCell>
                  <TableCell>Stage</TableCell>
                  <TableCell>Score</TableCell>
                  <TableCell>Handled by</TableCell>
                  <TableCell>Last contact</TableCell>
                  <TableCell>Next follow-up</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((p) => (
                  <TableRow
                    key={p._id}
                    hover
                    onClick={() => navigate(`/partner/prospects/${p._id}`)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {`${p.firstName || ''} ${p.lastName || ''}`.trim() || '—'}
                      </Typography>
                      {p.email && (
                        <Typography variant="caption" color="text.secondary">{p.email}</Typography>
                      )}
                    </TableCell>
                    <TableCell>{p.phone || '—'}</TableCell>
                    <TableCell>{renderDeveloperCell(p)}</TableCell>
                    <TableCell>{renderProjectCell(p)}</TableCell>
                    <TableCell>
                      <Chip size="small" label={stageLabel(p.status || 'New')} color={STATUS_COLOR[p.status] || 'default'} />
                    </TableCell>
                    <TableCell>
                      {/* SP4+ — CP-side prospect score + (if pushed) mirror of dev-side score */}
                      <Stack direction="column" spacing={0.5}>
                        <Chip
                          size="small"
                          label={`${Math.round(p.score || 0)} · ${p.scoreGrade || 'Cold'}`}
                          color={
                            p.scoreGrade === 'Hot' ? 'error'
                            : p.scoreGrade === 'Warm' ? 'warning'
                            : 'default'
                          }
                          variant={p.scoreGrade === 'Hot' ? 'filled' : 'outlined'}
                        />
                        {p.devScore != null && (
                          <Typography variant="caption" color="text.secondary">
                            Developer's score: {Math.round(p.devScore)}{p.devScoreGrade ? ` (${p.devScoreGrade})` : ''}
                          </Typography>
                        )}
                      </Stack>
                    </TableCell>
                    <TableCell>{renderAgentCell(p)}</TableCell>
                    <TableCell>{renderLastActivity(p)}</TableCell>
                    <TableCell>{renderFollowUp(p)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      {/* Create Prospect dialog */}
      <Dialog open={openCreate} onClose={() => !creating && setOpenCreate(false)} maxWidth="md" fullWidth>
        <DialogTitle>Add lead</DialogTitle>
        <DialogContent dividers>
          {createError && <Alert severity="error" sx={{ mb: 2 }}>{createError}</Alert>}

          <Typography variant="overline" color="text.secondary">Who is the lead</Typography>
          <Grid container spacing={2} sx={{ mb: 2 }}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" required label="First name"
                value={form.firstName} onChange={setField('firstName')} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" label="Last name"
                value={form.lastName} onChange={setField('lastName')} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" type="email" label="Email"
                value={form.email} onChange={setField('email')} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" required label="Phone"
                value={form.phone} onChange={setField('phone')} />
            </Grid>
          </Grid>

          <Divider sx={{ mb: 2 }} />
          <Typography variant="overline" color="text.secondary">Developer and project</Typography>
          <RadioGroup row value={form.contextType} onChange={setField('contextType')} sx={{ mb: 1 }}>
            <FormControlLabel value="platform" control={<Radio />} label="A developer on PropVantage" />
            <FormControlLabel value="external" control={<Radio />} label="Another developer" />
          </RadioGroup>

          {form.contextType === 'platform' && (
            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid item xs={12} sm={6}>
                <TextField select fullWidth size="small" required label="Developer"
                  value={form.partnership} onChange={setField('partnership')}
                  disabled={!refsLoaded}>
                  {activePartnerships.length === 0 && (
                    <MenuItem value="" disabled>You do not work with any developer here yet</MenuItem>
                  )}
                  {activePartnerships.map((p) => (
                    <MenuItem key={p._id} value={p._id}>
                      {p.developerOrg?.name || 'Developer'}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField select fullWidth size="small" required label="Project"
                  value={form.platformProject} onChange={setField('platformProject')}
                  disabled={!form.partnership || loadingProjects}
                  helperText={loadingProjects ? 'Getting projects…' : ''}>
                  {projectsForPartnership.length === 0 && (
                    <MenuItem value="" disabled>This developer has no projects to show</MenuItem>
                  )}
                  {projectsForPartnership.map((pr) => {
                    // Project.location is an object {city, area, pincode, state, landmark};
                    // previously rendered raw which printed "[object Object]".
                    const loc = typeof pr.location === 'string'
                      ? pr.location
                      : [pr.location?.city, pr.location?.area].filter(Boolean).join(', ');
                    return (
                      <MenuItem key={pr.id || pr._id} value={pr.id || pr._id}>
                        {pr.name}{loc ? ` — ${loc}` : ''}
                      </MenuItem>
                    );
                  })}
                </TextField>
              </Grid>
            </Grid>
          )}

          {form.contextType === 'external' && (
            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid item xs={12} sm={6}>
                <TextField select fullWidth size="small" required label="Developer"
                  value={form.externalDeveloper}
                  onChange={(e) => {
                    if (e.target.value === '__create__') setOpenQuickExt(true);
                    else setForm((f) => ({ ...f, externalDeveloper: e.target.value }));
                  }}
                  disabled={!refsLoaded}>
                  {externalDevelopers.map((d) => (
                    <MenuItem key={d._id} value={d._id}>
                      {d.name}{d.city ? ` — ${d.city}` : ''}
                    </MenuItem>
                  ))}
                  <MenuItem value="__create__">+ Add a developer</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth size="small" required label="Project name"
                  value={form.externalProjectName} onChange={setField('externalProjectName')} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth size="small" label="Project area"
                  value={form.externalProjectLocation} onChange={setField('externalProjectLocation')} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth size="small" label="Project type"
                  placeholder="e.g. Flats, villas, shops"
                  value={form.externalProjectType} onChange={setField('externalProjectType')} />
              </Grid>
            </Grid>
          )}

          <Divider sx={{ mb: 2 }} />
          <Typography variant="overline" color="text.secondary">Who handles it, and budget</Typography>
          <Grid container spacing={2} sx={{ mb: 2 }}>
            {canPickAgent ? (
              <Grid item xs={12} sm={6}>
                <TextField select fullWidth size="small" required label="Handled by"
                  value={form.assignedAgent} onChange={setField('assignedAgent')}>
                  {team.map((m) => (
                    <MenuItem key={m._id} value={m._id}>
                      {`${m.firstName || ''} ${m.lastName || ''}`.trim() || m.email}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
            ) : (
              <Grid item xs={12} sm={6}>
                <TextField fullWidth size="small" label="Handled by"
                  value={`${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.email || ''}
                  disabled helperText="Leads you add are yours." />
              </Grid>
            )}
            <Grid item xs={12} sm={6}>
              <TextField select fullWidth size="small" label="Priority"
                value={form.priority} onChange={setField('priority')}>
                {PRIORITIES.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField fullWidth size="small" type="number" label="Budget from"
                value={form.budgetMin} onChange={setField('budgetMin')} />
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField fullWidth size="small" type="number" label="Budget up to"
                value={form.budgetMax} onChange={setField('budgetMax')} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" label="Currency"
                value={form.budgetCurrency} onChange={setField('budgetCurrency')} />
            </Grid>
            {/* SP4+ — structured requirements (parity with dev-side Lead form). */}
            <Grid item xs={12}>
              <Typography variant="overline" color="text.secondary">What they want</Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField select fullWidth size="small" label="When they want to buy"
                value={form.reqTimeline} onChange={setField('reqTimeline')}>
                {TIMELINE_OPTIONS.map((o) => (
                  <MenuItem key={o.value || 'none'} value={o.value}>{o.label}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" label="Flat type"
                placeholder="e.g. 2BHK, 3BHK, Villa"
                value={form.reqUnitType} onChange={setField('reqUnitType')} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField select fullWidth size="small" label="Floor"
                value={form.reqFloorPreference} onChange={setField('reqFloorPreference')}>
                {FLOOR_PREF_OPTIONS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField select fullWidth size="small" label="Facing"
                value={form.reqFacing} onChange={setField('reqFacing')}>
                {FACING_OPTIONS.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth size="small" label="Things they want nearby or inside"
                placeholder="Put a comma between each, e.g. Gym, Pool, Clubhouse"
                value={form.reqAmenities} onChange={setField('reqAmenities')} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth size="small" multiline minRows={2}
                label="Anything else they asked for"
                value={form.reqSpecialRequirements}
                onChange={setField('reqSpecialRequirements')} />
            </Grid>
            {/* SP4+ — research sources for dev-side AI enrichment (optional). */}
            <Grid item xs={12}>
              <Typography variant="overline" color="text.secondary">
                Know the lead better (optional)
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                The developer can use these links to learn about the lead's work.
              </Typography>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" label="LinkedIn link"
                placeholder="https://www.linkedin.com/in/..."
                value={form.enrichLinkedinUrl}
                onChange={setField('enrichLinkedinUrl')} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" label="Company website"
                placeholder="https://..."
                value={form.enrichCompanyWebsite}
                onChange={setField('enrichCompanyWebsite')} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth size="small" multiline minRows={2} label="Notes"
                value={form.notes} onChange={setField('notes')} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth size="small" multiline minRows={2}
                label="First note (optional)"
                placeholder="What happened when you first spoke"
                value={form.creationNote} onChange={setField('creationNote')} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenCreate(false)} disabled={creating}>Cancel</Button>
          <Button variant="contained" onClick={handleCreate} disabled={creating}>
            {creating ? 'Saving…' : 'Save lead'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Quick-create external developer */}
      <Dialog open={openQuickExt} onClose={() => !quickExtBusy && setOpenQuickExt(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Add a developer</DialogTitle>
        <DialogContent dividers>
          {quickExtError && <Alert severity="error" sx={{ mb: 2 }}>{quickExtError}</Alert>}
          <TextField fullWidth size="small" required label="Name" sx={{ mb: 2 }}
            value={quickExtName} onChange={(e) => setQuickExtName(e.target.value)} />
          <TextField fullWidth size="small" label="City"
            value={quickExtCity} onChange={(e) => setQuickExtCity(e.target.value)} />
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            You can add contact details and projects later in Other developers.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenQuickExt(false)} disabled={quickExtBusy}>Cancel</Button>
          <Button variant="contained" onClick={handleQuickCreateExt} disabled={quickExtBusy}>
            {quickExtBusy ? 'Saving…' : 'Add developer'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ProspectsListPage;
