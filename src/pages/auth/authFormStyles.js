// File: src/pages/auth/authFormStyles.js
// Shared on-glass form styles for the forgot/reset password pages
// (same look as LoginPage's fields inside AuthLayout).

export const labelSx = {
  display: 'block',
  fontSize: '0.79rem',
  fontWeight: 600,
  color: 'rgba(255,255,255,0.9)',
  mb: 0.9,
};

export const fieldSx = {
  '& .MuiOutlinedInput-root': { bgcolor: '#fff', borderRadius: '11px', boxShadow: '0 3px 10px rgba(0,0,0,0.18)' },
  '& .MuiOutlinedInput-notchedOutline': { borderColor: 'transparent' },
  '& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'transparent' },
  '& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: 'primary.main', borderWidth: 2 },
  '& .MuiOutlinedInput-input': { color: '#16202b' },
  '& .MuiOutlinedInput-input::placeholder': { color: '#8a94a2', opacity: 1 },
  '& .MuiFormHelperText-root': { color: '#ffb4ab', ml: 0.25, mt: 0.75 },
};

export const titleSx = { fontSize: '1.5rem', fontWeight: 800, letterSpacing: '-0.01em', color: '#fff', mb: 0.5 };
export const subtitleSx = { fontSize: '0.92rem', color: 'rgba(255,255,255,0.74)', mb: 3, lineHeight: 1.6 };
export const submitSx = { py: 1.3, fontSize: '1rem', fontWeight: 700, borderRadius: '11px', boxShadow: '0 14px 28px rgba(30,136,229,0.4)' };
export const backLinkSx = { display: 'inline-flex', alignItems: 'center', gap: 0.5, fontWeight: 600, textDecoration: 'none' };

/** Same rules the backend enforces on reset and registration. */
export const PASSWORD_RULES = [
  { id: 'length', label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { id: 'upper', label: 'One uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { id: 'lower', label: 'One lowercase letter', test: (p) => /[a-z]/.test(p) },
  { id: 'digit', label: 'One number', test: (p) => /[0-9]/.test(p) },
  { id: 'special', label: 'One special character', test: (p) => /[!@#$%^&*(),.?":{}|<>]/.test(p) },
];

export const passwordMeetsRules = (password) => PASSWORD_RULES.every((r) => r.test(password || ''));

/** Pull a readable message out of an API error. */
export const apiErrorMessage = (error, fallback) => {
  if (error?.response?.status === 429) {
    return error.response.data?.message || 'Too many attempts. Please try again later.';
  }
  const raw = error?.response?.data?.message;
  if (raw) return String(raw).replace(/^Validation error:\s*/i, '');
  if (!error?.response) return 'Network error. Please check your connection and try again.';
  return fallback;
};
