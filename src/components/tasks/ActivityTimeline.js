import React from 'react';
import { Box, Typography, alpha, useTheme } from '@mui/material';
import {
  Add, SwapHoriz, PersonAdd, ChatBubble, CheckCircle, Edit, PriorityHigh,
  CalendarToday, Visibility, SmartToy, Assignment, Label,
} from '@mui/icons-material';
import { formatRelativeTime } from '../../utils/formatters';
import { taskStatusLabel, taskPriorityLabel } from '../../constants/taskConfig';

const ACTION_CONFIG = {
  created: { icon: Add, color: 'info', label: 'Task added' },
  updated: { icon: Edit, color: 'default', label: 'Task changed' },
  status_changed: { icon: SwapHoriz, color: 'warning', label: 'Status changed' },
  assigned: { icon: PersonAdd, color: 'primary', label: 'Given to someone' },
  reassigned: { icon: PersonAdd, color: 'primary', label: 'Given to someone else' },
  priority_changed: { icon: PriorityHigh, color: 'warning', label: 'Priority changed' },
  comment_added: { icon: ChatBubble, color: 'info', label: 'Comment added' },
  checklist_updated: { icon: CheckCircle, color: 'success', label: 'Checklist ticked' },
  due_date_changed: { icon: CalendarToday, color: 'warning', label: 'Due date changed' },
  watcher_added: { icon: Visibility, color: 'default', label: 'Follower added' },
  watcher_removed: { icon: Visibility, color: 'default', label: 'Follower removed' },
  escalated: { icon: PriorityHigh, color: 'error', label: 'Sent to a senior' },
  sub_task_added: { icon: Assignment, color: 'info', label: 'Smaller task added' },
  tag_added: { icon: Label, color: 'default', label: 'Tag added' },
  tag_removed: { icon: Label, color: 'default', label: 'Tag removed' },
  template_applied: { icon: Assignment, color: 'primary', label: 'Ready-made task used' },
  auto_generated: { icon: SmartToy, color: 'info', label: 'Added by the app' },
  bulk_updated: { icon: SwapHoriz, color: 'default', label: 'Changed with other tasks' },
  linked_entity_added: { icon: Label, color: 'default', label: 'Linked to something' },
  accepted: { icon: CheckCircle, color: 'success', label: 'Task accepted' },
  declined: { icon: SwapHoriz, color: 'error', label: 'Task not accepted' },
};

const getDescription = (entry) => {
  const config = ACTION_CONFIG[entry.action] || { label: 'Task changed' };

  if (entry.action === 'status_changed' && entry.previousValue && entry.newValue) {
    return `Status changed from ${taskStatusLabel(entry.previousValue)} to ${taskStatusLabel(entry.newValue)}`;
  }
  if (entry.action === 'priority_changed' && entry.previousValue && entry.newValue) {
    return `Priority changed from ${taskPriorityLabel(entry.previousValue)} to ${taskPriorityLabel(entry.newValue)}`;
  }
  return config.label;
};

const ActivityTimeline = ({ activityLog = [] }) => {
  const theme = useTheme();

  if (!activityLog || activityLog.length === 0) {
    return (
      <Typography variant="body2" color="text.disabled" sx={{ py: 2, textAlign: 'center' }}>
        Nothing has happened yet.
      </Typography>
    );
  }

  return (
    <Box sx={{ position: 'relative', pl: 3 }}>
      {/* Vertical line */}
      <Box
        sx={{
          position: 'absolute',
          left: 11,
          top: 4,
          bottom: 4,
          width: 2,
          bgcolor: alpha(theme.palette.divider, 0.5),
          borderRadius: 1,
        }}
      />

      {activityLog.map((entry, idx) => {
        const config = ACTION_CONFIG[entry.action] || { icon: Edit, color: 'default' };
        const IconComp = config.icon;
        const colorKey = config.color === 'default' ? 'grey' : config.color;
        const iconColor = theme.palette[colorKey]?.main || theme.palette.grey[500];

        return (
          <Box key={entry._id || idx} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5, mb: 2, position: 'relative' }}>
            {/* Icon dot */}
            <Box
              sx={{
                position: 'absolute',
                left: -24,
                width: 22,
                height: 22,
                borderRadius: '50%',
                bgcolor: alpha(iconColor, 0.1),
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: `2px solid ${theme.palette.background.paper}`,
              }}
            >
              <IconComp sx={{ fontSize: 12, color: iconColor }} />
            </Box>

            {/* Content */}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" color="text.primary">
                {getDescription(entry)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {formatRelativeTime(entry.performedAt)}
              </Typography>
            </Box>
          </Box>
        );
      })}
    </Box>
  );
};

export default ActivityTimeline;
