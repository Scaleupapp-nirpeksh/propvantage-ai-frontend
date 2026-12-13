// File: src/pages/esign/SigningDetailPage.js
// One document sent for signing (/documents/signing/:id; portal: /partner/signing/:id).
// Who has signed, the signing record of each person, the history, and the
// follow-up buttons: remind, new link, withdraw, finish again, check now, download.
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Card, CardContent, Chip, Divider, Grid,
  Link, Skeleton, Stack, Tooltip, Typography,
} from '@mui/material';
import ArrowBack from '@mui/icons-material/ArrowBack';
import Autorenew from '@mui/icons-material/Autorenew';
import Download from '@mui/icons-material/Download';
import Draw from '@mui/icons-material/Draw';
import ExpandMore from '@mui/icons-material/ExpandMore';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import NotificationsActive from '@mui/icons-material/NotificationsActive';
import Refresh from '@mui/icons-material/Refresh';
import Undo from '@mui/icons-material/Undo';
import Verified from '@mui/icons-material/Verified';
import { useSnackbar } from 'notistack';
import { useAuth } from '../../context/AuthContext';
import { esignAPI } from '../../services/esignAPI';
import { downloadFromApi, blobErrorMessage } from '../../utils/downloadFile';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import WithdrawDialog from '../../components/esign/WithdrawDialog';
import { LegalNote, RequestStatusChip, SignerStatusChip, SigningProgress } from '../../components/esign/EsignBits';
import {
  EVENT_LABELS, SIGN_METHOD_LABELS, VERIFY_PATH, canSendForSigning, reasonFrom, shortFingerprint, signingBasePath,
  whenIST,
} from '../../components/esign/esignText';

const RECORD_PATH = {
  sale: (id) => `/sales/${id}`,
  lead: (id) => `/leads/${id}`,
  channel_partner: (id) => `/channel-partners/${id}`,
};

const Fact = ({ label, children }) => (
  <Box sx={{ py: 0.75 }}>
    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{label}</Typography>
    <Typography variant="body2" component="div" sx={{ wordBreak: 'break-word' }}>{children}</Typography>
  </Box>
);

const Fingerprint = ({ value }) => (value ? (
  <Tooltip title={value}>
    <Box component="span" sx={{ fontFamily: 'monospace', fontSize: 13 }}>{shortFingerprint(value)}</Box>
  </Tooltip>
) : '—');

const yesNo = (v) => (v ? 'Yes' : 'No');

/** The signing record kept for one person. */
const AuditTrail = ({ signer }) => {
  const a = signer.audit || {};
  if (!a.typedName && !a.codeVerified && !a.documentViewedAt) {
    return <Typography variant="body2" color="text.secondary">Nothing recorded yet.</Typography>;
  }
  return (
    <Grid container columnSpacing={2}>
      <Grid item xs={12} sm={6}><Fact label="Name typed">{a.typedName || '—'}</Fact></Grid>
      <Grid item xs={12} sm={6}><Fact label="Email">{a.email || signer.email || '—'}</Fact></Grid>
      <Grid item xs={12} sm={6}><Fact label="How they signed">{a.methodLabel || '—'}</Fact></Grid>
      <Grid item xs={12} sm={6}>
        <Fact label="Code checked">{a.codeVerified ? `Yes${a.codeVerifiedAt ? `, ${whenIST(a.codeVerifiedAt)}` : ''}` : 'No'}</Fact>
      </Grid>
      <Grid item xs={12} sm={6}><Fact label="Signed at (India time)">{a.signedAtIST || '—'}</Fact></Grid>
      <Grid item xs={12} sm={6}><Fact label="Opened the document">{a.documentViewedAt ? whenIST(a.documentViewedAt) : '—'}</Fact></Grid>
      <Grid item xs={12} sm={6}><Fact label="IP address">{a.ipAddress || '—'}</Fact></Grid>
      <Grid item xs={12} sm={6}>
        <Fact label="Device">
          {a.userAgent ? <Tooltip title={a.userAgent}><span>{a.device || 'Not known'}</span></Tooltip> : (a.device || '—')}
        </Fact>
      </Grid>
      <Grid item xs={12} sm={6}><Fact label="Fingerprint before signing"><Fingerprint value={a.documentHashBefore} /></Fact></Grid>
      <Grid item xs={12} sm={6}><Fact label="Fingerprint of the signed copy"><Fingerprint value={a.documentHashAfter} /></Fact></Grid>
      <Grid item xs={12} sm={6}><Fact label="Signed in person">{yesNo(a.inPerson)}</Fact></Grid>
      <Grid item xs={12} sm={6}><Fact label="Drew a signature">{yesNo(a.hasDrawnSignature)}</Fact></Grid>
      {a.consentText && <Grid item xs={12}><Fact label="What they agreed to">{a.consentText}</Fact></Grid>}
    </Grid>
  );
};

const SigningDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const auth = useAuth();
  const { enqueueSnackbar } = useSnackbar();
  const allowed = canSendForSigning(auth);
  const base = signingBasePath(auth);

  const [r, setR] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [linkTarget, setLinkTarget] = useState(null);

  const load = useCallback(async () => {
    if (!allowed) { setLoading(false); return; }
    setLoading(true);
    setError('');
    try {
      const res = await esignAPI.get(id);
      setR(res.data?.data || null);
    } catch (err) {
      setError(reasonFrom(err, 'We could not open this document. Try again.'));
    } finally {
      setLoading(false);
    }
  }, [allowed, id]);

  useEffect(() => { load(); }, [load]);

  // Runs one action; the server answers with the fresh request and a plain message.
  const act = async (name, call, fallback, success) => {
    setBusy(name);
    try {
      const res = await call();
      if (res.data?.data?.id) setR(res.data.data);
      const message = res.data?.message || success;
      if (message) enqueueSnackbar(message, { variant: 'success' });
      return true;
    } catch (err) {
      enqueueSnackbar(reasonFrom(err, fallback), { variant: 'error' });
      return false;
    } finally {
      setBusy('');
    }
  };

  const download = async (which) => {
    setBusy(`download-${which}`);
    try {
      const name = which === 'signed' ? `${r.reference || 'document'}-signed.pdf` : (r.original?.fileName || `${r.reference || 'document'}.pdf`);
      await downloadFromApi(esignAPI.downloadFile(r.id, which), name);
    } catch (err) {
      enqueueSnackbar(await blobErrorMessage(err, 'We could not download the file. Try again.'), { variant: 'error' });
    } finally {
      setBusy('');
    }
  };

  const back = (
    <Button startIcon={<ArrowBack />} onClick={() => navigate(base)} sx={{ textTransform: 'none', mb: 2 }}>
      All documents sent for signing
    </Button>
  );

  if (!allowed) {
    return <Box>{back}<Alert severity="info">You do not have access to documents sent for signing.</Alert></Box>;
  }
  if (loading && !r) {
    return (
      <Box>
        {back}
        <Skeleton variant="text" width={320} height={44} />
        <Skeleton variant="rounded" height={160} sx={{ mt: 2 }} />
        <Skeleton variant="rounded" height={220} sx={{ mt: 2 }} />
      </Box>
    );
  }
  if (error || !r) {
    return (
      <Box>
        {back}
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>
          {error || 'We could not find this document.'}
        </Alert>
      </Box>
    );
  }

  const open = r.status === 'in_progress';
  const otp = r.method === 'otp';
  const signers = r.signers || [];
  const anyoneToRemind = open && otp && signers.some((s) => ['sent', 'opened'].includes(s.status));
  const allSigned = signers.length > 0 && signers.every((s) => s.status === 'signed');
  const needsFinish = open && otp && allSigned && !r.hasSignedCopy;
  const nameOf = (signerId) => signers.find((s) => s.id === signerId)?.name || '';
  const recordPath = !auth?.isChannelPartnerOrg && RECORD_PATH[r.linkedKind] && r.linkedId ? RECORD_PATH[r.linkedKind](r.linkedId) : null;
  const declinedBy = signers.find((s) => s.status === 'declined');
  const events = (r.events || []).slice().sort((a, b) => new Date(a.at) - new Date(b.at));

  return (
    <Box>
      {back}

      {/* Title */}
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'flex-start' }} sx={{ mb: 2 }}>
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Draw color="primary" />
            <Typography variant="h5" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>{r.title}</Typography>
            <RequestStatusChip status={r.status} size="medium" />
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {[r.reference && `Ref. ${r.reference}`, r.documentKindLabel].filter(Boolean).join(' · ')}
            {r.linkedLabel && (
              <>
                {' · '}
                {recordPath
                  ? <Link component="button" variant="body2" onClick={() => navigate(recordPath)}>{r.linkedLabel}</Link>
                  : r.linkedLabel}
              </>
            )}
          </Typography>
        </Box>
        <SigningProgress progress={r.progress} width={180} />
      </Stack>

      {/* What needs attention */}
      <Stack spacing={1.5} sx={{ mb: 2 }}>
        {r.status === 'failed' && (
          <Alert severity="error">Needs attention: {r.failureReason || 'Something went wrong with this document.'}</Alert>
        )}
        {needsFinish && (
          <Alert
            severity="warning"
            action={(
              <Button color="inherit" size="small" disabled={Boolean(busy)} onClick={() => act('finish', () => esignAPI.finishAgain(r.id), 'We could not finish it. Try again in a minute.', 'The signed copy is ready.')}>
                {busy === 'finish' ? 'Finishing…' : 'Try finishing again'}
              </Button>
            )}
          >
            Everyone has signed, but the signed copy was not made yet.
          </Alert>
        )}
        {r.status === 'completed' && (
          <Alert severity="success">
            Everyone signed{r.completedAt ? ` on ${whenIST(r.completedAt)}` : ''}. The signed copy is saved with the record, and every signer was emailed a link to it.
          </Alert>
        )}
        {r.status === 'declined' && declinedBy && (
          <Alert severity="error">
            {declinedBy.name} declined to sign{declinedBy.declinedAt ? ` on ${whenIST(declinedBy.declinedAt)}` : ''}.
            {declinedBy.declineReason ? ` Reason: ${declinedBy.declineReason}` : ''}
          </Alert>
        )}
        {r.status === 'cancelled' && (
          <Alert severity="info">
            Withdrawn{r.cancelledAt ? ` on ${whenIST(r.cancelledAt)}` : ''}.{r.cancelReason ? ` Reason: ${r.cancelReason}` : ''}
          </Alert>
        )}
        {r.status === 'expired' && (
          <Alert severity="info">The signing links ran out on {whenIST(r.expiresAt)}. Send it again if it still needs signing.</Alert>
        )}
      </Stack>

      {/* Buttons */}
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 3 }}>
        {anyoneToRemind && (
          <Button variant="contained" startIcon={<NotificationsActive />} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}
            onClick={() => act('remind', () => esignAPI.remind(r.id), 'We could not send the reminder. Try again.')}>
            {busy === 'remind' ? 'Sending…' : 'Remind everyone who has not signed'}
          </Button>
        )}
        {open && !otp && (
          <Button variant="outlined" startIcon={<Refresh />} disabled={Boolean(busy)} sx={{ textTransform: 'none' }}
            onClick={() => act('check', () => esignAPI.checkNow(r.id), 'We could not reach your provider. Try again.')}>
            {busy === 'check' ? 'Checking…' : 'Check now'}
          </Button>
        )}
        <Button variant="outlined" startIcon={<Download />} disabled={Boolean(busy)} sx={{ textTransform: 'none' }} onClick={() => download('original')}>
          Download original
        </Button>
        {r.hasSignedCopy && (
          <Button variant="outlined" color="success" startIcon={<Download />} disabled={Boolean(busy)} sx={{ textTransform: 'none' }} onClick={() => download('signed')}>
            Download signed copy
          </Button>
        )}
        {open && (
          <Button color="error" startIcon={<Undo />} disabled={Boolean(busy)} sx={{ textTransform: 'none' }} onClick={() => setWithdrawOpen(true)}>
            Withdraw
          </Button>
        )}
        <Button startIcon={<Verified />} href={VERIFY_PATH} target="_blank" rel="noopener" sx={{ textTransform: 'none' }}>
          Check a signed document
        </Button>
      </Stack>

      <Grid container spacing={3}>
        {/* Signers */}
        <Grid item xs={12} lg={8}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>
            Signers{r.signingOrder === 'parallel' ? ' (all at once)' : ' (one after another)'}
          </Typography>
          <Stack spacing={2}>
            {signers.map((s, index) => {
              const live = open && otp && ['sent', 'opened'].includes(s.status);
              return (
                <Card key={s.id} variant="outlined">
                  <CardContent>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'flex-start' }}>
                      <Chip size="small" color="primary" label={r.signingOrder === 'parallel' ? '•' : index + 1} sx={{ minWidth: 28, alignSelf: { xs: 'flex-start' } }} />
                      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography sx={{ fontWeight: 700 }}>{s.name}</Typography>
                          <Typography variant="body2" color="text.secondary">{s.roleLabel}</Typography>
                          <SignerStatusChip signer={s} />
                        </Stack>
                        <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-all' }}>
                          {[s.email, s.phone].filter(Boolean).join(' · ')}
                          {!otp && s.providerSignMethod ? ` · ${SIGN_METHOD_LABELS[s.providerSignMethod] || s.providerSignMethod}` : ''}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.75 }}>
                          {[
                            s.sentAt && `Sent ${whenIST(s.sentAt)}`,
                            s.firstOpenedAt && `Opened ${whenIST(s.firstOpenedAt)}`,
                            s.lastOpenedAt && s.lastOpenedAt !== s.firstOpenedAt && `Last opened ${whenIST(s.lastOpenedAt)}`,
                            s.signedAt && `Signed ${whenIST(s.signedAt)}`,
                            s.declinedAt && `Declined ${whenIST(s.declinedAt)}`,
                            s.reminderCount ? `${s.reminderCount} ${s.reminderCount === 1 ? 'reminder' : 'reminders'}${s.lastReminderAt ? `, last ${whenIST(s.lastReminderAt)}` : ''}` : '',
                          ].filter(Boolean).join(' · ') || (s.status === 'waiting' ? 'Gets the link after the person before signs.' : '')}
                        </Typography>
                        {s.status === 'declined' && s.declineReason && (
                          <Alert severity="error" sx={{ mt: 1 }}>Reason: {s.declineReason}</Alert>
                        )}
                        {s.locked && live && (
                          <Alert severity="warning" sx={{ mt: 1 }}>
                            The code was entered wrongly 5 times, so this link is locked. Make a new link to let them sign.
                          </Alert>
                        )}
                      </Box>
                      {live && (
                        <Stack direction={{ xs: 'row', sm: 'column' }} spacing={0.5} sx={{ flexShrink: 0 }}>
                          <Button size="small" startIcon={<NotificationsActive />} disabled={Boolean(busy)} sx={{ textTransform: 'none', justifyContent: 'flex-start' }}
                            onClick={() => act(`remind-${s.id}`, () => esignAPI.remind(r.id, s.id), 'We could not send the reminder. Try again.')}>
                            Remind
                          </Button>
                          <Button size="small" startIcon={<LinkOutlined />} disabled={Boolean(busy)} sx={{ textTransform: 'none', justifyContent: 'flex-start' }}
                            onClick={() => setLinkTarget(s)}>
                            New link
                          </Button>
                        </Stack>
                      )}
                    </Stack>
                    {(s.status === 'signed' || s.audit?.documentViewedAt) && (
                      <Accordion disableGutters elevation={0} sx={{ mt: 1.5, border: 1, borderColor: 'divider', borderRadius: 1, '&:before': { display: 'none' } }}>
                        <AccordionSummary expandIcon={<ExpandMore />}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>Signing record</Typography>
                        </AccordionSummary>
                        <AccordionDetails><AuditTrail signer={s} /></AccordionDetails>
                      </Accordion>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </Stack>
        </Grid>

        {/* About and history */}
        <Grid item xs={12} lg={4}>
          <Card variant="outlined" sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>About this document</Typography>
              <Fact label="Sent by">{[r.createdByName, whenIST(r.createdAt)].filter(Boolean).join(', ') || '—'}</Fact>
              <Fact label="How they sign">{r.methodLabel}</Fact>
              <Fact label="Links work until">{whenIST(r.expiresAt) || '—'}</Fact>
              {r.message && <Fact label="Note to signers">{r.message}</Fact>}
              <Fact label="Pages">{r.original?.pageCount || r.pageCount || '—'}</Fact>
              <Fact label="Made from">{r.original?.source === 'uploaded' ? `Attached PDF${r.original?.fileName ? ` (${r.original.fileName})` : ''}` : 'The record'}</Fact>
              <Fact label="Fingerprint of the original"><Fingerprint value={r.original?.sha256} /></Fact>
              {r.signedFile && <Fact label="Fingerprint of the signed copy"><Fingerprint value={r.signedFile.sha256} /></Fact>}
              {r.stamp && (
                <Fact label="E-stamp">
                  {[r.stamp.state, r.stamp.value != null && `₹${Number(r.stamp.value).toLocaleString('en-IN')}`, r.stamp.articleCode, r.stamp.description]
                    .filter(Boolean).join(' · ')}
                  {(r.stamp.firstParty || r.stamp.secondParty) && (
                    <Box component="span" sx={{ display: 'block' }}>
                      {[r.stamp.firstParty && `First party: ${r.stamp.firstParty}`, r.stamp.secondParty && `Second party: ${r.stamp.secondParty}`].filter(Boolean).join(' · ')}
                    </Box>
                  )}
                  {r.stamp.paidBy && <Box component="span" sx={{ display: 'block' }}>Paid by: {r.stamp.paidBy}</Box>}
                </Fact>
              )}
              {!otp && r.providerStatus && <Fact label="Provider says">{r.providerStatus}</Fact>}
            </CardContent>
          </Card>

          <Card variant="outlined">
            <CardContent>
              <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
                <Typography variant="h6" sx={{ fontWeight: 700, flexGrow: 1 }}>History</Typography>
                <Tooltip title="Show the latest">
                  <span>
                    <Button size="small" startIcon={<Autorenew />} onClick={load} disabled={loading} sx={{ textTransform: 'none' }}>Refresh</Button>
                  </span>
                </Tooltip>
              </Stack>
              {events.length === 0 ? (
                <Typography variant="body2" color="text.secondary">Nothing yet.</Typography>
              ) : (
                <Stack divider={<Divider flexItem />}>
                  {events.map((ev, i) => (
                    <Box key={`${ev.at}-${i}`} sx={{ py: 1 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {EVENT_LABELS[ev.type] || 'Update'}{ev.signerId && nameOf(ev.signerId) ? ` · ${nameOf(ev.signerId)}` : ''}
                      </Typography>
                      {ev.note && <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-word' }}>{ev.note}</Typography>}
                      <Typography variant="caption" color="text.secondary">{whenIST(ev.at)}</Typography>
                    </Box>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <LegalNote note={r.legalNote} sx={{ mt: 3 }} />

      <WithdrawDialog
        open={withdrawOpen}
        title={r.title}
        busy={busy === 'cancel'}
        onCancel={() => setWithdrawOpen(false)}
        onConfirm={async (reason) => {
          const ok = await act('cancel', () => esignAPI.cancel(r.id, reason), 'We could not withdraw this. Try again.');
          if (ok) setWithdrawOpen(false);
        }}
      />

      <ConfirmDialog
        open={Boolean(linkTarget)}
        variant="warning"
        title="Make a new link?"
        message={linkTarget
          ? `A new private link is emailed to ${linkTarget.name}. The old link stops working${linkTarget.locked ? ', and the lock from wrong codes is cleared' : ''}.`
          : ''}
        confirmLabel="Make a new link"
        loading={Boolean(busy)}
        onCancel={() => setLinkTarget(null)}
        onConfirm={async () => {
          const target = linkTarget;
          const ok = await act(`link-${target.id}`, () => esignAPI.newLink(r.id, target.id), 'We could not make a new link. Try again.');
          if (ok) setLinkTarget(null);
        }}
      />
    </Box>
  );
};

export default SigningDetailPage;
