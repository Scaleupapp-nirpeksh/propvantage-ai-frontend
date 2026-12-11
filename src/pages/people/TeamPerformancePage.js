import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, ToggleButtonGroup, ToggleButton, Grid, Paper,
  CircularProgress, Alert, Button,
} from '@mui/material';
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
  const [range, setRange] = useState('this_month');
  const [teamData, setTeamData] = useState(null);
  const [morale, setMorale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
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

  if (!access) {
    return <Alert severity="info">Team performance is for team heads. Ask your admin if you should see it.</Alert>;
  }

  const members = teamData?.members || [];
  const notesSent = members.filter((m) => m.reflectionIn === true).length;

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, mb: 3 }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>Team performance</Typography>
        <ToggleButtonGroup value={range} exclusive onChange={(_, v) => v && setRange(v)} size="small" aria-label="Period">
          {RANGES.map(r => <ToggleButton key={r.value} value={r.value} sx={{ textTransform: 'none' }}>{r.label}</ToggleButton>)}
        </ToggleButtonGroup>
      </Box>

      {loading && <CircularProgress size={32} sx={{ display: 'block', mx: 'auto', mt: 6 }} />}

      {!loading && failed && (
        <Alert
          severity="warning"
          action={<Button color="inherit" size="small" onClick={loadData}>Try again</Button>}
        >
          We could not load the team's numbers. Check your internet and try again.
        </Alert>
      )}

      {!loading && !failed && (
        <>
          <Paper sx={{ p: 2, mb: 3 }}>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600, mb: 1.5 }}>
              How the team is feeling
            </Typography>
            <MoralePanel data={morale} who="team" />
          </Paper>

          <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>
              Target vs achievement
            </Typography>
            {members.length > 0 && (
              <Typography variant="body2" color="text.secondary">
                Weekly note sent this week: {notesSent} of {members.length}. Tap a person for details.
              </Typography>
            )}
          </Box>

          <Grid container spacing={2}>
            {members.map((m) => {
              const uid = m.user?._id || m.user?.id;
              return (
                <Grid item xs={12} md={6} lg={4} key={uid}>
                  <Scorecard
                    user={m.user}
                    metrics={m.metrics}
                    attainment={m.attainment}
                    flagCount={m.flagCount}
                    weeklyNoteSent={m.reflectionIn}
                    onClick={() => {
                      setDrawerUserId(uid);
                      setDrawerOpen(true);
                    }}
                  />
                </Grid>
              );
            })}
            {members.length === 0 && (
              <Grid item xs={12}>
                <Alert severity="info">No one in your team yet.</Alert>
              </Grid>
            )}
          </Grid>
        </>
      )}

      <MemberDetailDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        userId={drawerUserId}
        range={range}
        allowSetTargets
        allowAck
        onTargetsSaved={loadData}
      />
    </Box>
  );
};

export default TeamPerformancePage;
