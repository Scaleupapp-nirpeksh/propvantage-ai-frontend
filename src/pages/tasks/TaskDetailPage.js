import React, { useState, useEffect } from 'react';
import {
  Box, Typography, Paper, Button, Chip, Tabs, Tab, Alert,
  alpha, useTheme, Accordion, AccordionSummary, AccordionDetails,
} from '@mui/material';
import {
  ArrowBack, Edit, SmartToy, CalendarToday, Person, CheckCircle,
  Link as LinkIcon, ExpandMore, ReportProblem, Repeat, Flag,
} from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { useAuth } from '../../context/AuthContext';
import { tasksAPI } from '../../services/api';
import { PageHeader, ConfirmDialog } from '../../components/common';
import { DetailPageSkeleton } from '../../components/common/LoadingSkeleton';
import StatusTransitionMenu from '../../components/tasks/StatusTransitionMenu';
import ChecklistSection from '../../components/tasks/ChecklistSection';
import SubTaskList from '../../components/tasks/SubTaskList';
import CommentSection from '../../components/tasks/CommentSection';
import ActivityTimeline from '../../components/tasks/ActivityTimeline';
import {
  PRIORITY_COLORS, ENTITY_ROUTE_MAP, ESCALATION_COLORS, STATUS_TRANSITIONS, LINKED_ENTITY_LABELS,
  taskCategoryLabel, taskPriorityLabel, taskTriggerLabel, recurrenceLabel, taskStatusErrorText,
} from '../../constants/taskConfig';
import { formatDate, formatName } from '../../utils/formatters';
import { serverReason } from '../../utils/plainError';
import AddToCalendarButton from '../../components/calendar/AddToCalendarButton';

const TaskDetailPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const { taskId } = useParams();
  const { enqueueSnackbar } = useSnackbar();
  const { checkPermission } = useAuth();

  const canUpdate = checkPermission ? checkPermission('tasks:update') : true;
  const canDelete = checkPermission ? checkPermission('tasks:delete') : false;
  const canCreate = checkPermission ? checkPermission('tasks:create') : true;

  const [loading, setLoading] = useState(true);
  const [task, setTask] = useState(null);
  const [tabValue, setTabValue] = useState(0);
  const [cancelDialog, setCancelDialog] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [doneBusy, setDoneBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const fetchTask = async () => {
      setLoading(true);
      try {
        const res = await tasksAPI.getTask(taskId);
        if (!cancelled) {
          const t = res.data?.data?.task || res.data?.data || res.data?.task || res.data;
          // The smaller tasks come next to the task, not inside it.
          const subTasks = res.data?.data?.subTasks || t?.subTasks || [];
          setTask(t ? { ...t, subTasks } : t);
        }
      } catch {
        if (!cancelled) {
          enqueueSnackbar('We could not open this task. Try again.', { variant: 'error' });
          navigate('/tasks');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchTask();
    return () => { cancelled = true; };
  }, [taskId, enqueueSnackbar, navigate]);

  const handleStatusChange = async (newStatus, extra = {}) => {
    try {
      await tasksAPI.updateStatus(taskId, { status: newStatus, ...extra });
      enqueueSnackbar('Status changed', { variant: 'success' });
      setTask((prev) => ({
        ...prev,
        status: newStatus,
        ...(['Completed', 'Cancelled'].includes(newStatus) ? { isOverdue: false } : {}),
      }));
    } catch (error) {
      enqueueSnackbar(taskStatusErrorText(error), { variant: 'error' });
    }
  };

  // The server only lets a started task be finished, so a task that is not
  // started yet is started first, then marked as done.
  const handleMarkDone = async () => {
    setDoneBusy(true);
    try {
      if (!(STATUS_TRANSITIONS[task.status] || []).includes('Completed')) {
        await tasksAPI.updateStatus(taskId, { status: 'In Progress' });
        setTask((prev) => ({ ...prev, status: 'In Progress' }));
      }
      await tasksAPI.updateStatus(taskId, { status: 'Completed' });
      setTask((prev) => ({ ...prev, status: 'Completed', isOverdue: false }));
      enqueueSnackbar('Task marked as done', { variant: 'success' });
    } catch (error) {
      enqueueSnackbar(taskStatusErrorText(error), { variant: 'error' });
    } finally {
      setDoneBusy(false);
    }
  };

  const handleChecklistToggle = async (itemId, isCompleted) => {
    try {
      await tasksAPI.toggleChecklistItem(taskId, itemId, { isCompleted });
      setTask((prev) => ({
        ...prev,
        checklist: prev.checklist.map((item) =>
          item._id === itemId ? { ...item, isCompleted } : item
        ),
      }));
    } catch {
      enqueueSnackbar('We could not update the checklist. Try again.', { variant: 'error' });
    }
  };

  const handleAddSubTask = async (data) => {
    try {
      const res = await tasksAPI.createSubTask(taskId, data);
      const newSub = res.data?.data?.subTask || res.data?.data?.task || res.data?.data || res.data;
      setTask((prev) => ({
        ...prev,
        subTasks: [...(prev.subTasks || []), newSub],
      }));
      enqueueSnackbar('Smaller task added', { variant: 'success' });
    } catch (error) {
      enqueueSnackbar(serverReason(error, 'We could not add the smaller task. Try again.'), { variant: 'error' });
    }
  };

  const handleSubTaskStatusChange = async (subTaskId, newStatus, extra = {}) => {
    try {
      await tasksAPI.updateStatus(subTaskId, { status: newStatus, ...extra });
      setTask((prev) => ({
        ...prev,
        subTasks: (prev.subTasks || []).map((sub) => ((sub._id || sub.id) === subTaskId ? { ...sub, status: newStatus } : sub)),
      }));
      enqueueSnackbar('Status changed', { variant: 'success' });
    } catch (error) {
      enqueueSnackbar(taskStatusErrorText(error), { variant: 'error' });
    }
  };

  // The server keeps the task and marks it as cancelled (with its smaller tasks).
  const handleCancelTask = async () => {
    setCancelBusy(true);
    try {
      await tasksAPI.deleteTask(taskId);
      enqueueSnackbar('Task cancelled', { variant: 'success' });
      navigate('/tasks');
    } catch (error) {
      enqueueSnackbar(serverReason(error, 'We could not cancel this task. Try again.'), { variant: 'error' });
      setCancelBusy(false);
    }
  };

  if (loading) {
    return (
      <Box>
        <PageHeader
          title="Task"
          actions={<Button startIcon={<ArrowBack />} onClick={() => navigate('/tasks')} sx={{ textTransform: 'none' }}>Back</Button>}
          loading
        />
        <DetailPageSkeleton />
      </Box>
    );
  }

  if (!task) return null;

  const priorityColor = PRIORITY_COLORS[task.priority] || theme.palette.grey[400];
  const assignee = task.assignedTo;
  const assigneeName = assignee && typeof assignee === 'object'
    ? formatName(assignee.firstName, assignee.lastName, { format: 'full' })
    : 'Nobody yet';
  const isFinished = ['Completed', 'Cancelled'].includes(task.status);
  const isLate = Boolean(task.isOverdue) && !isFinished;
  const paperSx = { border: `1px solid ${theme.palette.divider}`, borderRadius: 2, p: 2.5, mb: 3 };

  const link = task.linkedEntity?.entityType ? task.linkedEntity : null;
  const linkRoute = link ? ENTITY_ROUTE_MAP[link.entityType] : null;
  const linkText = link
    ? [LINKED_ENTITY_LABELS[link.entityType], link.displayLabel].filter(Boolean).join(': ')
    : '';
  const parent = task.parentTask && typeof task.parentTask === 'object' ? task.parentTask : null;

  const followers = (task.watchers || [])
    .filter((w) => w && typeof w === 'object')
    .map((w) => formatName(w.firstName, w.lastName, { format: 'full' }))
    .filter(Boolean);
  const escalationColor = ESCALATION_COLORS[task.currentEscalationLevel] || theme.palette.error.main;

  // The first things a person needs: who, by when, status.
  const leadItems = [
    { label: 'Who does it', icon: Person, value: assigneeName },
    {
      label: 'By when',
      icon: CalendarToday,
      value: task.dueDate
        ? `${formatDate(task.dueDate, { format: 'medium' })}${isLate ? ' · overdue' : ''}`
        : 'No date set',
      color: isLate ? 'error.main' : undefined,
    },
  ];

  // Everything else, shown under "More details".
  const moreItems = [
    {
      label: 'Priority',
      value: (
        <Chip
          label={taskPriorityLabel(task.priority)}
          size="small"
          sx={{ fontWeight: 600, bgcolor: alpha(priorityColor, 0.1), color: priorityColor }}
        />
      ),
    },
    { label: 'Category', value: taskCategoryLabel(task.category) },
    ...(task.startDate ? [{ label: 'Start date', value: formatDate(task.startDate, { format: 'medium' }) }] : []),
    { label: 'Followers', value: followers.length > 0 ? followers.join(', ') : 'Nobody' },
    ...(task.tags?.length > 0 ? [{ label: 'Tags', value: task.tags.join(', ') }] : []),
    ...(task.sla?.targetResolutionHours
      ? [{ label: 'Time allowed', value: `${task.sla.targetResolutionHours} hours` }]
      : []),
    ...(task.createdBy && typeof task.createdBy === 'object'
      ? [{ label: 'Added by', value: formatName(task.createdBy.firstName, task.createdBy.lastName, { format: 'full' }) }]
      : []),
  ];

  return (
    <Box sx={{ maxWidth: 900 }}>
      <PageHeader
        title={task.title}
        subtitle={task.displayId || task.taskNumber}
        actions={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button startIcon={<ArrowBack />} onClick={() => navigate('/tasks')} sx={{ textTransform: 'none' }}>
              Back
            </Button>
            {task.dueDate && !isFinished && (
              <AddToCalendarButton type="task" id={taskId} size="medium" />
            )}
            {canUpdate && (
              <Button startIcon={<Edit />} variant="outlined" onClick={() => navigate(`/tasks/${taskId}/edit`)} sx={{ textTransform: 'none' }}>
                Edit
              </Button>
            )}
            {canDelete && task.status !== 'Cancelled' && (
              <Button color="error" onClick={() => setCancelDialog(true)} sx={{ textTransform: 'none' }}>
                Cancel task
              </Button>
            )}
          </Box>
        }
      />

      {/* What, who, by when, status — and the one main button */}
      <Paper elevation={0} sx={paperSx}>
        <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', alignItems: 'center' }}>
          {leadItems.map((item) => (
            <Box key={item.label} sx={{ minWidth: 140 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                <item.icon sx={{ fontSize: 14 }} />{item.label}
              </Typography>
              <Typography variant="body1" fontWeight={600} sx={{ color: item.color || 'text.primary' }}>
                {item.value}
              </Typography>
            </Box>
          ))}
          <Box sx={{ minWidth: 140 }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Flag sx={{ fontSize: 14 }} />Status{canUpdate ? ' (tap to change)' : ''}
            </Typography>
            <Box sx={{ mt: 0.25 }}>
              <StatusTransitionMenu
                currentStatus={task.status}
                onStatusChange={handleStatusChange}
                disabled={!canUpdate}
                size="medium"
              />
            </Box>
          </Box>
          <Box sx={{ flexGrow: 1 }} />
          {canUpdate && !isFinished && (
            <Button
              variant="contained"
              color="success"
              size="large"
              startIcon={<CheckCircle />}
              onClick={handleMarkDone}
              disabled={doneBusy}
              sx={{ textTransform: 'none' }}
            >
              {doneBusy ? 'Saving...' : 'Mark as done'}
            </Button>
          )}
        </Box>

        {(link || parent) && (
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mt: 2 }}>
            {link && (
              <Chip
                icon={<LinkIcon sx={{ fontSize: 16 }} />}
                label={linkText || 'Linked'}
                size="small"
                clickable={Boolean(linkRoute)}
                onClick={linkRoute ? () => navigate(`${linkRoute}/${link.entityId}`) : undefined}
                sx={{ bgcolor: alpha(theme.palette.primary.main, 0.08), color: 'primary.main' }}
              />
            )}
            {parent && (
              <Chip
                label={`Part of: ${parent.title}`}
                size="small"
                clickable
                onClick={() => navigate(`/tasks/${parent._id}`)}
              />
            )}
          </Box>
        )}
      </Paper>

      {/* Notes */}
      {task.description && (
        <Paper elevation={0} sx={paperSx}>
          <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>Notes</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>
            {task.description}
          </Typography>
        </Paper>
      )}

      {/* Checklist */}
      {task.checklist?.length > 0 && (
        <Paper elevation={0} sx={paperSx}>
          <ChecklistSection
            checklist={task.checklist}
            taskId={taskId}
            onToggle={handleChecklistToggle}
            disabled={!canUpdate}
            progress={task.checklistProgress}
          />
        </Paper>
      )}

      {/* Smaller tasks */}
      <Paper elevation={0} sx={paperSx}>
        <SubTaskList
          subTasks={task.subTasks || []}
          parentTaskId={taskId}
          onAddSubTask={handleAddSubTask}
          onStatusChange={handleSubTaskStatusChange}
          canCreate={canCreate}
          canUpdate={canUpdate}
        />
      </Paper>

      {/* Everything else */}
      <Accordion
        elevation={0}
        disableGutters
        sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: '8px !important', mb: 3, '&:before': { display: 'none' } }}
      >
        <AccordionSummary expandIcon={<ExpandMore />} sx={{ px: 2.5 }}>
          <Typography variant="subtitle2" fontWeight={600}>More details</Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ px: 2.5, pb: 2.5, pt: 0 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {moreItems.map((item) => (
              <Box key={item.label} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
                <Typography variant="body2" color="text.secondary">{item.label}</Typography>
                <Typography component="div" variant="body2" sx={{ fontWeight: 500, textAlign: 'right' }}>
                  {item.value}
                </Typography>
              </Box>
            ))}
          </Box>

          {task.autoGenerated?.isAutoGenerated && (
            <Alert icon={<SmartToy />} severity="info" sx={{ mt: 2 }}>
              The app added this task by itself. Reason: {taskTriggerLabel(task.autoGenerated.triggerType).toLowerCase()}.
            </Alert>
          )}

          {task.currentEscalationLevel > 0 && (
            <Box sx={{ mt: 2, p: 1.5, borderRadius: 1.5, bgcolor: alpha(escalationColor, 0.06) }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <ReportProblem sx={{ fontSize: 16, color: escalationColor }} />
                <Typography variant="body2" fontWeight={600} sx={{ color: escalationColor }}>
                  Sent to a senior because it was not done in time
                </Typography>
              </Box>
              {task.escalations?.length > 0 && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mt: 1 }}>
                  {task.escalations.map((esc, idx) => (
                    <Typography key={esc._id || idx} variant="caption" color="text.secondary">
                      {formatDate(esc.escalatedAt, { format: 'medium' })}: sent to {formatName(esc.escalatedTo?.firstName, esc.escalatedTo?.lastName, { format: 'full' }) || 'a senior'}
                      {esc.acknowledged ? ' (seen)' : ''}
                    </Typography>
                  ))}
                </Box>
              )}
            </Box>
          )}

          {task.recurrence?.isRecurring && (
            <Box sx={{ mt: 2, p: 1.5, borderRadius: 1.5, bgcolor: alpha(theme.palette.secondary.main, 0.04) }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <Repeat sx={{ fontSize: 16, color: 'secondary.main' }} />
                <Typography variant="body2" fontWeight={600} color="secondary.main">
                  Repeats: {recurrenceLabel(task.recurrence.pattern).toLowerCase()}
                </Typography>
              </Box>
              {task.recurrence.nextOccurrence && (
                <Typography variant="caption" color="text.secondary">
                  Next one: {formatDate(task.recurrence.nextOccurrence, { format: 'medium' })}
                </Typography>
              )}
            </Box>
          )}
        </AccordionDetails>
      </Accordion>

      {/* Comments + history */}
      <Paper elevation={0} sx={{ border: `1px solid ${theme.palette.divider}`, borderRadius: 2, overflow: 'hidden' }}>
        <Tabs
          value={tabValue}
          onChange={(_, v) => setTabValue(v)}
          sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}
        >
          <Tab label="Comments" sx={{ textTransform: 'none' }} />
          <Tab label="History" sx={{ textTransform: 'none' }} />
        </Tabs>
        <Box sx={{ p: 2.5 }}>
          {tabValue === 0 && (
            <CommentSection
              taskId={taskId}
              comments={task.comments || []}
              canComment={canUpdate}
            />
          )}
          {tabValue === 1 && (
            <ActivityTimeline activityLog={task.activityLog || []} />
          )}
        </Box>
      </Paper>

      <ConfirmDialog
        open={cancelDialog}
        title="Cancel this task?"
        message={`"${task.title}" will be marked as cancelled, along with its smaller tasks. You can open it again later.`}
        confirmLabel="Yes, cancel task"
        cancelLabel="Keep task"
        variant="danger"
        loading={cancelBusy}
        onConfirm={handleCancelTask}
        onCancel={() => setCancelDialog(false)}
      />
    </Box>
  );
};

export default TaskDetailPage;
