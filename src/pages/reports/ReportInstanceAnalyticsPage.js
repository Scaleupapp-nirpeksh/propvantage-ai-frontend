// File: src/pages/reports/ReportInstanceAnalyticsPage.js
// Who opened one report. Every number here comes straight from the server
// (GET /reports/instances/:id/analytics → stats, recipients, views).
import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Box, Button, Chip, Alert, Paper, Typography, Link as MuiLink } from '@mui/material';
import { ArrowBack, Visibility, ContentCopy } from '@mui/icons-material';
import { PageHeader, DataTable, EmptyState } from '../../components/common';
import { reportAPI } from '../../services/api';
import { reportShareUrl } from '../../utils/reportShare';
import { serverReason } from '../../utils/plainError';
import { peopleCount } from '../../components/reports/scheduleWords';
import { formatDateTime } from '../../components/reports/reportWords';

const columns = [
  { id: 'email', label: 'Email' },
  {
    id: 'status', label: 'On the email list',
    render: (_v, r) => (
      <Chip size="small" variant="outlined" color={r.matchedRecipient ? 'success' : 'default'}
        label={r.matchedRecipient ? 'Yes' : 'No, the link was passed on'} />
    ),
  },
  { id: 'viewCount', label: 'Times opened', render: (_v, r) => r.viewCount ?? 0 },
  { id: 'lastViewedAt', label: 'Last opened', render: (_v, r) => formatDateTime(r.lastViewedAt) || '—' },
];

const ReportInstanceAnalyticsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await reportAPI.getInstanceAnalytics(id);
      setData(res.data?.data || null);
      setError(null);
    } catch (err) {
      setError(serverReason(err, 'We could not open this. Check your internet and try again.'));
    } finally {
      setLoading(false);
    }
  }, [id]);
  useEffect(() => { fetchAnalytics(); }, [fetchAnalytics]);

  const stats = data?.stats || {};
  const views = data?.views || [];
  const recipients = data?.recipients || [];
  const shareUrl = reportShareUrl(data?.publicSlug);

  const emailed = recipients.filter((r) => r.emailStatus === 'sent').length;
  const notDelivered = recipients.filter((r) => r.emailStatus === 'failed' || r.emailStatus === 'bounced');

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch (_e) {
      setCopied(false);
    }
  };

  return (
    <Box>
      <PageHeader
        title={data?.title || 'Report'}
        subtitle="Who opened this report"
        loading={loading}
        actions={<Button startIcon={<ArrowBack />} onClick={() => navigate(`/reports/generated/${id}/review`)}>Back to the report</Button>}
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {!loading && data && (
        <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2 }}>
          <Typography variant="body1" sx={{ fontWeight: 600 }}>
            {(stats.uniqueViewers ?? 0) > 0
              ? `${peopleCount(stats.uniqueViewers)} opened it, ${stats.totalViews ?? 0} ${stats.totalViews === 1 ? 'time' : 'times'} in all.`
              : 'Nobody has opened it yet.'}
          </Typography>
          {stats.lastOpenAt && (
            <Typography variant="body2" color="text.secondary">Last opened {formatDateTime(stats.lastOpenAt)}.</Typography>
          )}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {recipients.length === 0
              ? 'It has not been emailed to anyone.'
              : `Emailed to ${peopleCount(emailed)}.`}
          </Typography>
          {notDelivered.length > 0 && (
            <Alert severity="warning" sx={{ mt: 1.5 }}>
              The email did not reach: {notDelivered.map((r) => r.email).join(', ')}. Check the address, or share the link below.
            </Alert>
          )}
          {shareUrl && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mt: 1.5 }}>
              <Typography variant="body2">Link to share:</Typography>
              <MuiLink href={shareUrl} target="_blank" rel="noreferrer" variant="body2" sx={{ wordBreak: 'break-all' }}>{shareUrl}</MuiLink>
              <Button size="small" startIcon={<ContentCopy />} onClick={copyLink}>{copied ? 'Copied' : 'Copy link'}</Button>
            </Box>
          )}
        </Paper>
      )}

      {!loading && views.length === 0 ? (
        !error && (
          <EmptyState icon={Visibility} title="Nobody has opened it yet"
            description="Each person who opens the link will show here, with the email they typed." />
        )
      ) : (
        <DataTable columns={columns} rows={views} loading={loading} rowKey="email" />
      )}
    </Box>
  );
};

export default ReportInstanceAnalyticsPage;
