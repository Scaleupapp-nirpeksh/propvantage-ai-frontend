import React from 'react';
import { Box, Typography, Chip, List, ListItem, ListItemText, ListItemIcon, alpha, useTheme } from '@mui/material';
import { Warning } from '@mui/icons-material';

const FLAG_LABELS = {
  staleLeads:       'Leads not contacted for over 7 days',
  noMovementLeads:  'Leads at the same stage for over 14 days',
  overdueFollowUps: 'Late follow-ups',
  overdueTasks:     'Late tasks',
  agingPipeline:    'Leads open for over 30 days',
  lowActivity:      'Fewer than 5 calls or notes in 7 days',
};

const RedFlagInbox = ({ flags = {} }) => {
  const theme = useTheme();
  const entries = Object.entries(flags).filter(([, v]) => {
    const count = Array.isArray(v) ? v.length : (v?.count || 0);
    return count > 0;
  });

  if (entries.length === 0) {
    return (
      <Box sx={{ p: 2, textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary">No warnings.</Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
        Needs attention
      </Typography>
      <List dense disablePadding>
        {entries.map(([key, val]) => {
          const count = Array.isArray(val) ? val.length : (val?.count || 0);
          return (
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
                primary={FLAG_LABELS[key] || 'Other warnings'}
                primaryTypographyProps={{ fontSize: '0.813rem' }}
              />
              <Chip label={count} size="small" color="error" sx={{ height: 20, fontSize: '0.625rem' }} />
            </ListItem>
          );
        })}
      </List>
    </Box>
  );
};

export default RedFlagInbox;
