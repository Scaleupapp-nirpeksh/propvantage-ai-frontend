// File: src/components/whatsapp/WhatsAppRemindersDialog.js
// "Remind each on WhatsApp": walks through the buyers one by one.
// For each buyer: read or change the message, Open WhatsApp (press Send there),
// come back, Next buyer. Buyers without a phone number are skipped.
// Server: GET /whatsapp/reminders?kind=overdue|due, POST /whatsapp/log (bulk).

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography, Box, Stack,
  Alert, CircularProgress, TextField, IconButton, LinearProgress, Chip, useMediaQuery, useTheme,
} from '@mui/material';
import { WhatsApp, Close, SkipNext, ArrowForward, CheckCircle } from '@mui/icons-material';
import { whatsappAPI } from '../../services/whatsappApi';
import {
  buildWaUrl, openWhatsApp, plainError, dataOf, formatDay, formatWhen,
  WHATSAPP_GREEN, WHATSAPP_DARK, WHATSAPP_DARKER,
} from './whatsappHelpers';

const TITLES = {
  overdue: 'Remind each buyer of an overdue payment',
  due: 'Remind each buyer of a payment due soon',
};

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const WhatsAppRemindersDialog = ({ open, onClose, kind = 'overdue', project, onDone }) => {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState(null);
  const [index, setIndex] = useState(0);
  const [texts, setTexts] = useState({});
  const [prepared, setPrepared] = useState({});
  const [opened, setOpened] = useState(false);
  const [cameBack, setCameBack] = useState(false);
  const [logError, setLogError] = useState('');
  const [finished, setFinished] = useState(false);
  const waitingRef = useRef(false);
  const nextRef = useRef(null);

  const items = answer?.items || [];
  const item = items[index] || null;
  const count = items.length;
  const preparedCount = Object.keys(prepared).length;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { kind };
      if (project) params.project = project;
      const res = await whatsappAPI.getReminders(params);
      const data = dataOf(res) || {};
      setAnswer(data);
      const first = {};
      (data.items || []).forEach((it) => { first[it.installmentId] = it.text || ''; });
      setTexts(first);
    } catch (err) {
      setError(plainError(err, 'We could not load the buyers to remind. Try again.'));
    } finally {
      setLoading(false);
    }
  }, [kind, project]);

  useEffect(() => {
    if (!open) return;
    setAnswer(null);
    setIndex(0);
    setPrepared({});
    setOpened(false);
    setCameBack(false);
    setLogError('');
    setFinished(false);
    waitingRef.current = false;
    load();
  }, [open, load]);

  // When the person comes back from WhatsApp, point them to "Next buyer".
  useEffect(() => {
    if (!open) return undefined;
    const back = () => {
      if (!waitingRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      waitingRef.current = false;
      setCameBack(true);
      if (nextRef.current && typeof nextRef.current.focus === 'function') nextRef.current.focus();
    };
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', back);
    return () => {
      window.removeEventListener('focus', back);
      document.removeEventListener('visibilitychange', back);
    };
  }, [open]);

  const goTo = (next) => {
    setOpened(false);
    setCameBack(false);
    setLogError('');
    waitingRef.current = false;
    if (next >= count) {
      setFinished(true);
      if (onDone) onDone(preparedCount);
      return;
    }
    setIndex(next);
  };

  const openNow = () => {
    if (!item || !item.hasPhone) return;
    const text = texts[item.installmentId] ?? item.text ?? '';
    if (!text.trim()) return;
    openWhatsApp(buildWaUrl(item.phone, text));
    waitingRef.current = true;
    setOpened(true);
    setCameBack(false);
    setLogError('');
    setPrepared((prev) => ({ ...prev, [item.installmentId]: true }));
    whatsappAPI.log({
      type: 'installment',
      id: item.installmentId,
      templateKey: answer?.templateKey,
      language: answer?.language,
      text,
      method: 'text',
      bulk: true,
    }).catch(() => setLogError('WhatsApp is open. We could not note this reminder on the timeline.'));
  };

  const close = () => { if (onClose) onClose(); };

  const text = item ? (texts[item.installmentId] ?? item.text ?? '') : '';
  const progress = count ? Math.round(((index + (finished ? 1 : 0)) / count) * 100) : 0;

  return (
    <Dialog open={Boolean(open)} onClose={close} fullWidth maxWidth="sm" fullScreen={fullScreen} aria-labelledby="wa-remind-title">
      <DialogTitle id="wa-remind-title" sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 6 }}>
        <WhatsApp sx={{ color: WHATSAPP_GREEN }} />
        {TITLES[kind] || 'Remind each buyer on WhatsApp'}
        <IconButton aria-label="Close" onClick={close} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <Close />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}><CircularProgress size={32} /></Box>
        )}

        {!loading && error && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert>
        )}

        {!loading && !error && answer && count === 0 && (
          <Alert severity="success">No buyer needs a reminder right now.</Alert>
        )}

        {!loading && !error && answer && count > 0 && finished && (
          <Stack spacing={2} alignItems="center" sx={{ py: 3, textAlign: 'center' }}>
            <CheckCircle color="success" sx={{ fontSize: 48 }} />
            <Typography variant="h6" fontWeight={700}>All done</Typography>
            <Typography color="text.secondary">
              {preparedCount > 0
                ? `You prepared ${plural(preparedCount, 'WhatsApp reminder', 'WhatsApp reminders')}. Each one is on the buyer's timeline.`
                : 'No reminders were prepared this time.'}
            </Typography>
          </Stack>
        )}

        {!loading && !error && item && !finished && (
          <Stack spacing={2}>
            <Box>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.5 }}>
                <Typography variant="subtitle2">{`Buyer ${index + 1} of ${count}`}</Typography>
                {preparedCount > 0 && (
                  <Typography variant="caption" color="text.secondary">{`${preparedCount} prepared`}</Typography>
                )}
              </Stack>
              <LinearProgress variant="determinate" value={progress} sx={{ height: 6, borderRadius: 3 }} />
              {index === 0 && answer.withoutPhone > 0 && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                  {`${plural(answer.withoutPhone, 'buyer has', 'buyers have')} no phone number and will be skipped.`}
                </Typography>
              )}
            </Box>

            <Box>
              <Typography variant="h6" fontWeight={700} sx={{ wordBreak: 'break-word' }}>{item.buyerName}</Typography>
              <Typography variant="body2" color="text.secondary">
                {[item.project, item.unit ? `Unit ${item.unit}` : '', item.instalment].filter(Boolean).join(' · ')}
              </Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
                <Chip label={item.amountText || ''} color="primary" variant="outlined" size="small" />
                {item.dueDate && <Chip label={`Due ${formatDay(item.dueDate)}`} size="small" variant="outlined" />}
                {item.daysOverdue > 0 && <Chip label={`${plural(item.daysOverdue, 'day', 'days')} overdue`} color="error" size="small" />}
                {item.hasPhone && item.phoneDisplay && <Chip label={item.phoneDisplay} size="small" />}
              </Stack>
              {item.lastPreparedAt && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                  {`Last reminder prepared ${formatWhen(item.lastPreparedAt)}`}
                </Typography>
              )}
            </Box>

            {!item.hasPhone ? (
              <Alert severity="warning">No phone number — skip</Alert>
            ) : (
              <TextField
                label="Message"
                multiline
                minRows={5}
                fullWidth
                value={text}
                onChange={(e) => {
                  const value = e.target.value;
                  setTexts((prev) => ({ ...prev, [item.installmentId]: value }));
                }}
                inputProps={{ 'aria-label': 'Message' }}
              />
            )}

            {opened && !cameBack && (
              <Alert severity="info">WhatsApp is open. Press Send there, then come back here.</Alert>
            )}
            {opened && cameBack && (
              <Alert severity="success">Welcome back. Go to the next buyer when you are ready.</Alert>
            )}
            {logError && <Alert severity="warning">{logError}</Alert>}
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.5, flexWrap: 'wrap', gap: 1 }}>
        {!loading && !error && item && !finished ? (
          <>
            <Button startIcon={<SkipNext />} onClick={() => goTo(index + 1)}>
              Skip
            </Button>
            <Box sx={{ flexGrow: 1 }} />
            {item.hasPhone && (
              <Button
                variant={opened ? 'outlined' : 'contained'}
                startIcon={<WhatsApp />}
                onClick={openNow}
                disabled={!text.trim()}
                sx={opened ? { color: WHATSAPP_DARK, borderColor: WHATSAPP_DARK } : { bgcolor: WHATSAPP_DARK, '&:hover': { bgcolor: WHATSAPP_DARKER } }}
              >
                {opened ? 'Open WhatsApp again' : 'Open WhatsApp'}
              </Button>
            )}
            <Button
              ref={nextRef}
              variant={opened ? 'contained' : 'outlined'}
              endIcon={<ArrowForward />}
              onClick={() => goTo(index + 1)}
              data-highlight={cameBack ? 'true' : 'false'}
              sx={cameBack ? {
                boxShadow: (t) => `0 0 0 3px ${t.palette.primary.light}`,
                '@keyframes waPulse': { '0%': { transform: 'scale(1)' }, '50%': { transform: 'scale(1.04)' }, '100%': { transform: 'scale(1)' } },
                animation: 'waPulse 1.2s ease-in-out 2',
              } : undefined}
            >
              {index + 1 >= count ? 'Finish' : 'Next buyer'}
            </Button>
          </>
        ) : (
          <Button variant={finished ? 'contained' : 'text'} onClick={close}>Close</Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default WhatsAppRemindersDialog;
