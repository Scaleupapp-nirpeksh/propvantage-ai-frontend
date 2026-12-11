import React, { useState, useEffect, useCallback } from 'react';
import {
  Drawer, Box, Typography, IconButton, Divider, CircularProgress,
  Alert, Button, Chip, useTheme,
} from '@mui/material';
import { Close } from '@mui/icons-material';
import { peopleAPI } from '../../services/api';
import Scorecard from './Scorecard';
import RedFlagInbox from './RedFlagInbox';
import ReflectionHistory from './ReflectionHistory';
import TargetEditorDialog from './TargetEditorDialog';

/**
 * MemberDetailDrawer — right-side MUI Drawer showing a member's full dashboard.
 *
 * Props:
 *   userId  {string|null}  — member to load; null means "nothing open"
 *   range   {string}       — time range passed to the member endpoint
 *   open    {boolean}
 *   onClose {function}
 *   allowSetTargets {boolean} — when true, show the "Set targets" button (heads only)
 *   onTargetsSaved {function} — called after new targets are saved
 *   allowAck {boolean} — when true, the viewer can mark this person's weekly notes as read
 *                        (the server allows this only for the person's own managers)
 */
const MemberDetailDrawer = ({ userId, range = 'this_month', open, onClose, allowSetTargets = false, allowAck = false, onTargetsSaved }) => {
  const theme = useTheme();
  const [memberData, setMemberData] = useState(null);
  const [reflections, setReflections] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [targetDialogOpen, setTargetDialogOpen] = useState(false);

  const load = useCallback(async () => {
    if (!userId || !open) return;
    setLoading(true);
    setError(null);
    setMemberData(null);
    setReflections([]);
    try {
      const [memberRes, reflRes] = await Promise.all([
        peopleAPI.member(userId, { range }),
        peopleAPI.memberReflections(userId).catch(() => ({ data: { data: [] } })),
      ]);
      setMemberData(memberRes.data?.data || memberRes.data);
      setReflections(reflRes.data?.data || []);
    } catch (e) {
      if (e.response?.status === 403) {
        setError('You are not allowed to see this person.');
      } else {
        setError('We could not open this person. Check your internet and try again.');
      }
    } finally {
      setLoading(false);
    }
  }, [userId, range, open]);

  useEffect(() => { load(); }, [load]);

  // Reset state when drawer closes
  useEffect(() => {
    if (!open) {
      setMemberData(null);
      setReflections([]);
      setError(null);
      setLoading(false);
    }
  }, [open]);

  const user = memberData?.user;
  const flags = memberData?.flags || {};
  const userName = user
    ? `${user.firstName || ''} ${user.lastName || ''}`.trim()
    : null;

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: { width: { xs: '100vw', sm: 480 }, p: 0 },
      }}
    >
      {/* Drawer header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          p: 2,
          borderBottom: `1px solid ${theme.palette.divider}`,
          position: 'sticky',
          top: 0,
          bgcolor: 'background.paper',
          zIndex: 1,
        }}
      >
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
            {loading ? 'Loading…' : (userName || 'Team member')}
          </Typography>
          {user?.role && (
            <Typography variant="caption" color="text.secondary">{user.role}</Typography>
          )}
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {allowSetTargets && userId && !loading && !error && (
            <Button
              size="small"
              variant="outlined"
              onClick={() => setTargetDialogOpen(true)}
            >
              Set targets
            </Button>
          )}
          <IconButton onClick={onClose} size="small" aria-label="Close">
            <Close />
          </IconButton>
        </Box>
      </Box>

      {/* Drawer body */}
      <Box sx={{ p: 2, overflowY: 'auto' }}>
        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', mt: 6 }}>
            <CircularProgress size={36} />
          </Box>
        )}

        {!loading && error && (
          <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>
        )}

        {!loading && !error && memberData && (
          <>
            {/* Target vs achievement. The team comparison is left out here:
                the server works it out for a whole month only. */}
            <Box sx={{ mb: 3 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1.5 }}>
                Target vs achievement
              </Typography>
              <Scorecard
                user={user}
                metrics={memberData.metrics || {}}
                attainment={memberData.attainment || {}}
                trend={memberData.trend || {}}
                vsTeamMedian={range === 'this_month' ? (memberData.vsTeamMedian || {}) : {}}
              />
            </Box>

            <Divider sx={{ mb: 3 }} />

            {/* What needs attention */}
            <Box sx={{ mb: 3 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1.5 }}>
                Needs attention
                {memberData.flagCount > 0 && (
                  <Chip
                    label={memberData.flagCount}
                    size="small"
                    color="error"
                    sx={{ ml: 1, height: 20, fontSize: '0.625rem' }}
                  />
                )}
              </Typography>
              <RedFlagInbox flags={flags} />
            </Box>

            <Divider sx={{ mb: 3 }} />

            {/* Weekly notes. Notes not sent yet are listed without their words. */}
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1.5 }}>
                Weekly notes
              </Typography>
              <ReflectionHistory reflections={reflections} ownNotes={false} allowAck={allowAck} />
            </Box>
          </>
        )}

        {!loading && !error && !memberData && userId && (
          <Alert severity="info" sx={{ mt: 2 }}>Nothing to show for this person yet.</Alert>
        )}
      </Box>

      {/* Target editor (only when allowSetTargets) */}
      {allowSetTargets && (
        <TargetEditorDialog
          open={targetDialogOpen}
          onClose={() => setTargetDialogOpen(false)}
          userId={userId}
          onSaved={() => {
            setTargetDialogOpen(false);
            load();
            onTargetsSaved?.();
          }}
        />
      )}
    </Drawer>
  );
};

export default MemberDetailDrawer;
