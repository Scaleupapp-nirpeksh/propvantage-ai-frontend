/**
 * File: src/pages/sales/EditSalePage.js
 * Description: Comprehensive sales edit page with complete functionality
 * Version: 1.0 - Full featured edit page with proper backend integration
 * Location: src/pages/sales/EditSalePage.js
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  Box,
  Grid,
  Card,
  CardContent,
  CardHeader,
  Typography,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  IconButton,
  Alert,
  CircularProgress,
  Stack,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogContentText,
  Snackbar,
  InputAdornment,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Tab,
  FormHelperText,
} from '@mui/material';
import {
  ArrowBack,
  Save,
  Refresh,
  ExpandMore,
  Calculate,
  Receipt,
  Person,
  Business,
  Home,
  CheckCircle,
  Info,
  AccountBalance,
  Assignment,
  Timeline,
  TrendingUp,
  Cancel,
} from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { salesAPI, pricingAPI } from '../../services/api';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import { serverReason } from '../../utils/plainError';

// Sale Status Options
const SALE_STATUSES = [
  { value: 'Booked', label: 'Booked', color: 'success' },
  { value: 'Confirmed', label: 'Confirmed', color: 'primary' },
  { value: 'In Progress', label: 'In progress', color: 'warning' },
  { value: 'Completed', label: 'Completed', color: 'success' },
  { value: 'Cancelled', label: 'Cancelled', color: 'error' },
  { value: 'On Hold', label: 'On hold', color: 'default' },
];

// Cost Component Categories
const COST_COMPONENT_CATEGORIES = [
  { id: 'primary', label: 'Main price', icon: <Home /> },
  { id: 'amenities', label: 'Amenities', icon: <Business /> },
  { id: 'development', label: 'Development charges', icon: <TrendingUp /> },
  { id: 'utilities', label: 'Utilities', icon: <AccountBalance /> },
  { id: 'legal', label: 'Legal and registration', icon: <Assignment /> },
  { id: 'taxes', label: 'Taxes', icon: <Receipt /> },
];

const EditSalePage = () => {
  const { saleId } = useParams(); // ✅ FIXED: Changed from 'id' to 'saleId' to match route definition
  const navigate = useNavigate();
  const location = useLocation();
  const { user, canAccess, checkPerm } = useAuth();

  // ALL HOOKS MUST BE AT THE TOP - BEFORE ANY CONDITIONAL RETURNS
  
  // State Management
  const [sale, setSale] = useState(null);
  const [originalSale, setOriginalSale] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [hasChanges, setHasChanges] = useState(false);
  const [activeTab, setActiveTab] = useState(0);

  // Form State
  const [formData, setFormData] = useState({
    status: '',
    discountPercentage: 0,
    discountAmount: 0,
    salePrice: 0,
    notes: '',
    costSheetSnapshot: null,
    paymentPlanSnapshot: null,
  });

  // Dialog States
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    action: null,
  });

  // Cost Sheet State
  const [costSheet, setCostSheet] = useState(null);
  const [regeneratingCostSheet, setRegeneratingCostSheet] = useState(false);
  const [costSheetModified, setCostSheetModified] = useState(false);

  // Validation State
  const [errors, setErrors] = useState({});

  // Load sale data
  const loadSale = useCallback(async () => {
    console.log('🔄 LoadSale called with saleId:', saleId);
    
    if (!saleId) {
      console.error('❌ No sale ID provided');
      setError('We could not tell which booking to open. Go back and open it from the list.');
      setLoading(false);
      return;
    }

    // Check if salesAPI exists
    if (!salesAPI || !salesAPI.getSale) {
      console.error('❌ salesAPI.getSale is not available');
      setError('We could not load this booking. Check your internet and try again.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');
      
      console.log('📞 Calling salesAPI.getSale with saleId:', saleId);
      const response = await salesAPI.getSale(saleId);
      console.log('📊 API Response:', response);
      
      // Handle different response structures
      let saleData = null;
      if (response.data?.success && response.data?.data) {
        saleData = response.data.data;
        console.log('✅ Using response.data.data structure');
      } else if (response.data && !response.data.success) {
        // Try direct response.data
        saleData = response.data;
        console.log('✅ Using direct response.data structure');
      } else {
        console.error('❌ Unexpected response structure:', response);
        setError('We could not load this booking. Check your internet and try again.');
        setLoading(false);
        return;
      }

      if (saleData && saleData._id) {
        console.log('✅ Sale data loaded:', saleData);
        setSale(saleData);
        setOriginalSale(JSON.parse(JSON.stringify(saleData))); // Deep copy for comparison
        
        // Initialize form data
        const formDataValues = {
          status: saleData.status || 'Booked',
          discountPercentage: saleData.discountPercentage || 0,
          discountAmount: saleData.discountAmount || 0,
          salePrice: saleData.salePrice || 0,
          notes: saleData.notes || '',
          costSheetSnapshot: saleData.costSheetSnapshot || null,
          paymentPlanSnapshot: saleData.paymentPlanSnapshot || null,
        };
        console.log('📝 Setting form data:', formDataValues);
        setFormData(formDataValues);

        // Set cost sheet
        if (saleData.costSheetSnapshot) {
          console.log('💰 Setting cost sheet:', saleData.costSheetSnapshot);
          setCostSheet(saleData.costSheetSnapshot);
        }

      } else {
        console.error('❌ Invalid sale data received:', saleData);
        setError('We could not find this booking. Go back and open it from the list.');
      }
    } catch (error) {
      console.error('❌ Error loading sale:', error);
      setError('We could not load this booking. Check your internet and try again.');
    } finally {
      console.log('🔚 Setting loading to false');
      setLoading(false);
    }
  }, [saleId]);

  // Load data on mount
  useEffect(() => {
    console.log('🎯 useEffect triggered with saleId:', saleId);
    if (saleId) {
      loadSale();
    } else {
      console.error('❌ No saleId provided to EditSalePage');
      setError('We could not tell which booking to open. Go back and open it from the list.');
      setLoading(false);
    }
  }, [saleId, loadSale]);

  // Add timeout for loading state
  useEffect(() => {
    if (loading) {
      const timeout = setTimeout(() => {
        console.warn('⚠️ Loading timeout reached');
        setError('This is taking too long. Check your internet and try again.');
        setLoading(false);
      }, 15000); // 15 second timeout

      return () => clearTimeout(timeout);
    }
  }, [loading]);

  // Track changes
  useEffect(() => {
    if (originalSale && sale) {
      const hasChanges = JSON.stringify(formData) !== JSON.stringify({
        status: originalSale.status || 'Booked',
        discountPercentage: originalSale.discountPercentage || 0,
        discountAmount: originalSale.discountAmount || 0,
        salePrice: originalSale.salePrice || 0,
        notes: originalSale.notes || '',
        costSheetSnapshot: originalSale.costSheetSnapshot || null,
        paymentPlanSnapshot: originalSale.paymentPlanSnapshot || null,
      });
      setHasChanges(hasChanges || costSheetModified);
    }
  }, [formData, originalSale, sale, costSheetModified]);

  // Check permissions
  const canEdit = canAccess && canAccess.salesPipeline ? canAccess.salesPipeline() : false;
  const canCancel = (checkPerm && checkPerm('sales:cancel')) || (user && (user.role === 'Business Head' || user.role === 'Sales Head' || user.role === 'Project Director'));

  // Debug logging  
  const allParams = useParams();
  console.log('🚀 EditSalePage mounted with:', { 
    saleId, 
    pathname: location.pathname,
    allParams,
    searchParams: location.search,
    salesAPI: !!salesAPI,
    getSale: !!salesAPI?.getSale
  });

  // CONDITIONAL RETURNS AFTER ALL HOOKS
  
  // Early return if no saleId - with better debugging
  if (!saleId) {
    console.error('❌ No saleId found in params:', { 
      allParams, 
      pathname: location.pathname,
      expectedFormat: '/sales/{saleId}/edit'
    });
    
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          We could not tell which booking to open. Go back and open it from the list.
        </Alert>
        <Button variant="contained" onClick={() => navigate('/sales')}>
          Back to bookings
        </Button>
      </Box>
    );
  }

  // Handle form field changes
  const handleFieldChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));

    // Clear field-specific errors
    if (errors[field]) {
      setErrors(prev => ({
        ...prev,
        [field]: null
      }));
    }
  };

  // Validate form
  const validateForm = () => {
    const newErrors = {};

    if (!formData.status) {
      newErrors.status = 'Choose a status';
    }

    if (formData.salePrice <= 0) {
      newErrors.salePrice = 'Enter a price more than 0';
    }

    if (formData.discountPercentage < 0 || formData.discountPercentage > 100) {
      newErrors.discountPercentage = 'Discount must be between 0 and 100%';
    }

    if (formData.discountAmount < 0) {
      newErrors.discountAmount = 'Discount cannot be less than 0';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Regenerate cost sheet
  const handleRegenerateCostSheet = async () => {
    if (!sale?.unit?._id) {
      setError('We could not make the cost sheet because the flat details are missing.');
      return;
    }

    try {
      setRegeneratingCostSheet(true);
      
      const response = await pricingAPI.generateCostSheet(sale.unit._id, {
        discountPercentage: formData.discountPercentage,
        discountAmount: formData.discountAmount,
      });

      if (response.data.success) {
        const newCostSheet = response.data.data;
        setCostSheet(newCostSheet);
        setCostSheetModified(true);
        
        // Update form data with new cost sheet values
        setFormData(prev => ({
          ...prev,
          costSheetSnapshot: newCostSheet,
          salePrice: newCostSheet.totals?.finalAmount || newCostSheet.finalPayableAmount || prev.salePrice,
        }));

        setSuccess('Cost sheet updated');
      } else {
        setError('We could not make the cost sheet. Try again.');
      }
    } catch (error) {
      console.error('Error regenerating cost sheet:', error);
      setError(serverReason(error, 'We could not make the cost sheet. Try again.'));
    } finally {
      setRegeneratingCostSheet(false);
    }
  };

  // Handle save
  const handleSave = async () => {
    if (!validateForm()) {
      setError('Fix the fields marked in red, then save.');
      return;
    }

    try {
      setSaving(true);
      setError('');

      const updateData = {
        status: formData.status,
        discountPercentage: formData.discountPercentage,
        discountAmount: formData.discountAmount,
        salePrice: formData.salePrice,
        notes: formData.notes,
      };

      // Include cost sheet if modified
      if (costSheetModified && costSheet) {
        updateData.costSheetSnapshot = costSheet;
      }

      // Include payment plan if modified
      if (formData.paymentPlanSnapshot) {
        updateData.paymentPlanSnapshot = formData.paymentPlanSnapshot;
      }

      const response = await salesAPI.updateSale(saleId, updateData);

      if (response.data.success) {
        setSuccess('Booking saved');
        setHasChanges(false);
        setCostSheetModified(false);
        
        // Reload sale data to get updated information
        await loadSale();
      } else {
        setError('We could not save this booking. Try again.');
      }
    } catch (error) {
      console.error('Error updating sale:', error);
      setError(serverReason(error, 'We could not save this booking. Check your internet and try again.'));
    } finally {
      setSaving(false);
    }
  };

  // Handle cancel sale
  const handleCancelSale = () => {
    setConfirmDialog({
      open: true,
      title: 'Cancel booking',
      message: 'Cancel this booking? You cannot undo this.',
      action: confirmCancelSale,
    });
  };

  const confirmCancelSale = async () => {
    try {
      setSaving(true);
      
      const response = await salesAPI.cancelSale(saleId, {
        reason: 'Cancelled via edit page',
        cancelledBy: user?._id,
      });

      if (response.data.success) {
        setSuccess('Booking cancelled');
        navigate('/sales');
      } else {
        setError(serverReason(error, 'We could not cancel this booking. Try again.'));
      }
    } catch (error) {
      console.error('Error cancelling sale:', error);
      setError(serverReason(error, 'We could not cancel this booking. Check your internet and try again.'));
    } finally {
      setSaving(false);
      setConfirmDialog({ open: false, title: '', message: '', action: null });
    }
  };

  // Render cost sheet components
  const renderCostSheetComponents = () => {
    if (!costSheet) return null;

    const components = costSheet.components || costSheet.costBreakdown || {};
    
    return (
      <Grid container spacing={3}>
        {COST_COMPONENT_CATEGORIES.map(category => {
          const categoryComponents = Object.entries(components).filter(() => {
            // You might want to categorize based on component names or types
            return true; // For now, show all components
          });

          if (categoryComponents.length === 0) return null;

          return (
            <Grid item xs={12} key={category.id}>
              <Accordion>
                <AccordionSummary expandIcon={<ExpandMore />}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {category.icon}
                    <Typography variant="subtitle1">{category.label}</Typography>
                    <Typography variant="body2" color="textSecondary" sx={{ ml: 2 }}>
                      {formatCurrency(
                        categoryComponents.reduce((sum, [, comp]) => sum + (comp.amount || 0), 0)
                      )}
                    </Typography>
                  </Box>
                </AccordionSummary>
                <AccordionDetails>
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Charge</TableCell>
                          <TableCell align="right">Amount</TableCell>
                          <TableCell>Description</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {categoryComponents.map(([key, component]) => (
                          <TableRow key={key}>
                            <TableCell>
                              <Typography variant="body2" fontWeight="medium">
                                {component.label || key}
                              </Typography>
                            </TableCell>
                            <TableCell align="right">
                              <Typography variant="body2">
                                {formatCurrency(component.amount || 0)}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              <Typography variant="caption" color="textSecondary">
                                {component.calculation || component.description || '-'}
                              </Typography>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </AccordionDetails>
              </Accordion>
            </Grid>
          );
        })}
      </Grid>
    );
  };

  // Show loading state
  if (loading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '50vh', gap: 2 }}>
        <CircularProgress />
        <Typography variant="body2" color="textSecondary">
          Loading booking...
        </Typography>
      </Box>
    );
  }

  // Show error state
  if (error && !sale) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
        <Stack direction="row" spacing={2}>
          <Button variant="contained" onClick={loadSale} startIcon={<Refresh />}>
            Try again
          </Button>
          <Button variant="outlined" onClick={() => navigate('/sales')}>
            Back to bookings
          </Button>
        </Stack>
      </Box>
    );
  }

  if (!sale) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="warning">We could not find this booking.</Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ flexGrow: 1, p: 3, bgcolor: 'background.default', minHeight: '100vh' }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <IconButton onClick={() => navigate('/sales')} size="large">
            <ArrowBack />
          </IconButton>
          <Box>
            <Typography variant="h4" component="h1" fontWeight="bold">
              Edit booking
            </Typography>
            <Typography variant="body2" color="textSecondary">
              {sale.saleNumber || ''}
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            onClick={() => navigate(`/sales/${saleId}`)}
            startIcon={<Info />}
          >
            View booking
          </Button>
          
          {canCancel && sale.status !== 'Cancelled' && (
            <Button
              variant="outlined"
              color="error"
              onClick={handleCancelSale}
              startIcon={<Cancel />}
              disabled={saving}
            >
              Cancel booking
            </Button>
          )}
          
          {canEdit && (
            <Button
              variant="contained"
              onClick={handleSave}
              disabled={!hasChanges || saving}
              startIcon={saving ? <CircularProgress size={20} /> : <Save />}
            >
              {saving ? 'Saving...' : 'Save changes'}
            </Button>
          )}
        </Box>
      </Box>

      {/* Alerts */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {/* Changes indicator */}
      {hasChanges && (
        <Alert severity="info" sx={{ mb: 2 }}>
          You have changes that are not saved. Save before you leave this page.
        </Alert>
      )}

      {/* Permission check */}
      {!canEdit && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Your login is not allowed to edit bookings. Ask your admin.
        </Alert>
      )}

      {/* Main Content */}
      <Grid container spacing={3}>
        {/* Left Panel - Sale Information */}
        <Grid item xs={12} md={4}>
          <Stack spacing={3}>
            {/* Basic Information */}
            <Card>
              <CardHeader title="Booking" />
              <CardContent>
                <Stack spacing={2}>
                  {/* Status */}
                  <FormControl fullWidth error={!!errors.status}>
                    <InputLabel>Status</InputLabel>
                    <Select
                      value={formData.status}
                      label="Status"
                      onChange={(e) => handleFieldChange('status', e.target.value)}
                      disabled={!canEdit}
                    >
                      {SALE_STATUSES.map(status => (
                        <MenuItem key={status.value} value={status.value}>
                          <Chip
                            label={status.label}
                            color={status.color}
                            size="small"
                            sx={{ mr: 1 }}
                          />
                          {status.label}
                        </MenuItem>
                      ))}
                    </Select>
                    {errors.status && <FormHelperText>{errors.status}</FormHelperText>}
                  </FormControl>

                  {/* Sale Price */}
                  <TextField
                    fullWidth
                    label="Price"
                    type="number"
                    value={formData.salePrice}
                    onChange={(e) => handleFieldChange('salePrice', parseFloat(e.target.value) || 0)}
                    disabled={!canEdit}
                    error={!!errors.salePrice}
                    helperText={errors.salePrice}
                    InputProps={{
                      startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                    }}
                  />

                  {/* Discount Percentage */}
                  <TextField
                    fullWidth
                    label="Discount (%)"
                    type="number"
                    value={formData.discountPercentage}
                    onChange={(e) => handleFieldChange('discountPercentage', parseFloat(e.target.value) || 0)}
                    disabled={!canEdit}
                    error={!!errors.discountPercentage}
                    helperText={errors.discountPercentage}
                    InputProps={{
                      endAdornment: <InputAdornment position="end">%</InputAdornment>,
                      inputProps: { min: 0, max: 100, step: 0.1 }
                    }}
                  />

                  {/* Discount Amount */}
                  <TextField
                    fullWidth
                    label="Discount amount"
                    type="number"
                    value={formData.discountAmount}
                    onChange={(e) => handleFieldChange('discountAmount', parseFloat(e.target.value) || 0)}
                    disabled={!canEdit}
                    error={!!errors.discountAmount}
                    helperText={errors.discountAmount}
                    InputProps={{
                      startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                    }}
                  />

                  {/* Notes */}
                  <TextField
                    fullWidth
                    label="Notes"
                    multiline
                    rows={3}
                    value={formData.notes}
                    onChange={(e) => handleFieldChange('notes', e.target.value)}
                    disabled={!canEdit}
                    placeholder="Add a note about this booking"
                  />
                </Stack>
              </CardContent>
            </Card>

            {/* Unit Information */}
            <Card>
              <CardHeader title="Flat" />
              <CardContent>
                <Stack spacing={2}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Home color="primary" />
                    <Typography variant="subtitle2">
                      {sale.unit?.unitNumber}
                    </Typography>
                  </Box>
                  <Typography variant="body2" color="textSecondary">
                    {sale.unit?.fullAddress}
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 2 }}>
                    <Typography variant="caption">
                      Floor: {sale.unit?.floor}
                    </Typography>
                    <Typography variant="caption">
                      Area: {sale.unit?.area} sq ft
                    </Typography>
                  </Box>
                </Stack>
              </CardContent>
            </Card>

            {/* Customer Information */}
            <Card>
              <CardHeader title="Buyer" />
              <CardContent>
                <Stack spacing={2}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Person color="primary" />
                    <Typography variant="subtitle2">
                      {sale.lead?.firstName} {sale.lead?.lastName}
                    </Typography>
                  </Box>
                  <Typography variant="body2" color="textSecondary">
                    {sale.lead?.email}
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    {sale.lead?.phone}
                  </Typography>
                </Stack>
              </CardContent>
            </Card>
          </Stack>
        </Grid>

        {/* Right Panel - Cost Sheet and Details */}
        <Grid item xs={12} md={8}>
          <Card>
            <CardHeader
              title={
                <Tabs value={activeTab} onChange={(e, v) => setActiveTab(v)}>
                  <Tab label="Cost sheet" icon={<Receipt />} />
                  <Tab label="Payment plan" icon={<AccountBalance />} />
                  <Tab label="History" icon={<Timeline />} />
                </Tabs>
              }
              action={
                activeTab === 0 && canEdit && (
                  <Button
                    variant="outlined"
                    onClick={handleRegenerateCostSheet}
                    disabled={regeneratingCostSheet}
                    startIcon={regeneratingCostSheet ? <CircularProgress size={20} /> : <Calculate />}
                  >
                    {regeneratingCostSheet ? 'Regenerating...' : 'Regenerate'}
                  </Button>
                )
              }
            />
            <CardContent>
              {/* Cost Sheet Tab */}
              {activeTab === 0 && (
                <Box>
                  {costSheet ? (
                    <>
                      {/* Cost Summary */}
                      <Card variant="outlined" sx={{ mb: 3 }}>
                        <CardContent>
                          <Grid container spacing={3}>
                            <Grid item xs={6} sm={3}>
                              <Typography variant="caption" color="textSecondary">Base price</Typography>
                              <Typography variant="h6">
                                {formatCurrency(costSheet.basePrice || costSheet.totals?.basePrice || 0)}
                              </Typography>
                            </Grid>
                            <Grid item xs={6} sm={3}>
                              <Typography variant="caption" color="textSecondary">Discount</Typography>
                              <Typography variant="h6" color="error.main">
                                -{formatCurrency(formData.discountAmount)}
                              </Typography>
                            </Grid>
                            <Grid item xs={6} sm={3}>
                              <Typography variant="caption" color="textSecondary">Total amount</Typography>
                              <Typography variant="h6">
                                {formatCurrency(costSheet.totals?.totalAmount || costSheet.totalAmount || 0)}
                              </Typography>
                            </Grid>
                            <Grid item xs={6} sm={3}>
                              <Typography variant="caption" color="textSecondary">Total to pay</Typography>
                              <Typography variant="h6" color="primary.main">
                                {formatCurrency(formData.salePrice)}
                              </Typography>
                            </Grid>
                          </Grid>
                        </CardContent>
                      </Card>

                      {/* Cost Components */}
                      {renderCostSheetComponents()}
                    </>
                  ) : (
                    <Alert severity="info">
                      No cost sheet yet. 
                      {canEdit && (
                        <Button onClick={handleRegenerateCostSheet} sx={{ ml: 2 }}>
                          Make cost sheet
                        </Button>
                      )}
                    </Alert>
                  )}
                </Box>
              )}

              {/* Payment Plan Tab */}
              {activeTab === 1 && (
                <Box>
                  <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                    The instalment schedule and payments for this booking are kept on the payment plan page.
                  </Typography>
                  <Button
                    variant="outlined"
                    startIcon={<AccountBalance />}
                    onClick={() => navigate(`/payments/plans/${saleId}`)}
                  >
                    Open payment plan
                  </Button>
                </Box>
              )}

              {/* Timeline Tab */}
              {activeTab === 2 && (
                <Box>
                  <Stack spacing={2}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <CheckCircle color="success" />
                      <Box>
                        <Typography variant="subtitle2">Flat booked</Typography>
                        <Typography variant="caption" color="textSecondary">
                          {formatDateTime(sale.bookingDate || sale.createdAt)}
                        </Typography>
                      </Box>
                    </Box>
                    {sale.status === 'Cancelled' && sale.cancelledAt && (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <Cancel color="error" />
                        <Box>
                          <Typography variant="subtitle2">Booking cancelled</Typography>
                          <Typography variant="caption" color="textSecondary">
                            {formatDateTime(sale.cancelledAt)}
                          </Typography>
                          {sale.cancellationReason && (
                            <Typography variant="body2" color="textSecondary">
                              Reason: {sale.cancellationReason}
                            </Typography>
                          )}
                        </Box>
                      </Box>
                    )}
                  </Stack>
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Confirmation Dialog */}
      <Dialog open={confirmDialog.open} onClose={() => setConfirmDialog(prev => ({ ...prev, open: false }))}>
        <DialogTitle>{confirmDialog.title}</DialogTitle>
        <DialogContent>
          <DialogContentText>{confirmDialog.message}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDialog(prev => ({ ...prev, open: false }))}>
            Keep booking
          </Button>
          <Button onClick={confirmDialog.action} color="error" variant="contained">
            Cancel booking
          </Button>
        </DialogActions>
      </Dialog>

      {/* Success Snackbar */}
      <Snackbar
        open={!!success}
        autoHideDuration={6000}
        onClose={() => setSuccess('')}
        message={success}
      />
    </Box>
  );
};

export default EditSalePage;