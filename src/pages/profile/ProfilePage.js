// File: src/pages/profile/ProfilePage.js
// The signed-in user's own profile: name, phone, and password change.
import React, { useEffect, useState } from 'react';
import {
  Box, Grid, Paper, Typography, TextField, Button, Stack, Chip, Alert,
  InputAdornment, IconButton,
} from '@mui/material';
import { Person, CheckCircle, RadioButtonUnchecked, Visibility, VisibilityOff, CalendarMonth } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { useAuth } from '../../context/AuthContext';
import { authAPI, userAPI } from '../../services/api';
import { PageHeader } from '../../components/common';
import { FormSkeleton } from '../../components/common/LoadingSkeleton';
import { PASSWORD_RULES, passwordMeetsRules, apiErrorMessage } from '../auth/authFormStyles';
import { serverReason } from '../../utils/plainError';

const cardSx = { p: 3, borderRadius: 2 };
const EMPTY_PASSWORDS = { currentPassword: '', newPassword: '', confirmPassword: '' };

const ProfilePage = () => {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { user, organization, updateUser, logout, checkPerm } = useAuth();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ firstName: '', lastName: '', phoneNumber: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState(EMPTY_PASSWORDS);
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await userAPI.getCurrentUserProfile();
        const data = res.data?.data?.user || res.data?.data || {};
        if (cancelled) return;
        setProfile(data);
        setForm({
          firstName: data.firstName || '',
          lastName: data.lastName || '',
          phoneNumber: data.phoneNumber || '',
        });
      } catch (error) {
        if (!cancelled) setLoadError(apiErrorMessage(error, 'We could not load your profile. Check your internet and try again.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const profileChanged = profile && (
    form.firstName.trim() !== (profile.firstName || '') ||
    form.lastName.trim() !== (profile.lastName || '') ||
    form.phoneNumber.trim() !== (profile.phoneNumber || '')
  );
  const profileValid = form.firstName.trim() && form.lastName.trim();

  const handleSaveProfile = async () => {
    try {
      setSavingProfile(true);
      const payload = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phoneNumber: form.phoneNumber.trim(),
      };
      await userAPI.updateCurrentUserProfile(payload);
      setProfile((prev) => ({ ...prev, ...payload }));
      updateUser(payload); // keeps the name in the top bar in step
      enqueueSnackbar('Profile saved', { variant: 'success' });
    } catch (error) {
      enqueueSnackbar(apiErrorMessage(error, serverReason(error, 'We could not save your profile. Try again.')), { variant: 'error' });
    } finally {
      setSavingProfile(false);
    }
  };

  const passwordsMatch = passwords.newPassword === passwords.confirmPassword;
  const passwordValid =
    passwords.currentPassword &&
    passwordMeetsRules(passwords.newPassword) &&
    passwordsMatch &&
    passwords.newPassword !== passwords.currentPassword;

  const handleChangePassword = async () => {
    if (!passwordValid) return;
    try {
      setSavingPassword(true);
      setPasswordError('');
      await authAPI.changePassword(passwords.currentPassword, passwords.newPassword);
      setPasswords(EMPTY_PASSWORDS);
      enqueueSnackbar('Password changed. Please sign in with your new password.', { variant: 'success' });
      // The server has signed out every session, this one included.
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
      setPasswordError(apiErrorMessage(error, serverReason(error, 'We could not change your password. Try again.')));
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) {
    return (
      <Box>
        <PageHeader title="My profile" icon={Person} loading />
        <FormSkeleton />
      </Box>
    );
  }

  const roleName = profile?.roleRef?.name || profile?.role || user?.role || '—';
  const orgName = profile?.organization?.name || organization?.name || '—';
  const passwordField = (key, label, extra = {}) => (
    <TextField
      fullWidth
      label={label}
      type={showPasswords ? 'text' : 'password'}
      value={passwords[key]}
      onChange={(e) => setPasswords((prev) => ({ ...prev, [key]: e.target.value }))}
      autoComplete={key === 'currentPassword' ? 'current-password' : 'new-password'}
      {...extra}
    />
  );

  return (
    <Box>
      <PageHeader title="My profile" subtitle="Your details and password" icon={Person} />

      {loadError && <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>}

      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Paper variant="outlined" sx={cardSx}>
            <Typography variant="h6" fontWeight={700} gutterBottom>Your details</Typography>
            <Stack spacing={2} sx={{ mt: 2 }}>
              <TextField
                fullWidth required label="First name" value={form.firstName}
                onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))}
              />
              <TextField
                fullWidth required label="Last name" value={form.lastName}
                onChange={(e) => setForm((prev) => ({ ...prev, lastName: e.target.value }))}
              />
              <TextField
                fullWidth label="Phone number" value={form.phoneNumber}
                onChange={(e) => setForm((prev) => ({ ...prev, phoneNumber: e.target.value }))}
              />
              <TextField
                fullWidth label="Email" value={profile?.email || user?.email || ''} disabled
                helperText="You sign in with this email. Ask your admin to change it."
              />
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                <Chip label={`Role: ${roleName}`} size="small" />
                <Chip label={`Organisation: ${orgName}`} size="small" />
              </Stack>
              <Box>
                <Button
                  variant="contained"
                  onClick={handleSaveProfile}
                  disabled={!profileChanged || !profileValid || savingProfile || !profile}
                  sx={{ textTransform: 'none' }}
                >
                  {savingProfile ? 'Saving…' : 'Save changes'}
                </Button>
              </Box>
            </Stack>
          </Paper>
        </Grid>

        <Grid item xs={12} md={6}>
          <Paper variant="outlined" sx={cardSx}>
            <Typography variant="h6" fontWeight={700} gutterBottom>Change password</Typography>
            <Typography variant="body2" color="text.secondary">
              After changing it you will be signed out on every device and asked to sign in again.
            </Typography>
            <Stack spacing={2} sx={{ mt: 2 }}>
              {passwordError && <Alert severity="error">{passwordError}</Alert>}
              {passwordField('currentPassword', 'Current password', {
                InputProps: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        edge="end"
                        onClick={() => setShowPasswords((v) => !v)}
                        aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                      >
                        {showPasswords ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              })}
              {passwordField('newPassword', 'New password', {
                error: Boolean(passwords.newPassword) && passwords.newPassword === passwords.currentPassword,
                helperText: passwords.newPassword && passwords.newPassword === passwords.currentPassword
                  ? 'Choose a password that is not your current one.' : undefined,
              })}
              <Box>
                {PASSWORD_RULES.map((rule) => {
                  const ok = rule.test(passwords.newPassword);
                  return (
                    <Stack key={rule.id} direction="row" spacing={1} alignItems="center" sx={{ py: 0.25 }}>
                      {ok
                        ? <CheckCircle sx={{ fontSize: 16 }} color="success" />
                        : <RadioButtonUnchecked sx={{ fontSize: 16 }} color="disabled" />}
                      <Typography variant="caption" color={ok ? 'success.main' : 'text.secondary'}>
                        {rule.label}
                      </Typography>
                    </Stack>
                  );
                })}
              </Box>
              {passwordField('confirmPassword', 'Type new password again', {
                error: Boolean(passwords.confirmPassword) && !passwordsMatch,
                helperText: passwords.confirmPassword && !passwordsMatch ? 'Passwords do not match.' : undefined,
              })}
              <Box>
                <Button
                  variant="contained"
                  onClick={handleChangePassword}
                  disabled={!passwordValid || savingPassword}
                  sx={{ textTransform: 'none' }}
                >
                  {savingPassword ? 'Changing…' : 'Change password'}
                </Button>
              </Box>
            </Stack>
          </Paper>
        </Grid>

        {checkPerm && checkPerm('calendar:feed') && (
          <Grid item xs={12}>
            <Paper variant="outlined" sx={cardSx}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
                <Box>
                  <Typography variant="h6" fontWeight={700} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CalendarMonth color="primary" /> Calendar
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    See your site visits, follow-ups, tasks and payment dues in Google Calendar, Outlook or your iPhone.
                  </Typography>
                </Box>
                <Button variant="outlined" onClick={() => navigate('/profile/calendar')} sx={{ textTransform: 'none', flexShrink: 0 }}>
                  Set up my calendar
                </Button>
              </Stack>
            </Paper>
          </Grid>
        )}
      </Grid>
    </Box>
  );
};

export default ProfilePage;
