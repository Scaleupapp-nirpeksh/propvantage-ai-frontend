// File: src/pages/reports/ReportInstanceListPage.js
// Past reports: every report that was created, newest first.
// Add ?template=<id> to the address to see the past reports of one report only.
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Box, Chip, Button, Typography } from '@mui/material';
import { Summarize, ArrowBack } from '@mui/icons-material';
import { PageHeader, DataTable, EmptyState } from '../../components/common';
import { reportAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';
import { peopleCount } from '../../components/reports/scheduleWords';
import { reviewLabel, reviewColor, emailLabel, formatDateTime } from '../../components/reports/reportWords';

const PAGE_SIZE = 50;

const columns = [
  { id: 'title', label: 'Report', render: (_v, r) => r.title || 'Report with no name' },
  { id: 'createdAt', label: 'Created on', render: (_v, r) => formatDateTime(r.createdAt) || '—' },
  {
    id: 'review', label: 'Approval',
    render: (_v, r) => <Chip size="small" variant="outlined" color={reviewColor(r.review?.status)} label={reviewLabel(r.review?.status)} />,
  },
  { id: 'emailed', label: 'Email', render: (_v, r) => emailLabel(r.distribution?.status) },
  {
    id: 'opens', label: 'Opened by',
    render: (_v, r) => {
      const n = r.stats?.uniqueViewers ?? 0;
      return n > 0 ? peopleCount(n) : 'Nobody yet';
    },
  },
];

const ReportInstanceListPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const templateId = searchParams.get('template') || '';

  const [instances, setInstances] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const fetchPage = useCallback(async (pageNum) => {
    const first = pageNum === 1;
    if (first) setLoading(true); else setLoadingMore(true);
    try {
      const params = { limit: PAGE_SIZE, page: pageNum };
      if (templateId) params.template = templateId;
      const res = await reportAPI.listInstances(params);
      const rows = res.data?.data?.instances || [];
      setInstances((prev) => (first ? rows : [...prev, ...rows]));
      setTotal(res.data?.data?.pagination?.total ?? rows.length);
      setPage(pageNum);
      setError(null);
    } catch (err) {
      setError(serverReason(err, 'We could not open past reports. Check your internet and try again.'));
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [templateId]);

  useEffect(() => { fetchPage(1); }, [fetchPage]);

  const onlyOne = Boolean(templateId);
  const oneTitle = onlyOne ? instances[0]?.title : '';

  return (
    <Box>
      <PageHeader
        title="Past reports"
        subtitle={onlyOne
          ? (oneTitle ? `Every time “${oneTitle}” was created` : 'Every time this report was created')
          : 'Every report that was created, newest first'}
        icon={Summarize}
        loading={loading}
        actions={
          <>
            <Button startIcon={<ArrowBack />} onClick={() => navigate('/reports')}>Back to reports</Button>
            {onlyOne && <Button onClick={() => navigate('/reports/generated')}>Show all past reports</Button>}
          </>
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {!loading && instances.length === 0 ? (
        !error && (
          <EmptyState icon={Summarize} title="No past reports yet"
            description={onlyOne
              ? 'This report has not been created yet. Go back and press “Create report now”.'
              : 'A report shows here each time one is created, either on its schedule or when someone presses “Create report now”.'}
            action={{ label: 'Back to reports', onClick: () => navigate('/reports') }} />
        )
      ) : (
        <>
          <DataTable columns={columns} rows={instances} loading={loading} rowKey="_id"
            onRowClick={(row) => navigate(`/reports/generated/${row._id}/review`)} />
          {!loading && instances.length < total && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 2 }}>
              <Typography variant="body2" color="text.secondary">Showing the newest {instances.length} of {total}.</Typography>
              <Button onClick={() => fetchPage(page + 1)} disabled={loadingMore}>
                {loadingMore ? 'Getting more…' : 'Show older reports'}
              </Button>
            </Box>
          )}
        </>
      )}
    </Box>
  );
};

export default ReportInstanceListPage;
