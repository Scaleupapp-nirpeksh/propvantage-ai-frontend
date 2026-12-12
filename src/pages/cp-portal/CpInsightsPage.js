// File: src/pages/cp-portal/CpInsightsPage.js
// /partner/insights — written summaries of the firm's own numbers, one topic
// at a time. The weekly and monthly summaries are prepared on a schedule; the
// others are written when asked for. All of them come from
// GET /cp/insights/:surface and count towards the firm's daily limit.

import React, { useState } from 'react';
import {
  Box, Typography, Stack, TextField, MenuItem,
} from '@mui/material';
import { useAuth } from '../../context/AuthContext';
import AIInsightCard from '../../components/ai/AIInsightCard';
import AIQuotaIndicator from '../../components/ai/AIQuotaIndicator';
import { useIsPhone } from '../../components/cp-portal/cpFormat';

// value = the summary name the server knows.
const TOPICS = [
  { value: 'weekly_digest', label: 'This week' },
  { value: 'monthly_digest', label: 'This month' },
  { value: 'pipeline_health', label: 'Clients' },
  { value: 'commission_overview', label: 'Commission' },
  { value: 'commission_reconciliation', label: 'Reconciliation' },
  { value: 'developer_performance', label: 'Developers' },
  { value: 'agent_performance', label: 'Team', teamOnly: true },
];

const CpInsightsPage = () => {
  const { checkPerm } = useAuth();
  const canViewTeam = typeof checkPerm === 'function' && checkPerm('cp_analytics:view_team');
  const topics = TOPICS.filter((t) => !t.teamOnly || canViewTeam);
  const [topic, setTopic] = useState('weekly_digest');
  const isPhone = useIsPhone();

  return (
    <Box sx={{ maxWidth: 860 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mb: 2 }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>Summaries</Typography>
          <Typography variant="body2" color="text.secondary">
            A short written summary of your own numbers. The weekly one is prepared every Sunday night
            and the monthly one on the 1st.
          </Typography>
        </Box>
        <AIQuotaIndicator />
      </Stack>

      {/* One full-width, finger-sized picker on a phone. */}
      <TextField select size={isPhone ? 'medium' : 'small'} label="Summary of" value={topic}
        onChange={(e) => setTopic(e.target.value)} sx={{ mb: 2, minWidth: 220 }} fullWidth={isPhone}>
        {topics.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
      </TextField>

      <AIInsightCard key={topic} surface={topic} compact={false} />
    </Box>
  );
};

export default CpInsightsPage;
