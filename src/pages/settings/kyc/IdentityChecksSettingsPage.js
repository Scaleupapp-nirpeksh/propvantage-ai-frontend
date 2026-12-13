// File: src/pages/settings/kyc/IdentityChecksSettingsPage.js
// Settings → Identity checks: connect the company's own Surepass / Signzy /
// Karza account, see how many paid checks were used, and every check made.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Box, Grid, Paper, Typography, Stack, Table, TableHead, TableRow, TableCell, TableBody, Chip, Alert, Skeleton, Pagination,
} from '@mui/material';
import { VerifiedUser } from '@mui/icons-material';
import { PageHeader } from '../../../components/common';
import kycAPI from '../../../services/kycAPI';
import ProviderConnectCard from './ProviderConnectCard';
import { errorText, fmtWhen } from '../../../components/kyc/kycUi';

const monthName = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};

const UsageCard = ({ usage }) => (
  <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, height: '100%' }}>
    <Typography variant="h6" fontWeight={700}>Paid checks</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
      Checks sent to your checking service. The service charges your account for each one.
    </Typography>
    <Typography variant="h3" fontWeight={700}>{usage.thisMonth?.total ?? 0}</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>this month</Typography>
    <Stack spacing={0.5}>
      {usage.months.slice(1).map((m) => (
        <Stack key={m.month} direction="row" justifyContent="space-between">
          <Typography variant="body2">{monthName(m.month)}</Typography>
          <Typography variant="body2" fontWeight={600}>{m.total}</Typography>
        </Stack>
      ))}
    </Stack>
  </Paper>
);

const CheckLog = () => {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    kycAPI.getLog({ page })
      .then((res) => setData(res.data.data))
      .catch((err) => setError(errorText(err)));
  }, [page]);

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>Every check</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {!data && !error && <Skeleton variant="rounded" height={120} />}
      {data && data.items.length === 0 && <Typography color="text.secondary">No checks yet.</Typography>}
      {data && data.items.length > 0 && (
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Who</TableCell>
                <TableCell>What</TableCell>
                <TableCell>Number</TableCell>
                <TableCell>How</TableCell>
                <TableCell>Result</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.items.map((r) => (
                <TableRow key={r.id}>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtWhen(r.at)}</TableCell>
                  <TableCell>{r.by}</TableCell>
                  <TableCell>{r.what}</TableCell>
                  <TableCell sx={{ fontFamily: 'monospace' }}>{r.number}</TableCell>
                  <TableCell>{r.how}{r.paid && <Chip size="small" label="Paid" sx={{ ml: 1 }} />}</TableCell>
                  <TableCell>{r.result}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
      {data && data.pages > 1 && (
        <Pagination sx={{ mt: 2 }} count={data.pages} page={page} onChange={(e, p) => setPage(p)} />
      )}
    </Paper>
  );
};

const IdentityChecksSettingsPage = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  const load = useCallback(() => {
    kycAPI.getProvider()
      .then((res) => { setData(res.data.data); setError(''); })
      .catch((err) => setError(errorText(err)));
  }, []);
  useEffect(() => { load(); }, [load, reload]);

  return (
    <Box>
      <PageHeader title="Identity checks" subtitle="Check PAN, Aadhaar and GST for buyers and channel partners" icon={VerifiedUser} />
      <Alert severity="info" sx={{ mb: 3 }}>
        Free checks always work: they catch mistyped PAN and GST numbers and read the Aadhaar QR code or offline file.
        To confirm names with the Income Tax Department and the GST records, connect your own Surepass, Signzy or Karza account.
      </Alert>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!data && !error && <Skeleton variant="rounded" height={200} />}
      {data && (
        <Grid container spacing={2}>
          <Grid item xs={12} md={7}>
            <ProviderConnectCard data={data} onChanged={() => setReload((n) => n + 1)} />
          </Grid>
          <Grid item xs={12} md={5}>
            <UsageCard usage={data.usage} />
          </Grid>
          <Grid item xs={12}>
            <CheckLog key={reload} />
          </Grid>
        </Grid>
      )}
    </Box>
  );
};

export default IdentityChecksSettingsPage;
