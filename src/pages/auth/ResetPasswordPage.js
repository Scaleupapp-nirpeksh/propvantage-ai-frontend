// File: src/pages/auth/ResetPasswordPage.js
// Description: Choose a new password from an emailed reset link
//   (/reset-password?token=...). Rendered inside AuthLayout.

import React, { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import {
  Box,
  Typography,
  Link,
  TextField,
  Button,
  Alert,
  InputAdornment,
  IconButton,
  CircularProgress,
} from '@mui/material';
import {
  ArrowBack,
  LockOutlined,
  Visibility,
  VisibilityOff,
  CheckCircleOutline,
  RadioButtonUnchecked,
  TaskAltOutlined,
} from '@mui/icons-material';

import { authAPI } from '../../services/api';
import {
  labelSx,
  fieldSx,
  titleSx,
  subtitleSx,
  submitSx,
  backLinkSx,
  PASSWORD_RULES,
  passwordMeetsRules,
  apiErrorMessage,
} from './authFormStyles';
import { serverReason } from '../../utils/plainError';

const TOKEN_RE = /^[a-f0-9]{64}$/i;

const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();
  const tokenLooksValid = TOKEN_RE.test(token);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [linkExpired, setLinkExpired] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!passwordMeetsRules(password)) next.password = 'Password does not follow the rules below';
    if (confirm !== password) next.confirm = 'The two passwords are not the same';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setIsLoading(true);
    setSubmitError('');
    try {
      await authAPI.resetPassword(token, password);
      setDone(true);
    } catch (error) {
      const message = apiErrorMessage(error, serverReason(error, 'We could not change your password. Try again.'));
      if (error?.response?.status === 400 && /invalid|expired/i.test(message)) setLinkExpired(true);
      setSubmitError(message);
    } finally {
      setIsLoading(false);
    }
  };

  if (done) {
    return (
      <Box>
        <TaskAltOutlined sx={{ fontSize: 44, color: '#fff', mb: 1 }} />
        <Typography sx={titleSx}>Password changed</Typography>
        <Typography sx={subtitleSx}>
          Your password is changed and you are signed out everywhere. Sign in
          with your new password.
        </Typography>
        <Button component={RouterLink} to="/login" fullWidth variant="contained" size="large" disableElevation sx={submitSx}>
          Go to sign in
        </Button>
      </Box>
    );
  }

  if (!tokenLooksValid || linkExpired) {
    return (
      <Box>
        <Typography sx={titleSx}>This link does not work any more</Typography>
        <Typography sx={subtitleSx}>
          {tokenLooksValid
            ? 'This link is too old, or was already used.'
            : 'This link is not complete. Open the link from your email again, or ask for a new one.'}{' '}
          Each link works once, for 30 minutes.
        </Typography>
        <Button component={RouterLink} to="/forgot-password" fullWidth variant="contained" size="large" disableElevation sx={{ ...submitSx, mb: 2.5 }}>
          Send me a new link
        </Button>
        <Link component={RouterLink} to="/login" sx={backLinkSx}>
          <ArrowBack fontSize="small" /> Back to sign in
        </Link>
      </Box>
    );
  }

  const visibilityToggle = (
    <InputAdornment position="end">
      <IconButton
        onClick={() => setShowPassword((v) => !v)}
        edge="end"
        disabled={isLoading}
        size="small"
        aria-label={showPassword ? 'Hide password' : 'Show password'}
      >
        {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
      </IconButton>
    </InputAdornment>
  );

  return (
    <Box>
      <Typography sx={titleSx}>Choose a new password</Typography>
      <Typography sx={subtitleSx}>After the change you will be signed out everywhere.</Typography>

      {submitError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {submitError}
        </Alert>
      )}

      <Box component="form" onSubmit={handleSubmit} noValidate>
        <Box sx={{ mb: 1.25 }}>
          <Typography component="label" htmlFor="reset-password" sx={labelSx}>New password</Typography>
          <TextField
            id="reset-password"
            fullWidth
            autoFocus
            type={showPassword ? 'text' : 'password'}
            placeholder="Enter a new password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: '' }));
            }}
            error={!!errors.password}
            helperText={errors.password}
            disabled={isLoading}
            autoComplete="new-password"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <LockOutlined color={errors.password ? 'error' : 'action'} fontSize="small" />
                </InputAdornment>
              ),
              endAdornment: visibilityToggle,
            }}
            sx={fieldSx}
          />
        </Box>

        <Box sx={{ mb: 2 }}>
          {PASSWORD_RULES.map((rule) => {
            const ok = rule.test(password);
            const Icon = ok ? CheckCircleOutline : RadioButtonUnchecked;
            return (
              <Box key={rule.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.25 }}>
                <Icon sx={{ fontSize: 15, color: ok ? '#7ee2a8' : 'rgba(255,255,255,0.45)' }} />
                <Typography sx={{ fontSize: '0.78rem', color: ok ? '#d6f5e3' : 'rgba(255,255,255,0.68)' }}>
                  {rule.label}
                </Typography>
              </Box>
            );
          })}
        </Box>

        <Box sx={{ mb: 2.75 }}>
          <Typography component="label" htmlFor="reset-confirm" sx={labelSx}>Type the new password again</Typography>
          <TextField
            id="reset-confirm"
            fullWidth
            type={showPassword ? 'text' : 'password'}
            placeholder="Same password again"
            value={confirm}
            onChange={(e) => {
              setConfirm(e.target.value);
              if (errors.confirm) setErrors((prev) => ({ ...prev, confirm: '' }));
            }}
            error={!!errors.confirm}
            helperText={errors.confirm}
            disabled={isLoading}
            autoComplete="new-password"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <LockOutlined color={errors.confirm ? 'error' : 'action'} fontSize="small" />
                </InputAdornment>
              ),
            }}
            sx={fieldSx}
          />
        </Box>

        <Button
          type="submit"
          fullWidth
          variant="contained"
          size="large"
          disableElevation
          disabled={isLoading}
          startIcon={isLoading ? <CircularProgress size={18} color="inherit" /> : null}
          sx={{ ...submitSx, mb: 2.5 }}
        >
          {isLoading ? 'Saving...' : 'Save new password'}
        </Button>
      </Box>

      <Link component={RouterLink} to="/login" sx={backLinkSx}>
        <ArrowBack fontSize="small" /> Back to sign in
      </Link>
    </Box>
  );
};

export default ResetPasswordPage;
