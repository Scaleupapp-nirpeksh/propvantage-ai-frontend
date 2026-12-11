// File: src/pages/reports/ReportInstanceListPage.js
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Chip, Button } from '@mui/material';
import { Summarize, ArrowBack } from '@mui/icons-material';
import { PageHeader, DataTable, EmptyState } from '../../components/common';
import { reportAPI } from '../../services/api';

const REVIEW_LABELS = { draft: 'Not checked yet', in_review: 'Being checked', changes_requested: 'Needs changes', approved: 'Approved' };

const ReportInstanceListPage = () => {
  const navigate = useNavigate();
  const [instances, setInstances] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchInstances = useCallback(async () => {
    setLoading(true);
    try {
      const res = await reportAPI.listInstances({ limit: 100 });
      setInstances(res.data?.data?.instances || []);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { fetchInstances(); }, [fetchInstances]);

  const columns = [
    { id: 'title', label: 'Report' },
    { id: 'periodLabel', label: 'For', render: (_v, r) => r.periodLabel || '—' },
    { id: 'opens', label: 'People who opened', render: (_v, r) => r.stats?.uniqueViewers ?? 0 },
    { id: 'views', label: 'Times opened', render: (_v, r) => r.stats?.totalViews ?? 0 },
    {
      id: 'review', label: 'Checked',
      render: (_v, r) => <Chip size="small" variant="outlined"
        color={r.review?.status === 'approved' ? 'success' : r.review?.status === 'in_review' ? 'info' : 'default'}
        label={REVIEW_LABELS[r.review?.status || 'draft'] || 'Not checked yet'} />,
    },
    { id: 'createdAt', label: 'Made on', render: (_v, r) => (r.createdAt ? new Date(r.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—') },
  ];

  return (
    <Box>
      <PageHeader
        title="Reports made"
        subtitle="Each report made, and how many people opened it"
        icon={Summarize}
        loading={loading}
        actions={<Button startIcon={<ArrowBack />} onClick={() => navigate('/reports')}>Back to reports</Button>}
      />
      {!loading && instances.length === 0 ? (
        <EmptyState icon={Summarize} title="No reports made yet"
          description="A report shows here each time one is made on its schedule." />
      ) : (
        <DataTable columns={columns} rows={instances} loading={loading} rowKey="_id"
          onRowClick={(row) => navigate(`/reports/generated/${row._id}/review`)} />
      )}
    </Box>
  );
};

export default ReportInstanceListPage;
