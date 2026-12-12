// File: src/pages/cp-portal/CpPortalTeamPage.js
// /partner/team — the people in the channel partner firm: who has access,
// invite someone, and (for owners and managers) how each agent is doing.
//
// Data: GET /cp/team, POST /cp/team/invite, PUT /cp/team/:id/deactivate,
// GET /cp/analytics/agents.

import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Typography, Table, TableHead, TableBody, TableRow, TableCell, Button, Chip,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem, Alert,
  Tabs, Tab, Skeleton, Stack, Card, CardContent, Paper,
} from '@mui/material';
import { PersonAdd, ContentCopy } from '@mui/icons-material';
import { cpPortalAPI, cpAnalyticsAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';
import { fmtMoneyIN, fmtPct, fullName, useIsPhone } from '../../components/cp-portal/cpFormat';
import { cpCan, CP_PERMS } from '../../components/cp-portal/cpAccess';

// Role values the server accepts for an invite (controllers/cpPortalController.js).
const INVITE_ROLES = ['CP Manager', 'CP Agent'];
const ROLE_LABEL = { 'CP Owner': 'Owner', 'CP Manager': 'Manager', 'CP Agent': 'Agent' };
const ROLE_HINT = {
  'CP Manager': 'Sees every client of the firm and the team’s performance.',
  'CP Agent': 'Sees and works only on their own clients.',
};
const EMPTY_INVITE = { firstName: '', lastName: '', email: '', role: 'CP Agent' };

const accessOf = (m) => {
  if (m.invitationStatus === 'pending') return { label: 'Invited', color: 'warning' };
  return m.isActive ? { label: 'Active', color: 'success' } : { label: 'Inactive', color: 'default' };
};

const CpPortalTeamPage = () => {
  const auth = useAuth();
  const { user, checkPerm } = auth;
  // Inviting and deactivating need cp_team:manage (owners and managers).
  const canManageTeam = cpCan(auth)(CP_PERMS.TEAM_MANAGE);
  const isPhone = useIsPhone();
  const [team, setTeam] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState(EMPTY_INVITE);
  const [inviteError, setInviteError] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    cpPortalAPI.getTeam()
      .then((res) => setTeam(res.data?.data || []))
      .catch((err) => setError(serverReason(err, 'We could not show your team. Check your internet and try again.')))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const openInvite = () => {
    setInvite(EMPTY_INVITE);
    setInviteLink('');
    setInviteError('');
    setCopied(false);
    setInviteOpen(true);
  };

  // The server needs all four: first name, last name, email and role.
  const inviteReady = invite.firstName.trim() && invite.lastName.trim() && invite.email.trim() && invite.role;

  const submitInvite = async () => {
    setBusy(true); setInviteError(''); setInviteLink('');
    try {
      const res = await cpPortalAPI.inviteMember({
        firstName: invite.firstName.trim(),
        lastName: invite.lastName.trim(),
        email: invite.email.trim(),
        role: invite.role,
      });
      setInviteLink(res.data?.data?.invitationLink || res.data?.invitationLink || '');
      load();
    } catch (err) {
      setInviteError(serverReason(err, 'We could not create the invitation. Check the email and try again.'));
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const deactivate = async (m) => {
    if (!window.confirm(`Deactivate ${fullName(m) || m.email}? They will be marked inactive in your team.`)) return;
    setError('');
    try { await cpPortalAPI.deactivateMember(m._id); load(); }
    catch (err) { setError(serverReason(err, 'We could not deactivate this person. Try again.')); }
  };
  const canDeactivate = (m) => canManageTeam && !m.roleRef?.isOwnerRole && m.isActive && String(m._id) !== String(user?._id);

  // Performance is for owners and managers (permission cp_analytics:view_team).
  const canViewTeamPerf = typeof checkPerm === 'function' && checkPerm('cp_analytics:view_team');

  const [tab, setTab] = useState(0); // 0 = Members, 1 = Performance
  const [agents, setAgents] = useState(null);
  const [agentsLoading, setAgentsLoading] = useState(false);

  useEffect(() => {
    if (tab !== 1 || !canViewTeamPerf) return;
    setAgentsLoading(true);
    cpAnalyticsAPI.getAgents()
      .then((r) => { setAgents(r.data?.data); setAgentsLoading(false); })
      .catch(() => { setAgents(null); setAgentsLoading(false); });
  }, [tab, canViewTeamPerf]);

  const agentRows = agents?.agents || [];

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>My team</Typography>
        {canManageTeam && (
          <Button variant="contained" startIcon={<PersonAdd />} onClick={openInvite}>
            Invite team member
          </Button>
        )}
      </Box>
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

      {canViewTeamPerf && (
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
          <Tab label="Members" sx={{ textTransform: 'none' }} />
          <Tab label="Performance" sx={{ textTransform: 'none' }} />
        </Tabs>
      )}

      {tab === 1 && canViewTeamPerf ? (
        agentsLoading ? <Skeleton variant="rectangular" height={240} /> : agentRows.length === 0 ? (
          <Typography variant="body2" color="text.secondary">Your team has no clients yet.</Typography>
        ) : isPhone ? (
          <Stack spacing={1}>
            {agentRows.map((a) => (
              <Card key={String(a.userId)} variant="outlined">
                <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
                  <Typography variant="body1" sx={{ fontWeight: 600 }}>{a.name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {a.prospectsActive} active · {a.prospectsBooked} booked · {fmtPct(a.conversionRate)} conversion
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {a.activityVolume30d} activities in 30 days · {fmtMoneyIN(a.commissionGenerated)} commission earned
                  </Typography>
                </CardContent>
              </Card>
            ))}
          </Stack>
        ) : (
          <Paper variant="outlined">
            <Table size="small">
              <TableHead><TableRow>
                <TableCell>Name</TableCell>
                <TableCell align="right">Active clients</TableCell>
                <TableCell align="right">Booked</TableCell>
                <TableCell align="right">Conversion</TableCell>
                <TableCell align="right">Activities, last 30 days</TableCell>
                <TableCell align="right">Commission earned</TableCell>
              </TableRow></TableHead>
              <TableBody>
                {agentRows.map((a) => (
                  <TableRow key={String(a.userId)}>
                    <TableCell>{a.name}</TableCell>
                    <TableCell align="right">{a.prospectsActive}</TableCell>
                    <TableCell align="right">{a.prospectsBooked}</TableCell>
                    <TableCell align="right">{fmtPct(a.conversionRate)}</TableCell>
                    <TableCell align="right">{a.activityVolume30d}</TableCell>
                    <TableCell align="right">{fmtMoneyIN(a.commissionGenerated)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        )
      ) : loading ? (
        <Skeleton variant="rectangular" height={160} />
      ) : isPhone ? (
        <Stack spacing={1}>
          {team.map((m) => {
            const access = accessOf(m);
            return (
              <Card key={m._id} variant="outlined">
                <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body1" sx={{ fontWeight: 600 }} noWrap>{fullName(m) || '—'}</Typography>
                      <Typography variant="body2" color="text.secondary" noWrap>{m.email}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {ROLE_LABEL[m.roleRef?.name] || m.roleRef?.name || '—'}
                      </Typography>
                    </Box>
                    <Chip size="small" label={access.label} color={access.color} />
                  </Stack>
                  {canDeactivate(m) && (
                    <Button size="small" color="error" sx={{ mt: 0.5 }} onClick={() => deactivate(m)}>Deactivate</Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      ) : (
        <Paper variant="outlined">
          <Table size="small">
            <TableHead><TableRow>
              <TableCell>Name</TableCell><TableCell>Email</TableCell><TableCell>Role</TableCell>
              <TableCell>Status</TableCell><TableCell align="right" />
            </TableRow></TableHead>
            <TableBody>
              {team.map((m) => {
                const access = accessOf(m);
                return (
                  <TableRow key={m._id}>
                    <TableCell>{fullName(m) || '—'}</TableCell>
                    <TableCell>{m.email}</TableCell>
                    <TableCell>{ROLE_LABEL[m.roleRef?.name] || m.roleRef?.name || '—'}</TableCell>
                    <TableCell><Chip size="small" label={access.label} color={access.color} /></TableCell>
                    <TableCell align="right">
                      {canDeactivate(m) && (
                        <Button size="small" color="error" onClick={() => deactivate(m)}>Deactivate</Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Paper>
      )}

      <Dialog open={inviteOpen} onClose={() => !busy && setInviteOpen(false)} fullWidth maxWidth="sm" fullScreen={isPhone}>
        <DialogTitle>Invite team member</DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {inviteError && <Alert severity="error">{inviteError}</Alert>}
          {inviteLink ? (
            <>
              <Alert severity="success">
                Invitation created for {invite.firstName}. We do not email it — copy this link and send it to them
                on WhatsApp or email.
              </Alert>
              <TextField fullWidth size="small" value={inviteLink} InputProps={{ readOnly: true }} />
              <Button variant="contained" startIcon={<ContentCopy />} onClick={copyLink}>
                {copied ? 'Copied' : 'Copy link'}
              </Button>
            </>
          ) : (
            <>
              <TextField label="First name" required value={invite.firstName}
                onChange={(e) => setInvite((i) => ({ ...i, firstName: e.target.value }))} />
              <TextField label="Last name" required value={invite.lastName}
                onChange={(e) => setInvite((i) => ({ ...i, lastName: e.target.value }))} />
              <TextField label="Email" type="email" required value={invite.email}
                onChange={(e) => setInvite((i) => ({ ...i, email: e.target.value }))} />
              <TextField select label="Role" value={invite.role} helperText={ROLE_HINT[invite.role] || ''}
                onChange={(e) => setInvite((i) => ({ ...i, role: e.target.value }))}>
                {INVITE_ROLES.map((r) => <MenuItem key={r} value={r}>{ROLE_LABEL[r] || r}</MenuItem>)}
              </TextField>
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setInviteOpen(false)} disabled={busy}>Close</Button>
          {!inviteLink && (
            <Button variant="contained" onClick={submitInvite} disabled={busy || !inviteReady}>
              {busy ? 'Creating…' : 'Create invitation link'}
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CpPortalTeamPage;
