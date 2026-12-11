import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, ToggleButtonGroup, ToggleButton, Grid, Paper,
  CircularProgress, Alert,
} from '@mui/material';
import { useSnackbar } from 'notistack';
import { peopleAPI } from '../../services/api';
import Scorecard from '../../components/people/Scorecard';
import MoralePanel from '../../components/people/MoralePanel';
import MemberDetailDrawer from '../../components/people/MemberDetailDrawer';

const RANGES = [
  { value: 'this_week',    label: 'This week'    },
  { value: 'last_week',    label: 'Last week'    },
  { value: 'last_2_weeks', label: 'Last 2 weeks' },
  { value: 'this_month',   label: 'This month'   },
];

const TeamPerformancePage = () => {
  const { enqueueSnackbar } = useSnackbar();
  const [range, setRange] = useState('this_month');
  const [teamData, setTeamData] = useState(null);
  const [morale, setMorale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState(true);
  const [drawerUserId, setDrawerUserId] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [teamRes, moraleRes] = await Promise.all([
        peopleAPI.team({ range }),
        peopleAPI.moraleTeam().catch(() => ({ data: null })),
      ]);
      setTeamData(teamRes.data?.data || teamRes.data);
      setMorale(moraleRes.data?.data || moraleRes.data);
    } catch (e) {
      if (e.response?.status === 403) { setAccess(false); }
      else enqueueSnackbar('We could not load the numbers. Check your internet and try again.', { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [range, enqueueSnackbar]);

  useEffect(() => { loadData(); }, [loadData]);

  if (!access) return <Alert severity="error">You do not have access to team numbers. Ask your admin.</Alert>;
  if (loading) return <CircularProgress size={32} sx={{ display: 'block', mx: 'auto', mt: 6 }} />;

  const members = teamData?.members || [];

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>Team numbers</Typography>
        <ToggleButtonGroup value={range} exclusive onChange={(_, v) => v && setRange(v)} size="small">
          {RANGES.map(r => <ToggleButton key={r.value} value={r.value}>{r.label}</ToggleButton>)}
        </ToggleButtonGroup>
      </Box>

      {morale && (
        <Paper sx={{ p: 2, mb: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1.5 }}>Team mood</Typography>
          <MoralePanel data={morale} />
        </Paper>
      )}

      <Grid container spacing={2}>
        {members.map((m) => (
          <Grid item xs={12} md={6} lg={4} key={m.user?._id || m.user?.id}>
            <Scorecard
              user={m.user}
              metrics={m.metrics}
              attainment={m.attainment}
              trend={m.trend}
              vsTeamMedian={m.vsTeamMedian}
              flags={m.flags}
              onClick={() => {
                setDrawerUserId(m.user?._id || m.user?.id);
                setDrawerOpen(true);
              }}
            />
          </Grid>
        ))}
        {members.length === 0 && (
          <Grid item xs={12}>
            <Alert severity="info">No one in your team yet.</Alert>
          </Grid>
        )}
      </Grid>

      <MemberDetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        userId={drawerUserId}
        range={range}
        allowSetTargets
      />
    </Box>
  );
};

export default TeamPerformancePage;
