// File: src/pages/cp-portal/CpPartnershipsPage.js
// /partner/partnerships — the developers this firm is a channel partner for,
// and its applications and invitations. Everyone can read the list
// (cp_partnerships:view); accepting, declining, ending and applying again need
// cp_partnerships:manage (owners and managers), so only they get those buttons.
// On a phone each partnership is one full-width card with full-width buttons.

import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, Card, CardContent, Grid, Avatar, Chip, Alert, CircularProgress,
  Tabs, Tab, Button, Dialog, DialogTitle, DialogContent, DialogActions, TextField,
  Divider,
} from '@mui/material';
import { partnershipAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';
import { useIsPhone } from '../../components/cp-portal/cpFormat';
import { cpCan, CP_PERMS } from '../../components/cp-portal/cpAccess';

const STATUS_META = {
  pending: { label: 'Pending', color: 'warning' },
  active: { label: 'Active', color: 'success' },
  rejected: { label: 'Rejected', color: 'error' },
  suspended: { label: 'Suspended', color: 'warning' },
  terminated: { label: 'Terminated', color: 'default' },
  declined: { label: 'Declined', color: 'default' },
};

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'active', label: 'Active' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'suspended', label: 'Suspended' },
  { key: 'terminated', label: 'Terminated' },
];

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const fmtCommission = (c) => {
  if (!c) return null;
  return c.type === 'percentage' ? `${c.value}% commission` : `₹${Number(c.value).toLocaleString('en-IN')} fixed commission`;
};

const CpPartnershipsPage = () => {
  const navigate = useNavigate();
  const isPhone = useIsPhone();
  const canManage = cpCan(useAuth())(CP_PERMS.PARTNERSHIPS_MANAGE);
  const [tab, setTab] = useState(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionOk, setActionOk] = useState('');
  const [busyId, setBusyId] = useState(null);

  // Re-apply dialog
  const [reapply, setReapply] = useState(null); // partnership object
  const [reapplyMessage, setReapplyMessage] = useState('');
  const [reapplying, setReapplying] = useState(false);
  const [reapplyError, setReapplyError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    partnershipAPI.list()
      .then((res) => setItems(res.data?.data || []))
      .catch((err) => setError(serverReason(err, 'We could not show your partnerships. Check your internet and try again.')))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  // What to ask before an action that is hard to undo, and what to say after.
  const ACTION_CONFIRM = {
    decline: 'Decline this developer’s invitation?',
    terminate: 'Terminate this partnership? You will stop seeing this developer’s status for the clients you registered with them, and you cannot register new clients with them.',
  };
  const ACTION_DONE = {
    accept: 'Partnership accepted. You can now add clients for this developer.',
    decline: 'Invitation declined.',
    terminate: 'Partnership terminated.',
  };

  const transition = async (id, action) => {
    if (ACTION_CONFIRM[action] && !window.confirm(ACTION_CONFIRM[action])) return;
    setBusyId(id);
    setActionError('');
    setActionOk('');
    try {
      await partnershipAPI.transition(id, { action });
      setActionOk(ACTION_DONE[action] || 'Partnership updated.');
      load();
    } catch (err) {
      setActionError(serverReason(err, 'We could not update this partnership. Try again.'));
    } finally {
      setBusyId(null);
    }
  };

  const submitReapply = async () => {
    if (!reapply) return;
    setReapplying(true);
    setReapplyError('');
    try {
      await partnershipAPI.create({
        counterpartyOrgId: reapply.developerOrg?._id,
        message: reapplyMessage,
      });
      setReapply(null);
      setActionOk('Application sent. The developer will review it.');
      load();
    } catch (err) {
      setReapplyError(serverReason(err, 'We could not send your application. Try again.'));
    } finally {
      setReapplying(false);
    }
  };

  const activeKey = TABS[tab].key;
  const filtered = activeKey === 'all'
    ? items
    : items.filter((p) => p.status === activeKey);

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700 }}>Partnerships</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        The developers you are a channel partner for, and your applications and invitations.
      </Typography>

      {actionOk && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setActionOk('')}>{actionOk}</Alert>}
      {actionError && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setActionError('')}>{actionError}</Alert>}

      <Tabs value={tab} onChange={(e, v) => setTab(v)} sx={{ mb: 2 }}
        variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
        {TABS.map((t) => <Tab key={t.key} label={t.label} sx={{ textTransform: 'none' }} />)}
      </Tabs>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : filtered.length === 0 ? (
        <Alert severity="info"
          action={activeKey === 'all'
            ? <Button color="inherit" size={isPhone ? 'medium' : 'small'} onClick={() => navigate('/partner/marketplace')}>Open Marketplace</Button>
            : undefined}>
          {activeKey === 'all'
            ? (canManage
              ? 'You have no partnerships yet. Find developers in Marketplace and apply.'
              : 'Your firm has no partnerships yet. Your firm’s owner or manager can apply to developers in Marketplace.')
            : `No ${TABS[tab].label.toLowerCase()} partnerships.`}
        </Alert>
      ) : (
        <Grid container spacing={2}>
          {filtered.map((p) => {
            const dev = p.developerOrg || {};
            const meta = STATUS_META[p.status] || { label: 'Not set', color: 'default' };
            const canAcceptDecline = canManage && p.status === 'pending' && p.initiatedBy === 'developer';
            const canTerminate = canManage && (p.status === 'active' || p.status === 'suspended');
            const canReapply = canManage && (p.status === 'rejected' || p.status === 'terminated');
            const btnSize = isPhone ? 'large' : 'small';
            const commission = fmtCommission(p.commissionTerms);
            const busy = busyId === p._id;
            return (
              <Grid item xs={12} md={6} key={p._id}>
                <Card variant="outlined" sx={{ height: '100%' }}>
                  <CardContent>
                    <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                      <Avatar src={dev.portfolioProfile?.logoUrl || undefined} sx={{ width: 48, height: 48 }}>
                        {dev.name?.[0]}
                      </Avatar>
                      <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 600 }} noWrap>
                          {dev.name || 'Developer'}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" noWrap>
                          {dev.city || '—'}
                        </Typography>
                      </Box>
                      <Chip size="small" label={meta.label} color={meta.color} />
                    </Box>
                    <Divider sx={{ my: 1.5 }} />
                    <Typography variant="caption" color="text.secondary" display="block">
                      {p.initiatedBy === 'developer' ? 'The developer invited you' : 'You applied'}
                      {' on '}{fmtDate(p.requestedAt || p.createdAt)}
                    </Typography>
                    {p.decidedAt && (
                      <Typography variant="caption" color="text.secondary" display="block">
                        Decided on {fmtDate(p.decidedAt)}
                      </Typography>
                    )}
                    {commission && (
                      <Chip size="small" variant="outlined" label={commission} sx={{ mt: 1 }} />
                    )}
                    {p.commissionTerms?.notes && (
                      <Typography variant="body2" sx={{ mt: 1 }}>{p.commissionTerms.notes}</Typography>
                    )}
                    {!canManage && p.status === 'pending' && p.initiatedBy === 'developer' && (
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                        Your firm’s owner or a manager can accept this invitation.
                      </Typography>
                    )}
                    {(canAcceptDecline || canTerminate || canReapply) && (
                      <Box sx={{ display: 'flex', gap: 1, mt: 2, flexWrap: 'wrap', flexDirection: { xs: 'column', sm: 'row' } }}>
                        {canAcceptDecline && (
                          <>
                            <Button size={btnSize} variant="contained" disabled={busy}
                              onClick={() => transition(p._id, 'accept')}>Accept invitation</Button>
                            <Button size={btnSize} variant={isPhone ? 'outlined' : 'text'} color="error" disabled={busy}
                              onClick={() => transition(p._id, 'decline')}>Decline invitation</Button>
                          </>
                        )}
                        {canTerminate && (
                          <Button size={btnSize} variant={isPhone ? 'outlined' : 'text'} color="error" disabled={busy}
                            onClick={() => transition(p._id, 'terminate')}>Terminate partnership</Button>
                        )}
                        {canReapply && (
                          <Button size={btnSize} variant="contained" disabled={busy}
                            onClick={() => { setReapply(p); setReapplyMessage(''); setReapplyError(''); }}>
                            Apply again
                          </Button>
                        )}
                      </Box>
                    )}
                  </CardContent>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}

      {/* Re-apply dialog */}
      <Dialog open={!!reapply} onClose={() => !reapplying && setReapply(null)} maxWidth="sm" fullWidth fullScreen={isPhone}>
        <DialogTitle>Apply again to {reapply?.developerOrg?.name}</DialogTitle>
        <DialogContent dividers>
          {reapplyError && <Alert severity="error" sx={{ mb: 2 }}>{reapplyError}</Alert>}
          <TextField fullWidth multiline minRows={4} label="Message to the developer"
            value={reapplyMessage} onChange={(e) => setReapplyMessage(e.target.value)}
            disabled={reapplying} />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setReapply(null)} disabled={reapplying}>Cancel</Button>
          <Button variant="contained" onClick={submitReapply} disabled={reapplying}>
            {reapplying ? 'Sending…' : 'Send application'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CpPartnershipsPage;
