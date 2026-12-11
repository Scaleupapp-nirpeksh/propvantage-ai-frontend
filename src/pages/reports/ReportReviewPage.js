// File: src/pages/reports/ReportReviewPage.js
// One created report: its numbers, and what can be done with it next
// (send for approval, approve, send back, correct a number, share, email).
import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  Box, Grid, Paper, Button, Chip, Stack, Typography, IconButton, Tooltip, Alert,
  List, ListItem, ListItemText, Snackbar, TextField, Dialog, DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import {
  ArrowBack, EditNote, Flag, CheckCircle, Send, Undo, OpenInNew, DoneAll, ContentCopy, Visibility, Email,
} from '@mui/icons-material';
import { PageHeader, ConfirmDialog } from '../../components/common';
import { reportAPI, userAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import ReportBlockRenderer, { formatValue } from '../../components/reports/ReportBlockRenderer';
import OverrideDialog from '../../components/reports/OverrideDialog';
import FlagDialog from '../../components/reports/FlagDialog';
import { availableReviewActions, applyOverrides } from '../../utils/review';
import { reportShareUrl } from '../../utils/reportShare';
import { serverReason } from '../../utils/plainError';
import { peopleCount } from '../../components/reports/scheduleWords';
import {
  reviewLabel, reviewColor, SEVERITY_LABELS, kindForBlock, formatDate, formatDateTime,
} from '../../components/reports/reportWords';

const ReportReviewPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { checkPerm } = useAuth();
  const canApprove = checkPerm('reports:approve');
  const canManage = checkPerm('reports:manage');

  const [instance, setInstance] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [overrideBlock, setOverrideBlock] = useState(null);
  const [flagBlock, setFlagBlock] = useState(null);
  const [approveOpen, setApproveOpen] = useState(false);
  const [changesOpen, setChangesOpen] = useState(false);
  const [changesNote, setChangesNote] = useState('');
  const [emailAsk, setEmailAsk] = useState(null); // { people: [...] } | { none: true } | { deleted: true }
  const [toast, setToast] = useState(null);
  const [justCreated, setJustCreated] = useState(Boolean(location.state?.justCreated));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const instRes = await reportAPI.getInstance(id);
      setInstance(instRes.data?.data || null);
      setLoadError(null);
    } catch (err) {
      setLoadError(serverReason(err, 'We could not open this report. Check your internet and try again.'));
    } finally {
      setLoading(false);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  // Extras that only people who can change reports may read. The report still opens without them.
  useEffect(() => {
    if (!canManage) return undefined;
    let cancelled = false;
    Promise.allSettled([reportAPI.getCatalog(), userAPI.getUsers()]).then(([catRes, usersRes]) => {
      if (cancelled) return;
      if (catRes.status === 'fulfilled') setCatalog(catRes.value.data?.data || []);
      if (usersRes.status === 'fulfilled') {
        const list = usersRes.value.data?.data || usersRes.value.data?.users || [];
        setUsers(Array.isArray(list) ? list : []);
      }
    });
    return () => { cancelled = true; };
  }, [canManage]);

  const status = instance?.review?.status || 'draft';
  const locked = status === 'approved';
  const actions = availableReviewActions(status, canApprove);
  const overrides = instance?.overrides || [];
  const flags = instance?.flags || [];
  const openFlags = flags.filter((f) => f.status === 'open').length;

  const rawBlocks = (instance?.blocks || [])
    .slice().sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((b) => ({ ...b, kind: kindForBlock(b, catalog) }));
  // Corrections applied, for showing.
  const blocks = applyOverrides(rawBlocks, overrides);
  const blockTitle = (blockId) => rawBlocks.find((b) => b.id === blockId)?.title || 'A section';
  const blockUnit = (blockId) => rawBlocks.find((b) => b.id === blockId)?.data?.unit;

  const run = async (fn, okMsg) => {
    setBusy(true);
    try {
      const res = await fn();
      const msg = typeof okMsg === 'function' ? okMsg(res) : okMsg;
      setToast({ severity: 'success', msg });
      await load();
    } catch (err) {
      setToast({ severity: 'error', msg: serverReason(err, 'That did not work. Check your internet and try again.') });
    } finally {
      setBusy(false);
    }
  };

  const shareUrl = reportShareUrl(instance?.publicSlug);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setToast({ severity: 'success', msg: 'Link copied.' });
    } catch (_e) {
      setToast({ severity: 'error', msg: 'We could not copy the link. Select it and copy it yourself.' });
    }
  };

  // The server emails the people listed on the report this was created from. Show them before sending.
  const askToEmail = async () => {
    if (!instance?.template) { setEmailAsk({ deleted: true }); return; }
    setBusy(true);
    try {
      const res = await reportAPI.getTemplate(instance.template);
      const people = (res.data?.data?.delivery?.recipients || []).filter((r) => r && r.email);
      setEmailAsk(people.length ? { people } : { none: true });
    } catch (err) {
      if (err?.response?.status === 404) setEmailAsk({ deleted: true });
      else setToast({ severity: 'error', msg: serverReason(err, 'We could not get the list of people to email. Try again.') });
    } finally {
      setBusy(false);
    }
  };

  const emailedMessage = (res) => {
    const s = res?.data?.summary || {};
    if (!s.total) return 'Nobody is on the email list, so no email went out.';
    if (s.sent === s.total) return `Emailed to ${peopleCount(s.sent)}.`;
    if (!s.sent) return 'The email could not be sent to anyone. Check the addresses and try again.';
    return `Emailed to ${s.sent} of ${peopleCount(s.total)}. ${s.failed} could not be sent.`;
  };

  const periodLine = instance?.periodStart && instance?.periodEnd
    ? `Numbers from ${formatDate(instance.periodStart)} to ${formatDate(instance.periodEnd)}`
    : '';
  const createdLine = instance?.createdAt ? `Created ${formatDateTime(instance.createdAt)}` : '';
  const sentAt = instance?.distribution?.status === 'sent' ? instance?.distribution?.sentAt : null;
  const sentCount = (instance?.distribution?.recipients || []).filter((r) => r.emailStatus === 'sent').length;

  if (!loading && loadError) {
    return (
      <Box>
        <PageHeader title="Report" actions={<Button startIcon={<ArrowBack />} onClick={() => navigate('/reports/generated')}>Past reports</Button>} />
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{loadError}</Alert>
      </Box>
    );
  }

  return (
    <Box>
      <PageHeader
        title={instance?.title || 'Report'}
        subtitle={[createdLine, periodLine].filter(Boolean).join(' · ')}
        loading={loading && !instance}
        actions={
          <Stack direction="row" spacing={1} alignItems="center">
            <Chip label={reviewLabel(status)} color={reviewColor(status)} />
            <Button startIcon={<ArrowBack />} onClick={() => navigate('/reports/generated')}>Past reports</Button>
          </Stack>
        }
      />

      {justCreated && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setJustCreated(false)}>
          Your report is ready, with today’s numbers.
        </Alert>
      )}

      {/* What to do next, by where the report stands. */}
      {instance && status === 'draft' && (
        <Alert severity="info" sx={{ mb: 2 }}
          action={canManage && actions.submit ? (
            <Button color="inherit" size="small" startIcon={<Send />} disabled={busy}
              onClick={() => run(() => reportAPI.submitReview(id), 'Sent for approval.')}>Send for approval</Button>
          ) : undefined}>
          Check the numbers. Correct anything that is wrong, then send the report for approval.
        </Alert>
      )}
      {instance && status === 'changes_requested' && (
        <Alert severity="warning" sx={{ mb: 2 }}
          action={canManage && actions.submit ? (
            <Button color="inherit" size="small" startIcon={<Send />} disabled={busy}
              onClick={() => run(() => reportAPI.submitReview(id), 'Sent for approval again.')}>Send for approval again</Button>
          ) : undefined}>
          This report was sent back for changes.
          {instance.review?.notes ? ` Note from the approver: “${instance.review.notes}”` : ''}
        </Alert>
      )}
      {instance && status === 'in_review' && (
        <Alert severity="info" sx={{ mb: 2 }}
          action={canApprove ? (
            <Stack direction="row" spacing={1}>
              <Button color="inherit" size="small" startIcon={<Undo />} disabled={busy}
                onClick={() => { setChangesNote(''); setChangesOpen(true); }}>Send back</Button>
              <Button variant="contained" color="success" size="small" startIcon={<CheckCircle />} disabled={busy}
                onClick={() => setApproveOpen(true)}>Approve report</Button>
            </Stack>
          ) : undefined}>
          {canApprove
            ? 'This report is waiting for your approval. Check the numbers, then approve it or send it back.'
            : 'This report is waiting for approval. You will get a notification when it is approved or sent back.'}
        </Alert>
      )}
      {instance && locked && (
        <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2, borderColor: 'success.light' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            Approved. This report can be shared.
          </Typography>
          {shareUrl && (
            <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-all', mt: 0.5 }}>
              Link to share: {shareUrl}
            </Typography>
          )}
          {sentAt && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Emailed to {peopleCount(sentCount)} on {formatDateTime(sentAt)}.
            </Typography>
          )}
          <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap', rowGap: 1 }}>
            {shareUrl && <Button size="small" variant="contained" startIcon={<ContentCopy />} onClick={copyLink}>Copy link</Button>}
            {shareUrl && <Button size="small" startIcon={<OpenInNew />} href={shareUrl} target="_blank" rel="noreferrer">Open as readers see it</Button>}
            {canApprove && (
              <Button size="small" startIcon={<Email />} disabled={busy} onClick={askToEmail}>
                {sentAt ? 'Email it again' : 'Email it now'}
              </Button>
            )}
            <Button size="small" startIcon={<Visibility />} onClick={() => navigate(`/reports/generated/${id}`)}>Who opened it</Button>
          </Stack>
        </Paper>
      )}

      <Grid container spacing={2}>
        <Grid item xs={12} md={8}>
          <Stack spacing={2}>
            {blocks.map((block) => {
              const corrected = overrides.some((o) => o.blockId === block.id);
              const canCorrect = canManage && !locked && block.kind === 'kpi' && !block.data?.error;
              const canFlag = canManage && !locked && block.type !== 'layout.divider';
              return (
                <Paper key={block.id} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                  <ReportBlockRenderer block={block} images={instance?.images || []} themePreset={instance?.theme?.preset} />
                  {(corrected || canCorrect || canFlag) && (
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1, flexWrap: 'wrap', rowGap: 0.5 }}>
                      {corrected && <Chip size="small" color="info" label="Corrected" />}
                      {canCorrect && <Button size="small" startIcon={<EditNote />} onClick={() => setOverrideBlock(block)}>Correct this number</Button>}
                      {canFlag && <Button size="small" color="inherit" startIcon={<Flag />} onClick={() => setFlagBlock(block)} sx={{ color: 'text.secondary' }}>Mark as wrong</Button>}
                    </Stack>
                  )}
                </Paper>
              );
            })}
            {!loading && instance && blocks.length === 0 && (
              <Alert severity="info">This report has no sections.</Alert>
            )}
          </Stack>
        </Grid>

        <Grid item xs={12} md={4}>
          <Stack spacing={2}>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                Marked as wrong{flags.length ? ` (${openFlags} not fixed)` : ''}
              </Typography>
              {flags.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {locked || !canManage ? 'Nothing was marked as wrong.' : 'Nothing marked. Press “Mark as wrong” under a section if something does not look right.'}
                </Typography>
              ) : (
                <List dense disablePadding>
                  {flags.map((f) => (
                    <ListItem key={f.id} disableGutters
                      secondaryAction={f.status === 'open' && !locked && canManage
                        ? <Tooltip title="Mark as fixed"><IconButton edge="end" size="small" aria-label="Mark as fixed" disabled={busy}
                            onClick={() => run(() => reportAPI.resolveFlag(id, f.id), 'Marked as fixed.')}><DoneAll fontSize="small" /></IconButton></Tooltip>
                        : null}>
                      <ListItemText
                        primary={f.note}
                        secondary={`${blockTitle(f.blockId)} · ${SEVERITY_LABELS[f.severity] || SEVERITY_LABELS.warn} · ${f.status === 'resolved' ? 'Fixed' : 'Not fixed yet'}`} />
                    </ListItem>
                  ))}
                </List>
              )}
            </Paper>

            {overrides.length > 0 && (
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                <Typography variant="subtitle2" fontWeight={700} gutterBottom>Numbers corrected ({overrides.length})</Typography>
                <List dense disablePadding>
                  {overrides.map((o) => (
                    <ListItem key={o.id} disableGutters>
                      <ListItemText
                        primary={`${blockTitle(o.blockId)}: ${formatValue(o.originalValue, blockUnit(o.blockId))} changed to ${formatValue(o.newValue, blockUnit(o.blockId))}`}
                        secondary={[o.reason, formatDateTime(o.at)].filter(Boolean).join(' · ')} />
                    </ListItem>
                  ))}
                </List>
              </Paper>
            )}
          </Stack>
        </Grid>
      </Grid>

      <OverrideDialog open={!!overrideBlock} block={overrideBlock}
        onClose={() => setOverrideBlock(null)}
        onSave={(payload) => { setOverrideBlock(null); run(() => reportAPI.addOverride(id, payload), 'Correction saved.'); }} />
      <FlagDialog open={!!flagBlock} block={flagBlock} users={users}
        onClose={() => setFlagBlock(null)}
        onSave={(payload) => { setFlagBlock(null); run(() => reportAPI.addFlag(id, payload), 'Marked as wrong.'); }} />

      <ConfirmDialog
        open={approveOpen}
        title="Approve this report?"
        message={openFlags > 0
          ? `${openFlags === 1 ? '1 thing is' : `${openFlags} things are`} still marked as wrong and not fixed. After approval the numbers are locked and can no longer be corrected.`
          : 'After approval the numbers are locked and can no longer be corrected. The report can then be shared.'}
        confirmLabel="Approve report"
        variant={openFlags > 0 ? 'warning' : 'info'}
        onConfirm={() => { setApproveOpen(false); run(() => reportAPI.approveReport(id), 'Report approved.'); }}
        onCancel={() => setApproveOpen(false)}
      />

      <Dialog open={changesOpen} onClose={() => setChangesOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Send this report back</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            The person who created it will get a notification with your note.
          </Typography>
          <TextField fullWidth multiline minRows={3} size="small" label="What needs to change?" value={changesNote}
            onChange={(e) => setChangesNote(e.target.value)} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setChangesOpen(false)}>Cancel</Button>
          <Button variant="contained" color="warning" disabled={!changesNote.trim()}
            onClick={() => { setChangesOpen(false); run(() => reportAPI.requestChanges(id, changesNote.trim()), 'Report sent back.'); }}>
            Send back
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(emailAsk?.people)}
        title={`Email this report to ${peopleCount(emailAsk?.people?.length || 0)}?`}
        message={`Each person gets a link to open it: ${(emailAsk?.people || []).map((r) => r.name || r.email).join(', ')}.`}
        confirmLabel="Email report"
        variant="info"
        onConfirm={() => { setEmailAsk(null); run(() => reportAPI.sendReport(id), emailedMessage); }}
        onCancel={() => setEmailAsk(null)}
      />
      <Dialog open={Boolean(emailAsk?.none || emailAsk?.deleted)} onClose={() => setEmailAsk(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Nobody to email yet</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            {emailAsk?.deleted
              ? 'The report this was created from has been deleted, so there is no list of people to email. Copy the link and share it yourself.'
              : 'No one is on this report’s email list. Add people under “Schedule and send”, or copy the link and share it yourself.'}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setEmailAsk(null)}>Close</Button>
          {emailAsk?.none && canManage && (
            <Button variant="contained" onClick={() => navigate(`/reports/templates/${instance.template}/edit`)}>Add people</Button>
          )}
        </DialogActions>
      </Dialog>

      <Snackbar open={!!toast} autoHideDuration={5000} onClose={() => setToast(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        {toast ? <Alert severity={toast.severity} onClose={() => setToast(null)}>{toast.msg}</Alert> : undefined}
      </Snackbar>
    </Box>
  );
};

export default ReportReviewPage;
