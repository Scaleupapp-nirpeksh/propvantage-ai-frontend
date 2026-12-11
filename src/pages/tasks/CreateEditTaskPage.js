// New task / Edit task — one short form: what needs doing, who does it, by when.
// Everything optional sits under "More details", closed until the person opens it.
import React, { useState, useEffect, useRef } from 'react';
import {
  Box, Grid, Paper, Typography, TextField, Button, MenuItem, Select,
  FormControl, InputLabel, Chip, Autocomplete, IconButton, Switch, FormControlLabel,
  Accordion, AccordionSummary, AccordionDetails, CircularProgress, Divider,
  alpha, useTheme,
} from '@mui/material';
import { Save, ArrowBack, Add, Close, ExpandMore } from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { useAuth } from '../../context/AuthContext';
import { tasksAPI, userAPI, searchAPI, salesAPI } from '../../services/api';
import { PageHeader } from '../../components/common';
import { DetailPageSkeleton } from '../../components/common/LoadingSkeleton';
import {
  TASK_CATEGORIES, TASK_PRIORITIES, RECURRENCE_PATTERNS,
  LINKABLE_ENTITY_TYPES, LINKED_ENTITY_LABELS,
  taskCategoryLabel, taskPriorityLabel, recurrenceLabel,
} from '../../constants/taskConfig';
import { serverReason } from '../../utils/plainError';

const personName = (u) => `${u?.firstName || ''} ${u?.lastName || ''}`.trim() || u?.email || '';
const idOf = (u) => (u && typeof u === 'object' ? (u._id || u.id) : u) || '';

// Find things to link a task to, by name / phone / flat no. Returns
// [{ id, label, sublabel }]. The id is what goes to the server.
const searchLinkable = async (type, text) => {
  if (type === 'Sale') {
    const res = await salesAPI.getSales({ search: text, limit: 10 });
    const rows = Array.isArray(res.data?.data) ? res.data.data : [];
    return rows.map((sale) => {
      const buyer = `${sale.lead?.firstName || ''} ${sale.lead?.lastName || ''}`.trim();
      const flat = sale.unit?.unitNumber ? `Flat ${sale.unit.unitNumber}` : '';
      return {
        id: sale._id,
        label: [buyer, flat].filter(Boolean).join(' · ') || 'Booking',
        sublabel: [sale.project?.name, sale.lead?.phone].filter(Boolean).join(' · '),
      };
    });
  }
  const res = await searchAPI.search(text, { limit: 10 });
  const results = res.data?.results || {};
  const group = { Lead: results.leads, Unit: results.units, Project: results.projects }[type] || [];
  return group.map((item) => ({
    id: item.id,
    label: type === 'Unit' ? `Flat ${item.label}` : item.label,
    sublabel: item.sublabel || '',
  }));
};

// Choose the kind of thing, then search for it. No codes to paste.
const LinkPicker = ({ type, value, onTypeChange, onValueChange, disabled }) => {
  const [inputValue, setInputValue] = useState('');
  const [options, setOptions] = useState([]);
  const [searching, setSearching] = useState(false);
  const config = LINKABLE_ENTITY_TYPES.find((t) => t.value === type);

  useEffect(() => {
    const text = inputValue.trim();
    if (!config || text.length < 2 || (value && text === value.label)) {
      setOptions([]);
      setSearching(false);
      return undefined;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const found = await searchLinkable(config.value, text);
        if (!cancelled) setOptions(found);
      } catch {
        if (!cancelled) setOptions([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [inputValue, config, value]);

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} sm={4}>
        <FormControl fullWidth size="small">
          <InputLabel>Link to</InputLabel>
          <Select
            value={config ? type : ''}
            label="Link to"
            onChange={(e) => { setInputValue(''); setOptions([]); onTypeChange(e.target.value); }}
            disabled={disabled}
          >
            <MenuItem value="">Nothing</MenuItem>
            {LINKABLE_ENTITY_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
          </Select>
        </FormControl>
      </Grid>
      {config && (
        <Grid item xs={12} sm={8}>
          <Autocomplete
            options={options}
            value={value}
            onChange={(_, val) => onValueChange(val)}
            inputValue={inputValue}
            onInputChange={(_, val) => setInputValue(val)}
            getOptionLabel={(opt) => opt?.label || ''}
            isOptionEqualToValue={(opt, val) => opt.id === val?.id}
            filterOptions={(x) => x}
            loading={searching}
            loadingText="Searching..."
            noOptionsText={inputValue.trim().length < 2 ? config.searchHint : 'Nothing found. Try other words.'}
            disabled={disabled}
            renderOption={(props, opt) => (
              <li {...props} key={opt.id}>
                <Box>
                  <Typography variant="body2">{opt.label}</Typography>
                  {opt.sublabel && <Typography variant="caption" color="text.secondary">{opt.sublabel}</Typography>}
                </Box>
              </li>
            )}
            renderInput={(params) => (
              <TextField
                {...params}
                label={`Find the ${config.label.toLowerCase()}`}
                placeholder={config.searchHint}
                size="small"
                InputProps={{
                  ...params.InputProps,
                  endAdornment: (
                    <>
                      {searching ? <CircularProgress color="inherit" size={16} /> : null}
                      {params.InputProps.endAdornment}
                    </>
                  ),
                }}
              />
            )}
          />
        </Grid>
      )}
    </Grid>
  );
};

const CreateEditTaskPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const { taskId } = useParams();
  const { enqueueSnackbar } = useSnackbar();
  const { checkPermission } = useAuth();
  const isEditMode = Boolean(taskId);

  const canAssign = checkPermission ? checkPermission('tasks:assign') : true;

  // The three things we ask for
  const [title, setTitle] = useState('');
  const [assignedTo, setAssignedTo] = useState(null);
  const [dueDate, setDueDate] = useState('');

  // More details
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('General');
  const [priority, setPriority] = useState('Medium');
  const [startDate, setStartDate] = useState('');
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState('');
  const [checklist, setChecklist] = useState([]);
  const [checklistInput, setChecklistInput] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrencePattern, setRecurrencePattern] = useState('weekly');
  const [slaTarget, setSlaTarget] = useState('');
  const [slaWarning, setSlaWarning] = useState('');
  const [followers, setFollowers] = useState([]);

  // Link. `existingLink` is what the task already had when it was opened.
  const [linkType, setLinkType] = useState('');
  const [linkValue, setLinkValue] = useState(null);
  const [existingLink, setExistingLink] = useState(null);
  const [linkChanged, setLinkChanged] = useState(false);

  // Data state
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(isEditMode);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const existingFollowerIds = useRef([]);
  const existingRecurrence = useRef(null);

  // Team list + the task itself when editing
  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      try {
        // The team list is a help, not a must: the form still works without it.
        const promises = [userAPI.getUsers({ limit: 200 }).catch(() => null)];
        if (isEditMode) promises.push(tasksAPI.getTask(taskId));

        const results = await Promise.all(promises);
        if (cancelled) return;

        const userData = results[0]?.data?.data?.users || results[0]?.data?.data || results[0]?.data || [];
        setUsers(Array.isArray(userData) ? userData : []);

        if (isEditMode && results[1]) {
          const t = results[1].data?.data?.task || results[1].data?.data || results[1].data?.task || results[1].data;
          setTitle(t.title || '');
          setDescription(t.description || '');
          setCategory(t.category || 'General');
          setPriority(t.priority || 'Medium');
          setDueDate(t.dueDate ? t.dueDate.split('T')[0] : '');
          setStartDate(t.startDate ? t.startDate.split('T')[0] : '');
          setAssignedTo(t.assignedTo || null);
          setTags(t.tags || []);
          setChecklist(t.checklist || []);
          existingRecurrence.current = t.recurrence?.isRecurring ? t.recurrence : null;
          const watchers = (t.watchers || []).filter((w) => w && typeof w === 'object');
          existingFollowerIds.current = watchers.map(idOf);
          setFollowers(watchers);
          if (t.linkedEntity?.entityType && t.linkedEntity?.entityId) {
            const link = {
              entityType: t.linkedEntity.entityType,
              id: t.linkedEntity.entityId,
              label: t.linkedEntity.displayLabel || '',
            };
            setExistingLink(link);
            if (LINKABLE_ENTITY_TYPES.some((lt) => lt.value === link.entityType) && link.label) {
              setLinkType(link.entityType);
              setLinkValue({ id: link.id, label: link.label, sublabel: '' });
            }
          }
          if (t.sla) {
            setSlaTarget(t.sla.targetResolutionHours || '');
            setSlaWarning(t.sla.warningThresholdHours || '');
          }
        }
      } catch {
        if (!cancelled) {
          enqueueSnackbar('We could not load this page. Check your internet and try again.', { variant: 'error' });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchData();
    return () => { cancelled = true; };
  }, [isEditMode, taskId, enqueueSnackbar]);

  const validate = () => {
    const next = {};
    if (!title.trim()) next.title = 'Write what needs doing';
    if (linkType && !linkValue) next.link = 'Search and choose one, or set "Link to" back to Nothing';
    setErrors(next);
    if (next.link && !next.title) {
      enqueueSnackbar('Under More details, choose what to link this task to, or set "Link to" back to Nothing.', { variant: 'warning' });
    }
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
        tags,
        checklist: checklist.map((item, idx) => ({
          text: item.text,
          order: idx,
          // Keep the ticks on steps that were already there
          ...(item._id ? {
            _id: item._id,
            isCompleted: Boolean(item.isCompleted),
            ...(item.completedBy ? { completedBy: idOf(item.completedBy) } : {}),
            ...(item.completedAt ? { completedAt: item.completedAt } : {}),
          } : {}),
        })),
      };
      if (dueDate) payload.dueDate = dueDate;
      if (startDate) payload.startDate = startDate;
      if (assignedTo) payload.assignedTo = idOf(assignedTo);
      // The server sets the repeat only when a task is first added.
      if (!isEditMode && isRecurring) {
        payload.recurrence = { isRecurring: true, pattern: recurrencePattern, interval: 1 };
      }
      if (linkChanged) {
        if (linkType && linkValue) {
          payload.linkedEntity = { entityType: linkType, entityId: linkValue.id, displayLabel: linkValue.label };
        } else if (isEditMode) {
          payload.linkedEntity = {};
        }
      }
      if (slaTarget) {
        payload.sla = {
          targetResolutionHours: Number(slaTarget),
          ...(slaWarning ? { warningThresholdHours: Number(slaWarning) } : {}),
        };
      }

      const newFollowerIds = followers.map(idOf).filter((id) => id && !existingFollowerIds.current.includes(id));

      let savedId = taskId;
      let followersFailed = false;
      if (isEditMode) {
        if (newFollowerIds.length > 0) payload.addWatchers = newFollowerIds;
        await tasksAPI.updateTask(taskId, payload);
      } else {
        const result = await tasksAPI.createTask(payload);
        savedId = result.data?.data?.task?._id || result.data?.data?._id;
        // Followers can only be added to a task that already exists.
        if (savedId && newFollowerIds.length > 0) {
          try {
            await tasksAPI.updateTask(savedId, { addWatchers: newFollowerIds });
          } catch {
            followersFailed = true;
          }
        }
      }

      if (followersFailed) {
        enqueueSnackbar('Task saved, but we could not add the followers. Open the task and try again.', { variant: 'warning' });
      } else {
        enqueueSnackbar('Task saved', { variant: 'success' });
      }
      navigate(savedId ? `/tasks/${savedId}` : '/tasks');
    } catch (error) {
      enqueueSnackbar(serverReason(error, 'We could not save this task. Check your internet and try again.'), { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const addChecklistItem = () => {
    if (!checklistInput.trim()) return;
    setChecklist((prev) => [...prev, { text: checklistInput.trim(), isCompleted: false }]);
    setChecklistInput('');
  };

  const removeChecklistItem = (idx) => {
    setChecklist((prev) => prev.filter((_, i) => i !== idx));
  };

  const addTag = () => {
    if (!tagInput.trim() || tags.includes(tagInput.trim())) return;
    setTags((prev) => [...prev, tagInput.trim()]);
    setTagInput('');
  };

  const goBack = () => navigate(isEditMode ? `/tasks/${taskId}` : '/tasks');

  if (loading) {
    return (
      <Box>
        <PageHeader
          title={isEditMode ? 'Edit task' : 'New task'}
          actions={<Button startIcon={<ArrowBack />} onClick={goBack} sx={{ textTransform: 'none' }}>Back</Button>}
          loading
        />
        <DetailPageSkeleton />
      </Box>
    );
  }

  // A link the app made itself (for example to an instalment) that cannot be searched for
  const fixedLink = existingLink && !linkChanged && !linkType ? existingLink : null;
  const sectionTitleSx = { mb: 1.5 };

  return (
    <Box sx={{ maxWidth: 760 }}>
      <PageHeader
        title={isEditMode ? 'Edit task' : 'New task'}
        actions={
          <Button startIcon={<ArrowBack />} onClick={goBack} sx={{ textTransform: 'none' }}>
            Back
          </Button>
        }
      />

      <Paper elevation={0} sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 2, p: 3, mb: 2 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <TextField
            label="What needs doing?"
            value={title}
            onChange={(e) => { setTitle(e.target.value); if (errors.title) setErrors((p) => ({ ...p, title: '' })); }}
            required
            fullWidth
            autoFocus={!isEditMode}
            error={Boolean(errors.title)}
            helperText={errors.title}
            disabled={submitting}
            inputProps={{ maxLength: 300 }}
          />

          <Grid container spacing={2}>
            {canAssign && (
              <Grid item xs={12} sm={7}>
                <Autocomplete
                  options={users}
                  getOptionLabel={personName}
                  value={assignedTo}
                  onChange={(_, val) => setAssignedTo(val)}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Who does it?"
                      helperText={isEditMode ? '' : 'Leave empty if you will do it yourself.'}
                    />
                  )}
                  isOptionEqualToValue={(opt, val) => idOf(opt) === idOf(val)}
                  disabled={submitting}
                />
              </Grid>
            )}
            <Grid item xs={12} sm={canAssign ? 5 : 12}>
              <TextField
                label="By when?"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                fullWidth
                InputLabelProps={{ shrink: true }}
                disabled={submitting}
              />
            </Grid>
          </Grid>
        </Box>
      </Paper>

      {/* Everything optional */}
      <Accordion
        elevation={0}
        disableGutters
        sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: '8px !important', mb: 3, '&:before': { display: 'none' } }}
      >
        <AccordionSummary expandIcon={<ExpandMore />} sx={{ px: 3 }}>
          <Box>
            <Typography variant="subtitle1" fontWeight={600}>More details</Typography>
            <Typography variant="caption" color="text.secondary">
              Notes, priority, steps, a link, followers and repeat. All optional.
            </Typography>
          </Box>
        </AccordionSummary>
        <AccordionDetails sx={{ px: 3, pb: 3, display: 'flex', flexDirection: 'column', gap: 3 }}>
          <TextField
            label="Notes"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            fullWidth
            multiline
            rows={3}
            size="small"
            disabled={submitting}
          />

          <Grid container spacing={2}>
            <Grid item xs={12} sm={4}>
              <FormControl fullWidth size="small">
                <InputLabel>Priority</InputLabel>
                <Select value={priority} label="Priority" onChange={(e) => setPriority(e.target.value)} disabled={submitting}>
                  {TASK_PRIORITIES.map((p) => <MenuItem key={p} value={p}>{taskPriorityLabel(p)}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={4}>
              <FormControl fullWidth size="small">
                <InputLabel>Category</InputLabel>
                <Select value={category} label="Category" onChange={(e) => setCategory(e.target.value)} disabled={submitting}>
                  {TASK_CATEGORIES.map((c) => <MenuItem key={c} value={c}>{taskCategoryLabel(c)}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                label="Start date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                fullWidth
                size="small"
                InputLabelProps={{ shrink: true }}
                disabled={submitting}
              />
            </Grid>
          </Grid>

          <Divider />

          {/* Checklist */}
          <Box>
            <Typography variant="subtitle2" fontWeight={600} sx={sectionTitleSx}>Steps to tick off</Typography>
            <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
              <TextField
                placeholder="Write a step"
                value={checklistInput}
                onChange={(e) => setChecklistInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addChecklistItem(); } }}
                size="small"
                fullWidth
                disabled={submitting}
                inputProps={{ maxLength: 500 }}
              />
              <Button startIcon={<Add />} onClick={addChecklistItem} disabled={!checklistInput.trim()} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>
                Add step
              </Button>
            </Box>
            {checklist.length > 0 && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                {checklist.map((item, idx) => (
                  <Box key={item._id || idx} sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1, borderRadius: 1, '&:hover': { bgcolor: alpha(theme.palette.primary.main, 0.02) } }}>
                    <Typography variant="body2" sx={{ flex: 1 }}>{idx + 1}. {item.text}</Typography>
                    <IconButton size="small" aria-label="Remove this step" onClick={() => removeChecklistItem(idx)} disabled={submitting}>
                      <Close sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Box>
                ))}
              </Box>
            )}
          </Box>

          <Divider />

          {/* Link */}
          <Box>
            <Typography variant="subtitle2" fontWeight={600} sx={sectionTitleSx}>What is this task about?</Typography>
            {fixedLink ? (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                <Chip
                  label={[LINKED_ENTITY_LABELS[fixedLink.entityType] || 'Linked', fixedLink.label].filter(Boolean).join(': ')}
                  sx={{ bgcolor: alpha(theme.palette.primary.main, 0.08), color: 'primary.main' }}
                />
                <Button
                  size="small"
                  onClick={() => { setLinkChanged(true); setLinkType(''); setLinkValue(null); }}
                  disabled={submitting}
                  sx={{ textTransform: 'none' }}
                >
                  Remove or change link
                </Button>
              </Box>
            ) : (
              <>
                <LinkPicker
                  type={linkType}
                  value={linkValue}
                  onTypeChange={(val) => {
                    setLinkChanged(true);
                    setLinkType(val);
                    setLinkValue(null);
                    if (errors.link) setErrors((p) => ({ ...p, link: '' }));
                  }}
                  onValueChange={(val) => {
                    setLinkChanged(true);
                    setLinkValue(val);
                    if (errors.link) setErrors((p) => ({ ...p, link: '' }));
                  }}
                  disabled={submitting}
                />
                {errors.link && (
                  <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.75 }}>{errors.link}</Typography>
                )}
              </>
            )}
          </Box>

          <Divider />

          {/* Followers */}
          <Box>
            <Typography variant="subtitle2" fontWeight={600} sx={sectionTitleSx}>Who else should follow this task?</Typography>
            <Autocomplete
              multiple
              options={users}
              getOptionLabel={personName}
              value={followers}
              onChange={(_, val) => {
                // People already following stay: the server has no way to take them off.
                const kept = followers.filter((f) => existingFollowerIds.current.includes(idOf(f)));
                const added = val.filter((v) => !existingFollowerIds.current.includes(idOf(v)));
                setFollowers([...kept, ...added]);
              }}
              isOptionEqualToValue={(opt, val) => idOf(opt) === idOf(val)}
              disabled={submitting}
              renderTags={(value, getTagProps) => value.map((option, index) => {
                const tagProps = getTagProps({ index });
                const locked = existingFollowerIds.current.includes(idOf(option));
                return (
                  <Chip
                    {...tagProps}
                    key={idOf(option)}
                    label={personName(option)}
                    size="small"
                    onDelete={locked ? undefined : tagProps.onDelete}
                  />
                );
              })}
              renderInput={(params) => (
                <TextField {...params} size="small" label="Followers" helperText="They see the task and its updates. They do not have to do it." />
              )}
            />
          </Box>

          <Divider />

          {/* Time allowed */}
          <Box>
            <Typography variant="subtitle2" fontWeight={600} sx={sectionTitleSx}>Time allowed</Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Finish within (hours)"
                  type="number"
                  value={slaTarget}
                  onChange={(e) => setSlaTarget(e.target.value)}
                  fullWidth
                  size="small"
                  InputProps={{ inputProps: { min: 1 } }}
                  disabled={submitting}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Warn after (hours)"
                  type="number"
                  value={slaWarning}
                  onChange={(e) => setSlaWarning(e.target.value)}
                  fullWidth
                  size="small"
                  InputProps={{ inputProps: { min: 1 } }}
                  disabled={submitting || !slaTarget}
                  helperText="A warning before the time runs out."
                />
              </Grid>
            </Grid>
          </Box>

          <Divider />

          {/* Repeat */}
          <Box>
            <Typography variant="subtitle2" fontWeight={600} sx={sectionTitleSx}>Repeat</Typography>
            {isEditMode ? (
              <Typography variant="body2" color="text.secondary">
                {existingRecurrence.current
                  ? `This task repeats: ${recurrenceLabel(existingRecurrence.current.pattern).toLowerCase()}. The repeat is set when a task is added and cannot be changed here.`
                  : 'This task does not repeat. The repeat is set when a task is added and cannot be changed here.'}
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                <FormControlLabel
                  control={<Switch checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} disabled={submitting} />}
                  label={isRecurring ? 'This task repeats' : 'Does not repeat'}
                />
                {isRecurring && (
                  <FormControl size="small" sx={{ minWidth: 200 }}>
                    <InputLabel>How often</InputLabel>
                    <Select
                      value={recurrencePattern}
                      label="How often"
                      onChange={(e) => setRecurrencePattern(e.target.value)}
                      disabled={submitting}
                    >
                      {RECURRENCE_PATTERNS.map((rp) => <MenuItem key={rp.value} value={rp.value}>{rp.label}</MenuItem>)}
                    </Select>
                  </FormControl>
                )}
              </Box>
            )}
          </Box>

          <Divider />

          {/* Tags */}
          <Box>
            <Typography variant="subtitle2" fontWeight={600} sx={sectionTitleSx}>Tags</Typography>
            <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
              <TextField
                placeholder="A word to find this task by"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
                size="small"
                fullWidth
                disabled={submitting}
                inputProps={{ maxLength: 50 }}
              />
              <Button onClick={addTag} disabled={!tagInput.trim()} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>Add tag</Button>
            </Box>
            {tags.length > 0 && (
              <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                {tags.map((tag) => (
                  <Chip key={tag} label={tag} size="small" onDelete={() => setTags((p) => p.filter((t) => t !== tag))} />
                ))}
              </Box>
            )}
          </Box>
        </AccordionDetails>
      </Accordion>

      {/* One main button */}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, pb: 4 }}>
        <Button onClick={goBack} disabled={submitting} sx={{ textTransform: 'none' }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          startIcon={<Save />}
          onClick={handleSubmit}
          disabled={submitting}
          sx={{ textTransform: 'none', minWidth: 140 }}
        >
          {submitting ? 'Saving...' : 'Save task'}
        </Button>
      </Box>
    </Box>
  );
};

export default CreateEditTaskPage;
