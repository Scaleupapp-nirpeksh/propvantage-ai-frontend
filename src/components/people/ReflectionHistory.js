import React from 'react';
import {
  Box, Typography, Chip, Accordion, AccordionSummary, AccordionDetails,
} from '@mui/material';
import { ExpandMore } from '@mui/icons-material';
import ManagerAck from './ManagerAck';
import { weekRange, weekEndOf } from './weekDates';
import { QUESTIONS, OPTIONAL_QUESTION, SHORT_LABELS } from './noteQuestions';

// Answers are always shown in the order the questions were asked.
const ANSWER_ORDER = [...QUESTIONS, OPTIONAL_QUESTION].map((q) => q.key);

const isSent = (r) => r.status === 'submitted';

// "Sent", or for a note that was started but not sent: "Not sent yet" while
// the week is still open, "Not sent" once the week is over.
const statusLabel = (r) => {
  if (isSent(r)) return 'Sent';
  const end = weekEndOf(r);
  return end && new Date() > end ? 'Not sent' : 'Not sent yet';
};

const chipSx = { height: 20, fontSize: '0.625rem' };
const rowSx = { border: '1px solid', borderColor: 'divider', mb: 1, borderRadius: '8px !important', '&:before': { display: 'none' } };

/**
 * Past weekly notes.
 *
 * Props:
 *   reflections  the notes, newest first, as the server sends them
 *   ownNotes     true when the person is looking at their own notes (default).
 *                When false (a manager looking at someone else), a note that
 *                has not been sent is listed but its words are not shown.
 *   allowAck     when true, a sent note can be marked as read by the manager
 *   onAcked      called after a note is marked as read
 */
const ReflectionHistory = ({ reflections = [], ownNotes = true, allowAck = false, onAcked }) => {
  if (reflections.length === 0) {
    return <Typography variant="body2" color="text.secondary">No weekly notes yet.</Typography>;
  }

  return (
    <Box>
      {reflections.map((r) => {
        const title = weekRange(r, { withYear: true }) || 'Weekly note';
        const sent = isSent(r);
        const status = (
          <Chip
            label={statusLabel(r)}
            size="small"
            color={sent ? 'success' : 'default'}
            variant="outlined"
            sx={chipSx}
          />
        );

        // Someone else's unsent note: say it was not sent, show nothing more.
        if (!sent && !ownNotes) {
          return (
            <Box key={r._id || r.isoWeek} sx={{ ...rowSx, borderRadius: 2, px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Typography variant="subtitle2">{title}</Typography>
              {status}
            </Box>
          );
        }

        const answers = r.answers || {};
        return (
          <Accordion key={r._id || r.isoWeek} disableGutters elevation={0} sx={rowSx}>
            <AccordionSummary expandIcon={<ExpandMore />}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                <Typography variant="subtitle2">{title}</Typography>
                {status}
                {r.managerAck?.by && <Chip label="Read by manager" size="small" color="info" variant="outlined" sx={chipSx} />}
              </Box>
            </AccordionSummary>
            <AccordionDetails>
              {ANSWER_ORDER.map((key) =>
                answers[key] ? (
                  <Box key={key} sx={{ mb: 1.5 }}>
                    <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary', display: 'block' }}>
                      {SHORT_LABELS[key]}
                    </Typography>
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{answers[key]}</Typography>
                  </Box>
                ) : null
              )}
              {allowAck && sent && r._id ? (
                <ManagerAck reflectionId={r._id} existingAck={r.managerAck} onAcked={onAcked} />
              ) : (
                r.managerAck?.note && (
                  <Box sx={{ mt: 1.5, p: 1.5, bgcolor: 'action.hover', borderRadius: 1, borderLeft: '3px solid', borderColor: 'info.main' }}>
                    <Typography variant="caption" sx={{ fontWeight: 600, color: 'info.main', display: 'block' }}>Manager's note</Typography>
                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{r.managerAck.note}</Typography>
                  </Box>
                )
              )}
            </AccordionDetails>
          </Accordion>
        );
      })}
    </Box>
  );
};

export default ReflectionHistory;
