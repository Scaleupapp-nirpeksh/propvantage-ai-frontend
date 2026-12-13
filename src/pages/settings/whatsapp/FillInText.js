// File: src/pages/settings/whatsapp/FillInText.js
// A message text box with "fill-in word" chips (tap one to add {buyer_name}
// where the cursor is) and a live preview filled with sample values.

import React, { useRef } from 'react';
import { Box, TextField, Typography, Chip, Stack, Alert } from '@mui/material';
import { fillSample, insertAt, BUBBLE_GREEN } from '../../../components/whatsapp/whatsappHelpers';

export const MAX_LENGTH = 1500;

const unknownWords = (text, known) => {
  const found = new Set();
  String(text || '').replace(/\{([a-z0-9_]+)\}/gi, (m, key) => {
    if (!known.has(key)) found.add(m);
    return m;
  });
  return [...found];
};

const FillInText = ({
  label,
  value,
  onChange,
  readOnly = false,
  disabled = false,
  words = [],
  allWords = [],
  sampleValues = {},
  showPreview = true,
  minRows = 5,
  inputLabel,
}) => {
  const inputRef = useRef(null);
  const known = new Set((allWords.length ? allWords : words).map((w) => w.key));
  const unknown = known.size ? unknownWords(value, known) : [];
  const length = String(value || '').length;
  const locked = readOnly || disabled;

  const addWord = (key) => {
    if (locked) return;
    const el = inputRef.current;
    const start = el && typeof el.selectionStart === 'number' ? el.selectionStart : undefined;
    const end = el && typeof el.selectionEnd === 'number' ? el.selectionEnd : undefined;
    const next = insertAt(value, `{${key}}`, start, end);
    onChange(next.value);
    // Put the cursor just after the added word.
    setTimeout(() => {
      const node = inputRef.current;
      if (node && typeof node.setSelectionRange === 'function') {
        node.focus();
        node.setSelectionRange(next.caret, next.caret);
      }
    }, 0);
  };

  return (
    <Stack spacing={1.25}>
      <TextField
        label={label}
        multiline
        minRows={minRows}
        fullWidth
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        inputRef={inputRef}
        disabled={disabled}
        InputProps={{ readOnly }}
        inputProps={{ 'aria-label': inputLabel || label, maxLength: MAX_LENGTH }}
        helperText={locked ? undefined : `${length} of ${MAX_LENGTH} letters`}
        error={length > MAX_LENGTH}
      />

      {!locked && words.length > 0 && (
        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
            Fill-in words. Tap one to add it where your cursor is. Each is filled in for every buyer.
          </Typography>
          <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
            {words.map((word) => (
              <Chip
                key={word.key}
                size="small"
                variant="outlined"
                color="primary"
                label={word.label}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => addWord(word.key)}
                aria-label={`Add ${word.label}`}
              />
            ))}
          </Stack>
        </Box>
      )}

      {!locked && unknown.length > 0 && (
        <Alert severity="warning">
          {`These words in curly brackets are not fill-in words, so they would be sent as they are: ${unknown.join(', ')}. Use the buttons above instead.`}
        </Alert>
      )}

      {showPreview && (
        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
            How it will look (with sample details)
          </Typography>
          <Box
            data-testid="wa-preview"
            sx={{
              bgcolor: BUBBLE_GREEN,
              color: '#111',
              borderRadius: 2,
              borderTopLeftRadius: 4,
              px: 1.5,
              py: 1,
              maxWidth: 520,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              fontSize: 14,
              boxShadow: '0 1px 1px rgba(0,0,0,0.12)',
              minHeight: 24,
            }}
          >
            {fillSample(value, sampleValues) || ' '}
          </Box>
        </Box>
      )}
    </Stack>
  );
};

export default FillInText;
