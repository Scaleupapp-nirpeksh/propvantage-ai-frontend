// File: src/pages/cp-portal/CpPortalDashboardPage.js
// The channel partner's first screen. It answers one question — "what needs
// me today?" — and offers one main action, Add prospect.
//
// Everything shown comes from the server:
//   • follow-ups due            GET /cp/analytics/pipeline        (summary)
//   • not registered yet        GET /cp/prospects                 (platform prospects without a lead)
//   • waiting for the developer GET /cp/analytics/reconciliation  (rows with leadStatus 'pending')
//   • invoices                  GET /cp/commission-invoices
//   • commission totals         GET /cp/analytics/commission      (all-time, INR)

import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Card, CardContent, Typography, Grid, Stack, Button, Skeleton, Alert,
  List, ListItemButton, ListItemText, Divider, Chip,
} from '@mui/material';
import { Add, ChevronRight } from '@mui/icons-material';
import { useAuth } from '../../context/AuthContext';
import { cpAnalyticsAPI, cpProspectsAPI, cpCommissionInvoicesAPI } from '../../services/api';
import {
  fmtMoneyIN, fullName, statusLabel, invoiceMoney, useIsPhone,
} from '../../components/cp-portal/cpFormat';
import { cpCan, CP_PERMS } from '../../components/cp-portal/cpAccess';
import { readInviteClaim, writeInviteClaim, INVITE_CLAIM_EVENT } from '../../components/cp-portal/inviteClaimNotice';

const settled = (r) => (r.status === 'fulfilled' ? r.value : null);
const names = (list, get) => {
  const shown = list.slice(0, 3).map(get).filter(Boolean);
  const more = list.length - shown.length;
  return shown.join(', ') + (more > 0 ? ` and ${more} more` : '');
};

const CpPortalDashboardPage = () => {
  const navigate = useNavigate();
  const auth = useAuth();
  const { user, organization } = auth;
  const can = cpCan(auth);
  const canAdd = can(CP_PERMS.PROSPECTS_MANAGE);
  const isPhone = useIsPhone();

  // How accepting a developer's invite went, right after sign-up.
  const [inviteClaim, setInviteClaim] = useState(() => readInviteClaim());
  useEffect(() => {
    const onChange = () => setInviteClaim(readInviteClaim());
    window.addEventListener(INVITE_CLAIM_EVENT, onChange);
    return () => window.removeEventListener(INVITE_CLAIM_EVENT, onChange);
  }, []);
  const dismissInviteClaim = () => writeInviteClaim(null);

  const [loading, setLoading] = useState(true);
  const [pipeline, setPipeline] = useState(null);
  const [commission, setCommission] = useState(null);
  const [recon, setRecon] = useState(null);
  const [prospects, setProspects] = useState(null);
  const [invoices, setInvoices] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.allSettled([
      cpAnalyticsAPI.getPipeline().then((r) => r.data?.data),
      cpAnalyticsAPI.getCommission().then((r) => r.data?.data),
      cpAnalyticsAPI.getReconciliation({ range: 'all' }).then((r) => r.data?.data),
      cpProspectsAPI.list({ developerContextType: 'platform' }).then((r) => r.data?.data),
      cpCommissionInvoicesAPI.list({ limit: 500 }).then((r) => r.data?.data),
    ]).then(([p, c, r, pr, inv]) => {
      if (cancelled) return;
      setPipeline(settled(p));
      setCommission(settled(c));
      setRecon(settled(r));
      setProspects(Array.isArray(settled(pr)) ? settled(pr) : null);
      setInvoices(Array.isArray(settled(inv)) ? settled(inv) : null);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const nothingLoaded = !loading && !pipeline && !commission && !recon && !prospects && !invoices;

  // ─── What needs attention ───────────────────────────────────────────────
  const tasks = useMemo(() => {
    const out = [];

    const due = pipeline?.summary?.followUpsDueToday || 0;
    if (due > 0) {
      out.push({
        key: 'followups',
        title: `${due} follow-up${due === 1 ? '' : 's'} due`,
        detail: 'Follow-ups planned for today or earlier.',
        to: '/partner/prospects?show=followups',
      });
    }

    const notRegistered = (prospects || []).filter(
      (p) => !p.pushedToLead && !['Lost', 'Unqualified'].includes(p.status),
    );
    if (notRegistered.length > 0) {
      out.push({
        key: 'register',
        title: `${notRegistered.length} prospect${notRegistered.length === 1 ? '' : 's'} not registered with the developer`,
        detail: `${names(notRegistered, fullName)}. Register them so the lead is tagged to you.`,
        to: notRegistered.length === 1
          ? `/partner/prospects/${notRegistered[0]._id}`
          : '/partner/prospects?show=not_registered',
      });
    }

    const waiting = (recon?.rows || []).filter((r) => r.leadStatus === 'pending');
    if (waiting.length > 0) {
      out.push({
        key: 'waiting',
        title: `${waiting.length} lead${waiting.length === 1 ? '' : 's'} waiting for the developer to accept`,
        detail: `${names(waiting, (r) => r.prospectName)}. Nothing to do unless it takes too long — then call the developer.`,
        to: waiting.length === 1
          ? `/partner/prospects/${waiting[0].prospectId}`
          : '/partner/prospects?show=registered',
      });
    }

    const byStatus = (s) => (invoices || []).filter((i) => i.status === s);
    const invoiceTo = (list) => (list.length === 1 && list[0].prospect?._id
      ? `/partner/prospects/${list[0].prospect._id}?tab=commission`
      : '/partner/commission');

    const drafts = byStatus('draft');
    if (drafts.length > 0) {
      out.push({
        key: 'drafts',
        title: `${drafts.length} commission invoice${drafts.length === 1 ? '' : 's'} ready to send`,
        detail: 'Check the amount and your bank details, then send to the developer.',
        to: invoiceTo(drafts),
      });
    }
    const rejected = byStatus('rejected');
    if (rejected.length > 0) {
      out.push({
        key: 'rejected',
        title: `${rejected.length} commission invoice${rejected.length === 1 ? '' : 's'} rejected by the developer`,
        detail: 'Read the reason, correct the invoice and send it again.',
        to: invoiceTo(rejected),
      });
    }

    const mismatched = recon?.summary?.mismatched || 0;
    if (mismatched > 0) {
      out.push({
        key: 'mismatch',
        title: `${mismatched} commission amount${mismatched === 1 ? '' : 's'} differ from the developer’s records`,
        detail: 'Compare your figures with the developer’s.',
        to: '/partner/commission/reconciliation',
      });
    }
    return out;
  }, [pipeline, prospects, recon, invoices]);

  // ─── Commission (INR, all time) ─────────────────────────────────────────
  const inr = (commission?.summary?.byCurrency || []).find((c) => c.currency === 'INR')
    || (commission?.summary?.byCurrency || [])[0]
    || null;
  const awaiting = (invoices || []).filter((i) => i.status === 'submitted' || i.status === 'approved');
  // What is still to come on each: an approved invoice may be partly paid.
  const awaitingAmount = awaiting.reduce((s, i) => s + invoiceMoney(i).outstanding, 0);

  const funnel = pipeline?.breakdowns?.funnel || [];

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mb: 3 }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>
            {user?.firstName ? `Welcome, ${user.firstName}` : 'Welcome'}
          </Typography>
          {organization?.name && (
            <Typography variant="body2" color="text.secondary">{organization.name}</Typography>
          )}
        </Box>
        {canAdd && (
          <Button variant="contained" size="large" startIcon={<Add />} fullWidth={isPhone}
            onClick={() => navigate('/partner/prospects?new=1')}>
            Add client
          </Button>
        )}
      </Stack>

      {inviteClaim?.state === 'failed' && (
        <Alert severity="warning" sx={{ mb: 2 }} onClose={dismissInviteClaim}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Your account is ready, but you are not yet linked to {inviteClaim.developerName || 'the developer'}.
          </Typography>
          <Typography variant="body2">
            {inviteClaim.message ? `${inviteClaim.message} ` : ''}
            Ask the developer to invite you again. Until then you will not see their projects here.
          </Typography>
        </Alert>
      )}
      {inviteClaim?.state === 'joined' && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={dismissInviteClaim}>
          You are now a channel partner of {inviteClaim.developerName || 'the developer'}. You can add your clients for their projects.
        </Alert>
      )}

      {nothingLoaded && (
        <Alert severity="error" sx={{ mb: 2 }}>
          We could not show your dashboard. Check your internet and open this page again.
        </Alert>
      )}

      <Grid container spacing={2}>
        {/* ── Needs your attention ── */}
        <Grid item xs={12} md={7}>
          <Card variant="outlined" sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Needs your attention</Typography>
              {loading ? (
                <Box sx={{ mt: 1 }}><Skeleton height={56} /><Skeleton height={56} /><Skeleton height={56} /></Box>
              ) : tasks.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  Nothing is waiting for you right now.
                </Typography>
              ) : (
                <List disablePadding sx={{ mt: 0.5 }}>
                  {tasks.map((t, i) => (
                    <React.Fragment key={t.key}>
                      {i > 0 && <Divider component="li" />}
                      <ListItemButton onClick={() => navigate(t.to)} sx={{ px: 0.5, minHeight: 56 }}>
                        <ListItemText
                          primary={t.title}
                          secondary={t.detail}
                          primaryTypographyProps={{ fontWeight: 600, variant: 'body1' }}
                        />
                        <ChevronRight color="action" />
                      </ListItemButton>
                    </React.Fragment>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* ── Commission ── */}
        <Grid item xs={12} md={5}>
          <Card variant="outlined" sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Commission</Typography>
              {loading ? (
                <Skeleton variant="rectangular" height={120} sx={{ mt: 1 }} />
              ) : !inr ? (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  No commission yet. It appears here once a client is booked and the commission is agreed.
                </Typography>
              ) : (
                <Grid container spacing={2} sx={{ mt: 0 }}>
                  <Grid item xs={4}>
                    <Typography variant="caption" color="text.secondary">Earned</Typography>
                    <Typography variant={isPhone ? 'subtitle1' : 'h6'} sx={{ fontWeight: 700 }}>{fmtMoneyIN(inr.expected)}</Typography>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography variant="caption" color="text.secondary">Paid</Typography>
                    <Typography variant={isPhone ? 'subtitle1' : 'h6'} sx={{ fontWeight: 700, color: 'success.main' }}>{fmtMoneyIN(inr.received)}</Typography>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography variant="caption" color="text.secondary">Pending</Typography>
                    <Typography variant={isPhone ? 'subtitle1' : 'h6'} sx={{ fontWeight: 700, color: inr.outstanding > 0 ? 'warning.main' : 'text.primary' }}>
                      {fmtMoneyIN(inr.outstanding)}
                    </Typography>
                  </Grid>
                </Grid>
              )}
              {!loading && invoices && (
                <Typography variant="body2" sx={{ mt: 2 }}>
                  {awaiting.length > 0
                    ? `${awaiting.length} invoice${awaiting.length === 1 ? '' : 's'} with developers, ${fmtMoneyIN(awaitingAmount)} awaiting payment.`
                    : 'No invoices are awaiting payment.'}
                </Typography>
              )}
              <Button sx={{ mt: 1.5 }} variant={isPhone ? 'outlined' : 'text'} fullWidth={isPhone}
                size={isPhone ? 'large' : 'medium'} onClick={() => navigate('/partner/commission')}>
                See commission and invoices
              </Button>
            </CardContent>
          </Card>
        </Grid>

        {/* ── Clients by status ── */}
        <Grid item xs={12}>
          <Card variant="outlined">
            <CardContent>
              <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, flexGrow: 1 }}>Your clients</Typography>
                <Button size="small" onClick={() => navigate('/partner/prospects')}>All clients</Button>
              </Stack>
              {loading ? (
                <Skeleton height={40} />
              ) : !pipeline ? (
                <Typography variant="body2" color="text.secondary">
                  We could not show your clients here. Open All clients to see them.
                </Typography>
              ) : (pipeline.summary?.totalProspects || 0) === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {canAdd ? 'You have no clients yet. Press Add client to start.' : 'You have no clients yet.'}
                </Typography>
              ) : (
                <>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                    {pipeline.summary.totalProspects} in all, {pipeline.summary.activeProspects ?? 0} active.
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    {funnel.map((f) => (
                      <Chip
                        key={f.status}
                        sx={isPhone ? { height: 40, borderRadius: 20, fontSize: '0.875rem' } : undefined}
                        variant="outlined"
                        label={`${statusLabel(f.status)}: ${f.count}`}
                        onClick={() => navigate(`/partner/prospects?status=${encodeURIComponent(f.status)}`)}
                      />
                    ))}
                  </Stack>
                </>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default CpPortalDashboardPage;
