// File: src/pages/settings/tally/TallyPage.js
// Settings > Accounting > Tally. For companies whose books are in Tally Prime
// or Tally ERP 9: no connection, just files. Send buyers, invoices, payments
// and commission to Tally as a file; check a file exported from Tally against
// PropVantage. Needs the "accounting:tally" permission (never a role name).
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Paper, Tab, Tabs } from '@mui/material';
import { ReceiptLong } from '@mui/icons-material';
import { useAuth } from '../../../context/AuthContext';
import { tallyAPI } from '../../../services/api';
import { PageHeader } from '../../../components/common';
import { FormSkeleton } from '../../../components/common/LoadingSkeleton';
import TallySendPanel from './TallySendPanel';
import TallyComparePanel from './TallyComparePanel';
import TallyNamesPanel from './TallyNamesPanel';
import { errorMessage, TALLY_PERMISSION } from './tallyHelpers';

const TallyPage = () => {
  const { isOwner, checkPerm } = useAuth();
  const allowed = isOwner || (checkPerm && checkPerm(TALLY_PERMISSION));

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('send');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await tallyAPI.getSettings();
      const next = res.data.data;
      setData(next);
      if (!next.savedAt) setTab('names');
    } catch (err) {
      setLoadError(errorMessage(err, 'We could not open this page. Check your internet and try again.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (allowed) load(); else setLoading(false); }, [allowed, load]);

  const header = (
    <PageHeader
      title="Tally"
      subtitle="Send buyers, invoices and payments to Tally as a file, and check Tally against PropVantage. No connection needed."
      icon={ReceiptLong}
      loading={loading}
    />
  );

  if (loading) return <Box>{header}<FormSkeleton /></Box>;

  if (!allowed) {
    return (
      <Box>
        {header}
        <Alert severity="info">Only the owner, or a role allowed to use Tally files, can open this page.</Alert>
      </Box>
    );
  }

  if (loadError || !data) {
    return (
      <Box>
        {header}
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{loadError}</Alert>
      </Box>
    );
  }

  const saved = (next) => {
    setData((d) => ({ ...d, ...next }));
    setTab('send');
  };

  return (
    <Box>
      {header}
      <Paper variant="outlined" sx={{ borderRadius: 2, mb: 2 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" allowScrollButtonsMobile>
          <Tab value="send" label="Send to Tally" />
          <Tab value="compare" label="Check against Tally" />
          <Tab value="names" label="Your Tally names" />
        </Tabs>
      </Paper>
      {tab === 'send' && <TallySendPanel data={data} onOpenNames={() => setTab('names')} />}
      {tab === 'compare' && <TallyComparePanel data={data} />}
      {tab === 'names' && <TallyNamesPanel data={data} onSaved={saved} />}
    </Box>
  );
};

export default TallyPage;
