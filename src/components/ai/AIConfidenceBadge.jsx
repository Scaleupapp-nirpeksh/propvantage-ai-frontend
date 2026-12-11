// File: src/components/ai/AIConfidenceBadge.jsx
// Description: SP5 — small chip rendering the validator's confidence level.

import React from 'react';
import { Chip, Tooltip } from '@mui/material';
import { AutoAwesome, AutoFixHigh, Warning, Info } from '@mui/icons-material';

const CONFIG = {
  high:     { color: 'success', label: 'Sure', icon: <AutoFixHigh sx={{ fontSize: 14 }} />, tip: 'Every point here was checked against your numbers.' },
  medium:   { color: 'info',    label: 'Fairly sure', icon: <AutoAwesome sx={{ fontSize: 14 }} />, tip: 'The points here were checked against your numbers.' },
  low:      { color: 'warning', label: 'Not sure', icon: <Info sx={{ fontSize: 14 }} />, tip: 'There is not much to go on yet, so treat this as a rough guide.' },
  fallback: { color: 'default', label: 'Basic summary', icon: <Warning sx={{ fontSize: 14 }} />, tip: 'A plain summary made straight from your numbers.' },
};

const AIConfidenceBadge = ({ level = 'medium' }) => {
  const c = CONFIG[level] || CONFIG.medium;
  return (
    <Tooltip title={c.tip} arrow>
      <Chip size="small" color={c.color} icon={c.icon} label={c.label} sx={{ height: 22, fontSize: '0.7rem' }} />
    </Tooltip>
  );
};

export default AIConfidenceBadge;
