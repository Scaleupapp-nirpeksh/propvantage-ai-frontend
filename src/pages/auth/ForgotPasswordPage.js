// File: src/pages/auth/ForgotPasswordPage.js
// Description: Request a password reset link. Rendered inside AuthLayout.
//   The confirmation is deliberately the same whether or not the email belongs
//   to an account, so the page cannot be used to discover who has one.

import React, { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Box,
  Typography,
  Link,
  TextField,
  Button,
  Alert,
  InputAdornment,
  CircularProgress,
} from '@mui/material';
import { ArrowBack, EmailOutlined, MarkEmailReadOutlined } from '@mui/icons-material';

import { authAPI } from '../../services/api';
import { labelSx, fieldSx, titleSx, subtitleSx, submitSx, backLinkSx, apiErrorMessage } from './authFormStyles';
import { serverReason } from '../../utils/plainError';

const EMAIL_RE = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;

const ForgotPasswordPage = () => {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sentTo, setSentTo] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    const value = email.trim();
    if (!value) return setFieldError('Enter your email address');
    if (!EMAIL_RE.test(value)) return setFieldError('This email address does not look right');

    setIsLoading(true);
    setSubmitError('');
    try {
      await authAPI.forgotPassword(value);
      setSentTo(value);
    } catch (error) {
      setSubmitError(apiErrorMessage(error, serverReason(error, 'We could not send the link. Try again.')));
    } finally {
      setIsLoading(false);
    }
    return undefined;
  };

  if (sentTo) {
    return (
      <Box>
        <MarkEmailReadOutlined sx={{ fontSize: 44, color: '#fff', mb: 1 }} />
        <Typography sx={titleSx}>Check your email</Typography>
        <Typography sx={subtitleSx}>
          If an account exists for <strong>{sentTo}</strong>, we have sent a link to reset the
          password. The link works once, for 30 minutes.
        </Typography>
        <Typography sx={{ ...subtitleSx, fontSize: '0.84rem' }}>
          No email? Look in your spam folder, or{' '}
          <Link component="button" type="button" onClick={() => setSentTo('')} sx={{ fontWeight: 600, verticalAlign: 'baseline' }}>
            try a different email
          </Link>
          .
        </Typography>
        <Link component={RouterLink} to="/login" sx={backLinkSx}>
          <ArrowBack fontSize="small" /> Back to sign in
        </Link>
      </Box>
    );
  }

  return (
    <Box>
      <Typography sx={titleSx}>Forgot password</Typography>
      <Typography sx={subtitleSx}>
        Enter the email you sign in with and we will send you a link to choose a new password.
      </Typography>

      {submitError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {submitError}
        </Alert>
      )}

      <Box component="form" onSubmit={handleSubmit} noValidate>
        <Box sx={{ mb: 2.75 }}>
          <Typography component="label" htmlFor="forgot-email" sx={labelSx}>Email address</Typography>
          <TextField
            id="forgot-email"
            fullWidth
            autoFocus
            type="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldError) setFieldError('');
            }}
            error={!!fieldError}
            helperText={fieldError}
            disabled={isLoading}
            autoComplete="email"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <EmailOutlined color={fieldError ? 'error' : 'action'} fontSize="small" />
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
          {isLoading ? 'Sending...' : 'Send reset link'}
        </Button>
      </Box>

      <Link component={RouterLink} to="/login" sx={backLinkSx}>
        <ArrowBack fontSize="small" /> Back to sign in
      </Link>
    </Box>
  );
};

export default ForgotPasswordPage;
