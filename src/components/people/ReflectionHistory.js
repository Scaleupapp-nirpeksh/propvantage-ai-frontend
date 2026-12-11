import React from 'react';
import {
  Box, Typography, Chip, Accordion, AccordionSummary, AccordionDetails,
} from '@mui/material';
import { ExpandMore } from '@mui/icons-material';

const PROMPT_LABELS = {
  wins: 'What went well', areasToImprove: 'What could be better', dislikes: 'What slowed things down',
  achievements: 'What was finished', plansNextWeek: 'Plan for next week', other: 'Anything else',
};

// Plain words for the status value the server sends.
const STATUS_LABELS = { submitted: 'Sent', draft: 'Not sent yet' };

const dayMonth = (d, withYear) => d.toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC',
});

// The week as dates ("8 Jun to 14 Jun 2026"), never as a week number.
const weekLabel = (r) => {
  let start = r.weekStart ? new Date(r.weekStart) : null;
  if (!start || Number.isNaN(start.getTime())) {
    const m = /^(\d{4})-W(\d{1,2})$/.exec(r.isoWeek || '');
    if (!m) return 'Weekly note';
    const jan4 = new Date(Date.UTC(Number(m[1]), 0, 4));
    start = new Date(jan4);
    start.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7) + (Number(m[2]) - 1) * 7);
  }
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 6);
  return `${dayMonth(start)} to ${dayMonth(end, true)}`;
};

const ReflectionHistory = ({ reflections = [] }) => {
  if (reflections.length === 0) {
    return <Typography variant="body2" color="text.secondary">No weekly notes yet.</Typography>;
  }

  return (
    <Box>
      {reflections.map((r) => (
        <Accordion key={r._id || r.isoWeek} disableGutters elevation={0} sx={{ border: '1px solid', borderColor: 'divider', mb: 1, borderRadius: '8px !important', '&:before': { display: 'none' } }}>
          <AccordionSummary expandIcon={<ExpandMore />}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Typography variant="subtitle2">{weekLabel(r)}</Typography>
              <Chip
                label={STATUS_LABELS[r.status] || 'Not sent yet'}
                size="small"
                color={r.status === 'submitted' ? 'success' : 'default'}
                variant="outlined"
                sx={{ height: 20, fontSize: '0.625rem' }}
              />
              {r.managerAck?.by && <Chip label="Read by manager" size="small" color="info" variant="outlined" sx={{ height: 20, fontSize: '0.625rem' }} />}
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            {r.answers && Object.entries(r.answers).map(([key, val]) =>
              val ? (
                <Box key={key} sx={{ mb: 1.5 }}>
                  <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary', display: 'block' }}>
                    {PROMPT_LABELS[key] || 'Anything else'}
                  </Typography>
                  <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{val}</Typography>
                </Box>
              ) : null
            )}
            {r.managerAck?.note && (
              <Box sx={{ mt: 1.5, p: 1.5, bgcolor: 'info.50', borderRadius: 1, borderLeft: '3px solid', borderColor: 'info.main' }}>
                <Typography variant="caption" sx={{ fontWeight: 600, color: 'info.main' }}>Manager's note</Typography>
                <Typography variant="body2">{r.managerAck.note}</Typography>
              </Box>
            )}
          </AccordionDetails>
        </Accordion>
      ))}
    </Box>
  );
};

export default ReflectionHistory;
