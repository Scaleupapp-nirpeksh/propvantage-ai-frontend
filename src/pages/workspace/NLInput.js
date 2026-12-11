// src/pages/workspace/NLInput.js
import React, { useState } from 'react';
import { Box, TextField, Button, Alert, Typography, CircularProgress } from '@mui/material';
import { AutoAwesome } from '@mui/icons-material';
import { workspaceAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';

const NLInput = ({ module, onPlan }) => {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [clarification, setClarification] = useState(null);
  const [error, setError] = useState(null);

  const handleCompile = async () => {
    if (!text.trim()) return;
    setLoading(true);
    setClarification(null);
    setError(null);
    try {
      const res = await workspaceAPI.nlToQueryPlan(text.trim(), module);
      const data = res.data?.data || {};
      if (data.clarification) {
        setClarification(data.clarification);
      } else if (data.plan) {
        // Hand the compiled plan to the dialog; it switches to the Builder tab
        // so the user can review/edit ("here's the filter I built — edit it").
        onPlan({ ...data.plan, nlSource: text.trim() });
      } else {
        setError('We did not understand that. Try saying it another way.');
      }
    } catch (err) {
      setError(serverReason(err, 'We could not build this. Check your internet and try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Say what you want to see. We will set it up, and you can change it after.
      </Typography>
      <TextField
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="For example: leads where the channel partner has not followed up in 15 days"
        fullWidth
        multiline
        minRows={2}
        size="small"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleCompile();
        }}
      />
      <Box sx={{ mt: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Button
          variant="contained"
          startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <AutoAwesome />}
          onClick={handleCompile}
          disabled={loading || !text.trim()}
          sx={{ textTransform: 'none' }}
        >
          {loading ? 'Building…' : 'Build card'}
        </Button>
        <Typography variant="caption" color="text.disabled">⌘/Ctrl + Enter</Typography>
      </Box>

      {clarification && (
        <Alert severity="info" sx={{ mt: 2 }}>{clarification}</Alert>
      )}
      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>
      )}
    </Box>
  );
};

export default NLInput;
