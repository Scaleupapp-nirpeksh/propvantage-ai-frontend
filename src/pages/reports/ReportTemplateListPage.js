// File: src/pages/reports/ReportTemplateListPage.js
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Chip, Stack, Typography, Tooltip } from '@mui/material';
import { Add, Summarize, Schedule as ScheduleIcon } from '@mui/icons-material';
import { PageHeader, DataTable, ConfirmDialog, EmptyState } from '../../components/common';
import { reportAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Plain words for how often, e.g. "Every week, Mon 09:00 (Kolkata)".
const TEMPLATE_STATUS_LABELS = { active: 'In use', paused: 'Paused', archived: 'Put away', draft: 'Not finished' };
const formatCadence = (schedule) => {
  const s = schedule || {};
  if (!s.enabled) return null;
  const time = s.time || '09:00';
  const tz = s.timezone ? ` (${s.timezone.split('/').pop().replace('_', ' ')})` : '';
  if (s.frequency === 'weekly') return `Every week, ${DOW[s.dayOfWeek ?? 1]} ${time}${tz}`;
  if (s.frequency === 'monthly') return `Every month, day ${s.dayOfMonth ?? 1}, ${time}${tz}`;
  if (s.frequency === 'quarterly') return `Every 3 months, ${time}${tz}`;
  return `On a schedule, ${time}${tz}`;
};

const formatNextRun = (schedule) => {
  const s = schedule || {};
  if (!s.enabled || !s.nextRunAt) return '—';
  return new Date(s.nextRunAt).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
};

// Column defs for the templates table. IMPORTANT: DataTable calls render(value, row)
// where value === row[col.id] — always read fields off the 2nd arg (`row`), never the 1st.
// Exported so it can be unit-tested against DataTable with edge-case rows.
export const buildColumns = () => [
  { id: 'name', label: 'Report', sortable: false },
  { id: 'blocks', label: 'Sections', render: (_v, row) => (row.blocks || []).length },
  {
    id: 'schedule', label: 'How often',
    render: (_v, row) => {
      const cadence = formatCadence(row.schedule);
      return cadence
        ? <Chip size="small" icon={<ScheduleIcon sx={{ fontSize: 15 }} />} label={cadence} color="primary" variant="outlined" />
        : <Typography variant="body2" color="text.secondary">Only when asked</Typography>;
    },
  },
  {
    id: 'nextRun', label: 'Next one',
    render: (_v, row) => <Typography variant="body2" color="text.secondary">{formatNextRun(row.schedule)}</Typography>,
  },
  {
    id: 'recipients', label: 'Sent to',
    render: (_v, row) => {
      const list = row.delivery?.recipients || [];
      if (!list.length) return <Typography variant="body2" color="text.secondary">—</Typography>;
      const names = list.map((r) => r.name || r.email).filter(Boolean).join(', ');
      return (
        <Tooltip title={names}>
          <Typography variant="body2">{list.length === 1 ? '1 person' : `${list.length} people`}</Typography>
        </Tooltip>
      );
    },
  },
  {
    id: 'status', label: 'Status',
    render: (_v, row) => <Chip size="small" label={TEMPLATE_STATUS_LABELS[row.status || 'active'] || 'In use'} color={row.status === 'archived' ? 'default' : 'success'} variant="outlined" />,
  },
  {
    id: 'updatedAt', label: 'Last changed',
    render: (_v, row) => (row.updatedAt ? new Date(row.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'),
  },
];

const ReportTemplateListPage = () => {
  const navigate = useNavigate();
  const { checkPerm } = useAuth();
  const canManage = checkPerm('reports:manage');

  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await reportAPI.listTemplates({ limit: 100 });
      setTemplates(res.data?.data?.templates || []);
      setError(null);
    } catch (err) {
      setError(serverReason(err, 'We could not open your reports. Check your internet and try again.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchTemplates(); }, [fetchTemplates]);

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await reportAPI.deleteTemplate(toDelete._id);
      setToDelete(null);
      fetchTemplates();
    } catch (err) {
      setError(serverReason(err, 'We could not delete this report. Try again.'));
    } finally {
      setDeleting(false);
    }
  };

  const columns = buildColumns();

  return (
    <Box>
      <PageHeader
        title="Reports"
        subtitle="Set up a report once, then send it as often as you like"
        icon={Summarize}
        loading={loading}
        actions={
          <Stack direction="row" spacing={1}>
            <Button onClick={() => navigate('/reports/generated')}>Reports made</Button>
            {canManage && (
              <Button variant="contained" startIcon={<Add />} onClick={() => navigate('/reports/templates/new')}>
                New report
              </Button>
            )}
          </Stack>
        }
      />

      {!loading && templates.length === 0 ? (
        <EmptyState
          icon={Summarize}
          title="No reports yet"
          description="Set up your first report."
          action={canManage ? { label: 'New report', onClick: () => navigate('/reports/templates/new'), icon: <Add /> } : undefined}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={templates}
          loading={loading}
          rowKey="_id"
          onRowClick={(row) => navigate(`/reports/templates/${row._id}/edit`)}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this report?"
        message={`"${toDelete?.name}" will be deleted for good. Reports already sent stay.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
      {error && <Box sx={{ color: 'error.main', mt: 2 }}>{error}</Box>}
    </Box>
  );
};

export default ReportTemplateListPage;
