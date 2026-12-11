import React from 'react';
import { FilterBar } from '../common';
import {
  TASK_CATEGORIES, TASK_PRIORITIES, TASK_STATUS_OPTIONS,
  taskCategoryLabel, taskPriorityLabel,
} from '../../constants/taskConfig';

const PRIORITY_OPTIONS = TASK_PRIORITIES.map((p) => ({ value: p, label: taskPriorityLabel(p) }));
const CATEGORY_OPTIONS = TASK_CATEGORIES.map((c) => ({ value: c, label: taskCategoryLabel(c) }));

const TaskFilters = ({
  values = {}, onChange, onClear,
  showTeamFilters = false, teamMembers = [],
  showAdvanced = false,
  showStatus = true,
  extraActions,
}) => {
  const filters = [
    { key: 'search', type: 'search', label: 'Tasks', placeholder: 'Search tasks' },
  ];

  if (showStatus) {
    filters.push({ key: 'status', type: 'select', label: 'Status', options: TASK_STATUS_OPTIONS });
  }

  filters.push(
    { key: 'priority', type: 'select', label: 'Priority', options: PRIORITY_OPTIONS },
    { key: 'category', type: 'select', label: 'Category', options: CATEGORY_OPTIONS },
  );

  // Late or not
  if (showAdvanced) {
    filters.push({
      key: 'isOverdue',
      type: 'select',
      label: 'Overdue',
      options: [
        { value: 'true', label: 'Overdue tasks only' },
      ],
    });
  }

  if (showTeamFilters && teamMembers.length > 0) {
    filters.push({
      key: 'assignedTo',
      type: 'select',
      label: 'Given to',
      options: teamMembers.map((m) => ({
        value: m._id || m.id,
        label: `${m.firstName || ''} ${m.lastName || ''}`.trim(),
      })),
    });
  }

  return (
    <FilterBar
      filters={filters}
      values={values}
      onChange={onChange}
      onClear={onClear}
      extraActions={extraActions}
    />
  );
};

export default TaskFilters;
