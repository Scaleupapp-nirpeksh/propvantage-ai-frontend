// File: src/pages/auth/RegisterPage.js
// Description: Professional registration page matching login design for PropVantage AI
// Version: 2.0 - Complete redesign with multi-step form and professional styling
// Location: src/pages/auth/RegisterPage.js

import React, { useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box,
  TextField,
  Button,
  Typography,
  Link,
  InputAdornment,
  IconButton,
  FormControlLabel,
  Checkbox,
  Alert,
  CircularProgress,
  Stepper,
  Step,
  StepLabel,
  MenuItem,
  Grid,
  Divider,
} from '@mui/material';
import {
  Visibility,
  VisibilityOff,
  Business,
  Person,
  Email,
  Lock,
  Phone,
  LocationOn,
  ArrowBack,
  ArrowForward,
  CheckCircle,
  PersonAdd,
  Language,
  AccountBalance,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';

import { useAuth } from '../../context/AuthContext';
import { externalDeveloperInviteAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';

// Multi-step form configuration
const steps = ['Your company', 'Your details', 'Check and create'];

// Organization types
const organizationTypes = [
  'Real Estate Developer',
  'Construction Company',
  'Property Consulting',
  'Real Estate Agency',
  'Architecture Firm',
  'Other',
];

// Countries list (simplified)
const countries = [
  'India',
  'United States',
  'United Kingdom',
  'Canada',
  'Australia',
  'Singapore',
  'UAE',
  'Other',
];

// Form validation utilities
const validateOrganizationStep = (data) => {
  const errors = {};

  if (!data.organizationName?.trim()) {
    errors.organizationName = 'Enter your company name';
  } else if (data.organizationName.trim().length < 2) {
    errors.organizationName = 'Company name needs 2 letters or more';
  }

  if (!data.organizationType) {
    errors.organizationType = 'Choose a type of company';
  }

  if (!data.city?.trim()) {
    errors.city = 'Enter the city';
  }

  if (!data.country?.trim()) {
    errors.country = 'Choose a country';
  }

  if (data.phone && !/^[+]?[1-9][\d]{0,15}$/.test(data.phone.replace(/\s/g, ''))) {
    errors.phone = 'This phone number does not look right';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};

const validateUserStep = (data) => {
  const errors = {};

  if (!data.firstName?.trim()) {
    errors.firstName = 'Enter your first name';
  } else if (data.firstName.trim().length < 2) {
    errors.firstName = 'First name needs 2 letters or more';
  }

  if (!data.lastName?.trim()) {
    errors.lastName = 'Enter your last name';
  } else if (data.lastName.trim().length < 2) {
    errors.lastName = 'Last name needs 2 letters or more';
  }

  if (!data.email?.trim()) {
    errors.email = 'Enter your email address';
  } else if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(data.email)) {
    errors.email = 'This email address does not look right';
  }

  if (!data.password) {
    errors.password = 'Enter a password';
  } else if (data.password.length < 8) {
    errors.password = 'Password needs 8 characters or more';
  } else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(data.password)) {
    errors.password = 'Password needs a capital letter, a small letter and a number';
  }

  if (!data.confirmPassword) {
    errors.confirmPassword = 'Type the password again';
  } else if (data.password !== data.confirmPassword) {
    errors.confirmPassword = 'The two passwords are not the same';
  }

  if (!data.agreeToTerms) {
    errors.agreeToTerms = 'Tick the box to agree to the terms';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};

const RegisterPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('inviteToken') || '';
  const { register } = useAuth();
  const { enqueueSnackbar } = useSnackbar();

  // Form state
  const [activeStep, setActiveStep] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState({});

  // SP4: external-developer invite preview
  const [inviteInfo, setInviteInfo] = useState(null);     // { name, contact, city, projects, invitedByOrgName }
  const [inviteError, setInviteError] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);

  // Form data
  const [formData, setFormData] = useState({
    // Organization data
    organizationName: '',
    organizationType: '',
    city: '',
    country: '',
    phone: '',
    website: '',
    address: '',

    // User data
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phoneNumber: '',
    agreeToTerms: false,
    agreeToMarketing: false,
  });

  // SP4: lookup external-developer invite by token on mount
  useEffect(() => {
    if (!inviteToken) return;
    let cancelled = false;
    setInviteLoading(true);
    setInviteError('');
    externalDeveloperInviteAPI.lookup(inviteToken)
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data || res.data || {};
        const info = {
          name: data.name || '',
          contact: data.contact || {},
          city: data.city || '',
          projects: data.projects || [],
          invitedByOrgName: data.invitedByOrgName || '',
        };
        setInviteInfo(info);
        setFormData((prev) => ({
          ...prev,
          organizationName: prev.organizationName || info.name,
          organizationType: prev.organizationType || 'Real Estate Developer',
          city: prev.city || info.city,
          phone: prev.phone || info.contact?.phone || '',
          email: prev.email || info.contact?.email || '',
        }));
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err.response?.data?.message
          || (err.response?.status === 410
            ? 'This invite link was already used, or is too old.'
            : 'This invite link does not work.');
        setInviteError(msg);
      })
      .finally(() => { if (!cancelled) setInviteLoading(false); });
    return () => { cancelled = true; };
  }, [inviteToken]);

  // Handle input changes
  const handleInputChange = (field) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setFormData(prev => ({
      ...prev,
      [field]: value,
    }));

    // Clear field error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({
        ...prev,
        [field]: '',
      }));
    }
  };

  // Handle next step
  const handleNext = () => {
    if (activeStep === 0) {
      const validation = validateOrganizationStep(formData);
      if (!validation.isValid) {
        setErrors(validation.errors);
        return;
      }
    } else if (activeStep === 1) {
      const validation = validateUserStep(formData);
      if (!validation.isValid) {
        setErrors(validation.errors);
        return;
      }
    }

    setErrors({});
    setActiveStep(prev => prev + 1);
  };

  // Handle previous step
  const handleBack = () => {
    setActiveStep(prev => prev - 1);
    setErrors({});
  };

  // Handle form submission
  const handleSubmit = async () => {
    setIsLoading(true);
    setErrors({});

    try {
      // Prepare registration data
      const registrationData = {
        orgName: formData.organizationName,
        orgType: formData.organizationType,
        city: formData.city,
        country: formData.country,
        phone: formData.phone,
        website: formData.website,
        address: formData.address,
        firstName: formData.firstName,
        lastName: formData.lastName,
        email: formData.email,
        password: formData.password,
        phoneNumber: formData.phoneNumber,
      };

      // SP4: if invited from a CP's off-platform developer, attach claim token + force builder type
      if (inviteToken) {
        registrationData.type = 'builder';
        registrationData.externalDeveloperInviteToken = inviteToken;
      }

      const result = await register(registrationData);

      if (result.success) {
        enqueueSnackbar('Your account is ready. Welcome to PropVantage AI.', {
          variant: 'success',
        });

        // SP4: surface non-fatal claim failures
        if (result.claimWarning) {
          enqueueSnackbar(`Note: ${result.claimWarning}`, { variant: 'warning' });
        }

        // Redirect to dashboard
        navigate(result.redirectTo || '/dashboard');
      } else {
        throw new Error(result.error || 'We could not create your account. Check the details and try again.');
      }
    } catch (error) {
      console.error('Registration error:', error);
      enqueueSnackbar(error.message || serverReason(error, 'We could not create your account. Check the details and try again.'), {
        variant: 'error',
      });
      setErrors({ submit: error.message || serverReason(error, 'We could not create your account. Check the details and try again.') });
    } finally {
      setIsLoading(false);
    }
  };

  // Render organization step
  const renderOrganizationStep = () => (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <TextField
          fullWidth
          label="Company name"
          placeholder="Your company name"
          value={formData.organizationName}
          onChange={handleInputChange('organizationName')}
          error={!!errors.organizationName}
          helperText={errors.organizationName}
          disabled={isLoading}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Business color={errors.organizationName ? 'error' : 'action'} />
              </InputAdornment>
            ),
          }}
        />
      </Grid>

      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          select
          label="Type of company"
          value={formData.organizationType}
          onChange={handleInputChange('organizationType')}
          error={!!errors.organizationType}
          helperText={errors.organizationType}
          disabled={isLoading}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <AccountBalance color={errors.organizationType ? 'error' : 'action'} />
              </InputAdornment>
            ),
          }}
        >
          {organizationTypes.map((type) => (
            <MenuItem key={type} value={type}>
              {type}
            </MenuItem>
          ))}
        </TextField>
      </Grid>

      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          select
          label="Country"
          value={formData.country}
          onChange={handleInputChange('country')}
          error={!!errors.country}
          helperText={errors.country}
          disabled={isLoading}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Language color={errors.country ? 'error' : 'action'} />
              </InputAdornment>
            ),
          }}
        >
          {countries.map((country) => (
            <MenuItem key={country} value={country}>
              {country}
            </MenuItem>
          ))}
        </TextField>
      </Grid>

      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="City"
          placeholder="e.g., Mumbai"
          value={formData.city}
          onChange={handleInputChange('city')}
          error={!!errors.city}
          helperText={errors.city}
          disabled={isLoading}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <LocationOn color={errors.city ? 'error' : 'action'} />
              </InputAdornment>
            ),
          }}
        />
      </Grid>

      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="Phone number (you can skip)"
          placeholder="+1 234 567 8900"
          value={formData.phone}
          onChange={handleInputChange('phone')}
          error={!!errors.phone}
          helperText={errors.phone}
          disabled={isLoading}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Phone color={errors.phone ? 'error' : 'action'} />
              </InputAdornment>
            ),
          }}
        />
      </Grid>

      <Grid item xs={12}>
        <TextField
          fullWidth
          label="Website (you can skip)"
          placeholder="https://yourcompany.com"
          value={formData.website}
          onChange={handleInputChange('website')}
          disabled={isLoading}
        />
      </Grid>

      <Grid item xs={12}>
        <TextField
          fullWidth
          label="Address (you can skip)"
          placeholder="Full address"
          value={formData.address}
          onChange={handleInputChange('address')}
          disabled={isLoading}
          multiline
          rows={2}
        />
      </Grid>
    </Grid>
  );

  // Render user step
  const renderUserStep = () => (
    <Grid container spacing={3}>
      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="First name"
          placeholder="First name"
          value={formData.firstName}
          onChange={handleInputChange('firstName')}
          error={!!errors.firstName}
          helperText={errors.firstName}
          disabled={isLoading}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Person color={errors.firstName ? 'error' : 'action'} />
              </InputAdornment>
            ),
          }}
        />
      </Grid>

      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="Last name"
          placeholder="Last name"
          value={formData.lastName}
          onChange={handleInputChange('lastName')}
          error={!!errors.lastName}
          helperText={errors.lastName}
          disabled={isLoading}
        />
      </Grid>

      <Grid item xs={12}>
        <TextField
          fullWidth
          label="Email address"
          type="email"
          placeholder="you@company.com"
          value={formData.email}
          onChange={handleInputChange('email')}
          error={!!errors.email}
          helperText={errors.email}
          disabled={isLoading}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Email color={errors.email ? 'error' : 'action'} />
              </InputAdornment>
            ),
          }}
        />
      </Grid>

      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="Password"
          type={showPassword ? 'text' : 'password'}
          placeholder="Choose a password"
          value={formData.password}
          onChange={handleInputChange('password')}
          error={!!errors.password}
          helperText={errors.password || '8 or more characters, with a capital letter, a small letter and a number'}
          disabled={isLoading}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Lock color={errors.password ? 'error' : 'action'} />
              </InputAdornment>
            ),
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  onClick={() => setShowPassword(!showPassword)}
                  edge="end"
                  disabled={isLoading}
                >
                  {showPassword ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
        />
      </Grid>

      <Grid item xs={12} sm={6}>
        <TextField
          fullWidth
          label="Type the password again"
          type={showConfirmPassword ? 'text' : 'password'}
          placeholder="Same password again"
          value={formData.confirmPassword}
          onChange={handleInputChange('confirmPassword')}
          error={!!errors.confirmPassword}
          helperText={errors.confirmPassword}
          disabled={isLoading}
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  edge="end"
                  disabled={isLoading}
                >
                  {showConfirmPassword ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
        />
      </Grid>

      <Grid item xs={12}>
        <TextField
          fullWidth
          label="Phone number (you can skip)"
          placeholder="+1 234 567 8900"
          value={formData.phoneNumber}
          onChange={handleInputChange('phoneNumber')}
          disabled={isLoading}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Phone color="action" />
              </InputAdornment>
            ),
          }}
        />
      </Grid>

      <Grid item xs={12}>
        <FormControlLabel
          control={
            <Checkbox
              checked={formData.agreeToTerms}
              onChange={handleInputChange('agreeToTerms')}
              disabled={isLoading}
              color={errors.agreeToTerms ? 'error' : 'primary'}
            />
          }
          label={
            <Typography variant="body2" color={errors.agreeToTerms ? 'error' : 'text.secondary'}>
              I agree to the{' '}
              <Link href="#" sx={{ textDecoration: 'none' }}>
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link href="#" sx={{ textDecoration: 'none' }}>
                Privacy Policy
              </Link>
            </Typography>
          }
        />
        {errors.agreeToTerms && (
          <Typography variant="body2" color="error" sx={{ mt: 1, ml: 4 }}>
            {errors.agreeToTerms}
          </Typography>
        )}
      </Grid>

      <Grid item xs={12}>
        <FormControlLabel
          control={
            <Checkbox
              checked={formData.agreeToMarketing}
              onChange={handleInputChange('agreeToMarketing')}
              disabled={isLoading}
            />
          }
          label={
            <Typography variant="body2" color="text.secondary">
              Send me emails about what is new in PropVantage AI
            </Typography>
          }
        />
      </Grid>
    </Grid>
  );

  // Render confirmation step
  const renderConfirmationStep = () => (
    <Box sx={{ textAlign: 'center', py: 4 }}>
      <CheckCircle sx={{ fontSize: 64, color: 'success.main', mb: 2 }} />
      <Typography variant="h5" sx={{ fontWeight: 600, mb: 2 }}>
        Check and create
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        Company: <strong>{formData.organizationName}</strong>
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        Your name: <strong>{formData.firstName} {formData.lastName}</strong>
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Press "Create account" to finish.
      </Typography>
    </Box>
  );

  return (
    <Box>
      {/* Header */}
      <Box sx={{ textAlign: 'center', mb: 4 }}>
        <Typography sx={{ fontSize: '1.7rem', fontWeight: 800, letterSpacing: '-0.01em', color: '#fff', mb: 0.75 }}>
          Create your account
        </Typography>
        <Typography sx={{ fontSize: '0.95rem', color: 'rgba(255,255,255,0.74)' }}>
          A few short steps.
        </Typography>
      </Box>

      {/* SP4: External-developer invite banner */}
      {inviteToken && (
        <Box sx={{ mb: 3 }}>
          {inviteLoading && (
            <Alert severity="info">Checking your invite…</Alert>
          )}
          {!inviteLoading && inviteInfo && (
            <Alert severity="success">
              <strong>{inviteInfo.invitedByOrgName || 'A channel partner'}</strong> has invited you. When you finish signing up, you will be linked with them.
            </Alert>
          )}
          {!inviteLoading && inviteError && (
            <Alert severity="warning">{inviteError}</Alert>
          )}
        </Box>
      )}

      {/* Stepper */}
      <Stepper activeStep={activeStep} sx={{ mb: 4 }}>
        {steps.map((label) => (
          <Step key={label}>
            <StepLabel>{label}</StepLabel>
          </Step>
        ))}
      </Stepper>

      {/* Error Display */}
      {errors.submit && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {errors.submit}
        </Alert>
      )}

      {/* Form Content */}
      <Box sx={{ mb: 4 }}>
        {activeStep === 0 && renderOrganizationStep()}
        {activeStep === 1 && renderUserStep()}
        {activeStep === 2 && renderConfirmationStep()}
      </Box>

      {/* Navigation Buttons */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 3 }}>
        <Button
          onClick={handleBack}
          disabled={activeStep === 0 || isLoading}
          startIcon={<ArrowBack />}
          sx={{ visibility: activeStep === 0 ? 'hidden' : 'visible', color: 'rgba(255,255,255,0.8)' }}
        >
          Back
        </Button>

        {activeStep === steps.length - 1 ? (
          <Button
            variant="contained"
            onClick={handleSubmit}
            disabled={isLoading}
            startIcon={isLoading ? <CircularProgress size={20} color="inherit" /> : <CheckCircle />}
            sx={{ px: 4, py: 1.4, fontSize: '1rem', fontWeight: 700, borderRadius: '11px' }}
          >
            {isLoading ? 'Creating account...' : 'Create account'}
          </Button>
        ) : (
          <Button
            variant="contained"
            onClick={handleNext}
            disabled={isLoading}
            endIcon={<ArrowForward />}
            sx={{ px: 4, py: 1.4, fontSize: '1rem', fontWeight: 700, borderRadius: '11px' }}
          >
            Next
          </Button>
        )}
      </Box>

      {/* Login Link */}
      <Divider sx={{ mb: 3 }}>
        <Typography sx={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.6)' }}>
          Already have an account?
        </Typography>
      </Divider>

      <Button
        component={RouterLink}
        to="/login"
        variant="outlined"
        fullWidth
        startIcon={<PersonAdd />}
        sx={{ py: 1.2, fontWeight: 600, borderRadius: '11px' }}
      >
        Sign in
      </Button>
    </Box>
  );
};

export default RegisterPage;