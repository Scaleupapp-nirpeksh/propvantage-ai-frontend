import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Box, TextField, Button, Typography, Chip, Alert, CircularProgress, Divider,
} from '@mui/material';
import { Send, Check, ArrowBack, ArrowForward } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { peopleAPI } from '../../services/api';
import VoiceRecorder from './VoiceRecorder';
import { weekRange, weekEndOf, lastDayLabel } from './weekDates';
import {
  QUESTIONS, OPTIONAL_QUESTION, EMPTY_ANSWERS, MIN_LETTERS, lettersIn, isEnough, linesFor,
} from './noteQuestions';

// The weekly note. One question on screen at a time, speaking offered before
// typing, and every answer saved as the person writes.
//
// What the server insists on (and this screen keeps to):
//  - five answers, each at least MIN_LETTERS letters, before the note can be sent
//  - the note can be written and sent only until Sunday night of its week
//  - once sent, it cannot be changed
// Unfinished answers are kept by the server as a draft (PUT merges them).

const REVIEW = QUESTIONS.length; // the last screen: check and send
const AUTOSAVE_AFTER_MS = 1500;

const refusalText = (e) => String(e?.response?.data?.message || '');
const isAlreadySent = (e) => /already submitted/i.test(refusalText(e));
const isWeekClosed = (e) => /locked|week has ended/i.test(refusalText(e));

// A quiet line under the answer box: how much more is needed, never an error.
const Progress = ({ text }) => {
  const letters = lettersIn(text);
  if (letters >= MIN_LETTERS) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.75 }}>
        <Check sx={{ fontSize: 16, color: 'success.main' }} />
        <Typography variant="body2" sx={{ color: 'success.main' }}>That is enough. You can add more if you like.</Typography>
      </Box>
    );
  }
  if (letters === 0) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
        About {linesFor(MIN_LETTERS)} lines is enough. Speaking for about a minute also works.
      </Typography>
    );
  }
  const left = MIN_LETTERS - letters;
  const lines = linesFor(left);
  return (
    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
      About {lines} more {lines === 1 ? 'line' : 'lines'} ({left} more {left === 1 ? 'letter' : 'letters'}).
    </Typography>
  );
};

const ReflectionEditor = ({ isoWeek, onSubmitted }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [answers, setAnswers] = useState(EMPTY_ANSWERS);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | error
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [closed, setClosed] = useState(false);

  const answersRef = useRef(answers);
  const dirtyRef = useRef(false);     // typed something the server does not have yet
  const finishedRef = useRef(false);  // sent or closed: nothing more to save
  const mountedRef = useRef(true);
  const queueRef = useRef(Promise.resolve(true));
  const weekRef = useRef(isoWeek);
  weekRef.current = isoWeek;

  const week = { isoWeek };
  const range = weekRange(week);
  const lastDay = lastDayLabel(week);

  // Open what was written earlier this week, if anything.
  useEffect(() => {
    if (!isoWeek) { setLoading(false); return undefined; }
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    const end = weekEndOf({ isoWeek });
    const weekOver = !!end && new Date() > end;
    finishedRef.current = weekOver;
    setClosed(weekOver);
    setSubmitted(false);
    peopleAPI.getReflection(isoWeek)
      .then((r) => {
        if (!active) return;
        const d = r.data?.data || r.data || {};
        const loaded = { ...EMPTY_ANSWERS };
        Object.keys(EMPTY_ANSWERS).forEach((k) => {
          if (typeof d.answers?.[k] === 'string') loaded[k] = d.answers[k];
        });
        answersRef.current = loaded;
        setAnswers(loaded);
        if (d.status === 'submitted') {
          finishedRef.current = true;
          setSubmitted(true);
        }
        // Carry on from the first answer that still needs more.
        const firstOpen = QUESTIONS.findIndex((q) => !isEnough(loaded[q.key]));
        setStep(firstOpen === -1 ? REVIEW : firstOpen);
      })
      .catch((e) => {
        if (!active) return;
        // 404 only means nothing has been written yet this week.
        if (e?.response?.status !== 404) setLoadFailed(true);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isoWeek, loadAttempt]);

  // Send what has been typed to the server. Saves run one after another.
  const saveNow = useCallback(() => {
    const run = async () => {
      if (!dirtyRef.current || finishedRef.current) return true;
      dirtyRef.current = false;
      const snapshot = answersRef.current;
      if (mountedRef.current) setSaveState('saving');
      try {
        await peopleAPI.saveReflection(weekRef.current, snapshot);
        if (mountedRef.current && !dirtyRef.current) setSaveState('saved');
        return true;
      } catch (e) {
        dirtyRef.current = true;
        if (!mountedRef.current) return false;
        if (isAlreadySent(e)) { finishedRef.current = true; setSubmitted(true); return false; }
        if (isWeekClosed(e)) { finishedRef.current = true; setClosed(true); return false; }
        setSaveState('error');
        return false;
      }
    };
    queueRef.current = queueRef.current.then(run, run);
    return queueRef.current;
  }, []);

  // Save a moment after the person stops typing.
  useEffect(() => {
    if (!dirtyRef.current) return undefined;
    const t = setTimeout(() => { saveNow(); }, AUTOSAVE_AFTER_MS);
    return () => clearTimeout(t);
  }, [answers, saveNow]);

  // Leaving the screen: save anything not saved yet.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (dirtyRef.current && !finishedRef.current && weekRef.current) {
        dirtyRef.current = false;
        peopleAPI.saveReflection(weekRef.current, answersRef.current).catch(() => {});
      }
    };
  }, []);

  const setAnswer = (key, value) => {
    dirtyRef.current = true;
    setAnswers((prev) => {
      const next = { ...prev, [key]: value };
      answersRef.current = next;
      return next;
    });
  };

  const addSpoken = (key, text) => {
    const before = answersRef.current[key] || '';
    setAnswer(key, `${before} ${text}`.trim());
  };

  const goTo = (next) => {
    saveNow();
    setStep(next);
  };

  const allEnough = QUESTIONS.every((q) => isEnough(answers[q.key]));

  const handleSubmit = async () => {
    if (!allEnough || submitting) return;
    setSubmitting(true);
    try {
      dirtyRef.current = true; // always save the latest words before sending
      const saved = await saveNow();
      if (!saved) {
        if (!finishedRef.current) {
          enqueueSnackbar('We could not save your weekly note, so it is not sent. Check your internet and try again.', { variant: 'error' });
        }
        return;
      }
      await peopleAPI.submitReflection(isoWeek);
      finishedRef.current = true;
      setSubmitted(true);
      enqueueSnackbar('Weekly note sent.', { variant: 'success' });
      onSubmitted?.();
    } catch (e) {
      if (isAlreadySent(e)) {
        finishedRef.current = true;
        setSubmitted(true);
      } else if (isWeekClosed(e)) {
        finishedRef.current = true;
        setClosed(true);
      } else if (e?.response?.status === 422 || /at least \d+ characters/i.test(refusalText(e))) {
        enqueueSnackbar(`Some answers are still too short. Each one needs about ${linesFor(MIN_LETTERS)} lines.`, { variant: 'warning' });
      } else {
        enqueueSnackbar('We could not send your weekly note. Your answers are saved. Check your internet and try again.', { variant: 'error' });
      }
    } finally {
      if (mountedRef.current) setSubmitting(false);
    }
  };

  if (loading) return <CircularProgress size={24} sx={{ display: 'block', mx: 'auto', my: 3 }} />;

  if (submitted) {
    return (
      <Alert severity="success">
        Your weekly note{range ? ` for ${range}` : ''} is sent. Your manager can read it now.
      </Alert>
    );
  }

  if (closed) {
    return (
      <Alert severity="info">
        The weekly note{range ? ` for ${range}` : ''} is closed.{lastDay ? ` It could be sent until ${lastDay}.` : ''}
      </Alert>
    );
  }

  if (loadFailed) {
    return (
      <Alert
        severity="warning"
        action={<Button color="inherit" size="small" onClick={() => setLoadAttempt((n) => n + 1)}>Try again</Button>}
      >
        We could not open your weekly note. Check your internet and try again.
      </Alert>
    );
  }

  const onReview = step === REVIEW;
  const current = onReview ? null : QUESTIONS[step];

  return (
    <Box sx={{ maxWidth: 640 }}>
      {/* What this is, for which dates, and by when */}
      <Typography variant="h6" sx={{ fontWeight: 700 }}>
        Weekly note{range ? ` for ${range}` : ''}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Five short questions about your week. Your manager reads your answers.
        {lastDay ? ` Send it by ${lastDay}.` : ''}
      </Typography>

      {/* Where you are */}
      <Box role="group" aria-label="Questions" sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 2.5 }}>
        {QUESTIONS.map((q, i) => {
          const enough = isEnough(answers[q.key]);
          return (
            <Chip
              key={q.key}
              label={i + 1}
              icon={enough ? <Check /> : undefined}
              onClick={() => goTo(i)}
              color={i === step ? 'primary' : enough ? 'success' : 'default'}
              variant={i === step ? 'filled' : 'outlined'}
              aria-label={`Question ${i + 1}: ${q.short}${enough ? ', enough written' : ''}`}
              aria-current={i === step ? 'step' : undefined}
            />
          );
        })}
        <Chip
          label="Send"
          onClick={() => goTo(REVIEW)}
          color={onReview ? 'primary' : 'default'}
          variant={onReview ? 'filled' : 'outlined'}
          aria-label="Check and send"
          aria-current={onReview ? 'step' : undefined}
        />
      </Box>

      {current && (
        <Box>
          <Typography variant="caption" color="text.secondary">
            Question {step + 1} of {QUESTIONS.length}
          </Typography>
          <Typography variant="h6" component="h3" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
            {current.question}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {current.hint}
          </Typography>

          <VoiceRecorder
            label="Speak your answer"
            onTranscript={(text) => addSpoken(current.key, text)}
            disabled={submitting}
          />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, mb: 0.75 }}>
            Or type it here, in your own words.
          </Typography>
          <TextField
            multiline
            minRows={5}
            fullWidth
            value={answers[current.key]}
            onChange={(e) => setAnswer(current.key, e.target.value)}
            onBlur={() => saveNow()}
            disabled={submitting}
            variant="outlined"
            inputProps={{ 'aria-label': current.question }}
          />
          <Progress text={answers[current.key]} />
        </Box>
      )}

      {onReview && (
        <Box>
          <Typography variant="h6" component="h3" sx={{ fontWeight: 600, mb: 1 }}>
            Check and send
          </Typography>
          {QUESTIONS.map((q, i) => {
            const enough = isEnough(answers[q.key]);
            const lines = linesFor(MIN_LETTERS - lettersIn(answers[q.key]));
            return (
              <Box
                key={q.key}
                sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}
              >
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{i + 1}. {q.question}</Typography>
                  <Typography variant="body2" sx={{ color: enough ? 'success.main' : 'text.secondary' }}>
                    {enough ? 'Enough written' : `Needs about ${lines} more ${lines === 1 ? 'line' : 'lines'}`}
                  </Typography>
                </Box>
                <Button size="small" onClick={() => goTo(i)} sx={{ textTransform: 'none', flexShrink: 0 }}>
                  {enough ? 'Change' : 'Write more'}
                </Button>
              </Box>
            );
          })}

          <Box sx={{ mt: 2.5 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>{OPTIONAL_QUESTION.question}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{OPTIONAL_QUESTION.hint}</Typography>
            <TextField
              multiline
              minRows={2}
              fullWidth
              value={answers.other}
              onChange={(e) => setAnswer('other', e.target.value)}
              onBlur={() => saveNow()}
              disabled={submitting}
              variant="outlined"
              size="small"
              inputProps={{ 'aria-label': OPTIONAL_QUESTION.question }}
            />
            <Box sx={{ mt: 1 }}>
              <VoiceRecorder onTranscript={(text) => addSpoken('other', text)} disabled={submitting} />
            </Box>
          </Box>

          <Typography variant="body2" color="text.secondary" sx={{ mt: 2.5 }}>
            {allEnough
              ? 'After you send it, you cannot change it.'
              : 'You can send it once all five answers have enough written.'}
          </Typography>
        </Box>
      )}

      <Divider sx={{ my: 2 }} />

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
        {/* Saving happens by itself; this line only says where it stands. */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }} aria-live="polite">
          {saveState === 'error' ? (
            <>
              <Typography variant="body2" color="warning.main">Not saved yet. Check your internet.</Typography>
              <Button size="small" onClick={() => saveNow()} sx={{ textTransform: 'none' }}>Save now</Button>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {saveState === 'saving' && 'Saving…'}
              {saveState === 'saved' && 'Saved. You can stop and finish later.'}
              {saveState === 'idle' && 'Your answers are saved as you write.'}
            </Typography>
          )}
        </Box>

        <Box sx={{ display: 'flex', gap: 1 }}>
          {step > 0 && (
            <Button startIcon={<ArrowBack />} onClick={() => goTo(step - 1)} disabled={submitting} sx={{ textTransform: 'none' }}>
              Back
            </Button>
          )}
          {!onReview && (
            <Button variant="contained" endIcon={<ArrowForward />} onClick={() => goTo(step + 1)} sx={{ textTransform: 'none' }}>
              {step === QUESTIONS.length - 1 ? 'Check and send' : 'Next question'}
            </Button>
          )}
          {onReview && (
            <Button
              variant="contained"
              startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <Send />}
              onClick={handleSubmit}
              disabled={!allEnough || submitting}
              sx={{ textTransform: 'none' }}
            >
              {submitting ? 'Sending…' : 'Send weekly note'}
            </Button>
          )}
        </Box>
      </Box>
    </Box>
  );
};

export default ReflectionEditor;
