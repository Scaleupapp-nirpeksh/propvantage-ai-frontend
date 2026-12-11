// File: src/pages/reports/ReportTemplateBuilder.js
// "Build it yourself": put a report together by adding sections by hand.
// Reached from the report page (ReportAgentPage) with ?build=self on the same address.
import React, { useReducer, useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Grid, Paper, Button, TextField, Stack, Snackbar, Alert, MenuItem, Collapse, Typography, Divider,
} from '@mui/material';
import { Save, PlayArrow, ArrowBack, Schedule, Visibility, ExpandMore, ExpandLess, AutoAwesome } from '@mui/icons-material';
import { PageHeader } from '../../components/common';
import { reportAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';
import {
  builderReducer, initialBuilderState, actions, buildTemplatePayload, templateToBuilderState, makeId,
} from './builderState';
import BlockPalette from '../../components/reports/BlockPalette';
import BuilderCanvas from '../../components/reports/BuilderCanvas';
import BlockConfigPanel from '../../components/reports/BlockConfigPanel';
import ThemePicker from '../../components/reports/ThemePicker';
import ImageUploader from '../../components/reports/ImageUploader';
import ScheduleDeliveryDialog from '../../components/reports/ScheduleDeliveryDialog';
import { scheduleToWords, peopleCount } from '../../components/reports/scheduleWords';
import {
  PERIOD_CHOICES, periodChoiceFor, periodLabel, projectsLabel, sectionName, kindForBlock,
  formatDateTime, createReportNow,
} from '../../components/reports/reportWords';

const ReportTemplateBuilder = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isEdit = Boolean(id);

  const [state, dispatch] = useReducer(builderReducer, initialBuilderState);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [previewBlocks, setPreviewBlocks] = useState(null); // sections with real numbers, or null
  const [toast, setToast] = useState(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [lookOpen, setLookOpen] = useState(false);

  // Load the list of sections + (if changing a saved report) the report itself
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [catRes, tplRes] = await Promise.all([
          reportAPI.getCatalog(),
          isEdit ? reportAPI.getTemplate(id) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setCatalog(catRes.data?.data || []);
        if (tplRes) dispatch(actions.load(templateToBuilderState(tplRes.data?.data)));
      } catch (err) {
        if (!cancelled) setToast({ severity: 'error', msg: serverReason(err, 'We could not open this report. Check your internet and try again.') });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id, isEdit]);

  const selectedBlock = state.blocks.find((b) => b.id === state.selectedBlockId) || null;

  // Any change to the report means the numbers on screen may no longer match it
  const editAndClearPreview = useCallback((action) => {
    setPreviewBlocks(null);
    dispatch(action);
  }, []);

  const handleAddBlock = (blockDef) =>
    editAndClearPreview(actions.addBlock({
      id: makeId('b'),
      type: blockDef.type,
      // The heading readers see. A cover starts with the report's own name.
      title: blockDef.type === 'layout.hero' ? (state.name || '') : sectionName(blockDef),
      config: blockDef.defaultConfig || {},
    }));

  /**
   * Save the report (create or update). `extra` overrides parts of the payload that were just
   * changed and may not be in `state` yet (schedule, delivery, access).
   * @returns {Promise<{ id: string, template: object }|null>}
   */
  const save = async (extra = {}, { quiet = false } = {}) => {
    const payload = { ...buildTemplatePayload(state), ...extra };
    if (!payload.name?.trim()) { setToast({ severity: 'warning', msg: 'Give your report a name first.' }); return null; }
    setSaving(true);
    try {
      const res = isEdit ? await reportAPI.updateTemplate(id, payload) : await reportAPI.createTemplate(payload);
      const template = res.data?.data || {};
      if (!quiet) setToast({ severity: 'success', msg: 'Report saved.' });
      return { id: isEdit ? id : template._id, template };
    } catch (err) {
      setToast({ severity: 'error', msg: serverReason(err, 'We could not save this report. Check your internet and try again.') });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    const saved = await save();
    if (saved && !isEdit && saved.id) navigate(`/reports/templates/${saved.id}/edit?build=self`, { replace: true });
  };

  // Fill the report with real numbers without creating anything (POST /reports/preview).
  const handlePreview = async () => {
    if (state.blocks.length === 0) { setToast({ severity: 'info', msg: 'Add something to the report first.' }); return; }
    setPreviewing(true);
    try {
      const { scope, blocks } = buildTemplatePayload(state);
      const res = await reportAPI.preview({ scope, blocks });
      setPreviewBlocks(res.data?.data?.blocks || []);
    } catch (err) {
      setToast({ severity: 'error', msg: serverReason(err, 'We could not get the numbers. Check your internet and try again.') });
    } finally {
      setPreviewing(false);
    }
  };

  const handleCreateNow = async () => {
    if (state.blocks.length === 0) { setToast({ severity: 'info', msg: 'Add something to the report first.' }); return; }
    const saved = await save({}, { quiet: true });
    if (!saved?.id) return;
    setCreating(true);
    try {
      const report = await createReportNow(saved.id);
      if (report?._id) {
        navigate(`/reports/generated/${report._id}/review`, { state: { justCreated: true } });
        return;
      }
      setToast({ severity: 'warning', msg: 'The report was created, but we could not open it. Look for it under Past reports.' });
    } catch (err) {
      setToast({ severity: 'error', msg: serverReason(err, 'We could not create the report. Check your internet and try again.') });
    }
    setCreating(false);
  };

  const handleScheduleSave = async (next) => {
    dispatch(actions.setSchedule(next.schedule));
    dispatch(actions.setDelivery(next.delivery));
    dispatch(actions.setAccess(next.access));
    const saved = await save(next, { quiet: true });
    if (!saved) return;
    setScheduleOpen(false);
    const nextRun = saved.template?.schedule?.enabled ? saved.template?.schedule?.nextRunAt : null;
    setToast({
      severity: 'success',
      msg: nextRun ? `Schedule saved. The next report will be created on ${formatDateTime(nextRun)}.` : 'Saved.',
    });
    if (!isEdit && saved.id) navigate(`/reports/templates/${saved.id}/edit?build=self`, { replace: true });
  };

  const switchToDescribe = () => navigate(isEdit ? `/reports/templates/${id}/edit` : '/reports/templates/new');

  // Shows real numbers when we have them, else the sections with no numbers yet.
  const canvasBlocks = (previewBlocks || state.blocks).map((b) => ({
    ...b,
    kind: kindForBlock(b, catalog),
    data: previewBlocks ? b.data : {},
  }));

  const scheduleWords = scheduleToWords(state.schedule);
  const people = (state.delivery?.recipients || []).filter((r) => r && r.email).length;
  const working = saving || creating || loading;
  const customPeriod = state.scope?.period?.preset === 'custom';

  return (
    <Box>
      <PageHeader
        title="Build it yourself"
        subtitle="Add what the report should show, then create it"
        loading={loading}
        actions={
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            <Button startIcon={<ArrowBack />} onClick={() => navigate('/reports')}>Back</Button>
            <Button startIcon={<Schedule />} onClick={() => setScheduleOpen(true)} disabled={working}>Schedule and send</Button>
            <Button variant="outlined" startIcon={<Save />} onClick={handleSave} disabled={working}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
            <Button variant="contained" startIcon={<PlayArrow />} onClick={handleCreateNow} disabled={working}>
              {creating ? 'Creating…' : 'Create report now'}
            </Button>
          </Stack>
        }
      />

      <Alert severity="info" icon={<AutoAwesome fontSize="inherit" />} sx={{ mb: 2 }}
        action={<Button color="inherit" size="small" onClick={switchToDescribe}>Describe it instead</Button>}>
        Easier: describe the report you want in your own words and it is put together for you.
        {' '}Save first, or what you changed here is lost.
      </Alert>

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 1 }}>
        <TextField
          fullWidth size="small" label="Report name"
          value={state.name} onChange={(e) => dispatch(actions.setField('name', e.target.value))}
        />
        {customPeriod ? (
          <TextField size="small" label="Covers" value={periodLabel(state.scope)} sx={{ minWidth: 240 }} InputProps={{ readOnly: true }} />
        ) : (
          <TextField select size="small" label="Covers" sx={{ minWidth: 200 }}
            value={periodChoiceFor(state.scope?.period?.preset)}
            onChange={(e) => {
              setPreviewBlocks(null);
              dispatch(actions.setField('scope', { ...state.scope, period: { ...(state.scope?.period || {}), preset: e.target.value } }));
            }}>
            {PERIOD_CHOICES.map((c) => <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>)}
          </TextField>
        )}
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
        {projectsLabel(state.scope)}. The days are counted back from the day the report is created.
        {' '}{scheduleWords
          ? `${scheduleWords}${people ? `, emailed to ${peopleCount(people)}` : ''}.`
          : 'Not sent regularly.'}
      </Typography>

      <Grid container spacing={2}>
        <Grid item xs={12} md={3}>
          <Paper variant="outlined" sx={{ borderRadius: 2, height: '70vh', overflow: 'auto' }}>
            <BlockPalette catalog={catalog} onAdd={handleAddBlock} loading={loading} />
          </Paper>
        </Grid>
        <Grid item xs={12} md={6}>
          <Paper variant="outlined" sx={{ borderRadius: 2, height: '70vh', overflow: 'auto', bgcolor: 'background.default' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, pt: 1.5 }}>
              <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                {previewBlocks
                  ? 'Showing today’s numbers.'
                  : (state.blocks.length ? 'Numbers are not filled in yet.' : '')}
              </Typography>
              {state.blocks.length > 0 && (
                <Button size="small" startIcon={<Visibility />} onClick={handlePreview} disabled={previewing || loading}>
                  {previewing ? 'Getting numbers…' : (previewBlocks ? 'Get numbers again' : 'See it with numbers')}
                </Button>
              )}
            </Box>
            <BuilderCanvas
              blocks={canvasBlocks}
              images={state.imageSlots}
              selectedBlockId={state.selectedBlockId}
              onSelect={(bid) => dispatch(actions.selectBlock(bid))}
              onRemove={(bid) => editAndClearPreview(actions.removeBlock(bid))}
              onReorder={(from, to) => editAndClearPreview(actions.reorderBlocks(from, to))}
            />
          </Paper>
        </Grid>
        <Grid item xs={12} md={3}>
          <Paper variant="outlined" sx={{ borderRadius: 2, height: '70vh', overflow: 'auto' }}>
            <BlockConfigPanel
              key={state.selectedBlockId || 'none'}
              block={selectedBlock}
              imageSlots={state.imageSlots}
              onChange={(patch) => editAndClearPreview(actions.updateBlock(state.selectedBlockId, patch))}
            />
            <Divider />
            <Box sx={{ px: 1, py: 0.5 }}>
              <Button size="small" color="inherit" onClick={() => setLookOpen((v) => !v)}
                endIcon={lookOpen ? <ExpandLess /> : <ExpandMore />} sx={{ color: 'text.secondary' }}>
                More options: look and pictures
              </Button>
            </Box>
            <Collapse in={lookOpen}>
              <ThemePicker theme={state.theme} onChange={(patch) => dispatch(actions.setTheme(patch))} />
              <ImageUploader
                imageSlots={state.imageSlots}
                makeId={makeId}
                onAdd={(slot) => dispatch(actions.addImageSlot(slot))}
                onRemove={(slotId) => dispatch(actions.removeImageSlot(slotId))}
              />
            </Collapse>
          </Paper>
        </Grid>
      </Grid>

      <Snackbar open={!!toast} autoHideDuration={5000} onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        {toast ? <Alert severity={toast.severity} onClose={() => setToast(null)}>{toast.msg}</Alert> : undefined}
      </Snackbar>

      <ScheduleDeliveryDialog
        open={scheduleOpen}
        schedule={state.schedule}
        delivery={state.delivery}
        access={state.access}
        myEmail={user?.email || ''}
        saving={saving}
        onSave={handleScheduleSave}
        onClose={() => setScheduleOpen(false)}
      />
    </Box>
  );
};

export default ReportTemplateBuilder;
