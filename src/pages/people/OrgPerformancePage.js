import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, ToggleButtonGroup, ToggleButton, Grid, Paper,
  CircularProgress, Alert, Divider, Table, TableHead, TableBody,
  TableRow, TableCell, TableContainer, Chip, Avatar,
} from '@mui/material';
import { Warning } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { peopleAPI } from '../../services/api';
import Scorecard from '../../components/people/Scorecard';
import MetricTile from '../../components/people/MetricTile';
import MoralePanel from '../../components/people/MoralePanel';
import MemberDetailDrawer from '../../components/people/MemberDetailDrawer';

const RANGES = [
  { value: 'this_week',    label: 'This week'    },
  { value: 'last_week',    label: 'Last week'    },
  { value: 'last_2_weeks', label: 'Last 2 weeks' },
  { value: 'this_month',   label: 'This month'   },
];

const ORG_ROLLUP_TILES = [
  { label: 'Leads worked',  key: 'leadsWorked',        unit: 'number'   },
  { label: 'Booking value', key: 'salesValue',         unit: 'currency' },
  { label: 'Tasks done',    key: 'tasksCompleted',     unit: 'number'   },
  { label: 'Calls and meetings', key: 'interactionsLogged', unit: 'number'   },
];

const TEAM_ROLLUP_TILES = [
  { label: 'Leads worked', key: 'leadsWorked',    unit: 'number'   },
  { label: 'Booking value', key: 'salesValue',     unit: 'currency' },
  { label: 'Tasks done',   key: 'tasksCompleted', unit: 'number'   },
];

/**
 * Normalise attainment from the new shape { key: { actual, target, pct } }
 * to the fraction (0-1) that Scorecard expects (it does * 100 internally).
 */
const normaliseAttainment = (attainment = {}) =>
  Object.fromEntries(
    Object.entries(attainment).map(([k, v]) => [
      k,
      typeof v === 'object' && v !== null && 'pct' in v ? v.pct / 100 : v,
    ])
  );

const MEMBER_TILES = [
  { label: 'Booking value', key: 'salesValue', unit: 'currency' },
  { label: 'Leads that booked', key: 'conversionRate', unit: 'percent' },
  { label: 'Tasks on time', key: 'taskSlaRate',   unit: 'percent' },
];

const OrgPerformancePage = () => {
  const { enqueueSnackbar } = useSnackbar();
  const [range, setRange] = useState('this_month');
  const [orgData, setOrgData] = useState(null);
  const [morale, setMorale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState(true);
  const [drawerUserId, setDrawerUserId] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [orgRes, moraleRes] = await Promise.all([
        peopleAPI.org({ range }),
        peopleAPI.moraleOrg().catch(() => ({ data: null })),
      ]);
      setOrgData(orgRes.data?.data || orgRes.data);
      setMorale(moraleRes.data?.data || moraleRes.data);
    } catch (e) {
      if (e.response?.status === 403) { setAccess(false); }
      else enqueueSnackbar('We could not load the numbers. Check your internet and try again.', { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [range, enqueueSnackbar]);

  useEffect(() => { loadData(); }, [loadData]);

  const openDrawer = (userId) => {
    setDrawerUserId(userId);
    setDrawerOpen(true);
  };

  if (!access) return <Alert severity="error">You do not have access to company numbers. Ask your admin.</Alert>;
  if (loading) return <CircularProgress size={32} sx={{ display: 'block', mx: 'auto', mt: 6 }} />;

  const heads = orgData?.heads || [];
  const orgRollup = orgData?.orgRollup || {};
  const allMembers = orgData?.members || [];

  return (
    <Box>
      {/* Header + time-range toggle */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>Company numbers</Typography>
        <ToggleButtonGroup value={range} exclusive onChange={(_, v) => v && setRange(v)} size="small">
          {RANGES.map(r => <ToggleButton key={r.value} value={r.value}>{r.label}</ToggleButton>)}
        </ToggleButtonGroup>
      </Box>

      {/* Org-level rollup row */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1.5 }}>Whole company</Typography>
        <Grid container spacing={1.5}>
          {ORG_ROLLUP_TILES.map(({ label, key, unit }) => (
            <Grid item xs={6} sm={3} key={key}>
              <MetricTile label={label} value={orgRollup[key]} unit={unit} />
            </Grid>
          ))}
        </Grid>
      </Paper>

      {/* Morale panel */}
      {morale && (
        <Paper sx={{ p: 2, mb: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1.5 }}>Company mood</Typography>
          <MoralePanel data={morale} />
        </Paper>
      )}

      {/* Per department-head section */}
      <Grid container spacing={2}>
        {heads.map((h) => {
          const teamRollup = h.teamRollup || {};
          const normAttainment = normaliseAttainment(h.attainment);

          return (
            <Grid item xs={12} md={6} lg={4} key={h.user?._id || h.user?.id}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {/* Team size badge above the scorecard */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="caption" color="text.secondary">
                    People in team:
                  </Typography>
                  <Typography variant="caption" sx={{ fontWeight: 700 }} data-testid="team-size">
                    {h.teamSize ?? '—'}
                  </Typography>
                </Box>

                {/* Head's own scorecard */}
                <Scorecard
                  user={h.user}
                  metrics={h.metrics}
                  attainment={normAttainment}
                />

                {/* Compact team rollup line */}
                <Paper variant="outlined" sx={{ p: 1.5 }}>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary', display: 'block', mb: 1 }}>
                    Team total
                  </Typography>
                  <Divider sx={{ mb: 1 }} />
                  <Grid container spacing={1}>
                    {TEAM_ROLLUP_TILES.map(({ label, key, unit }) => (
                      <Grid item xs={4} key={key}>
                        <MetricTile label={label} value={teamRollup[key]} unit={unit} />
                      </Grid>
                    ))}
                  </Grid>
                </Paper>
              </Box>
            </Grid>
          );
        })}

        {heads.length === 0 && (
          <Grid item xs={12}>
            <Alert severity="info">No department heads yet.</Alert>
          </Grid>
        )}
      </Grid>

      {/* All Employees section (Owner-visible — shown when members are returned) */}
      {allMembers.length > 0 && (
        <Box sx={{ mt: 4 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 2 }}>
            Everyone
            <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1 }}>
              ({allMembers.length})
            </Typography>
          </Typography>
          <TableContainer component={Paper}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 600 }}>Name</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Role</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Booking value</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Leads that booked</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>Tasks on time</TableCell>
                  <TableCell sx={{ fontWeight: 600 }} align="center">Warnings</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {allMembers.map((m) => {
                  const uid = m.user?._id || m.user?.id;
                  const firstName = m.user?.firstName || '';
                  const lastName = m.user?.lastName || '';
                  const fullName = `${firstName} ${lastName}`.trim() || '—';
                  const role = m.user?.role || '—';
                  return (
                    <TableRow
                      key={uid}
                      hover
                      onClick={() => openDrawer(uid)}
                      sx={{ cursor: 'pointer' }}
                    >
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Avatar sx={{ width: 28, height: 28, fontSize: '0.75rem', bgcolor: 'primary.main' }}>
                            {firstName.charAt(0)}{lastName.charAt(0)}
                          </Avatar>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{fullName}</Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">{role}</Typography>
                      </TableCell>
                      {MEMBER_TILES.map(({ key, unit }) => (
                        <TableCell key={key}>
                          <MetricTile
                            label=""
                            value={m.metrics?.[key]}
                            unit={unit}
                          />
                        </TableCell>
                      ))}
                      <TableCell align="center">
                        {(m.flagCount > 0) ? (
                          <Chip
                            size="small"
                            icon={<Warning sx={{ fontSize: '0.875rem !important' }} />}
                            label={m.flagCount}
                            color="error"
                            variant="outlined"
                            sx={{ height: 22, fontSize: '0.625rem' }}
                          />
                        ) : (
                          <Typography variant="caption" color="text.disabled">—</Typography>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}

      {/* Member detail drawer */}
      <MemberDetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        userId={drawerUserId}
        range={range}
        allowSetTargets={false}
      />
    </Box>
  );
};

export default OrgPerformancePage;
