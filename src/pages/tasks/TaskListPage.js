// The one Tasks page. A switch at the top chooses whose tasks (Mine / Everyone /
// By person) and how to see them (List / Board). The older routes (/tasks,
// /tasks/all, /tasks/kanban, /tasks/team) all render this page with a different
// starting choice — see MyTasksPage, TaskKanbanPage and TeamTasksPage.
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Box, Button, Checkbox, Typography, Paper, Chip, Grid, Avatar, Alert,
  Autocomplete, TextField, Popover, ToggleButtonGroup, ToggleButton,
  alpha, useTheme, useMediaQuery,
} from '@mui/material';
import {
  Add, ViewKanban, ViewList, PersonAdd, TableRows, Person, Groups, Badge,
} from '@mui/icons-material';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import {
  DndContext, closestCorners, PointerSensor, useSensor, useSensors, DragOverlay,
  useDroppable, useDraggable,
} from '@dnd-kit/core';
import { useAuth } from '../../context/AuthContext';
import { tasksAPI, userAPI } from '../../services/api';
import { PageHeader, DataTable, EmptyState, ConfirmDialog } from '../../components/common';
import { TableSkeleton } from '../../components/common/LoadingSkeleton';
import TaskCard from '../../components/tasks/TaskCard';
import TaskFilters from '../../components/tasks/TaskFilters';
import StatusTransitionMenu from '../../components/tasks/StatusTransitionMenu';
import {
  PRIORITY_COLORS, KANBAN_COLUMNS, STATUS_TRANSITIONS,
  taskStatusLabel, taskPriorityLabel, taskCategoryLabel, taskStatusErrorText,
} from '../../constants/taskConfig';
import { formatDate, formatName } from '../../utils/formatters';
import { serverReason } from '../../utils/plainError';

const PAGE_SIZES = [10, 25, 50];
const DEFAULT_PAGE_SIZE = 25;
const BOARD_LIMIT = 200;
const FILTER_KEYS = ['search', 'status', 'priority', 'category', 'isOverdue', 'dueBefore', 'dueAfter', 'tags'];

const switchButtonSx = { textTransform: 'none', px: 1.5, gap: 0.75 };

// ─── Board pieces ─────────────────────────────────────────────────────────────
const DraggableTask = ({ task }) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task._id });
  const style = transform ? {
    transform: `translate(${transform.x}px, ${transform.y}px)`,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 1000 : 'auto',
  } : {};

  return (
    <Box ref={setNodeRef} style={style} {...listeners} {...attributes} sx={{ mb: 1.5, touchAction: 'none' }}>
      <TaskCard task={task} compact />
    </Box>
  );
};

// Columns side by side
const HorizontalColumn = ({ column, tasks, children }) => {
  const theme = useTheme();
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  return (
    <Paper
      ref={setNodeRef}
      elevation={0}
      sx={{
        flex: '0 0 280px',
        minHeight: 400,
        display: 'flex',
        flexDirection: 'column',
        border: `1px solid ${isOver ? alpha(column.color, 0.4) : theme.palette.divider}`,
        borderRadius: 2,
        bgcolor: isOver ? alpha(column.color, 0.02) : 'background.default',
        transition: 'all 0.2s ease',
      }}
    >
      <Box sx={{ p: 2, pb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: column.color, flexShrink: 0 }} />
        <Typography variant="subtitle2" fontWeight={600}>{column.label}</Typography>
        <Chip
          label={tasks.length}
          size="small"
          sx={{ height: 20, fontSize: '0.688rem', fontWeight: 600, bgcolor: alpha(column.color, 0.1), color: column.color }}
        />
      </Box>
      <Box sx={{ flex: 1, p: 1.5, pt: 0.5, overflow: 'auto' }}>{children}</Box>
    </Paper>
  );
};

// One status under the other (always used on phones)
const VerticalColumn = ({ column, tasks }) => {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });

  if (tasks.length === 0) return null;

  return (
    <Box
      ref={setNodeRef}
      sx={{
        mb: 3,
        border: `2px dashed ${isOver ? alpha(column.color, 0.5) : 'transparent'}`,
        borderRadius: 2,
        bgcolor: isOver ? alpha(column.color, 0.03) : 'transparent',
        transition: 'all 0.2s ease',
        p: isOver ? 1 : 0,
      }}
    >
      <Box
        sx={{
          display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, pb: 1,
          borderBottom: `2px solid ${alpha(column.color, 0.35)}`,
        }}
      >
        <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: column.color, flexShrink: 0 }} />
        <Typography variant="subtitle1" fontWeight={700}>{column.label}</Typography>
        <Chip
          label={tasks.length}
          size="small"
          sx={{ height: 20, fontSize: '0.688rem', fontWeight: 600, bgcolor: alpha(column.color, 0.12), color: column.color }}
        />
      </Box>

      <Grid container spacing={2}>
        {tasks.map((task) => (
          <Grid item xs={12} sm={6} md={4} lg={3} key={task._id}>
            <DraggableTask task={task} />
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};

const TaskBoard = ({ tasks, orientation, onMove }) => {
  const [activeTask, setActiveTask] = useState(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const groupedTasks = {};
  KANBAN_COLUMNS.forEach((col) => { groupedTasks[col.id] = []; });
  tasks.forEach((task) => {
    if (groupedTasks[task.status]) groupedTasks[task.status].push(task);
  });

  const handleDragStart = (event) => {
    setActiveTask(tasks.find((t) => t._id === event.active.id) || null);
  };

  const handleDragEnd = (event) => {
    setActiveTask(null);
    const { active, over } = event;
    if (!over) return;
    const task = tasks.find((t) => t._id === active.id);
    if (!task || task.status === over.id) return;
    onMove(task, over.id);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      {orientation === 'vertical' ? (
        <Box sx={{ mt: 2 }}>
          {KANBAN_COLUMNS.map((col) => (
            <VerticalColumn key={col.id} column={col} tasks={groupedTasks[col.id]} />
          ))}
        </Box>
      ) : (
        <Box sx={{ display: 'flex', gap: 2, overflowX: 'auto', pb: 2, mt: 2 }}>
          {KANBAN_COLUMNS.map((col) => (
            <HorizontalColumn key={col.id} column={col} tasks={groupedTasks[col.id]}>
              {groupedTasks[col.id].map((task) => (
                <DraggableTask key={task._id} task={task} />
              ))}
            </HorizontalColumn>
          ))}
        </Box>
      )}

      <DragOverlay>
        {activeTask ? (
          <Box sx={{ width: 260, opacity: 0.9 }}>
            <TaskCard task={activeTask} compact />
          </Box>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};

// ─── The page ─────────────────────────────────────────────────────────────────
const TaskListPage = ({ defaultWho = 'everyone', defaultView = 'list' }) => {
  const theme = useTheme();
  const navigate = useNavigate();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const { enqueueSnackbar } = useSnackbar();
  const { user, checkPermission, canAccess } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const canCreate = checkPermission ? checkPermission('tasks:create') : true;
  const canBulk = checkPermission ? checkPermission('tasks:bulk_operations') : false;
  const canCancel = checkPermission ? checkPermission('tasks:delete') : false;
  const canSeeTeam = canAccess?.taskTeamView ? canAccess.taskTeamView() : false;
  const canSeeReports = canAccess?.taskAnalytics ? canAccess.taskAnalytics() : false;
  const canSeeTemplates = canAccess?.taskTemplates ? canAccess.taskTemplates() : false;

  const myId = user?._id || user?.id || '';

  // The two switches live in the address so a link or the Back button keeps them.
  let who = searchParams.get('who') || defaultWho;
  if (!['mine', 'everyone', 'person'].includes(who)) who = 'everyone';
  if (who === 'person' && !canSeeTeam) who = 'everyone';
  const viewParam = searchParams.get('view');
  const view = viewParam === 'board' || viewParam === 'list' ? viewParam : defaultView;
  const person = searchParams.get('person') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const pageSize = PAGE_SIZES.includes(Number(searchParams.get('limit'))) ? Number(searchParams.get('limit')) : DEFAULT_PAGE_SIZE;

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [total, setTotal] = useState(0);
  const [people, setPeople] = useState([]);
  const [selected, setSelected] = useState([]);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [assignAnchor, setAssignAnchor] = useState(null);
  const [assignUsers, setAssignUsers] = useState([]);
  const [assignTarget, setAssignTarget] = useState(null);
  const [orientation, setOrientation] = useState(
    () => localStorage.getItem('kanbanOrientation') || 'horizontal'
  );
  const requestRef = useRef(0);

  const filters = {};
  FILTER_KEYS.forEach((key) => { filters[key] = searchParams.get(key) || ''; });

  const updateParams = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, val]) => {
      if (val) next.set(key, val); else next.delete(key);
    });
    setSearchParams(next, { replace: true });
  };

  const setFilter = (key, val) => updateParams({ [key]: val, page: '' });

  const clearFilters = () => {
    const changes = { page: '' };
    FILTER_KEYS.forEach((key) => { changes[key] = ''; });
    updateParams(changes);
  };

  const handleWhoChange = (_, value) => {
    if (!value) return;
    setSelected([]);
    updateParams({ who: value, person: '', page: '' });
  };

  const handleViewChange = (_, value) => {
    if (!value) return;
    setSelected([]);
    localStorage.setItem('taskViewMode', value === 'board' ? 'kanban' : 'list');
    updateParams({ view: value, page: '' });
  };

  const handleOrientationChange = (_, value) => {
    if (!value) return;
    setOrientation(value);
    localStorage.setItem('kanbanOrientation', value);
  };

  const assignedTo = who === 'mine' ? myId : who === 'person' ? person : '';
  const needsPerson = who === 'person' && !person;
  const queryKey = searchParams.toString();

  const fetchTasks = useCallback(async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    if (needsPerson || (who === 'mine' && !myId)) {
      setTasks([]);
      setTotal(0);
      setLoadFailed(false);
      setLoading(false);
      return;
    }

    try {
      const query = new URLSearchParams(queryKey);
      const params = view === 'board'
        ? { page: 1, limit: BOARD_LIMIT }
        : { page, limit: pageSize };

      FILTER_KEYS.forEach((key) => {
        const val = query.get(key);
        // On the board the columns are the statuses, so the status filter is not used.
        if (val && !(view === 'board' && key === 'status')) params[key] = val;
      });
      if (assignedTo) params.assignedTo = assignedTo;

      const sortBy = query.get('sortBy');
      if (sortBy) { params.sortBy = sortBy; params.sortOrder = query.get('sortOrder') || 'desc'; }

      const res = await tasksAPI.getTasks(params);
      if (requestRef.current !== requestId) return;
      const result = res.data?.data || res.data || {};
      setTasks(result.tasks || []);
      setTotal(result.pagination?.total ?? (result.tasks || []).length);
      setLoadFailed(false);
    } catch {
      if (requestRef.current !== requestId) return;
      setLoadFailed(true);
      enqueueSnackbar('We could not load the tasks. Check your internet and try again.', { variant: 'error' });
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, [queryKey, who, view, page, pageSize, assignedTo, needsPerson, myId, enqueueSnackbar]);

  useEffect(() => { fetchTasks(); }, [fetchTasks]);

  // People for "By person": everyone in your team who has open tasks.
  useEffect(() => {
    if (who !== 'person') return undefined;
    let cancelled = false;
    tasksAPI.getTeamTasks({ limit: 1 })
      .then((res) => {
        if (cancelled) return;
        const workload = res.data?.data?.workload || [];
        const list = workload
          .map((w) => ({
            id: w.user?._id,
            firstName: w.user?.firstName || '',
            lastName: w.user?.lastName || '',
            open: w.totalTasks || 0,
            late: w.overdueTasks || 0,
          }))
          .filter((p) => p.id && (p.firstName || p.lastName))
          .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
        setPeople(list);
      })
      .catch(() => {
        if (!cancelled) setPeople([]);
      });
    return () => { cancelled = true; };
  }, [who]);

  const handleStatusChange = async (taskId, newStatus, extra = {}) => {
    try {
      await tasksAPI.updateStatus(taskId, { status: newStatus, ...extra });
      enqueueSnackbar('Status changed', { variant: 'success' });
      fetchTasks();
    } catch (error) {
      enqueueSnackbar(taskStatusErrorText(error), { variant: 'error' });
    }
  };

  // Board: a card was dropped on another status
  const handleBoardMove = async (task, newStatus) => {
    const allowed = STATUS_TRANSITIONS[task.status] || [];
    if (!allowed.includes(newStatus)) {
      enqueueSnackbar(
        `A task that is "${taskStatusLabel(task.status)}" cannot move straight to "${taskStatusLabel(newStatus)}".`,
        { variant: 'warning' },
      );
      return;
    }
    setTasks((prev) => prev.map((t) => (t._id === task._id ? { ...t, status: newStatus } : t)));
    try {
      await tasksAPI.updateStatus(task._id, { status: newStatus });
      enqueueSnackbar('Status changed', { variant: 'success' });
    } catch (error) {
      setTasks((prev) => prev.map((t) => (t._id === task._id ? { ...t, status: task.status } : t)));
      enqueueSnackbar(taskStatusErrorText(error), { variant: 'error' });
    }
  };

  // The server keeps the task and marks it as cancelled (with its smaller tasks).
  const handleCancelTask = async () => {
    if (!cancelTarget) return;
    setCancelBusy(true);
    try {
      await tasksAPI.deleteTask(cancelTarget._id);
      enqueueSnackbar('Task cancelled', { variant: 'success' });
      setCancelTarget(null);
      fetchTasks();
    } catch (error) {
      enqueueSnackbar(serverReason(error, 'We could not cancel this task. Try again.'), { variant: 'error' });
    } finally {
      setCancelBusy(false);
    }
  };

  // A task must be started before it can be done, so start the ones not yet
  // started, then mark all as done. The server skips any it cannot change.
  const handleBulkDone = async () => {
    if (selected.length === 0) return;
    try {
      await tasksAPI.bulkUpdateStatus({ taskIds: selected, status: 'In Progress' });
      const res = await tasksAPI.bulkUpdateStatus({ taskIds: selected, status: 'Completed' });
      const done = res.data?.data?.updated ?? 0;
      const left = selected.length - done;
      if (left > 0) {
        enqueueSnackbar(
          `${done} marked as done. ${left} could not be changed. Open ${left === 1 ? 'it' : 'them'} to see why.`,
          { variant: done > 0 ? 'warning' : 'error' },
        );
      } else {
        enqueueSnackbar(`${done} ${done === 1 ? 'task' : 'tasks'} marked as done`, { variant: 'success' });
      }
      setSelected([]);
      fetchTasks();
    } catch {
      enqueueSnackbar('We could not change these tasks. Try again.', { variant: 'error' });
      fetchTasks();
    }
  };

  const handleBulkAssignOpen = async (event) => {
    setAssignAnchor(event.currentTarget);
    if (assignUsers.length === 0) {
      try {
        const res = await userAPI.getUsers({ limit: 200 });
        const list = res.data?.data?.users || res.data?.data || res.data || [];
        setAssignUsers(Array.isArray(list) ? list : []);
      } catch { /* the list stays empty */ }
    }
  };

  const handleBulkAssign = async () => {
    if (selected.length === 0 || !assignTarget) return;
    try {
      await tasksAPI.bulkAssign({ taskIds: selected, assignedTo: assignTarget._id || assignTarget.id });
      enqueueSnackbar(
        `${selected.length} ${selected.length === 1 ? 'task' : 'tasks'} given to ${formatName(assignTarget.firstName, assignTarget.lastName, { format: 'full' })}`,
        { variant: 'success' },
      );
      setSelected([]);
      setAssignAnchor(null);
      setAssignTarget(null);
      fetchTasks();
    } catch (error) {
      enqueueSnackbar(serverReason(error, 'We could not give these tasks. Try again.'), { variant: 'error' });
    }
  };

  const handleSort = (field) => {
    const currentSort = searchParams.get('sortBy');
    const currentOrder = searchParams.get('sortOrder') || 'desc';
    if (currentSort === field) {
      updateParams({ sortOrder: currentOrder === 'asc' ? 'desc' : 'asc' });
    } else {
      updateParams({ sortBy: field, sortOrder: 'desc' });
    }
  };

  const columns = [
    ...(canBulk ? [{
      id: 'select',
      label: '',
      width: 40,
      render: (_, row) => (
        <Checkbox
          size="small"
          checked={selected.includes(row._id)}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            if (e.target.checked) setSelected((prev) => [...prev, row._id]);
            else setSelected((prev) => prev.filter((id) => id !== row._id));
          }}
          inputProps={{ 'aria-label': 'Choose this task' }}
        />
      ),
    }] : []),
    {
      id: 'title',
      label: 'What needs doing',
      sortable: true,
      render: (val, row) => (
        <Box>
          <Typography variant="body2" fontWeight={500}>{val}</Typography>
          <Typography variant="caption" color="text.secondary">{row.displayId || row.taskNumber}</Typography>
        </Box>
      ),
    },
    ...(who === 'mine' ? [] : [{
      id: 'assignedTo',
      label: 'Who does it',
      width: 140,
      render: (person_) => (person_ ? formatName(person_.firstName, person_.lastName, { format: 'full' }) : '-'),
    }]),
    {
      id: 'dueDate',
      label: 'By when',
      width: 120,
      sortable: true,
      render: (_, row) => {
        if (!row.dueDate) return '-';
        const isLate = row.isOverdue || row.overdueDays > 0;
        return (
          <Box sx={{ color: isLate ? 'error.main' : 'text.secondary', fontWeight: isLate ? 600 : 400 }}>
            {formatDate(row.dueDate, { format: 'medium' })}{isLate ? ' · overdue' : ''}
          </Box>
        );
      },
    },
    {
      id: 'status',
      label: 'Status',
      width: 140,
      sortable: true,
      render: (_, row) => (
        <StatusTransitionMenu
          currentStatus={row.status}
          onStatusChange={(s, d) => handleStatusChange(row._id, s, d)}
          size="small"
        />
      ),
    },
    {
      id: 'priority',
      label: 'Priority',
      width: 100,
      sortable: true,
      render: (val) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: PRIORITY_COLORS[val] || theme.palette.grey[400] }} />
          {taskPriorityLabel(val)}
        </Box>
      ),
    },
    {
      id: 'category',
      label: 'Category',
      width: 140,
      sortable: true,
      render: (val) => (val ? taskCategoryLabel(val) : '-'),
    },
    ...(canCancel ? [{
      id: 'cancelTask',
      label: '',
      width: 120,
      render: (_, row) => (['Cancelled', 'Completed'].includes(row.status) ? null : (
        <Button
          size="small"
          color="error"
          onClick={(e) => { e.stopPropagation(); setCancelTarget(row); }}
          sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}
        >
          Cancel task
        </Button>
      )),
    }] : []),
  ];

  const selectedPerson = people.find((p) => p.id === person);
  const hasFilters = FILTER_KEYS.some((key) => filters[key]);
  const effectiveOrientation = isMobile ? 'vertical' : orientation;

  let subtitle = `${total} ${total === 1 ? 'task' : 'tasks'}`;
  if (needsPerson) subtitle = 'Choose a person to see their tasks';
  else if (who === 'mine') subtitle = `${subtitle} given to you`;
  else if (who === 'person' && selectedPerson) {
    subtitle = `${subtitle} given to ${formatName(selectedPerson.firstName, selectedPerson.lastName, { format: 'full' })}`;
  }

  const emptyTitle = hasFilters ? 'No tasks match' : who === 'mine' ? 'No tasks for you yet' : 'No tasks yet';
  const emptyDescription = hasFilters
    ? 'Change or clear the filters to see more.'
    : canCreate ? 'Add a task to get started.' : 'Tasks will show here when someone adds them.';

  const bulkActions = view === 'list' && selected.length > 0 && canBulk ? (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
      <Button size="small" variant="outlined" onClick={handleBulkDone} sx={{ textTransform: 'none' }}>
        Mark as done ({selected.length})
      </Button>
      <Button size="small" variant="outlined" startIcon={<PersonAdd sx={{ fontSize: 16 }} />} onClick={handleBulkAssignOpen} sx={{ textTransform: 'none' }}>
        Give to someone ({selected.length})
      </Button>
      <Button size="small" onClick={() => setSelected([])} sx={{ textTransform: 'none' }}>
        Clear choice
      </Button>
      <Popover
        open={Boolean(assignAnchor)}
        anchorEl={assignAnchor}
        onClose={() => setAssignAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      >
        <Box sx={{ p: 2, width: 280 }}>
          <Autocomplete
            options={assignUsers}
            getOptionLabel={(u) => `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || ''}
            value={assignTarget}
            onChange={(_, val) => setAssignTarget(val)}
            renderInput={(params) => <TextField {...params} label="Who does it" size="small" autoFocus />}
            isOptionEqualToValue={(opt, val) => (opt._id || opt.id) === (val?._id || val?.id)}
            size="small"
          />
          <Button
            fullWidth
            variant="contained"
            size="small"
            disabled={!assignTarget}
            onClick={handleBulkAssign}
            sx={{ mt: 1.5, textTransform: 'none' }}
          >
            Give {selected.length} {selected.length === 1 ? 'task' : 'tasks'}
          </Button>
        </Box>
      </Popover>
    </Box>
  ) : null;

  if (loading) {
    return (
      <Box>
        <PageHeader title="Tasks" loading />
        <TableSkeleton />
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title="Tasks"
        subtitle={subtitle}
        actions={
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            {canSeeReports && (
              <Button onClick={() => navigate('/tasks/analytics')} sx={{ textTransform: 'none' }}>
                Task reports
              </Button>
            )}
            {canSeeTemplates && (
              <Button onClick={() => navigate('/tasks/templates')} sx={{ textTransform: 'none' }}>
                Ready-made tasks
              </Button>
            )}
            {canCreate && (
              <Button variant="contained" startIcon={<Add />} onClick={() => navigate('/tasks/create')} sx={{ textTransform: 'none' }}>
                Add task
              </Button>
            )}
          </Box>
        }
      />

      {/* The two switches: whose tasks, and how to see them */}
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
        <ToggleButtonGroup value={who} exclusive onChange={handleWhoChange} size="small" color="primary" aria-label="Whose tasks">
          <ToggleButton value="mine" sx={switchButtonSx}><Person sx={{ fontSize: 18 }} />Mine</ToggleButton>
          <ToggleButton value="everyone" sx={switchButtonSx}><Groups sx={{ fontSize: 18 }} />Everyone</ToggleButton>
          {canSeeTeam && (
            <ToggleButton value="person" sx={switchButtonSx}><Badge sx={{ fontSize: 18 }} />By person</ToggleButton>
          )}
        </ToggleButtonGroup>

        <ToggleButtonGroup value={view} exclusive onChange={handleViewChange} size="small" color="primary" aria-label="How to show the tasks">
          <ToggleButton value="list" sx={switchButtonSx}><ViewList sx={{ fontSize: 18 }} />List</ToggleButton>
          <ToggleButton value="board" sx={switchButtonSx}><ViewKanban sx={{ fontSize: 18 }} />Board</ToggleButton>
        </ToggleButtonGroup>

        {view === 'board' && !isMobile && (
          <ToggleButtonGroup value={orientation} exclusive onChange={handleOrientationChange} size="small" aria-label="Board layout">
            <ToggleButton value="horizontal" sx={switchButtonSx}><ViewKanban sx={{ fontSize: 18 }} />Side by side</ToggleButton>
            <ToggleButton value="vertical" sx={switchButtonSx}><TableRows sx={{ fontSize: 18 }} />One below another</ToggleButton>
          </ToggleButtonGroup>
        )}
      </Box>

      {/* By person: pick whose tasks to see */}
      {who === 'person' && (
        people.length === 0 ? (
          <Alert severity="info" sx={{ mb: 2 }}>Nobody in your team has open tasks right now.</Alert>
        ) : (
          <Box sx={{ display: 'flex', gap: 1.5, overflowX: 'auto', pb: 1.5, mb: 1 }}>
            {people.map((p) => {
              const isSelected = person === p.id;
              return (
                <Paper
                  key={p.id}
                  elevation={0}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  onClick={() => updateParams({ person: isSelected ? '' : p.id, page: '' })}
                  onKeyDown={(e) => { if (e.key === 'Enter') updateParams({ person: isSelected ? '' : p.id, page: '' }); }}
                  sx={{
                    flex: '0 0 190px',
                    p: 1.5,
                    borderRadius: 2,
                    cursor: 'pointer',
                    border: `1px solid ${isSelected ? theme.palette.primary.main : theme.palette.divider}`,
                    bgcolor: isSelected ? alpha(theme.palette.primary.main, 0.06) : 'background.paper',
                    '&:hover': { borderColor: theme.palette.primary.main },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    <Avatar sx={{ width: 28, height: 28, fontSize: '0.7rem', bgcolor: alpha(theme.palette.primary.main, 0.1), color: 'primary.main' }}>
                      {formatName(p.firstName, p.lastName, { format: 'initials' })}
                    </Avatar>
                    <Typography variant="body2" fontWeight={600} noWrap>
                      {formatName(p.firstName, p.lastName, { format: 'full' })}
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                    <Chip label={`${p.open} open`} size="small" sx={{ height: 20, fontSize: '0.688rem' }} />
                    {p.late > 0 && (
                      <Chip label={`${p.late} overdue`} size="small" sx={{ height: 20, fontSize: '0.688rem', bgcolor: alpha(theme.palette.error.main, 0.1), color: 'error.main' }} />
                    )}
                  </Box>
                </Paper>
              );
            })}
          </Box>
        )
      )}

      {!needsPerson && (
        <TaskFilters
          values={filters}
          onChange={setFilter}
          onClear={clearFilters}
          showAdvanced
          showStatus={view === 'list'}
          extraActions={bulkActions}
        />
      )}

      {needsPerson ? (
        people.length > 0 && (
          <EmptyState title="Choose a person" description="Tap a name above to see that person's tasks." />
        )
      ) : loadFailed && tasks.length === 0 ? (
        <EmptyState
          title="We could not load the tasks"
          description="Check your internet and try again."
          action={{ label: 'Try again', onClick: fetchTasks }}
        />
      ) : tasks.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          action={canCreate && !hasFilters ? { label: 'Add task', onClick: () => navigate('/tasks/create') } : undefined}
        />
      ) : view === 'board' ? (
        <>
          {total > tasks.length && (
            <Alert severity="info" sx={{ mt: 1 }}>
              The board shows the newest {tasks.length} of {total} tasks. Use the filters, or the list, to see the rest.
            </Alert>
          )}
          <TaskBoard tasks={tasks} orientation={effectiveOrientation} onMove={handleBoardMove} />
        </>
      ) : (
        <DataTable
          columns={columns}
          rows={tasks}
          onRowClick={(row) => navigate(`/tasks/${row._id}`)}
          pagination={{
            total,
            page: page - 1,
            rowsPerPage: pageSize,
            onPageChange: (p) => updateParams({ page: p > 0 ? String(p + 1) : '' }),
            onRowsPerPageChange: (n) => updateParams({ limit: n === DEFAULT_PAGE_SIZE ? '' : String(n), page: '' }),
          }}
          currentSort={{
            field: searchParams.get('sortBy') || '',
            direction: searchParams.get('sortOrder') || 'desc',
          }}
          onSort={handleSort}
          responsive="card"
          mobileCardRenderer={(row) => (
            <TaskCard task={row} compact showAssignee={who !== 'mine'} onClick={() => {}} />
          )}
        />
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel this task?"
        message={cancelTarget
          ? `"${cancelTarget.title}" will be marked as cancelled, along with its smaller tasks. You can open it again later.`
          : ''}
        confirmLabel="Yes, cancel task"
        cancelLabel="Keep task"
        variant="danger"
        loading={cancelBusy}
        onConfirm={handleCancelTask}
        onCancel={() => setCancelTarget(null)}
      />
    </Box>
  );
};

export default TaskListPage;
