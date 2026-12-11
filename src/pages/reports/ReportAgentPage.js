// File: src/pages/reports/ReportAgentPage.js
// The report page. The main way to set up a report is to describe it in your own words
// (the report on screen is built from the conversation below it). "Build it yourself"
// opens the hand builder on the same address with ?build=self.
// Serves both /reports/templates/new and /reports/templates/:id/edit.
import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Box, Paper, TextField, Button, Typography, Popover, CircularProgress, Menu, MenuItem, ListItemIcon, ListItemText, Link,
} from '@mui/material';
import { AutoAwesome, Save, ArrowBack, Palette, Schedule, PlayArrow, MoreHoriz, Build } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { serverReason } from '../../utils/plainError';
import { reportAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import CanvasBlock from '../../components/reports/CanvasBlock';
import ReportChatDock from '../../components/reports/ReportChatDock';
import ReportDesignControls from '../../components/reports/ReportDesignControls';
import ScheduleDeliveryDialog from '../../components/reports/ScheduleDeliveryDialog';
import { scheduleToWords, peopleCount } from '../../components/reports/scheduleWords';
import { coversLabel, formatDateTime, createReportNow } from '../../components/reports/reportWords';
import { getReportTheme } from '../../utils/reportThemes';
import useReportAgent from './useReportAgent';
import { initialBuilderState, reindex } from './builderState';
import ReportTemplateBuilder from './ReportTemplateBuilder';

const DescribeReportPage = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { user } = useAuth();
  const { enqueueSnackbar } = useSnackbar();
  const { messages, definition, previewBlocks, isLoading, sendMessage, setDefinition, repreview } = useReportAgent();
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [moreAnchor, setMoreAnchor] = useState(null);
  const [themeAnchor, setThemeAnchor] = useState(null);

  // Parts of a saved report that are not changed by the conversation
  const [templateId, setTemplateId] = useState(id || null);
  const [description, setDescription] = useState('');
  const [schedule, setSchedule] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [access, setAccess] = useState(null);
  const [imageSlots, setImageSlots] = useState([]);
  const [loading, setLoading] = useState(isEdit);

  const [scheduleOpen, setScheduleOpen] = useState(false);

  const tokens = getReportTheme(definition.theme?.preset);
  // Sections with real numbers. Empty until the first description is sent.
  const blocks = previewBlocks;

  // Load the saved report when changing one
  useEffect(() => {
    if (!isEdit) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await reportAPI.getTemplate(id);
        const tpl = res.data?.data || {};
        if (cancelled) return;
        const def = {
          name: tpl.name || '',
          scope: tpl.scope || { mode: 'portfolio' },
          theme: { preset: 'clean', ...(tpl.theme || {}) },
          blocks: tpl.blocks || [],
        };
        setDefinition(def);
        setSchedule({ ...initialBuilderState.schedule, ...(tpl.schedule || {}) });
        setDelivery({ ...initialBuilderState.delivery, ...(tpl.delivery || {}) });
        setAccess({ ...initialBuilderState.access, ...(tpl.access || {}) });
        setDescription(tpl.description || '');
        setImageSlots(tpl.imageSlots || []);
        setTemplateId(id);
        if (def.blocks?.length) repreview(def);
      } catch (err) {
        enqueueSnackbar(serverReason(err, 'We could not open this report. Check your internet and try again.'), { variant: 'error' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isEdit]);

  // One place builds what is saved. `extra` carries parts that were just changed
  // and are not in state yet (schedule, delivery, access).
  const buildPayload = (extra = {}) => {
    const s = extra.schedule || schedule;
    const d = extra.delivery || delivery;
    const a = extra.access || access;
    return {
      name: definition.name || 'Untitled report',
      description,
      scope: definition.scope,
      theme: definition.theme,
      blocks: definition.blocks,
      imageSlots,
      ...(s ? { schedule: s } : {}),
      ...(d ? { delivery: d } : {}),
      ...(a ? { access: a } : {}),
    };
  };

  /** Save (create or update). Returns { id, template } or null. */
  const save = async (extra = {}, { quiet = false } = {}) => {
    if (!definition.blocks?.length) {
      enqueueSnackbar('Describe what the report should show first.', { variant: 'info' });
      return null;
    }
    setSaving(true);
    try {
      const res = templateId
        ? await reportAPI.updateTemplate(templateId, buildPayload(extra))
        : await reportAPI.createTemplate(buildPayload(extra));
      const template = res.data?.data || {};
      const savedId = templateId || template._id || null;
      if (savedId && !templateId) setTemplateId(savedId);
      if (!quiet) enqueueSnackbar('Report saved.', { variant: 'success' });
      return savedId ? { id: savedId, template } : null;
    } catch (err) {
      enqueueSnackbar(serverReason(err, 'We could not save this report. Check your internet and try again.'), { variant: 'error' });
      return null;
    } finally { setSaving(false); }
  };

  const handleCreateNow = async () => {
    const saved = await save({}, { quiet: true });
    if (!saved) return;
    setCreating(true);
    try {
      const report = await createReportNow(saved.id);
      if (report?._id) {
        navigate(`/reports/generated/${report._id}/review`, { state: { justCreated: true } });
        return;
      }
      enqueueSnackbar('The report was created, but we could not open it. Look for it under Past reports.', { variant: 'warning' });
    } catch (err) {
      enqueueSnackbar(serverReason(err, 'We could not create the report. Check your internet and try again.'), { variant: 'error' });
    }
    setCreating(false);
  };

  const openSchedule = () => {
    if (!definition.blocks?.length) {
      enqueueSnackbar('Describe what the report should show first.', { variant: 'info' });
      return;
    }
    setScheduleOpen(true);
  };

  const handleScheduleSave = async (next) => {
    const saved = await save(next, { quiet: true });
    if (!saved) return;
    setSchedule(next.schedule);
    setDelivery(next.delivery);
    setAccess(next.access);
    setScheduleOpen(false);
    const nextRun = saved.template?.schedule?.enabled ? saved.template?.schedule?.nextRunAt : null;
    if (nextRun) setSchedule({ ...next.schedule, nextRunAt: nextRun });
    enqueueSnackbar(
      nextRun ? `Schedule saved. The next report will be created on ${formatDateTime(nextRun)}.` : 'Saved.',
      { variant: 'success' },
    );
  };

  // "Build it yourself" reads the saved report, so save what is on screen before switching.
  const openBuilder = async () => {
    setMoreAnchor(null);
    if (!definition.blocks?.length) {
      navigate(templateId ? `/reports/templates/${templateId}/edit?build=self` : '/reports/templates/new?build=self');
      return;
    }
    const saved = await save({}, { quiet: true });
    if (saved) navigate(`/reports/templates/${saved.id}/edit?build=self`);
  };

  const handleThemeChange = (patch) => {
    setDefinition((d) => ({ ...d, theme: { ...d.theme, ...patch } }));
  };

  const handleThemeClose = () => {
    setThemeAnchor(null);
    repreview();
  };

  // Per-section controls on the report — change definition.blocks, then fill the numbers in again
  const applyBlocks = (fn) => {
    const newBlocks = fn(definition.blocks || []);
    const newDef = { ...definition, blocks: newBlocks };
    setDefinition(newDef);
    repreview(newDef);
  };
  const moveBlock = (blockId, dir) => applyBlocks((blks) => {
    const i = blks.findIndex((b) => b.id === blockId); const j = i + dir;
    if (i < 0 || j < 0 || j >= blks.length) return blks;
    const next = [...blks]; [next[i], next[j]] = [next[j], next[i]]; return reindex(next);
  });
  const removeBlock = (blockId) => applyBlocks((blks) => reindex(blks.filter((b) => b.id !== blockId)));
  const retitleBlock = (blockId, title) => applyBlocks((blks) => blks.map((b) => (b.id === blockId ? { ...b, title } : b)));

  if (loading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 'calc(100vh - 120px)' }}>
        <CircularProgress />
      </Box>
    );
  }

  const hasReport = Boolean(definition.blocks?.length);
  const working = saving || creating;
  const scheduleWords = scheduleToWords(schedule);
  const people = (delivery?.recipients || []).filter((r) => r && r.email).length;
  const nextRun = schedule?.enabled && schedule?.nextRunAt ? formatDateTime(schedule.nextRunAt) : '';

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 120px)' }}>
      {/* Top bar */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75, flexWrap: 'wrap' }}>
        <Button startIcon={<ArrowBack />} onClick={() => navigate('/reports')}>Back</Button>
        <TextField
          size="small" label="Report name" value={definition.name || ''}
          onChange={(e) => setDefinition((d) => ({ ...d, name: e.target.value }))}
          sx={{ minWidth: 260, flex: { xs: '1 1 100%', md: '0 1 320px' } }}
        />
        <Box sx={{ flex: 1 }} />
        <Button startIcon={<MoreHoriz />} onClick={(e) => setMoreAnchor(e.currentTarget)} disabled={working}>More options</Button>
        <Menu anchorEl={moreAnchor} open={Boolean(moreAnchor)} onClose={() => setMoreAnchor(null)}>
          <MenuItem onClick={(e) => { setThemeAnchor(moreAnchor || e.currentTarget); setMoreAnchor(null); }}>
            <ListItemIcon><Palette fontSize="small" /></ListItemIcon>
            <ListItemText primary="Change colours" />
          </MenuItem>
          <MenuItem onClick={openBuilder}>
            <ListItemIcon><Build fontSize="small" /></ListItemIcon>
            <ListItemText primary="Build it yourself" secondary="Add and arrange sections by hand" />
          </MenuItem>
        </Menu>
        <Popover
          open={Boolean(themeAnchor)}
          anchorEl={themeAnchor}
          onClose={handleThemeClose}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <ReportDesignControls theme={definition.theme} onChange={handleThemeChange} />
        </Popover>
        <Button startIcon={<Schedule />} onClick={openSchedule} disabled={working}>Schedule and send</Button>
        <Button variant="outlined" startIcon={<Save />} onClick={() => save()} disabled={working}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
        <Button variant="contained" startIcon={<PlayArrow />} onClick={handleCreateNow} disabled={working || !hasReport}>
          {creating ? 'Creating…' : 'Create report now'}
        </Button>
      </Box>

      {hasReport && (
        <Typography variant="caption" color="text.secondary" sx={{ mb: 1, px: 0.5 }}>
          Covers: {coversLabel(definition.scope)}.
          {' '}{scheduleWords
            ? `${scheduleWords}${people ? `, emailed to ${peopleCount(people)}` : ''}.${nextRun ? ` Next: ${nextRun}.` : ''}`
            : 'Not sent regularly.'}
        </Typography>
      )}

      {/* The report itself */}
      <Paper variant="outlined" sx={{ flex: 1, overflow: 'auto', borderRadius: 2, bgcolor: tokens.page, p: { xs: 2, md: 3 } }}>
        {blocks.length === 0 ? (
          <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: 'text.secondary', gap: 1 }}>
            {isLoading ? <CircularProgress size={32} /> : <AutoAwesome sx={{ fontSize: 40, color: 'primary.main' }} />}
            <Typography variant="h6" sx={{ fontWeight: 700, color: 'text.primary' }}>
              {isLoading ? 'Putting your report together…' : (hasReport ? 'Getting the numbers…' : 'Describe the report you want')}
            </Typography>
            {isLoading ? (
              <Typography variant="body2">This can take up to a minute.</Typography>
            ) : !hasReport && (
              <>
                <Typography variant="body2" sx={{ maxWidth: 520 }}>
                  Type it below in your own words, or pick one of the examples. The report uses your real numbers only.
                </Typography>
                <Typography variant="body2">
                  Or{' '}
                  <Link component="button" type="button" variant="body2" onClick={openBuilder}>build it yourself</Link>
                  , section by section.
                </Typography>
              </>
            )}
          </Box>
        ) : (
          <Box sx={{ maxWidth: 820, mx: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {blocks.slice().sort((a, b) => (a.order || 0) - (b.order || 0)).map((block, i, arr) => (
              <CanvasBlock
                key={block.id || `${block.type}-${i}`}
                block={block}
                images={imageSlots}
                themePreset={definition.theme?.preset}
                accentColor={definition.theme?.accentColor}
                isFirst={i === 0}
                isLast={i === arr.length - 1}
                disabled={isLoading}
                onMoveUp={() => moveBlock(block.id, -1)}
                onMoveDown={() => moveBlock(block.id, 1)}
                onRemove={() => removeBlock(block.id)}
                onRetitle={(title) => retitleBlock(block.id, title)}
              />
            ))}
          </Box>
        )}
      </Paper>

      {/* Where the report is described */}
      <ReportChatDock messages={messages} isLoading={isLoading} hasReport={hasReport} onSend={(t) => sendMessage(t)} />

      <ScheduleDeliveryDialog
        open={scheduleOpen}
        schedule={schedule || initialBuilderState.schedule}
        delivery={delivery || initialBuilderState.delivery}
        access={access || initialBuilderState.access}
        myEmail={user?.email || ''}
        saving={saving}
        onSave={handleScheduleSave}
        onClose={() => setScheduleOpen(false)}
      />
    </Box>
  );
};

/** Same address, two ways to set up a report. */
const ReportAgentPage = () => {
  const [searchParams] = useSearchParams();
  const { id } = useParams();
  if (searchParams.get('build') === 'self') return <ReportTemplateBuilder key={`build-${id || 'new'}`} />;
  return <DescribeReportPage key={`describe-${id || 'new'}`} />;
};

export default ReportAgentPage;
