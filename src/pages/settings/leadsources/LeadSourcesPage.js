// File: src/pages/settings/leadsources/LeadSourcesPage.js
// Settings > Lead sources. Bring in leads from everywhere: the website form,
// Google Ads lead forms, Facebook / Instagram lead ads (through a lead tool or
// a file), and property portals (by email, file or directly). Shows each
// source's private address, what arrived, and telling the ads what became a booking.
import React, { useCallback, useEffect, useState } from 'react';
import { Box, Alert, Button, Stack, Grid, Typography, Link } from '@mui/material';
import { MoveToInbox } from '@mui/icons-material';
import { useAuth } from '../../../context/AuthContext';
import { leadSourcesAPI } from '../../../services/api';
import { PageHeader } from '../../../components/common';
import { FormSkeleton } from '../../../components/common/LoadingSkeleton';
import SourceCard from './SourceCard';
import ActivityList from './ActivityList';
import UploadCard from './UploadCard';
import AdReportingCard from './AdReportingCard';
import { errorMessage } from './helpers';

const LeadSourcesPage = () => {
  const { checkPerm } = useAuth();
  const can = (p) => Boolean(checkPerm && checkPerm(p));
  const canView = can('lead_sources:view');
  const canManage = can('lead_sources:manage');
  const canMakeLead = canView && can('leads:create');

  const [state, setState] = useState(null);
  const [choices, setChoices] = useState({ projects: [], people: [] });
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [counts, setCounts] = useState({});

  const load = useCallback(async () => {
    setError('');
    try {
      const [s, c] = await Promise.all([leadSourcesAPI.getSources(), leadSourcesAPI.getChoices()]);
      setState(s.data.data);
      setChoices(c.data.data || { projects: [], people: [] });
    } catch (err) {
      setError(errorMessage(err, 'We could not open lead sources. Check your internet and try again.'));
    }
  }, []);

  useEffect(() => { if (canView) load(); }, [canView, load]);

  const replaceSource = useCallback((next) => {
    setState((s) => ({ ...s, sources: s.sources.map((x) => (x.kind === next.kind ? next : x)) }));
  }, []);
  const refreshActivity = useCallback(() => setRefreshKey((k) => k + 1), []);
  const onCounts = useCallback((c) => setCounts(c), []);

  const header = (
    <PageHeader
      title="Lead sources"
      subtitle="Bring in leads from your website, Google Ads, Facebook, Instagram and property portals"
      icon={MoveToInbox}
    />
  );

  if (!canView) {
    return (
      <Box>
        {header}
        <Alert severity="info">Your role does not include lead sources. Ask your company admin if you need it.</Alert>
      </Box>
    );
  }
  if (error) {
    return (
      <Box>
        {header}
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert>
      </Box>
    );
  }
  if (!state) return <Box>{header}<FormSkeleton /></Box>;

  const fc = state.forwardingConfirmation;
  const needsYou = counts.review ?? state.counts?.needsYou ?? 0;

  return (
    <Box>
      {header}
      <Stack spacing={2.5}>
        {fc && (
          <Alert severity="warning">
            <Typography fontWeight={700}>Your mailbox is asking you to confirm forwarding.</Typography>
            {fc.code && <>Enter this code where you set up forwarding: <strong>{fc.code}</strong>. </>}
            {fc.link && <Link href={fc.link} target="_blank" rel="noopener noreferrer">Or open the confirmation link.</Link>}
          </Alert>
        )}
        {needsYou > 0 && (
          <Alert severity="info">
            {needsYou === 1 ? '1 enquiry needs you' : `${needsYou} enquiries need you`}: they could not be added by themselves. Open them in &quot;What arrived&quot; below.
          </Alert>
        )}

        <Grid container spacing={2}>
          {state.sources.map((s) => (
            <Grid item xs={12} lg={6} key={s.kind}>
              <SourceCard source={s} choices={choices} canManage={canManage} onChange={replaceSource} onTested={refreshActivity} />
            </Grid>
          ))}
        </Grid>

        {canManage && <UploadCard choices={choices} onDone={refreshActivity} />}

        <ActivityList choices={choices} canMakeLead={canMakeLead} refreshKey={refreshKey} onCounts={onCounts} />

        {canManage && <AdReportingCard />}
      </Stack>
    </Box>
  );
};

export default LeadSourcesPage;
