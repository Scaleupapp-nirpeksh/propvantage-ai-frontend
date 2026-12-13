// File: src/components/kyc/kycUi.js
// Small shared pieces for identity checks. The words (labels, summaries,
// warnings) come from the server, so the website and the iPhone app say the same.
import React from 'react';
import { Chip } from '@mui/material';
import { CheckCircle, WarningAmber, Cancel, Info, HelpOutline } from '@mui/icons-material';

export const KIND_LABEL = {
  pan: 'PAN',
  gstin: 'GST number',
  aadhaar: 'Aadhaar',
  panAadhaarLink: 'PAN–Aadhaar link',
};

export const KIND_ORDER = ['pan', 'aadhaar', 'gstin', 'panAadhaarLink'];

const TONE = {
  success: { color: 'success', icon: CheckCircle },
  warning: { color: 'warning', icon: WarningAmber },
  error: { color: 'error', icon: Cancel },
  info: { color: 'info', icon: Info },
  default: { color: 'default', icon: HelpOutline },
};

export const toneOf = (result) => TONE[result?.tone] || TONE.default;

/** The result chip: "Checked ✓ name matches", "Name differs", "Not valid" … */
export const KycResultChip = ({ result, size = 'small' }) => {
  if (!result) return <Chip size={size} variant="outlined" label="Not checked" />;
  const { color, icon: Icon } = toneOf(result);
  return (
    <Chip
      size={size}
      color={color}
      variant={result.tone === 'success' ? 'filled' : 'outlined'}
      icon={<Icon />}
      label={result.stale ? `${result.label} (number changed — check again)` : result.label}
    />
  );
};

export const fmtWhen = (d) => {
  if (!d) return '';
  try {
    return new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
};

/** The server's plain message from an error, or a fallback. */
export const errorText = (err, fallback = 'Something went wrong. Please try again.') =>
  err?.response?.data?.message || err?.message || fallback;
