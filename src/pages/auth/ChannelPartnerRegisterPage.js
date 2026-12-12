// File: src/pages/auth/ChannelPartnerRegisterPage.js
// Sign up as a channel partner firm. With ?inviteToken=&cpId= the person came
// from a developer's invite: the invite is looked up, the form is filled from
// it, and after sign-up the invite is accepted so the partnership starts.
//
// Server rules for an invite (utils/cpInvite.js): it is tied to the invited
// email or phone, works for 14 days, and works once. So the email is locked to
// the invited one, and a failed lookup or a failed acceptance is told to the
// person in the server's own words.

import React, { useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box, TextField, MenuItem, Button, Typography, Alert, CircularProgress, Grid, Link, Divider,
} from '@mui/material';
import { useAuth } from '../../context/AuthContext';
import { CP_CATEGORY_OPTIONS } from '../../constants/channelPartnerCategories';
import { partnershipAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';
import { writeInviteClaim } from '../../components/cp-portal/inviteClaimNotice';

const EMPTY_FORM = {
  orgName: '', category: '', reraRegistrationNumber: '', country: 'India', city: '',
  firstName: '', lastName: '', email: '', password: '',
};
const SIGN_UP_FAILED = 'We could not create your account. Check the details and try again.';

// While the account is being created the app shows a "signing you in" screen
// in place of this page, and brings the page back if sign-up fails. What the
// person typed (never the password) and the reason are held here meanwhile, so
// they are not lost. Cleared on success.
let heldForm = null;
let heldError = '';

// A reason worth showing, or our own sentence when it is technical.
const plainSignUpError = (text) => (
  typeof text === 'string' && text.trim() && !/status code|network|timeout|ECONN|undefined|null/i.test(text)
    ? text.trim() : SIGN_UP_FAILED);

const ChannelPartnerRegisterPage = () => {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('inviteToken');
  const cpId = searchParams.get('cpId');
  const hasInvite = Boolean(inviteToken && cpId);

  const [form, setForm] = useState(() => ({ ...EMPTY_FORM, ...(heldForm || {}) }));
  const [error, setError] = useState(() => heldError);
  const [loading, setLoading] = useState(false);

  // Off-platform invite state
  const [inviteLoading, setInviteLoading] = useState(hasInvite);
  const [inviteInfo, setInviteInfo] = useState(null); // { developerName, firmName, email, category }
  const [inviteWarning, setInviteWarning] = useState('');
  // The invite is usable only when the server confirmed it. Its email is then
  // the only one that can accept it, so the email box is locked.
  const inviteOpen = Boolean(inviteInfo);
  const emailLocked = Boolean(inviteInfo?.email);

  useEffect(() => { heldError = ''; }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // On mount, if invite params are present, look up the invite and pre-fill.
  useEffect(() => {
    if (!hasInvite) return;
    let cancelled = false;
    setInviteLoading(true);
    partnershipAPI.getOffPlatformInvite(cpId, inviteToken)
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data || {};
        setInviteInfo(data);
        setForm((f) => ({
          ...f,
          orgName: f.orgName || data.firmName || '',
          // The invite works only for the email it was sent to.
          email: data.email || f.email,
          category: f.category || data.category || '',
        }));
      })
      .catch((err) => {
        if (cancelled) return;
        // Expired, already used, or not found — the server says which.
        setInviteWarning(serverReason(
          err,
          'We could not open this invitation. Check the link, or ask the developer to send it again.',
        ));
      })
      .finally(() => {
        if (!cancelled) setInviteLoading(false);
      });
    return () => { cancelled = true; };
  }, [hasInvite, cpId, inviteToken]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const required = ['orgName', 'category', 'reraRegistrationNumber', 'country', 'city',
      'firstName', 'lastName', 'email', 'password'];
    for (const k of required) {
      if (!String(form[k]).trim()) { setError('Fill in every box.'); return; }
    }
    setLoading(true);
    const { password: _password, ...withoutPassword } = form;
    heldForm = withoutPassword;
    heldError = '';
    const developerName = inviteInfo?.developerName || 'the developer';
    // The dashboard shows how accepting the invite went (see inviteClaimNotice.js).
    if (inviteOpen) writeInviteClaim({ state: 'pending', developerName });
    try {
      const result = await register({ ...form, type: 'channel_partner' });
      if (result?.success) {
        heldForm = null;
        // The account exists from here on. Accept the developer's invite; if
        // that fails the person is told why and what to do, on the dashboard.
        if (inviteOpen) {
          try {
            await partnershipAPI.claimInvite({ channelPartnerId: cpId, token: inviteToken });
            writeInviteClaim({ state: 'joined', developerName });
          } catch (claimErr) {
            writeInviteClaim({
              state: 'failed',
              developerName,
              message: serverReason(claimErr, 'The invitation could not be accepted.'),
            });
          }
        }
        navigate('/partner/dashboard');
      } else {
        if (inviteOpen) writeInviteClaim(null);
        heldError = plainSignUpError(result?.error);
        setError(heldError);
      }
    } catch (err) {
      if (inviteOpen) writeInviteClaim(null);
      heldError = serverReason(err, SIGN_UP_FAILED);
      setError(heldError);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box component="form" onSubmit={submit}>
      <Box sx={{ textAlign: 'center', mb: 4 }}>
        <Typography sx={{ fontSize: '1.7rem', fontWeight: 800, letterSpacing: '-0.01em', color: '#fff', mb: 0.75 }}>
          Sign up as a channel partner
        </Typography>
        <Typography sx={{ fontSize: '0.95rem', color: 'rgba(255,255,255,0.74)' }}>
          Create your channel partner account in one step.
        </Typography>
      </Box>

      {inviteLoading && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <CircularProgress size={20} />
          <Typography variant="body2" color="text.secondary">
            Checking your invite…
          </Typography>
        </Box>
      )}
      {inviteInfo && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {inviteInfo.developerName} has invited you to join PropVantage as their channel partner.
          {inviteInfo.expiresAt
            ? ` This invitation works until ${new Date(inviteInfo.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}, and only once.`
            : ''}
        </Alert>
      )}
      {inviteWarning && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {inviteWarning}
          {' '}You can still create your account below; you will not be linked to the developer until they invite you again.
        </Alert>
      )}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={2}>
        <Grid item xs={12}>
          <TextField fullWidth label="Firm name" value={form.orgName} onChange={set('orgName')} disabled={loading} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth select label="Type of firm" value={form.category} onChange={set('category')} disabled={loading}>
            {CP_CATEGORY_OPTIONS.map((c) => <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>)}
          </TextField>
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="RERA number"
            value={form.reraRegistrationNumber} onChange={set('reraRegistrationNumber')} disabled={loading} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="Country" value={form.country} onChange={set('country')} disabled={loading} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="City" value={form.city} onChange={set('city')} disabled={loading} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="Your first name" value={form.firstName} onChange={set('firstName')} disabled={loading} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="Your last name" value={form.lastName} onChange={set('lastName')} disabled={loading} />
        </Grid>
        <Grid item xs={12}>
          <TextField fullWidth label="Email" type="email" value={form.email} onChange={set('email')}
            disabled={loading} autoComplete="email"
            InputProps={{ readOnly: emailLocked }}
            helperText={emailLocked
              ? 'The invitation was sent to this email, so it cannot be changed here. To use another email, ask the developer to invite that one.'
              : ''} />
        </Grid>
        <Grid item xs={12}>
          <TextField fullWidth label="Password" type="password" value={form.password} onChange={set('password')} disabled={loading} autoComplete="new-password" />
        </Grid>
      </Grid>
      <Button type="submit" fullWidth variant="contained" size="large" disabled={loading}
        startIcon={loading ? <CircularProgress size={20} color="inherit" /> : null}
        sx={{ mt: 3, py: 1.3, fontWeight: 700, borderRadius: '11px' }}>
        {loading ? 'Creating account…' : 'Create channel partner account'}
      </Button>

      <Divider sx={{ my: 3 }}>
        <Typography sx={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.6)' }}>
          Already have an account?
        </Typography>
      </Divider>
      <Box sx={{ textAlign: 'center' }}>
        <Link component={RouterLink} to="/login" sx={{ fontWeight: 700, textDecoration: 'none' }}>
          Sign in
        </Link>
      </Box>
    </Box>
  );
};

export default ChannelPartnerRegisterPage;
