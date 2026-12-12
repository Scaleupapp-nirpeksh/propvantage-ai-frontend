// File: src/pages/cp-portal/ProspectsListPage.js
// The channel partner's prospects: find one, see where each stands, add one.
//
// Opens with:
//   ?new=1                 the Add prospect form open (from the dashboard)
//   ?status=<status>       one status picked
//   ?show=followups | not_registered | registered

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box, Typography, Button, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Chip, CircularProgress, Alert, TextField, MenuItem,
  Dialog, DialogTitle, DialogContent, DialogActions, Grid, FormControl,
  InputLabel, Select, RadioGroup, FormControlLabel, Radio, Stack,
  IconButton, Tooltip, Collapse, InputAdornment, Card, CardActionArea, CardContent,
} from '@mui/material';
import { Add, Refresh, Search, ExpandMore, ExpandLess } from '@mui/icons-material';
import {
  cpProspectsAPI, cpExternalDevelopersAPI, cpPortalAPI, partnershipAPI, portfolioAPI,
} from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';
import {
  PROSPECT_STATUSES, CLOSED_STATUSES, PRIORITIES, STATUS_COLOR, CONTEXT_LABEL,
  statusLabel, fmtDate, fmtRelative, fullName, isCpManagerOrOwner, useIsPhone,
} from '../../components/cp-portal/cpFormat';
import { cpCan, CP_PERMS } from '../../components/cp-portal/cpAccess';

// "Show" choices. These narrow the list on this screen; they are not sent to
// the server.
const SHOW_OPTIONS = [
  { value: '', label: 'All clients' },
  { value: 'followups', label: 'Follow-up due' },
  { value: 'not_registered', label: 'Not registered with developer' },
  { value: 'registered', label: 'Registered with developer' },
];
const SHOW_VALUES = SHOW_OPTIONS.map((o) => o.value);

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
  { value: 'immediate', label: 'Immediate' },
  { value: '1-3_months', label: '1–3 months' },
  { value: '3-6_months', label: '3–6 months' },
  { value: '6-12_months', label: '6–12 months' },
  { value: '12+_months', label: '12+ months' },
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
  const [searchParams, setSearchParams] = useSearchParams();
  const auth = useAuth();
  const { user, isOwner, roleRef } = auth;
  const can = cpCan(auth);
  // What this person may do (server: routes/prospectRoutes.js, cpPortalRoutes.js,
  // externalDeveloperRoutes.js). An agent cannot read the team list or the
  // off-platform developers, so neither is asked for or offered.
  const canAdd = can(CP_PERMS.PROSPECTS_MANAGE);
  const canSeeTeam = can(CP_PERMS.TEAM_VIEW);
  const canUseExternal = can(CP_PERMS.EXTERNAL_DEVELOPERS);
  const canPickAgent = isCpManagerOrOwner(user, roleRef, isOwner) && canSeeTeam;
  const isPhone = useIsPhone();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters. Status, handled by, developer type, priority and search go to
  // the server; "show" narrows what came back.
  const [filterStatus, setFilterStatus] = useState(() => {
    const s = searchParams.get('status');
    return s && PROSPECT_STATUSES.includes(s) ? [s] : [];
  });
  const [filterShow, setFilterShow] = useState(() => {
    const s = searchParams.get('show') || '';
    return SHOW_VALUES.includes(s) ? s : '';
  });
  const [filterAgent, setFilterAgent] = useState('');
  const [filterContext, setFilterContext] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [searchText, setSearchText] = useState('');
  const [filterSearch, setFilterSearch] = useState('');
  const [moreFilters, setMoreFilters] = useState(false);

  // Team for agent picker
  const [team, setTeam] = useState([]);

  // Create dialog
  const [openCreate, setOpenCreate] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [moreDetails, setMoreDetails] = useState(false);

  // Reference data for the dialog
  const [activePartnerships, setActivePartnerships] = useState([]);
  const [externalDevelopers, setExternalDevelopers] = useState([]);
  const [projectsForPartnership, setProjectsForPartnership] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [projectsNote, setProjectsNote] = useState('');
  const [refsLoaded, setRefsLoaded] = useState(false);

  // Quick-create external developer sub-dialog
  const [openQuickExt, setOpenQuickExt] = useState(false);
  const [quickExtName, setQuickExtName] = useState('');
  const [quickExtCity, setQuickExtCity] = useState('');
  const [quickExtBusy, setQuickExtBusy] = useState(false);
  const [quickExtError, setQuickExtError] = useState('');

  // Wait until typing stops before searching.
  useEffect(() => {
    const t = setTimeout(() => setFilterSearch(searchText.trim()), 350);
    return () => clearTimeout(t);
  }, [searchText]);

  const loadList = useCallback(() => {
    setLoading(true);
    setError('');
    const params = {};
    // The server takes one status or several separated by commas.
    if (filterStatus.length > 0) params.status = filterStatus.join(',');
    if (filterAgent) params.assignedAgent = filterAgent;
    if (filterContext) params.developerContextType = filterContext;
    if (filterPriority) params.priority = filterPriority;
    if (filterSearch) params.search = filterSearch;
    cpProspectsAPI.list(params)
      .then((res) => {
        const data = res.data?.data || res.data || [];
        setItems(Array.isArray(data) ? data : (data.items || []));
      })
      .catch((err) => setError(serverReason(err, 'We could not show your clients. Check your internet and try again.')))
      .finally(() => setLoading(false));
  }, [filterStatus, filterAgent, filterContext, filterPriority, filterSearch]);

  useEffect(() => { loadList(); }, [loadList]);

  // Load team for filter + assigned-agent picker
  useEffect(() => {
    if (!canSeeTeam) return;
    cpPortalAPI.getTeam()
      .then((res) => {
        const data = res.data?.data || res.data || [];
        const list = Array.isArray(data) ? data : (data.members || data.team || []);
        setTeam(list);
      })
      .catch(() => setTeam([]));
  }, [canSeeTeam]);

  const loadRefs = useCallback(() => {
    setRefsLoaded(false);
    Promise.all([
      partnershipAPI.list({ status: 'active' }).catch(() => ({ data: { data: [] } })),
      canUseExternal
        ? cpExternalDevelopersAPI.list().catch(() => ({ data: { data: [] } }))
        : Promise.resolve({ data: { data: [] } }),
    ]).then(([pRes, eRes]) => {
      const partnerships = pRes.data?.data || pRes.data || [];
      const externals = eRes.data?.data || eRes.data || [];
      setActivePartnerships(Array.isArray(partnerships) ? partnerships.filter((p) => p.status === 'active') : []);
      setExternalDevelopers(Array.isArray(externals) ? externals : []);
      setRefsLoaded(true);
    });
  }, [canUseExternal]);

  const openCreateDialog = () => {
    setForm({
      ...initialForm,
      assignedAgent: canPickAgent ? '' : (user?._id || ''),
    });
    setCreateError('');
    setProjectsForPartnership([]);
    setMoreDetails(false);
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
    setProjectsNote('');
    // The server sends only the projects this developer has opened to your firm.
    portfolioAPI.getPortfolio(developerOrgId)
      .then((res) => {
        const portfolio = res.data?.data || res.data || {};
        setProjectsForPartnership(portfolio.projects || []);
      })
      .catch((err) => {
        setProjectsForPartnership([]);
        setProjectsNote(serverReason(err, 'We could not show this developer’s projects. Check your internet and try again.'));
      })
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
      setCreateError('Pick who will handle this client.');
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
      // The server's own reason is shown — for example when the project is not open to this firm.
      setCreateError(serverReason(err, 'We could not save this client. Check your internet and try again.'));
    } finally {
      setCreating(false);
    }
  };

  // Open the form straight away when the dashboard's Add prospect sent us here.
  useEffect(() => {
    if (searchParams.get('new') !== '1') return;
    if (canAdd) openCreateDialog();
    const next = new URLSearchParams(searchParams);
    next.delete('new');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── What each row shows ────────────────────────────────────────────────
  const developerName = (p) => {
    const type = p.developerContext?.type;
    if (type === 'platform') {
      const org = p.developerContext?.partnership?.developerOrg;
      return (org && typeof org === 'object' ? org.name : null) || 'Developer';
    }
    if (type === 'external') {
      const ext = p.developerContext?.externalDeveloper;
      return (ext && typeof ext === 'object' ? ext.name : null) || 'Developer';
    }
    return '—';
  };

  const projectName = (p) => {
    const plat = p.project?.platform;
    if (plat) return (typeof plat === 'object' ? plat.name : null) || '—';
    return p.project?.external?.name || '—';
  };

  const agentName = (p) => {
    const a = p.assignedAgent;
    if (!a || typeof a !== 'object') return '—';
    return fullName(a) || a.email || '—';
  };

  // Whether the developer has this person as a lead tagged to your firm.
  const registration = (p) => {
    if (p.developerContext?.type !== 'platform') return { label: CONTEXT_LABEL.external, color: 'default' };
    return p.pushedToLead
      ? { label: 'Registered', color: 'success' }
      : { label: 'Not registered', color: 'warning' };
  };

  const lastActivity = (p) => {
    const acts = p.activities || [];
    return acts.length === 0 ? '—' : fmtRelative(acts[acts.length - 1]?.at);
  };

  const followUp = (p) => (p.followUp?.nextDate ? fmtDate(p.followUp.nextDate) : '—');
  const followUpIsDue = (p) => {
    if (!p.followUp?.nextDate || CLOSED_STATUSES.includes(p.status)) return false;
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    return new Date(p.followUp.nextDate) <= end;
  };

  const shown = useMemo(() => {
    if (filterShow === 'followups') return items.filter(followUpIsDue);
    if (filterShow === 'not_registered') {
      return items.filter((p) => p.developerContext?.type === 'platform'
        && !p.pushedToLead && !['Lost', 'Unqualified'].includes(p.status));
    }
    if (filterShow === 'registered') return items.filter((p) => Boolean(p.pushedToLead));
    return items;
  }, [items, filterShow]);

  const filtersOn = filterStatus.length > 0 || filterShow || filterAgent || filterContext
    || filterPriority || searchText;
  const clearFilters = () => {
    setFilterStatus([]); setFilterShow(''); setFilterAgent(''); setFilterContext('');
    setFilterPriority(''); setSearchText('');
  };

  const openProspect = (p) => navigate(`/partner/prospects/${p._id}`);

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>Clients</Typography>
          <Typography variant="body2" color="text.secondary">
            Your customers for every developer, and where each one stands.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Tooltip title="Show latest">
            <IconButton aria-label="Show latest" onClick={loadList}><Refresh /></IconButton>
          </Tooltip>
          {canAdd && (
            <Button variant="contained" startIcon={<Add />} onClick={openCreateDialog}>
              Add client
            </Button>
          )}
        </Stack>
      </Box>

      {/* Filter bar */}
      <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={5}>
            <TextField fullWidth size="small" label="Search" placeholder="Name, phone or email"
              value={searchText} onChange={(e) => setSearchText(e.target.value)}
              InputProps={{ startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth size="small">
              <InputLabel>Status</InputLabel>
              <Select
                multiple
                value={filterStatus}
                onChange={(e) => setFilterStatus(typeof e.target.value === 'string' ? e.target.value.split(',') : e.target.value)}
                label="Status"
                renderValue={(sel) => sel.map(statusLabel).join(', ')}
              >
                {PROSPECT_STATUSES.map((s) => (
                  <MenuItem key={s} value={s}>{statusLabel(s)}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <TextField select fullWidth size="small" label="Show"
              value={filterShow} onChange={(e) => setFilterShow(e.target.value)}
              SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
              {SHOW_OPTIONS.map((o) => <MenuItem key={o.value || 'all'} value={o.value}>{o.label}</MenuItem>)}
            </TextField>
          </Grid>
        </Grid>

        <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
          <Button size="small" onClick={() => setMoreFilters((v) => !v)}
            endIcon={moreFilters ? <ExpandLess /> : <ExpandMore />}>
            More filters
          </Button>
          {filtersOn && <Button size="small" onClick={clearFilters}>Clear filters</Button>}
        </Stack>
        <Collapse in={moreFilters} unmountOnExit>
          <Grid container spacing={2} sx={{ mt: 0 }}>
            {canPickAgent && (
              <Grid item xs={12} sm={4}>
                <TextField select fullWidth size="small" label="Handled by"
                  value={filterAgent} onChange={(e) => setFilterAgent(e.target.value)}>
                  <MenuItem value="">All</MenuItem>
                  {team.map((m) => (
                    <MenuItem key={m._id} value={m._id}>{fullName(m) || m.email}</MenuItem>
                  ))}
                </TextField>
              </Grid>
            )}
            <Grid item xs={12} sm={4}>
              <TextField select fullWidth size="small" label="Developer type"
                value={filterContext} onChange={(e) => setFilterContext(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                <MenuItem value="platform">{CONTEXT_LABEL.platform}</MenuItem>
                <MenuItem value="external">{CONTEXT_LABEL.external}</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField select fullWidth size="small" label="Priority"
                value={filterPriority} onChange={(e) => setFilterPriority(e.target.value)}>
                <MenuItem value="">All</MenuItem>
                {PRIORITIES.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
              </TextField>
            </Grid>
          </Grid>
        </Collapse>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
      ) : shown.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="text.secondary">
            {filtersOn
              ? 'No clients match. Clear the filters to see all of them.'
              : canAdd ? 'You have no clients yet. Press Add client to start.' : 'You have no clients yet.'}
          </Typography>
        </Paper>
      ) : isPhone ? (
        <Stack spacing={1}>
          {shown.map((p) => {
            const reg = registration(p);
            return (
              <Card key={p._id} variant="outlined">
                <CardActionArea onClick={() => openProspect(p)}>
                  <CardContent sx={{ py: 1.5 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body1" sx={{ fontWeight: 600 }} noWrap>{fullName(p) || '—'}</Typography>
                        <Typography variant="body2" color="text.secondary">{p.phone || '—'}</Typography>
                      </Box>
                      <Chip size="small" label={statusLabel(p.status || 'New')} color={STATUS_COLOR[p.status] || 'default'} />
                    </Stack>
                    <Typography variant="body2" sx={{ mt: 0.5 }} noWrap>
                      {developerName(p)} · {projectName(p)}
                    </Typography>
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.75 }} flexWrap="wrap" useFlexGap>
                      <Chip size="small" variant="outlined" label={reg.label} color={reg.color} />
                      {p.followUp?.nextDate && (
                        <Typography variant="caption" color={followUpIsDue(p) ? 'error.main' : 'text.secondary'}>
                          Follow-up {followUp(p)}
                        </Typography>
                      )}
                    </Stack>
                  </CardContent>
                </CardActionArea>
              </Card>
            );
          })}
        </Stack>
      ) : (
        <Paper variant="outlined">
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Developer and project</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>With developer</TableCell>
                  {canPickAgent && <TableCell>Handled by</TableCell>}
                  <TableCell>Follow-up</TableCell>
                  <TableCell>Last activity</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((p) => {
                  const reg = registration(p);
                  return (
                    <TableRow key={p._id} hover onClick={() => openProspect(p)} sx={{ cursor: 'pointer' }}>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{fullName(p) || '—'}</Typography>
                        <Typography variant="caption" color="text.secondary">{p.phone || '—'}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{developerName(p)}</Typography>
                        <Typography variant="caption" color="text.secondary">{projectName(p)}</Typography>
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} alignItems="center">
                          <Chip size="small" label={statusLabel(p.status || 'New')} color={STATUS_COLOR[p.status] || 'default'} />
                          {(p.scoreGrade === 'Hot' || p.scoreGrade === 'Warm') && (
                            <Chip size="small" variant="outlined" label={p.scoreGrade}
                              color={p.scoreGrade === 'Hot' ? 'error' : 'warning'} />
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Chip size="small" variant="outlined" label={reg.label} color={reg.color} />
                      </TableCell>
                      {canPickAgent && <TableCell>{agentName(p)}</TableCell>}
                      <TableCell sx={{ color: followUpIsDue(p) ? 'error.main' : 'inherit' }}>{followUp(p)}</TableCell>
                      <TableCell>{lastActivity(p)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* Add client */}
      <Dialog open={openCreate} onClose={() => !creating && setOpenCreate(false)} maxWidth="sm" fullWidth fullScreen={isPhone}>
        <DialogTitle>Add client</DialogTitle>
        <DialogContent dividers>
          {createError && <Alert severity="error" sx={{ mb: 2 }}>{createError}</Alert>}

          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" required label="First name"
                value={form.firstName} onChange={setField('firstName')} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth size="small" label="Last name"
                value={form.lastName} onChange={setField('lastName')} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth size="small" required label="Phone" type="tel"
                value={form.phone} onChange={setField('phone')} />
            </Grid>
          </Grid>

          <Typography variant="subtitle2" sx={{ mt: 3, mb: canUseExternal ? 0 : 1 }}>Which developer is this for?</Typography>
          {canUseExternal && (
            <RadioGroup value={form.contextType} onChange={setField('contextType')} sx={{ mb: 1 }}>
              <FormControlLabel value="platform" control={<Radio />} label="A developer you work with on PropVantage" />
              <FormControlLabel value="external" control={<Radio />} label="A developer not on PropVantage" />
            </RadioGroup>
          )}

          {form.contextType === 'platform' && (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField select fullWidth size="small" required label="Developer"
                  value={form.partnership}
                  onChange={(e) => setForm((f) => ({ ...f, partnership: e.target.value, platformProject: '' }))}
                  disabled={!refsLoaded}
                  helperText={refsLoaded && activePartnerships.length === 0
                    ? 'You have no active partnership yet. Apply to a developer in Marketplace.' : ''}>
                  {activePartnerships.length === 0 && (
                    <MenuItem value="" disabled>No active partnerships</MenuItem>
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
                  helperText={loadingProjects ? 'Getting projects…'
                    : projectsNote || (form.partnership && projectsForPartnership.length === 0
                      ? 'No projects are open to you with this developer yet.' : '')}>
                  {projectsForPartnership.length === 0 && (
                    <MenuItem value="" disabled>No projects are open to you with this developer yet.</MenuItem>
                  )}
                  {projectsForPartnership.map((pr) => {
                    // Project.location is an object {city, area, …}, not text.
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
            <Grid container spacing={2}>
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
            </Grid>
          )}

          {canPickAgent ? (
            <TextField select fullWidth size="small" required label="Handled by" sx={{ mt: 2 }}
              value={form.assignedAgent} onChange={setField('assignedAgent')}>
              {team.map((m) => (
                <MenuItem key={m._id} value={m._id}>{fullName(m) || m.email}</MenuItem>
              ))}
            </TextField>
          ) : (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
              This client will be handled by you.
            </Typography>
          )}

          <Button sx={{ mt: 2 }} onClick={() => setMoreDetails((v) => !v)}
            endIcon={moreDetails ? <ExpandLess /> : <ExpandMore />}>
            More details
          </Button>
          <Collapse in={moreDetails} unmountOnExit>
            <Grid container spacing={2} sx={{ mt: 0 }}>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth size="small" type="email" label="Email"
                  value={form.email} onChange={setField('email')} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField select fullWidth size="small" label="Priority"
                  value={form.priority} onChange={setField('priority')}>
                  {PRIORITIES.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
                </TextField>
              </Grid>
              {form.contextType === 'external' && (
                <>
                  <Grid item xs={12} sm={6}>
                    <TextField fullWidth size="small" label="Project location"
                      value={form.externalProjectLocation} onChange={setField('externalProjectLocation')} />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField fullWidth size="small" label="Project type"
                      placeholder="e.g. Apartment, villa, commercial"
                      value={form.externalProjectType} onChange={setField('externalProjectType')} />
                  </Grid>
                </>
              )}
              <Grid item xs={6} sm={4}>
                <TextField fullWidth size="small" type="number" label="Budget min"
                  value={form.budgetMin} onChange={setField('budgetMin')} />
              </Grid>
              <Grid item xs={6} sm={4}>
                <TextField fullWidth size="small" type="number" label="Budget max"
                  value={form.budgetMax} onChange={setField('budgetMax')} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField fullWidth size="small" label="Currency"
                  value={form.budgetCurrency} onChange={setField('budgetCurrency')} />
              </Grid>

              <Grid item xs={12}>
                <Typography variant="subtitle2">Requirements</Typography>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField select fullWidth size="small" label="Timeline"
                  value={form.reqTimeline} onChange={setField('reqTimeline')}
                  SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
                  {TIMELINE_OPTIONS.map((o) => (
                    <MenuItem key={o.value || 'none'} value={o.value}>{o.label}</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth size="small" label="Unit type"
                  placeholder="e.g. 2BHK, 3BHK, Villa"
                  value={form.reqUnitType} onChange={setField('reqUnitType')} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField select fullWidth size="small" label="Floor preference"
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
                <TextField fullWidth size="small" label="Preferred amenities"
                  placeholder="Put a comma between each, e.g. Gym, Pool, Clubhouse"
                  value={form.reqAmenities} onChange={setField('reqAmenities')} />
              </Grid>
              <Grid item xs={12}>
                <TextField fullWidth size="small" multiline minRows={2}
                  label="Special requirements"
                  value={form.reqSpecialRequirements}
                  onChange={setField('reqSpecialRequirements')} />
              </Grid>

              <Grid item xs={12}>
                <Typography variant="subtitle2">About the customer</Typography>
                <Typography variant="caption" color="text.secondary">
                  The developer can use these links to learn about the customer’s work.
                </Typography>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth size="small" label="LinkedIn profile link"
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
                  label="First activity note"
                  placeholder="What happened when you first spoke"
                  value={form.creationNote} onChange={setField('creationNote')} />
              </Grid>
            </Grid>
          </Collapse>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setOpenCreate(false)} disabled={creating}>Cancel</Button>
          <Button variant="contained" onClick={handleCreate} disabled={creating}>
            {creating ? 'Saving…' : 'Save client'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Quick-create off-platform developer */}
      <Dialog open={openQuickExt} onClose={() => !quickExtBusy && setOpenQuickExt(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Add a developer</DialogTitle>
        <DialogContent dividers>
          {quickExtError && <Alert severity="error" sx={{ mb: 2 }}>{quickExtError}</Alert>}
          <TextField fullWidth size="small" required label="Developer name" sx={{ mb: 2 }}
            value={quickExtName} onChange={(e) => setQuickExtName(e.target.value)} />
          <TextField fullWidth size="small" label="City"
            value={quickExtCity} onChange={(e) => setQuickExtCity(e.target.value)} />
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            You can add contact details and projects later under Other developers.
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
