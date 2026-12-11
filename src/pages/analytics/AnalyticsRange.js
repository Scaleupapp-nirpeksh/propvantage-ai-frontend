// File: src/pages/analytics/AnalyticsRange.js
// Description: Period picker and money/percent formatting shared by the channel partner,
//   lead quality and commission tabs. The values are the ones the server understands.

import React from 'react';
import { TextField, MenuItem } from '@mui/material';

export const RANGES = [
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '6m', label: 'Last 6 months' },
  { value: '12m', label: 'Last 12 months' },
  { value: 'ytd', label: 'This year so far' },
  { value: 'all', label: 'All time' },
];

export const rangeLabel = (value) => (RANGES.find((r) => r.value === value)?.label || '').toLowerCase();

export const RangeSelect = ({ value, onChange }) => (
  <TextField select size="small" label="Period" value={value} onChange={(e) => onChange(e.target.value)} sx={{ minWidth: 180 }}>
    {RANGES.map((r) => <MenuItem key={r.value} value={r.value}>{r.label}</MenuItem>)}
  </TextField>
);

export const fmtMoneyIN = (v) => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—';
  if (v >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `₹${(v / 1e5).toFixed(2)} L`;
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
};

export const fmtPct = (frac) => (typeof frac === 'number' ? `${Math.round(frac * 100)}%` : '—');

// Scores come from the server as 0–1; they are shown out of 100.
export const fmtScore = (score) => (typeof score === 'number' ? Math.round(score * 100) : '—');
