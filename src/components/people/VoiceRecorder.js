import React, { useState, useRef } from 'react';
import { Box, Button, IconButton, Typography, CircularProgress, Tooltip } from '@mui/material';
import { Mic, Stop } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { peopleAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';

// Records the person speaking and hands back the words as text.
// With a `label` it shows a full button ("Speak your answer"); without one,
// a small mic icon.
const VoiceRecorder = ({ onTranscript, disabled, label }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      enqueueSnackbar('This browser cannot record your voice. Please type your answer.', { variant: 'warning' });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        setTranscribing(true);
        try {
          const res = await peopleAPI.transcribe(blob);
          const text = res.data?.text || res.data?.data?.text || '';
          if (text) onTranscript(text);
          else enqueueSnackbar('We could not hear anything. Try again.', { variant: 'warning' });
        } catch (err) {
          enqueueSnackbar(serverReason(err, 'We could not turn your voice into words. Try again or type it.'), { variant: 'error' });
        } finally {
          setTranscribing(false);
        }
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecording(true);
    } catch (err) {
      enqueueSnackbar('Allow the microphone in your browser, then try again.', { variant: 'error' });
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  if (transcribing) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: label ? 42 : undefined }}>
        <CircularProgress size={18} />
        <Typography variant={label ? 'body2' : 'caption'} color="text.secondary">Writing what you said…</Typography>
      </Box>
    );
  }

  if (label) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        <Button
          variant={recording ? 'contained' : 'outlined'}
          color={recording ? 'error' : 'primary'}
          size="large"
          disabled={disabled}
          startIcon={recording ? <Stop /> : <Mic />}
          onClick={recording ? stopRecording : startRecording}
          sx={{ textTransform: 'none', fontWeight: 600 }}
        >
          {recording ? 'Stop' : label}
        </Button>
        {recording && (
          <Typography variant="body2" color="text.secondary">
            Listening. Tap Stop when you finish.
          </Typography>
        )}
      </Box>
    );
  }

  return (
    <Tooltip title={recording ? 'Stop' : 'Speak instead of typing'}>
      <span>
        <IconButton
          size="small"
          color={recording ? 'error' : 'primary'}
          disabled={disabled}
          aria-label={recording ? 'Stop' : 'Speak instead of typing'}
          onClick={recording ? stopRecording : startRecording}
          sx={{ border: '1px solid', borderColor: recording ? 'error.main' : 'primary.main' }}
        >
          {recording ? <Stop sx={{ fontSize: 18 }} /> : <Mic sx={{ fontSize: 18 }} />}
        </IconButton>
      </span>
    </Tooltip>
  );
};

export default VoiceRecorder;
