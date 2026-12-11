// File: src/pages/cp-portal/DeveloperPerformanceDetailPage.js
// /partner/developers/performance — how your prospects are doing with each
// developer: how many you have, how many booked, and the commission paid.
// Data: GET /cp/analytics/developers (all-time).

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Card, CardContent, Typography, Grid, Stack, Chip, Skeleton, Alert, Button,
} from '@mui/material';
import { cpAnalyticsAPI } from '../../services/api';
import { fmtMoneyIN, fmtPct, CONTEXT_LABEL } from '../../components/cp-portal/cpFormat';

const Stat = ({ label, value }) => (
  <Grid item xs={6} sm={3}>
    <Typography variant="caption" color="text.secondary">{label}</Typography>
    <Typography variant="body1" sx={{ fontWeight: 600 }}>{value}</Typography>
  </Grid>
);

const compare = (delta) => {
  if (typeof delta !== 'number' || Math.round(Math.abs(delta) * 100) === 0) return { text: 'Same as your average', color: 'text.secondary' };
  return delta > 0
    ? { text: `${fmtPct(delta)} above your average`, color: 'success.main' }
    : { text: `${fmtPct(Math.abs(delta))} below your average`, color: 'error.main' };
};

const DeveloperPerformanceDetailPage = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    cpAnalyticsAPI.getDevelopers({ range: 'all' })
      .then((r) => { if (!cancelled) { setData(r.data?.data); setLoading(false); } })
      .catch(() => { if (!cancelled) { setData(null); setFailed(true); setLoading(false); } });
    return () => { cancelled = true; };
  }, []);

  const developers = data?.developers || [];

  return (
    <Box>
      <Box sx={{ mb: 2 }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>Developer performance</Typography>
        <Typography variant="body2" color="text.secondary">
          How your prospects are doing with each developer.
          {!loading && developers.length > 0 && ` Across all developers, ${fmtPct(data?.overallConversion ?? 0)} of your prospects booked.`}
        </Typography>
      </Box>

      {failed && (
        <Alert severity="error" sx={{ mb: 2 }}>
          We could not show this. Check your internet and open this page again.
        </Alert>
      )}

      {loading ? (
        <Stack spacing={2}><Skeleton variant="rectangular" height={110} /><Skeleton variant="rectangular" height={110} /></Stack>
      ) : developers.length === 0 && !failed ? (
        <Card variant="outlined"><CardContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            You have no prospects with any developer yet.
          </Typography>
          <Button variant="contained" onClick={() => navigate('/partner/prospects?new=1')}>Add prospect</Button>
        </CardContent></Card>
      ) : (
        <Stack spacing={2}>
          {developers.map((d) => {
            const cmp = compare(d.deltaVsOverall);
            const booked = d.conversionRate > 0;
            return (
              <Card key={`${d.context}-${String(d.id || d.name)}`} variant="outlined">
                <CardContent>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }} flexWrap="wrap" useFlexGap>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{d.name || 'Developer'}</Typography>
                    <Chip size="small" variant="outlined" label={CONTEXT_LABEL[d.context] || 'Developer'} />
                  </Stack>
                  <Grid container spacing={2}>
                    <Stat label="Prospects" value={d.prospects ?? 0} />
                    <Stat label="Booked" value={fmtPct(d.conversionRate)} />
                    <Stat label="Commission paid" value={fmtMoneyIN(d.commissionRealised)} />
                    {booked && <Stat label="Average days to booking" value={Math.round(d.avgTimeToBookingDays)} />}
                    {d.context === 'platform' && typeof d.leadAcceptanceRate === 'number' && (
                      <Stat label="Registered leads booked" value={fmtPct(d.leadAcceptanceRate)} />
                    )}
                  </Grid>
                  {developers.length > 1 && (
                    <Typography variant="caption" sx={{ color: cmp.color, display: 'block', mt: 1 }}>
                      Booked: {cmp.text}
                    </Typography>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}
    </Box>
  );
};

export default DeveloperPerformanceDetailPage;
