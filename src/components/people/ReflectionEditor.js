import React, { useState, useEffect, useCallback } from 'react';
import {
  Box, TextField, Button, Typography, Chip, Alert, CircularProgress, Divider,
} from '@mui/material';
import { Save, Send } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { peopleAPI } from '../../services/api';
import VoiceRecorder from './VoiceRecorder';
import { serverReason } from '../../utils/plainError';

const MIN_CHARS = 500;

const PROMPTS = [
  { key: 'wins',            label: 'What went well this week',    placeholder: 'What went well? What are you happy about?' },
  { key: 'areasToImprove',  label: 'What could be better',        placeholder: 'What could you have done better? Where was it hard?' },
  { key: 'dislikes',        label: 'What slowed you down',        placeholder: 'What got in your way or annoyed you this week?' },
  { key: 'achievements',    label: 'What you finished',           placeholder: 'Bookings made, site visits done, work completed.' },
  { key: 'plansNextWeek',   label: 'Plan for next week',          placeholder: 'What will you work on next week?' },
];

const ReflectionEditor = ({ isoWeek, onSubmitted }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [answers, setAnswers] = useState({
    wins: '', areasToImprove: '', dislikes: '', achievements: '', plansNextWeek: '', other: '',
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [focusedKey, setFocusedKey] = useState(null);
  const [submitted, setSubmitted] = useState(false);

  // Load existing draft
  useEffect(() => {
    if (!isoWeek) return;
    setLoading(true);
    peopleAPI.getReflection(isoWeek)
      .then(r => {
        const d = r.data?.data || r.data || {};
        if (d.answers) setAnswers(prev => ({ ...prev, ...d.answers }));
        if (d.status === 'submitted') setSubmitted(true);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isoWeek]);

  const handleChange = (key, value) => {
    setAnswers(prev => ({ ...prev, [key]: value }));
  };

  const handleVoiceTranscript = (text) => {
    if (!focusedKey) return;
    setAnswers(prev => ({ ...prev, [focusedKey]: (prev[focusedKey] + ' ' + text).trim() }));
  };

  const allFiveMet = PROMPTS.every(p => (answers[p.key] || '').length >= MIN_CHARS);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      await peopleAPI.saveReflection(isoWeek, answers);
      enqueueSnackbar('Saved. You can finish it later.', { variant: 'success' });
    } catch (e) {
      enqueueSnackbar(serverReason(e, 'We could not save your weekly note. Check your internet and try again.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  }, [isoWeek, answers, enqueueSnackbar]);

  const handleSubmit = async () => {
    if (!allFiveMet) return;
    setSubmitting(true);
    try {
      await peopleAPI.saveReflection(isoWeek, answers);
      await peopleAPI.submitReflection(isoWeek);
      setSubmitted(true);
      enqueueSnackbar('Weekly note sent.', { variant: 'success' });
      onSubmitted?.();
    } catch (e) {
      enqueueSnackbar(serverReason(e, 'We could not send your weekly note. Check your internet and try again.'), { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <CircularProgress size={24} sx={{ display: 'block', mx: 'auto', my: 3 }} />;
  if (submitted) return <Alert severity="success">Your weekly note for this week is sent.</Alert>;

  return (
    <Box>
      {!allFiveMet && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Write at least {MIN_CHARS} letters for each answer. You can tap the mic and speak instead of typing.
        </Alert>
      )}
      {PROMPTS.map(({ key, label, placeholder }) => {
        const len = (answers[key] || '').length;
        const met = len >= MIN_CHARS;
        return (
          <Box key={key} sx={{ mb: 2.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{label}</Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <VoiceRecorder onTranscript={handleVoiceTranscript} disabled={submitted} />
                <Chip
                  label={`${len}/${MIN_CHARS}`}
                  size="small"
                  color={met ? 'success' : 'default'}
                  variant={met ? 'filled' : 'outlined'}
                  sx={{ height: 20, fontSize: '0.625rem' }}
                />
              </Box>
            </Box>
            <TextField
              multiline
              minRows={4}
              fullWidth
              placeholder={placeholder}
              value={answers[key]}
              onChange={e => handleChange(key, e.target.value)}
              onFocus={() => setFocusedKey(key)}
              disabled={submitted}
              variant="outlined"
              size="small"
              error={len > 0 && !met}
              helperText={len > 0 && !met ? `${MIN_CHARS - len} more letters needed` : ''}
            />
          </Box>
        );
      })}
      {/* Optional field */}
      <Box sx={{ mb: 2.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>Anything else (optional)</Typography>
          <VoiceRecorder onTranscript={handleVoiceTranscript} disabled={submitted} />
        </Box>
        <TextField
          multiline
          minRows={3}
          fullWidth
          placeholder="Anything else you want to say"
          value={answers.other}
          onChange={e => handleChange('other', e.target.value)}
          onFocus={() => setFocusedKey('other')}
          disabled={submitted}
          variant="outlined"
          size="small"
        />
      </Box>
      <Divider sx={{ my: 2 }} />
      <Box sx={{ display: 'flex', gap: 1.5, justifyContent: 'flex-end' }}>
        <Button startIcon={<Save />} onClick={handleSave} disabled={saving || submitted} variant="outlined">
          {saving ? 'Saving…' : 'Save for later'}
        </Button>
        <Button
          startIcon={submitting ? <CircularProgress size={16} /> : <Send />}
          onClick={handleSubmit}
          disabled={!allFiveMet || submitting || submitted}
          variant="contained"
        >
          {submitting ? 'Sending…' : 'Send weekly note'}
        </Button>
      </Box>
    </Box>
  );
};

export default ReflectionEditor;
