import React from 'react';
import { Box, Typography, Chip, List, ListItem, ListItemText, ListItemIcon, alpha, useTheme } from '@mui/material';
import { Warning } from '@mui/icons-material';

// What needs attention, in the words a sales manager uses.
// Keys are the server's. The day counts match the server's rules
// (config/redFlagThresholds.js on the server): 7, 14, 2, 30 days and 5 in 7 days.
const FLAG_LABELS = {
  staleLeads:       'Leads with no contact for more than 7 days',
  noMovementLeads:  'Leads in the same stage for more than 14 days',
  overdueFollowUps: 'Follow-ups overdue by more than 2 days',
  overdueTasks:     'Overdue tasks',
  agingPipeline:    'Leads still open after 30 days',
  lowActivity:      'Fewer than 5 calls, visits or notes in the last 7 days',
};

// The server sends this one as yes/no, so it has no count to show.
const YES_NO_FLAGS = ['lowActivity'];

const countOf = (v) => (Array.isArray(v) ? v.length : (v?.count || 0));

const RedFlagInbox = ({ flags = {} }) => {
  const theme = useTheme();
  const entries = Object.entries(flags || {}).filter(([, v]) => countOf(v) > 0);

  if (entries.length === 0) {
    return (
      <Box sx={{ p: 2, textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary">Nothing needs attention right now.</Typography>
      </Box>
    );
  }

  return (
    <List dense disablePadding aria-label="Needs attention">
      {entries.map(([key, val]) => (
        <ListItem
          key={key}
          disablePadding
          sx={{
            mb: 0.5,
            p: 1,
            borderRadius: 1,
            bgcolor: alpha(theme.palette.error.main, 0.05),
            border: `1px solid ${alpha(theme.palette.error.main, 0.15)}`,
          }}
        >
          <ListItemIcon sx={{ minWidth: 32 }}>
            <Warning sx={{ fontSize: 16, color: 'error.main' }} />
          </ListItemIcon>
          <ListItemText
            primary={FLAG_LABELS[key] || 'Other items to check'}
            primaryTypographyProps={{ fontSize: '0.813rem' }}
          />
          {!YES_NO_FLAGS.includes(key) && (
            <Chip label={countOf(val)} size="small" color="error" sx={{ height: 20, fontSize: '0.688rem' }} />
          )}
        </ListItem>
      ))}
    </List>
  );
};

export default RedFlagInbox;
