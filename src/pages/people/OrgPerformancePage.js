import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, ToggleButtonGroup, ToggleButton, Grid, Paper,
  CircularProgress, Alert, Button, Divider, Table, TableHead, TableBody,
  TableRow, TableCell, TableContainer, Chip, Avatar,
} from '@mui/material';
import { Warning } from '@mui/icons-material';
import { peopleAPI } from '../../services/api';
import Scorecard from '../../components/people/Scorecard';
import MetricTile, { METRIC_LABELS, formatValue } from '../../components/people/MetricTile';
import MoralePanel from '../../components/people/MoralePanel';
import MemberDetailDrawer from '../../components/people/MemberDetailDrawer';

const RANGES = [
  { value: 'this_week',    label: 'This week'    },
  { value: 'last_week',    label: 'Last week'    },
  { value: 'last_2_weeks', label: 'Last 2 weeks' },
  { value: 'this_month',   label: 'This month'   },
];

// Totals for the whole company, and for each head's team.
const ORG_ROLLUP_TILES = [
  { key: 'salesValue',         unit: 'currency' },
  { key: 'leadsWorked',        unit: 'number'   },
  { key: 'tasksCompleted',     unit: 'number'   },
  { key: 'interactionsLogged', unit: 'number'   },
];

const TEAM_ROLLUP_TILES = [
  { key: 'salesValue',     unit: 'currency' },
  { key: 'leadsWorked',    unit: 'number'   },
  { key: 'tasksCompleted', unit: 'number'   },
];

// Columns of the "Everyone" table.
const MEMBER_COLUMNS = [
  { key: 'salesValue',     unit: 'currency' },
  { key: 'conversionRate', unit: 'percent'  },
  { key: 'taskSlaRate',    unit: 'percent'  },
];

const OrgPerformancePage = () => {
  const [range, setRange] = useState('this_month');
  const [orgData, setOrgData] = useState(null);
  const [morale, setMorale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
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
      setMorale(moraleRes.data?.data || null);
      setFailed(false);
    } catch (e) {
      if (e.response?.status === 403) setAccess(false);
      else setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => { loadData(); }, [loadData]);

  const openDrawer = (userId) => {
    setDrawerUserId(userId);
    setDrawerOpen(true);
  };

  if (!access) {
    return <Alert severity="info">Company performance is for the owner. Ask your admin if you should see it.</Alert>;
  }

  const header = (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, mb: 3 }}>
      <Typography variant="h5" sx={{ fontWeight: 700 }}>Company performance</Typography>
      <ToggleButtonGroup value={range} exclusive onChange={(_, v) => v && setRange(v)} size="small" aria-label="Period">
        {RANGES.map(r => <ToggleButton key={r.value} value={r.value} sx={{ textTransform: 'none' }}>{r.label}</ToggleButton>)}
      </ToggleButtonGroup>
    </Box>
  );

  if (loading) {
    return <Box>{header}<CircularProgress size={32} sx={{ display: 'block', mx: 'auto', mt: 6 }} /></Box>;
  }

  if (failed) {
    return (
      <Box>
        {header}
        <Alert
          severity="warning"
          action={<Button color="inherit" size="small" onClick={loadData}>Try again</Button>}
        >
          We could not load the company's numbers. Check your internet and try again.
        </Alert>
      </Box>
    );
  }

  const heads = orgData?.heads || [];
  const orgRollup = orgData?.orgRollup || {};
  const allMembers = orgData?.members || [];

  return (
    <Box>
      {header}

      {/* Whole-company totals */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600, mb: 1.5 }}>All teams together</Typography>
        <Grid container spacing={1.5}>
          {ORG_ROLLUP_TILES.map(({ key, unit }) => (
            <Grid item xs={6} sm={3} key={key}>
              <MetricTile label={METRIC_LABELS[key]} value={orgRollup[key]} unit={unit} />
            </Grid>
          ))}
        </Grid>
      </Paper>

      {/* How people are feeling, from the weekly notes */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600, mb: 1.5 }}>How the company is feeling</Typography>
        <MoralePanel data={morale} who="company" />
      </Paper>

      {/* Each department head: their own target vs achievement, then their team's totals */}
      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600, mb: 1.5 }}>
        Department heads: target vs achievement
      </Typography>
      <Grid container spacing={2}>
        {heads.map((h) => {
          const teamRollup = h.teamRollup || {};

          return (
            <Grid item xs={12} md={6} lg={4} key={h.user?._id || h.user?.id}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {/* How many people report to this head */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="caption" color="text.secondary">
                    People in team:
                  </Typography>
                  <Typography variant="caption" sx={{ fontWeight: 700 }} data-testid="team-size">
                    {h.teamSize ?? '—'}
                  </Typography>
                </Box>

                {/* The head's own numbers */}
                <Scorecard
                  user={h.user}
                  metrics={h.metrics}
                  attainment={h.attainment}
                />

                {/* Compact team rollup line */}
                <Paper variant="outlined" sx={{ p: 1.5 }}>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary', display: 'block', mb: 1 }}>
                    Team total
                  </Typography>
                  <Divider sx={{ mb: 1 }} />
                  <Grid container spacing={1}>
                    {TEAM_ROLLUP_TILES.map(({ key, unit }) => (
                      <Grid item xs={4} key={key}>
                        <MetricTile label={METRIC_LABELS[key]} value={teamRollup[key]} unit={unit} />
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

      {/* Everyone in the company, when the server sends the list */}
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
                  {MEMBER_COLUMNS.map(({ key }) => (
                    <TableCell key={key} sx={{ fontWeight: 600 }} align="right">{METRIC_LABELS[key]}</TableCell>
                  ))}
                  <TableCell sx={{ fontWeight: 600 }} align="center">Needs attention</TableCell>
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
                      tabIndex={0}
                      aria-label={`Open ${fullName}`}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDrawer(uid); } }}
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
                      {MEMBER_COLUMNS.map(({ key, unit }) => (
                        <TableCell key={key} align="right">
                          <Typography variant="body2">{formatValue(m.metrics?.[key], unit)}</Typography>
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
                            sx={{ height: 22, fontSize: '0.688rem' }}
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
