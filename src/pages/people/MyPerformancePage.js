import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, ToggleButtonGroup, ToggleButton, Grid, Paper,
  Tab, Tabs, CircularProgress, Alert, Button,
} from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { peopleAPI } from '../../services/api';
import MetricTile, { METRIC_LABELS } from '../../components/people/MetricTile';
import RedFlagInbox from '../../components/people/RedFlagInbox';
import ReflectionEditor from '../../components/people/ReflectionEditor';
import ReflectionHistory from '../../components/people/ReflectionHistory';

const RANGES = [
  { value: 'this_week',   label: 'This week'   },
  { value: 'last_week',   label: 'Last week'   },
  { value: 'last_2_weeks',label: 'Last 2 weeks'},
  { value: 'this_month',  label: 'This month'  },
];

// `target` names the server's target-vs-achievement entry for that number.
const METRIC_TILES = [
  { key: 'salesValue',         unit: 'currency', target: 'salesValue' },
  { key: 'salesCount',         unit: 'number',   target: 'salesCount' },
  { key: 'leadsWorked',        unit: 'number',   target: 'leadsWorked' },
  { key: 'conversionRate',     unit: 'percent' },
  { key: 'taskSlaRate',        unit: 'percent',  target: 'taskSlaRate' },
  { key: 'interactionsLogged', unit: 'number' },
];

const TAB_ATTENTION = 0;
const TAB_NOTE = 1;
const TAB_PAST = 2;

const MyPerformancePage = () => {
  const [searchParams] = useSearchParams();
  const [range, setRange] = useState('this_month');
  // The reminder banner opens this page straight on the weekly note.
  const [tab, setTab] = useState(searchParams.get('tab') === 'note' ? TAB_NOTE : TAB_ATTENTION);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [reflHistory, setReflHistory] = useState([]);
  const [currentWeek, setCurrentWeek] = useState(null);
  const [weekFailed, setWeekFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadReflHistory = useCallback(async () => {
    try {
      const res = await peopleAPI.listReflections();
      setReflHistory(res.data?.data || []);
    } catch {
      // Past notes are not essential; the tab simply stays empty.
    }
  }, []);

  // Which week the weekly note is for. Kept apart from the numbers so that
  // one failing does not hide the other.
  const loadCurrentWeek = useCallback(async () => {
    try {
      const res = await peopleAPI.reflectionCurrent();
      const isoWeek = res.data?.data?.isoWeek || res.data?.isoWeek || null;
      setCurrentWeek(isoWeek);
      setWeekFailed(!isoWeek);
    } catch {
      setWeekFailed(true);
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const meRes = await peopleAPI.me({ range });
      setData(meRes.data?.data || meRes.data);
      setFailed(false);
    } catch {
      setData(null);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => { loadCurrentWeek(); }, [loadCurrentWeek]);
  useEffect(() => { loadReflHistory(); }, [loadReflHistory]);

  const metrics = data?.metrics || {};
  const attainment = data?.attainment || {};
  const trend = data?.trend || {};
  // The server compares with the team over a whole month only.
  const vsMedian = range === 'this_month' ? (data?.vsTeamMedian || {}) : {};
  const flags = data?.flags || {};
  const attentionCount = data?.flagCount || 0;

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, mb: 3 }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>My performance</Typography>
        <ToggleButtonGroup value={range} exclusive onChange={(_, v) => v && setRange(v)} size="small" aria-label="Period">
          {RANGES.map(r => <ToggleButton key={r.value} value={r.value} sx={{ textTransform: 'none' }}>{r.label}</ToggleButton>)}
        </ToggleButtonGroup>
      </Box>

      {/* Target vs achievement */}
      {loading && <CircularProgress size={32} sx={{ display: 'block', mx: 'auto', my: 4 }} />}
      {!loading && failed && (
        <Alert
          severity="warning"
          sx={{ mb: 3 }}
          action={<Button color="inherit" size="small" onClick={loadData}>Try again</Button>}
        >
          We could not load your numbers. Check your internet and try again.
        </Alert>
      )}
      {!loading && !failed && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {METRIC_TILES.map(({ key, unit, target }) => (
            <Grid item xs={6} sm={4} lg={2} key={key}>
              <MetricTile
                label={METRIC_LABELS[key]}
                value={metrics[key]}
                unit={unit}
                trend={trend[key]}
                vsMedian={vsMedian[key]}
                achievement={target ? attainment[target] : undefined}
              />
            </Grid>
          ))}
        </Grid>
      )}

      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" allowScrollButtonsMobile sx={{ mb: 2 }}>
        <Tab label={attentionCount > 0 ? `Needs attention (${attentionCount})` : 'Needs attention'} sx={{ textTransform: 'none' }} />
        <Tab label="Weekly note" sx={{ textTransform: 'none' }} />
        <Tab label="Past weekly notes" sx={{ textTransform: 'none' }} />
      </Tabs>

      {tab === TAB_ATTENTION && (
        <Paper sx={{ p: 2 }}>
          {failed ? (
            <Typography variant="body2" color="text.secondary">This could not be loaded.</Typography>
          ) : loading ? (
            <CircularProgress size={24} sx={{ display: 'block', mx: 'auto', my: 2 }} />
          ) : (
            <RedFlagInbox flags={flags} />
          )}
        </Paper>
      )}
      {tab === TAB_NOTE && (
        <Paper sx={{ p: 2 }}>
          {currentWeek ? (
            <ReflectionEditor isoWeek={currentWeek} onSubmitted={() => { loadData(); loadReflHistory(); }} />
          ) : weekFailed ? (
            <Alert
              severity="warning"
              action={<Button color="inherit" size="small" onClick={loadCurrentWeek}>Try again</Button>}
            >
              We could not open your weekly note. Check your internet and try again.
            </Alert>
          ) : (
            <CircularProgress size={24} sx={{ display: 'block', mx: 'auto', my: 2 }} />
          )}
        </Paper>
      )}
      {tab === TAB_PAST && (
        <Paper sx={{ p: 2 }}>
          <ReflectionHistory reflections={reflHistory} />
        </Paper>
      )}
    </Box>
  );
};

export default MyPerformancePage;
