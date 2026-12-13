// File: src/pages/esign/PublicSigningPage.js
// PUBLIC, no sign-in: the page a signer opens from their email (/sign/:token).
// Read the document → type your name (and draw, if you like) → agree →
// get a 6-digit code by email → sign. Or say why you will not sign.
// Built for a phone first: one column, big buttons, 16px inputs (no zoom).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Checkbox, CircularProgress, Collapse, FormControlLabel, LinearProgress, Link,
  Stack, TextField, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import Block from '@mui/icons-material/Block';
import CheckCircle from '@mui/icons-material/CheckCircle';
import Description from '@mui/icons-material/Description';
import Download from '@mui/icons-material/Download';
import ErrorOutline from '@mui/icons-material/ErrorOutline';
import EventBusy from '@mui/icons-material/EventBusy';
import HourglassTop from '@mui/icons-material/HourglassTop';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import Lock from '@mui/icons-material/Lock';
import MarkEmailRead from '@mui/icons-material/MarkEmailRead';
import OpenInNew from '@mui/icons-material/OpenInNew';
import { publicEsignAPI, documentUrl, signedCopyUrl } from '../../services/esignAPI';
import { blobErrorMessage } from '../../utils/downloadFile';
import SignatureCanvas from '../../components/esign/SignatureCanvas';
import { codeOf, reasonFrom, whenIST, VERIFY_PATH } from '../../components/esign/esignText';
import PublicShell, { C, SERIF, Eyebrow, Hairline } from './PublicShell';

const MAX_SIGNATURE_CHARS = 190000; // the server takes a drawing up to about 150 KB
const BLOCKED_CODES = ['cancelled', 'expired', 'declined_by_other', 'declined', 'signed', 'completed', 'failed', 'waiting', 'locked', 'provider'];

const bigButton = { minHeight: 52, fontSize: 16, fontWeight: 700, textTransform: 'none', borderRadius: '12px' };
const bigInput = { '& input, & textarea': { fontSize: 16 } };

const StepTitle = ({ number, children, done }) => (
  <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1.5 }}>
    <Box
      sx={{
        width: 28, height: 28, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        bgcolor: done ? C.green : C.ink, color: C.white, fontSize: 14, fontWeight: 700,
      }}
    >
      {done ? <CheckCircle sx={{ fontSize: 18 }} /> : number}
    </Box>
    <Typography sx={{ fontSize: 18, fontWeight: 700, color: C.ink }}>{children}</Typography>
  </Stack>
);

const ProgressLine = ({ progress }) => {
  const total = progress?.total || 0;
  const signed = progress?.signed || 0;
  return (
    <Box sx={{ width: '100%' }}>
      <Typography sx={{ fontSize: 14, color: C.muted, mb: 0.75 }}>
        {signed} of {total} {total === 1 ? 'person has' : 'people have'} signed
      </Typography>
      <LinearProgress
        variant="determinate"
        value={total ? Math.round((signed / total) * 100) : 0}
        color={signed === total ? 'success' : 'primary'}
        sx={{ height: 8, borderRadius: 4 }}
      />
    </Box>
  );
};

/** Who sent what, shown at the top of every state. */
const DocumentHeader = ({ data }) => (
  <Box>
    <Eyebrow>{data.documentKindLabel || 'Document'}</Eyebrow>
    <Typography component="h1" sx={{ fontFamily: SERIF, fontSize: { xs: 23, md: 28 }, color: C.ink, lineHeight: 1.25, mt: 1, wordBreak: 'break-word' }}>
      {data.title}
    </Typography>
    <Typography sx={{ fontSize: 15, color: C.muted, mt: 1, lineHeight: 1.6 }}>
      Sent by {data.senderName ? <strong style={{ color: C.ink }}>{data.senderName}</strong> : 'the team'}
      {data.orgName ? <> of <strong style={{ color: C.ink }}>{data.orgName}</strong></> : null}
      {data.reference ? ` · Ref. ${data.reference}` : ''}
    </Typography>
    {data.message && (
      <Box sx={{ mt: 2, p: 2, borderRadius: '12px', bgcolor: C.goldSoft, border: '1px solid rgba(176,141,87,0.28)' }}>
        <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.gold, mb: 0.5 }}>
          Note from the sender
        </Typography>
        <Typography sx={{ fontSize: 15, color: C.ink, whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: 1.6 }}>{data.message}</Typography>
      </Box>
    )}
  </Box>
);

const BLOCKED_ICON = {
  waiting: HourglassTop,
  locked: Lock,
  expired: EventBusy,
  cancelled: Block,
  declined: Block,
  declined_by_other: Block,
  failed: ErrorOutline,
  provider: InfoOutlined,
};

const PublicSigningPage = () => {
  const { token } = useParams();
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down('md'));
  const isPhone = narrow || /Android|iPhone|iPad|iPod|Mobile/i.test((typeof navigator !== 'undefined' && navigator.userAgent) || '');

  const [status, setStatus] = useState('loading'); // loading | error | ready
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState(null);

  const [docUrl, setDocUrl] = useState('');
  const [docBusy, setDocBusy] = useState(false);
  const [docError, setDocError] = useState('');
  const [openedHere, setOpenedHere] = useState(false);

  const [name, setName] = useState('');
  const [signature, setSignature] = useState(null);
  const [agree, setAgree] = useState(false);

  const [codeSentTo, setCodeSentTo] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState('');
  const [code, setCode] = useState('');

  const [signBusy, setSignBusy] = useState(false);
  const [signError, setSignError] = useState('');

  const [declineOpen, setDeclineOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [declineBusy, setDeclineBusy] = useState(false);
  const [declineError, setDeclineError] = useState('');

  const alive = useRef(true);
  const docUrlRef = useRef('');

  const load = useCallback(async (quiet = false) => {
    try {
      const res = await publicEsignAPI.open(token);
      if (!alive.current) return;
      const next = res.data?.data || null;
      setData(next);
      if (next?.signer?.codeActive && next.signer.codeSentTo) setCodeSentTo((cur) => cur || next.signer.codeSentTo);
      setStatus('ready');
    } catch (err) {
      if (!alive.current || quiet) return;
      setLoadError(err.response?.status === 404
        ? reasonFrom(err, 'This link is not valid. Please check the link, or ask the sender for a new one.')
        : reasonFrom(err, 'We could not open this page. Check your internet and try again.'));
      setStatus('error');
    }
  }, [token]);

  useEffect(() => {
    alive.current = true;
    load(false);
    // Coming back from the document opened in another tab: pick up that it was read.
    const onVisible = () => { if (document.visibilityState === 'visible') load(true); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', onVisible);
      if (docUrlRef.current && window.URL?.revokeObjectURL) window.URL.revokeObjectURL(docUrlRef.current);
    };
  }, [load]);

  const viewed = openedHere || Boolean(data?.signer?.viewedDocument);

  const showDocument = async () => {
    setDocBusy(true);
    setDocError('');
    try {
      const res = await publicEsignAPI.getDocument(token);
      const url = window.URL.createObjectURL(res.data);
      if (docUrlRef.current) window.URL.revokeObjectURL(docUrlRef.current);
      docUrlRef.current = url;
      setDocUrl(url);
      setOpenedHere(true);
    } catch (err) {
      setDocError(await blobErrorMessage(err, 'We could not open the document. Try again.'));
    } finally {
      setDocBusy(false);
    }
  };

  // A refusal that means the page itself has changed (withdrawn, locked, ...): show the new state.
  const refreshIfBlocked = async (err) => {
    const c = codeOf(err);
    if (BLOCKED_CODES.includes(c) || err?.response?.status === 423) {
      await load(true);
      return true;
    }
    return false;
  };

  const askForCode = async () => {
    setCodeBusy(true);
    setCodeError('');
    try {
      const res = await publicEsignAPI.sendCode(token);
      setCodeSentTo(res.data?.data?.sentTo || data?.signer?.email || 'your email');
      setCode('');
      setSignError('');
    } catch (err) {
      if (!(await refreshIfBlocked(err))) setCodeError(reasonFrom(err, 'We could not send the code. Please try again in a minute.'));
    } finally {
      setCodeBusy(false);
    }
  };

  const sign = async () => {
    setSignBusy(true);
    setSignError('');
    try {
      const body = { typedName: name.trim(), agree: true, code: code.trim() };
      if (signature && signature.length <= MAX_SIGNATURE_CHARS) body.signatureImage = signature;
      const res = await publicEsignAPI.sign(token, body);
      setData(res.data?.data || data);
    } catch (err) {
      const c = codeOf(err);
      if (await refreshIfBlocked(err)) return;
      if (c === 'not_viewed') setOpenedHere(false);
      if (c === 'code_wrong' || c === 'code_expired') setCode('');
      setSignError(reasonFrom(err, 'We could not record your signature. Please try again.'));
    } finally {
      setSignBusy(false);
    }
  };

  const decline = async () => {
    const why = reason.trim();
    if (why.length < 3) {
      setDeclineError('Please tell the sender why, in a few words.');
      return;
    }
    setDeclineBusy(true);
    setDeclineError('');
    try {
      const res = await publicEsignAPI.decline(token, why);
      setData(res.data?.data || data);
      setDeclineOpen(false);
    } catch (err) {
      if (!(await refreshIfBlocked(err))) setDeclineError(reasonFrom(err, 'We could not send your answer. Please try again.'));
    } finally {
      setDeclineBusy(false);
    }
  };

  // ── Loading and broken links ──────────────────────────────────────────────
  if (status === 'loading') {
    return (
      <PublicShell>
        <Stack alignItems="center" spacing={2} sx={{ py: 6 }}>
          <CircularProgress sx={{ color: C.gold }} />
          <Typography sx={{ color: C.muted, fontSize: 15 }}>Opening your document…</Typography>
        </Stack>
      </PublicShell>
    );
  }

  if (status === 'error' || !data) {
    return (
      <PublicShell>
        <Stack alignItems="center" spacing={1.5} sx={{ textAlign: 'center', py: 3 }}>
          <ErrorOutline sx={{ fontSize: 44, color: C.muted }} />
          <Typography sx={{ fontFamily: SERIF, fontSize: 22, color: C.ink }}>We could not open this link</Typography>
          <Typography sx={{ fontSize: 15, color: C.muted, lineHeight: 1.7, maxWidth: 440 }}>{loadError}</Typography>
          <Button variant="outlined" onClick={() => { setStatus('loading'); load(false); }} sx={{ ...bigButton, mt: 1, px: 3 }}>
            Try again
          </Button>
        </Stack>
      </PublicShell>
    );
  }

  const blockedCode = data.blocked?.code;
  const iSigned = data.signer?.status === 'signed';

  // ── Signed: thank you ─────────────────────────────────────────────────────
  if (iSigned) {
    const allSigned = (data.progress?.signed || 0) >= (data.progress?.total || 0);
    return (
      <PublicShell footer="Keep the email with your link: the signed copy can be downloaded from it.">
        <Stack spacing={2.5} alignItems="center" sx={{ textAlign: 'center' }}>
          <CheckCircle sx={{ fontSize: 60, color: C.green }} />
          <Typography component="h1" sx={{ fontFamily: SERIF, fontSize: { xs: 26, md: 30 }, color: C.ink }}>Signed. Thank you.</Typography>
          <Typography sx={{ fontSize: 15, color: C.muted, lineHeight: 1.6 }}>
            You signed <strong style={{ color: C.ink }}>{data.title}</strong>
            {data.signer?.signedAt ? ` on ${whenIST(data.signer.signedAt)}` : ''}.
          </Typography>
          <ProgressLine progress={data.progress} />
          {data.signedCopyAvailable ? (
            <Button
              variant="contained"
              fullWidth
              startIcon={<Download />}
              href={signedCopyUrl(token)}
              sx={{ ...bigButton, bgcolor: C.ink, '&:hover': { bgcolor: '#1E293B' } }}
            >
              Download the signed copy
            </Button>
          ) : (
            <Alert severity="info" sx={{ textAlign: 'left', width: '100%' }}>
              {allSigned
                ? 'The signed copy is being prepared. We will email you a link to it.'
                : 'We will email you when everyone has signed, with a link to the signed copy.'}
            </Alert>
          )}
          <Link href={VERIFY_PATH} sx={{ fontSize: 14, color: C.muted }}>Check a signed document</Link>
        </Stack>
      </PublicShell>
    );
  }

  // ── Cannot sign right now (waiting, withdrawn, expired, locked, ...) ──────
  if (!data.canSign) {
    const Icon = BLOCKED_ICON[blockedCode] || InfoOutlined;
    return (
      <PublicShell>
        <DocumentHeader data={data} />
        <Hairline />
        <Stack spacing={2} alignItems="center" sx={{ textAlign: 'center', py: 1 }}>
          <Icon sx={{ fontSize: 48, color: blockedCode === 'locked' || blockedCode === 'failed' ? C.red : C.gold }} />
          <Typography sx={{ fontSize: 17, color: C.ink, lineHeight: 1.6, maxWidth: 480, fontWeight: 600 }}>
            {blockedCode === 'declined'
              ? 'You declined to sign this document. The sender has been told.'
              : data.blocked?.message || 'This document cannot be signed right now.'}
          </Typography>
          {blockedCode === 'waiting' && data.waitingOn?.length > 0 && (
            <Typography sx={{ fontSize: 15, color: C.muted }}>
              Waiting for {data.waitingOn.join(', ')} to sign first.
            </Typography>
          )}
          {blockedCode === 'completed' && data.signedCopyAvailable && (
            <Button variant="contained" startIcon={<Download />} href={signedCopyUrl(token)} sx={{ ...bigButton, bgcolor: C.ink }}>
              Download the signed copy
            </Button>
          )}
        </Stack>
      </PublicShell>
    );
  }

  // ── Signing ───────────────────────────────────────────────────────────────
  const nameOk = name.trim().length >= 2;
  const codeOk = /^\d{6}$/.test(code.trim());
  const readyForCode = viewed && nameOk && agree;
  const attemptsLeft = data.signer?.attemptsLeft;

  return (
    <PublicShell>
      <DocumentHeader data={data} />

      <Typography sx={{ fontSize: 14, color: C.muted, mt: 2, lineHeight: 1.6 }}>
        Hello {data.signer?.name}. You are signing as <strong style={{ color: C.ink }}>{data.signer?.roleLabel || 'Signer'}</strong>.
        {data.expiresAt ? ` This link works until ${whenIST(data.expiresAt)}.` : ''}
      </Typography>

      <Hairline />

      {/* 1. Read */}
      <Box>
        <StepTitle number={1} done={viewed}>Read the document</StepTitle>
        {isPhone ? (
          <Button
            variant={viewed ? 'outlined' : 'contained'}
            fullWidth
            startIcon={<Description />}
            href={documentUrl(token)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpenedHere(true)}
            sx={{ ...bigButton, ...(viewed ? {} : { bgcolor: C.ink, '&:hover': { bgcolor: '#1E293B' } }) }}
          >
            {viewed ? 'Read it again' : `Read the document${data.pageCount ? ` (${data.pageCount} ${data.pageCount === 1 ? 'page' : 'pages'})` : ''}`}
          </Button>
        ) : docUrl ? (
          <Stack spacing={1}>
            <Box
              component="iframe"
              title="The document to sign"
              src={docUrl}
              sx={{ width: '100%', height: '70vh', minHeight: 420, border: `1px solid ${C.hairline}`, borderRadius: '12px', bgcolor: C.paper }}
            />
            <Link href={docUrl} target="_blank" rel="noopener noreferrer" sx={{ fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
              Open it in a new tab <OpenInNew sx={{ fontSize: 16 }} />
            </Link>
          </Stack>
        ) : (
          <Button
            variant="contained"
            fullWidth
            startIcon={docBusy ? <CircularProgress size={18} color="inherit" /> : <Description />}
            onClick={showDocument}
            disabled={docBusy}
            sx={{ ...bigButton, bgcolor: C.ink, '&:hover': { bgcolor: '#1E293B' } }}
          >
            {docBusy ? 'Opening…' : `Read the document${data.pageCount ? ` (${data.pageCount} ${data.pageCount === 1 ? 'page' : 'pages'})` : ''}`}
          </Button>
        )}
        {docError && <Alert severity="error" sx={{ mt: 1.5 }}>{docError}</Alert>}
        {isPhone && !viewed && (
          <Typography sx={{ fontSize: 13, color: C.muted, mt: 1 }}>It opens in a new tab. Come back here to sign.</Typography>
        )}
      </Box>

      <Hairline />

      {/* 2. Name, drawing, consent */}
      <Box sx={{ opacity: viewed ? 1 : 0.55, transition: 'opacity .2s' }}>
        <StepTitle number={2} done={nameOk && agree}>Type your name and agree</StepTitle>
        {!viewed && <Typography sx={{ fontSize: 14, color: C.muted, mb: 1.5 }}>Please read the document first.</Typography>}
        <Stack spacing={2}>
          <TextField
            fullWidth
            label="Your full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={!viewed}
            autoComplete="name"
            helperText={`As written on the document, for example ${data.signer?.name || 'your name'}.`}
            inputProps={{ maxLength: 120 }}
            sx={bigInput}
          />
          <Box>
            <Typography sx={{ fontSize: 15, fontWeight: 600, color: C.ink, mb: 0.75 }}>
              Draw your signature <Box component="span" sx={{ fontWeight: 400, color: C.muted }}>(optional)</Box>
            </Typography>
            <SignatureCanvas onChange={setSignature} disabled={!viewed} />
          </Box>
          <FormControlLabel
            disabled={!viewed}
            control={<Checkbox checked={agree} onChange={(e) => setAgree(e.target.checked)} sx={{ '& .MuiSvgIcon-root': { fontSize: 28 } }} />}
            label={(
              <Box>
                <Typography sx={{ fontSize: 16, fontWeight: 700, color: C.ink }}>I agree</Typography>
                <Typography sx={{ fontSize: 14, color: C.muted, lineHeight: 1.6 }}>{data.consentText}</Typography>
              </Box>
            )}
            sx={{ alignItems: 'flex-start', m: 0, p: 1.5, borderRadius: '12px', border: `1px solid ${agree ? C.green : C.hairline}`, bgcolor: agree ? C.greenSoft : 'transparent' }}
          />
        </Stack>
      </Box>

      <Hairline />

      {/* 3. Code and sign */}
      <Box sx={{ opacity: readyForCode || codeSentTo ? 1 : 0.55, transition: 'opacity .2s' }}>
        <StepTitle number={3}>Confirm with a code</StepTitle>
        {!codeSentTo ? (
          <Stack spacing={1.5}>
            <Typography sx={{ fontSize: 15, color: C.muted, lineHeight: 1.6 }}>
              We will email a 6-digit code to {data.signer?.email || 'your email'}. Enter it here to sign.
            </Typography>
            <Button
              variant="contained"
              fullWidth
              startIcon={codeBusy ? <CircularProgress size={18} color="inherit" /> : <MarkEmailRead />}
              onClick={askForCode}
              disabled={!readyForCode || codeBusy}
              sx={{ ...bigButton, bgcolor: C.ink, '&:hover': { bgcolor: '#1E293B' } }}
            >
              {codeBusy ? 'Sending…' : 'Email me a code'}
            </Button>
          </Stack>
        ) : (
          <Stack spacing={2}>
            <Alert severity="success" icon={<MarkEmailRead />}>
              We sent a 6-digit code to <strong>{codeSentTo}</strong>. It works for 10 minutes.
            </Alert>
            <TextField
              fullWidth
              label="6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputProps={{ inputMode: 'numeric', autoComplete: 'one-time-code', maxLength: 6 }}
              sx={{ '& input': { fontSize: 26, letterSpacing: '0.4em', textAlign: 'center', fontWeight: 700, py: 1.5 } }}
            />
            {typeof attemptsLeft === 'number' && attemptsLeft < 5 && !signError && (
              <Typography sx={{ fontSize: 14, color: C.amber }}>
                {attemptsLeft} {attemptsLeft === 1 ? 'try' : 'tries'} left before this link locks.
              </Typography>
            )}
            {signError && <Alert severity="error">{signError}</Alert>}
            <Button
              variant="contained"
              fullWidth
              startIcon={signBusy ? <CircularProgress size={18} color="inherit" /> : <CheckCircle />}
              onClick={sign}
              disabled={!readyForCode || !codeOk || signBusy}
              sx={{ ...bigButton, minHeight: 56, bgcolor: C.green, '&:hover': { bgcolor: '#276845' } }}
            >
              {signBusy ? 'Signing…' : 'Sign'}
            </Button>
            {!readyForCode && (
              <Typography sx={{ fontSize: 13, color: C.muted }}>Read the document, type your name and tick "I agree" first.</Typography>
            )}
            <Button onClick={askForCode} disabled={codeBusy} sx={{ textTransform: 'none', alignSelf: 'center', minHeight: 44 }}>
              {codeBusy ? 'Sending…' : 'Send me a new code'}
            </Button>
          </Stack>
        )}
        {codeError && <Alert severity="error" sx={{ mt: 1.5 }}>{codeError}</Alert>}
      </Box>

      <Hairline />

      {/* Will not sign */}
      <Box sx={{ textAlign: 'center' }}>
        {!declineOpen ? (
          <Button color="inherit" onClick={() => setDeclineOpen(true)} sx={{ textTransform: 'none', color: C.muted, minHeight: 44 }}>
            I will not sign
          </Button>
        ) : null}
        <Collapse in={declineOpen} unmountOnExit>
          <Stack spacing={1.5} sx={{ textAlign: 'left' }}>
            <Typography sx={{ fontSize: 16, fontWeight: 700, color: C.ink }}>Tell the sender why you will not sign</Typography>
            <TextField
              fullWidth
              multiline
              minRows={3}
              label="Your reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              inputProps={{ maxLength: 500 }}
              helperText="The sender sees this. The document is then closed for everyone."
              sx={bigInput}
            />
            {declineError && <Alert severity="error">{declineError}</Alert>}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <Button
                variant="contained"
                color="error"
                onClick={decline}
                disabled={declineBusy}
                sx={{ ...bigButton, flexGrow: 1 }}
              >
                {declineBusy ? 'Sending…' : 'Send my answer'}
              </Button>
              <Button onClick={() => { setDeclineOpen(false); setDeclineError(''); }} disabled={declineBusy} sx={{ ...bigButton, fontWeight: 600 }}>
                Go back
              </Button>
            </Stack>
          </Stack>
        </Collapse>
      </Box>
    </PublicShell>
  );
};

export default PublicSigningPage;
