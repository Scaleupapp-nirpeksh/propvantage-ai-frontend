// File: src/pages/reports/ReportTemplateListPage.js
// The Reports page: every report that has been set up, with one clear action — create it now.
import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { Add, Summarize, PlayArrow, DeleteOutline, History } from '@mui/icons-material';
import { PageHeader, DataTable, ConfirmDialog, EmptyState } from '../../components/common';
import { reportAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';
import { scheduleToWords, peopleCount } from '../../components/reports/scheduleWords';
import { coversLabel, formatDate, formatDateTime, createReportNow } from '../../components/reports/reportWords';

const stop = (fn) => (e) => { e.stopPropagation(); fn(); };

/**
 * Column defs for the reports table. IMPORTANT: DataTable calls render(value, row)
 * where value === row[col.id] — always read fields off the 2nd arg (`row`), never the 1st.
 * Exported so it can be unit-tested against DataTable with edge-case rows.
 *
 * @param {object} [opts]
 * @param {boolean} [opts.canManage]      may create, change and delete
 * @param {string|null} [opts.creatingId] the report being created right now
 * @param {Object<string,string>} [opts.lastCreated] report id -> date its newest report was created
 * @param {boolean} [opts.lastCreatedComplete] true when lastCreated covers every past report
 * @param {(row) => void} [opts.onCreateNow]
 * @param {(row) => void} [opts.onPastReports]
 * @param {(row) => void} [opts.onDelete]
 */
export const buildColumns = ({
  canManage = false, creatingId = null, lastCreated = {}, lastCreatedComplete = false,
  onCreateNow, onPastReports, onDelete,
} = {}) => [
  {
    id: 'name', label: 'Report', sortable: false,
    render: (_v, row) => (
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{row.name || 'Report with no name'}</Typography>
        {row.description ? (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', whiteSpace: 'normal' }}>{row.description}</Typography>
        ) : null}
      </Box>
    ),
  },
  {
    id: 'covers', label: 'What it covers',
    render: (_v, row) => {
      const sections = (row.blocks || []).length;
      return (
        <Box>
          <Typography variant="body2">{coversLabel(row.scope)}</Typography>
          <Typography variant="caption" color="text.secondary">{sections === 1 ? '1 section' : `${sections} sections`}</Typography>
        </Box>
      );
    },
  },
  {
    id: 'lastCreated', label: 'Last created',
    render: (_v, row) => {
      const when = lastCreated[row._id];
      if (when) return <Typography variant="body2">{formatDate(when)}</Typography>;
      return <Typography variant="body2" color="text.secondary">{lastCreatedComplete ? 'Not created yet' : '—'}</Typography>;
    },
  },
  {
    id: 'schedule', label: 'Next scheduled',
    render: (_v, row) => {
      const words = scheduleToWords(row.schedule);
      if (!words) return <Typography variant="body2" color="text.secondary">Only when asked</Typography>;
      const people = (row.delivery?.recipients || []).filter((r) => r && r.email);
      const names = people.map((r) => r.name || r.email).join(', ');
      const paused = row.status && row.status !== 'active';
      const next = row.schedule?.nextRunAt ? formatDateTime(row.schedule.nextRunAt) : '';
      return (
        <Box>
          {paused
            ? <Chip size="small" label="Paused" variant="outlined" />
            : <Typography variant="body2">{next || 'Not set'}</Typography>}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{words}</Typography>
          <Tooltip title={names}>
            <Typography variant="caption" color="text.secondary">
              {people.length ? `Emailed to ${peopleCount(people.length)}` : 'Nobody on the email list'}
            </Typography>
          </Tooltip>
        </Box>
      );
    },
  },
  {
    id: 'actions', label: '', align: 'right',
    render: (_v, row) => (
      <Stack direction="row" spacing={0.5} justifyContent="flex-end" alignItems="center">
        {canManage && onCreateNow && (
          <Button size="small" variant="contained" startIcon={<PlayArrow />} disabled={Boolean(creatingId)}
            onClick={stop(() => onCreateNow(row))} sx={{ whiteSpace: 'nowrap' }}>
            {creatingId === row._id ? 'Creating…' : 'Create report now'}
          </Button>
        )}
        {onPastReports && (
          <Tooltip title="Past reports">
            <IconButton size="small" aria-label={`Past reports of ${row.name || 'this report'}`} onClick={stop(() => onPastReports(row))}>
              <History fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {canManage && onDelete && (
          <Tooltip title="Delete">
            <IconButton size="small" aria-label={`Delete ${row.name || 'this report'}`} disabled={Boolean(creatingId)} onClick={stop(() => onDelete(row))}>
              <DeleteOutline fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
    ),
  },
];

const ReportTemplateListPage = () => {
  const navigate = useNavigate();
  const { checkPerm } = useAuth();
  const canManage = checkPerm('reports:manage');

  const [templates, setTemplates] = useState([]);
  const [lastCreated, setLastCreated] = useState({});
  const [lastCreatedComplete, setLastCreatedComplete] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [creatingId, setCreatingId] = useState(null);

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
    // "Last created" comes from the newest past reports. If this part does not come back, the column shows a dash.
    try {
      const res = await reportAPI.listInstances({ limit: 100 });
      const instances = res.data?.data?.instances || [];
      const total = res.data?.data?.pagination?.total;
      const newest = {};
      instances.forEach((inst) => { // newest first, so the first one seen per report wins
        const key = inst.template ? String(inst.template) : null;
        if (key && !newest[key]) newest[key] = inst.createdAt;
      });
      setLastCreated(newest);
      setLastCreatedComplete(typeof total === 'number' && total <= instances.length);
    } catch (_err) {
      setLastCreated({});
      setLastCreatedComplete(false);
    }
  }, []);

  useEffect(() => { fetchTemplates(); }, [fetchTemplates]);

  const handleCreateNow = async (row) => {
    setCreatingId(row._id);
    setError(null);
    try {
      const report = await createReportNow(row._id);
      if (report?._id) {
        navigate(`/reports/generated/${report._id}/review`, { state: { justCreated: true } });
        return;
      }
      setError('The report was created, but we could not open it. Look for it under Past reports.');
    } catch (err) {
      setError(serverReason(err, 'We could not create this report. Check your internet and try again.'));
    }
    setCreatingId(null);
  };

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

  const openPastReports = (row) => navigate(`/reports/generated?template=${row._id}`);

  const columns = buildColumns({
    canManage, creatingId, lastCreated, lastCreatedComplete,
    onCreateNow: handleCreateNow, onPastReports: openPastReports, onDelete: setToDelete,
  });

  return (
    <Box>
      <PageHeader
        title="Reports"
        subtitle="Create a report now, or have it emailed regularly"
        icon={Summarize}
        loading={loading}
        actions={
          <Stack direction="row" spacing={1}>
            {canManage && (
              <Button variant="contained" startIcon={<Add />} onClick={() => navigate('/reports/templates/new')}>
                New report
              </Button>
            )}
            <Button startIcon={<History />} onClick={() => navigate('/reports/generated')}>Past reports</Button>
          </Stack>
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {creatingId && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Creating your report with today’s numbers. This can take up to a minute. It will open when it is ready.
        </Alert>
      )}

      {!loading && templates.length === 0 ? (
        !error && (
          <EmptyState
            icon={Summarize}
            title="No reports yet"
            description={canManage
              ? 'Describe the report you want in your own words, for example “sales and collections MIS for the last 30 days”.'
              : 'Nobody has set up a report yet.'}
            action={canManage ? { label: 'New report', onClick: () => navigate('/reports/templates/new'), icon: <Add /> } : undefined}
          />
        )
      ) : (
        <DataTable
          columns={columns}
          rows={templates}
          loading={loading}
          rowKey="_id"
          onRowClick={(row) => (canManage ? navigate(`/reports/templates/${row._id}/edit`) : openPastReports(row))}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Delete this report?"
        message={`"${toDelete?.name}" will be deleted for good and will no longer be emailed. Past reports already created stay.`}
        confirmLabel="Delete report"
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </Box>
  );
};

export default ReportTemplateListPage;
