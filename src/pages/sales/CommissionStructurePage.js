// DEPRECATED (2026-05-20): superseded by the Channel Partners module. No longer routed. Pending removal.
// File: src/pages/sales/CommissionStructurePage.js
// Description: Commission structure management page for creating and managing commission rules and calculation methods
// Version: 1.0 - Complete commission structure management with backend integration
// Location: src/pages/sales/CommissionStructurePage.js

import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  Avatar,
  Alert,
  CircularProgress,
  Stack,
  useTheme,
  useMediaQuery,
  Paper,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogContentText,
  Snackbar,
  InputAdornment,
  Switch,
  FormControlLabel,
  Tabs,
  Tab,
  Divider,
  ListItemText,
  ListItemIcon,
  Fab,
  Menu,
} from '@mui/material';
import {
  Add,
  Edit,
  Delete,
  Settings,
  Visibility,
  MoreVert,
  CheckCircle,
  Cancel,
  Warning,
  Save,
  Close,
  Stop,
  Refresh,
} from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { commissionAPI } from '../../services/api';
import { formatCurrency, formatDate, formatPercentage } from '../../utils/formatters';

// ============================================================================
// CONSTANTS AND CONFIGURATIONS
// ============================================================================

// Commission calculation methods
const CALCULATION_METHODS = [
  { value: 'percentage', label: 'Percentage of booking amount', description: 'Same percentage on every booking' },
  { value: 'tiered', label: 'Percentage by slab', description: 'Rate changes with how much the broker books' },
  { value: 'flat_rate', label: 'Fixed amount', description: 'Same amount for every booking' },
  { value: 'hybrid', label: 'Percentage plus fixed amount', description: 'A percentage and a fixed amount together' },
];

// Unit types for commission calculation (FIXED: Match backend enum values)
const UNIT_TYPES = [
  { value: '1BHK', label: '1 BHK' },
  { value: '2BHK', label: '2 BHK' },
  { value: '3BHK', label: '3 BHK' },
  { value: '4BHK', label: '4+ BHK' },
  { value: 'Villa', label: 'Villa' },
  { value: 'Plot', label: 'Plot' },
  { value: 'Commercial', label: 'Commercial' },
  { value: 'Other', label: 'Other' },
];

// Deduction types
const DEDUCTION_TYPES = [
  { value: 'tds', label: 'TDS', defaultRate: 10 },
  { value: 'service_charge', label: 'Service charge', defaultRate: 2 },
  { value: 'processing_fee', label: 'Processing fee', defaultRate: 1 },
  { value: 'admin_fee', label: 'Admin fee', defaultRate: 0.5 },
];

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Validates commission structure form data
 */
const validateCommissionStructure = (formData) => {
  const errors = {};

  // Structure name validation
  if (!formData.structureName?.trim()) {
    errors.structureName = 'Enter a name for this rule';
  } else if (formData.structureName.length < 3) {
    errors.structureName = 'The name must have at least 3 letters';
  }

  // Commission rate validation for percentage method
  if (formData.calculationMethod === 'percentage') {
    if (!formData.baseCommissionRate || formData.baseCommissionRate <= 0) {
      errors.baseCommissionRate = 'Enter a rate more than 0';
    } else if (formData.baseCommissionRate > 100) {
      errors.baseCommissionRate = 'The rate cannot be more than 100%';
    }
  }

  // Tiered rates validation
  if (formData.calculationMethod === 'tiered' && formData.tieredRates?.length === 0) {
    errors.tieredRates = 'Add at least one slab';
  }

  // Unit type rates validation
  if (formData.unitTypeRates?.length === 0) {
    errors.unitTypeRates = 'Add a rate for at least one flat type';
  }

  return errors;
};

/**
 * Calculates preview commission based on structure
 */
const calculatePreviewCommission = (structure, saleAmount, unitType, salesVolume = 0) => {
  let baseRate = 0;
  let grossCommission = 0;

  // Calculate base commission
  switch (structure.calculationMethod) {
    case 'percentage':
      baseRate = structure.baseCommissionRate || 0;
      grossCommission = (saleAmount * baseRate) / 100;
      break;
    case 'flat_rate':
      grossCommission = structure.flatRateAmount || 0;
      break;
    case 'tiered':
      const tier = structure.tieredRates?.find(t => 
        salesVolume >= (t.minSales || 0) && 
        salesVolume < (t.maxSales || Infinity)
      );
      baseRate = tier?.commissionRate || 0;
      grossCommission = (saleAmount * baseRate) / 100;
      break;
    default:
      grossCommission = 0;
  }

  // Apply unit type specific rates
  const unitTypeRate = structure.unitTypeRates?.find(utr => utr.unitType === unitType);
  if (unitTypeRate) {
    grossCommission = (saleAmount * unitTypeRate.commissionRate) / 100;
  }

  // Calculate deductions
  let totalDeductions = 0;
  structure.deductions?.forEach(deduction => {
    if (deduction.isActive) {
      const deductionAmount = deduction.deductionPercentage 
        ? (grossCommission * deduction.deductionPercentage) / 100
        : deduction.deductionAmount || 0;
      totalDeductions += deductionAmount;
    }
  });

  const netCommission = grossCommission - totalDeductions;

  return {
    grossCommission,
    totalDeductions,
    netCommission,
    baseRate,
  };
};

// ============================================================================
// COMPONENT DEFINITIONS
// ============================================================================

/**
 * Commission Structure Status Chip
 */
const StructureStatusChip = ({ isActive, size = 'small' }) => {
  return (
    <Chip
      icon={isActive ? <CheckCircle /> : <Cancel />}
      label={isActive ? 'In use' : 'Not in use'}
      color={isActive ? 'success' : 'default'}
      size={size}
      variant="outlined"
    />
  );
};

/**
 * Commission Structure Card Component
 */
const CommissionStructureCard = ({ structure, onEdit, onToggleStatus, onDelete, onPreview, canEdit }) => {
  const [anchorEl, setAnchorEl] = useState(null);

  const handleMenuOpen = (event) => {
    event.stopPropagation();
    setAnchorEl(event.currentTarget);
  };

  const handleMenuClose = () => setAnchorEl(null);

  const handleAction = (action) => {
    switch (action) {
      case 'edit':
        onEdit(structure);
        break;
      case 'toggle':
        onToggleStatus(structure);
        break;
      case 'delete':
        onDelete(structure);
        break;
      case 'preview':
        onPreview(structure);
        break;
      default:
        console.log('Unknown action:', action);
    }
    handleMenuClose();
  };

  return (
    <Card 
      sx={{ 
        height: '100%',
        cursor: 'pointer',
        transition: 'all 0.2s ease-in-out',
        '&:hover': {
          transform: 'translateY(-2px)',
          boxShadow: (theme) => theme.shadows[4],
        },
      }}
      onClick={() => onPreview(structure)}
    >
      <CardHeader
        avatar={
          <Avatar sx={{ bgcolor: structure.validityPeriod?.isActive ? 'success.main' : 'default' }}>
            <Settings />
          </Avatar>
        }
        title={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography variant="h6" noWrap>
              {structure.structureName}
            </Typography>
            <StructureStatusChip isActive={structure.validityPeriod?.isActive} />
          </Box>
        }
        subheader={
          <Typography variant="body2" color="text.secondary">
            {CALCULATION_METHODS.find(m => m.value === structure.calculationMethod)?.label}
          </Typography>
        }
        action={
          canEdit && (
            <IconButton onClick={handleMenuOpen}>
              <MoreVert />
            </IconButton>
          )
        }
      />
      <CardContent sx={{ pt: 0 }}>
        <Stack spacing={2}>
          {/* Base Rate Display */}
          {structure.calculationMethod === 'percentage' && (
            <Box>
              <Typography variant="body2" color="text.secondary">
                Commission rate
              </Typography>
              <Typography variant="h5" fontWeight="bold" color="primary.main">
                {formatPercentage(structure.baseCommissionRate || 0)}
              </Typography>
            </Box>
          )}

          {/* Unit Types Count */}
          <Box>
            <Typography variant="body2" color="text.secondary">
              Flat types with a rate
            </Typography>
            <Typography variant="body1" fontWeight="medium">
              {structure.unitTypeRates?.length || 0}
            </Typography>
          </Box>

          {/* Usage Stats */}
          <Box>
            <Typography variant="body2" color="text.secondary">
              Used by
            </Typography>
            <Typography variant="body1" fontWeight="medium">
              {structure.usageStats?.totalPartnersUsing || 0} brokers
            </Typography>
          </Box>

          {/* Last Modified */}
          <Box>
            <Typography variant="body2" color="text.secondary">
              Last changed
            </Typography>
            <Typography variant="body2">
              {structure.lastModifiedDate ? formatDate(structure.lastModifiedDate) : 'Not changed yet'}
            </Typography>
          </Box>
        </Stack>
      </CardContent>

      {/* Actions Menu */}
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
        PaperProps={{ sx: { minWidth: 160 } }}
      >
        <MenuItem onClick={() => handleAction('preview')}>
          <ListItemIcon><Visibility fontSize="small" /></ListItemIcon>
          <ListItemText>Try with a sample</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => handleAction('edit')}>
          <ListItemIcon><Edit fontSize="small" /></ListItemIcon>
          <ListItemText>Edit</ListItemText>
        </MenuItem>
        {structure.validityPeriod?.isActive && (
          <MenuItem onClick={() => handleAction('toggle')}>
            <ListItemIcon>
              <Stop fontSize="small" />
            </ListItemIcon>
            <ListItemText>Stop using</ListItemText>
          </MenuItem>
        )}
        <Divider />
        <MenuItem onClick={() => handleAction('delete')} sx={{ color: 'error.main' }}>
          <ListItemIcon><Delete fontSize="small" color="error" /></ListItemIcon>
          <ListItemText>Delete</ListItemText>
        </MenuItem>
      </Menu>
    </Card>
  );
};

/**
 * Commission Structure Form Dialog
 */
const CommissionStructureFormDialog = ({ 
  open, 
  onClose, 
  structure, 
  onSave 
}) => {
  const [formData, setFormData] = useState({
    structureName: '',
    description: '',
    calculationMethod: 'percentage',
    baseCommissionRate: 5,
    flatRateAmount: 0,
    tieredRates: [],
    unitTypeRates: [
      { unitType: '1BHK', commissionRate: 5 },
      { unitType: '2BHK', commissionRate: 5 },
      { unitType: '3BHK', commissionRate: 5 },
    ],
    performanceBonuses: [],
    deductions: [
      { 
        deductionType: 'tds', 
        deductionPercentage: 10, 
        deductionAmount: 0, 
        isActive: true 
      },
    ],
    validityPeriod: {
      startDate: new Date().toISOString().split('T')[0],
      endDate: '',
      isActive: true,
    },
  });

  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState(0);

  // Initialize form data when structure changes
  useEffect(() => {
    if (structure) {
      setFormData({
        ...structure,
        validityPeriod: {
          ...structure.validityPeriod,
          startDate: structure.validityPeriod?.startDate 
            ? new Date(structure.validityPeriod.startDate).toISOString().split('T')[0]
            : new Date().toISOString().split('T')[0],
          endDate: structure.validityPeriod?.endDate 
            ? new Date(structure.validityPeriod.endDate).toISOString().split('T')[0]
            : '',
        },
      });
    } else {
      // Reset form for new structure (FIXED: Using uppercase unit types)
      setFormData({
        structureName: '',
        description: '',
        calculationMethod: 'percentage',
        baseCommissionRate: 5,
        flatRateAmount: 0,
        tieredRates: [],
        unitTypeRates: [
          { unitType: '1BHK', commissionRate: 5 },
          { unitType: '2BHK', commissionRate: 5 },
          { unitType: '3BHK', commissionRate: 5 },
        ],
        performanceBonuses: [],
        deductions: [
          { 
            deductionType: 'tds', 
            deductionPercentage: 10, 
            deductionAmount: 0, 
            isActive: true 
          },
        ],
        validityPeriod: {
          startDate: new Date().toISOString().split('T')[0],
          endDate: '',
          isActive: true,
        },
      });
    }
    setErrors({});
    setActiveTab(0);
  }, [structure, open]);

  // Form handlers
  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: null }));
    }
  };

  const handleNestedInputChange = (parentField, index, field, value) => {
    setFormData(prev => ({
      ...prev,
      [parentField]: prev[parentField].map((item, i) => 
        i === index ? { ...item, [field]: value } : item
      ),
    }));
  };

  const handleAddItem = (field, defaultItem) => {
    setFormData(prev => ({
      ...prev,
      [field]: [...prev[field], defaultItem],
    }));
  };

  const handleRemoveItem = (field, index) => {
    setFormData(prev => ({
      ...prev,
      [field]: prev[field].filter((_, i) => i !== index),
    }));
  };

  const handleSave = async () => {
    const validationErrors = validateCommissionStructure(formData);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSaving(true);
    try {
      await onSave(formData);
      onClose();
    } catch (err) {
      console.error('Error saving commission structure:', err);
    } finally {
      setSaving(false);
    }
  };

  // Tab panels
  const tabPanels = [
    {
      label: 'Basics',
      content: (
        <Stack spacing={3}>
          <TextField
            fullWidth
            label="Rule name"
            value={formData.structureName}
            onChange={(e) => handleInputChange('structureName', e.target.value)}
            error={!!errors.structureName}
            helperText={errors.structureName}
            required
          />
          <TextField
            fullWidth
            label="Description"
            value={formData.description}
            onChange={(e) => handleInputChange('description', e.target.value)}
            multiline
            rows={3}
            error={!!errors.description}
            helperText={errors.description}
          />
          <FormControl fullWidth>
            <InputLabel>How commission is worked out</InputLabel>
            <Select
              value={formData.calculationMethod}
              onChange={(e) => handleInputChange('calculationMethod', e.target.value)}
              label="How commission is worked out"
            >
              {CALCULATION_METHODS.map((method) => (
                <MenuItem key={method.value} value={method.value}>
                  <Box>
                    <Typography variant="body1">{method.label}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {method.description}
                    </Typography>
                  </Box>
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          {/* Base Commission Rate for Percentage Method */}
          {formData.calculationMethod === 'percentage' && (
            <TextField
              fullWidth
              label="Commission rate"
              type="number"
              value={formData.baseCommissionRate}
              onChange={(e) => handleInputChange('baseCommissionRate', parseFloat(e.target.value))}
              InputProps={{
                endAdornment: <InputAdornment position="end">%</InputAdornment>,
              }}
              error={!!errors.baseCommissionRate}
              helperText={errors.baseCommissionRate}
              inputProps={{ min: 0, max: 100, step: 0.1 }}
            />
          )}

          {/* Flat Rate Amount for Flat Rate Method */}
          {formData.calculationMethod === 'flat_rate' && (
            <TextField
              fullWidth
              label="Fixed amount"
              type="number"
              value={formData.flatRateAmount}
              onChange={(e) => handleInputChange('flatRateAmount', parseFloat(e.target.value))}
              InputProps={{
                startAdornment: <InputAdornment position="start">₹</InputAdornment>,
              }}
              inputProps={{ min: 0, step: 100 }}
            />
          )}
        </Stack>
      ),
    },
    {
      label: 'Rates by flat type',
      content: (
        <Stack spacing={3}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="h6">Commission rate by flat type</Typography>
            <Button
              variant="outlined"
              startIcon={<Add />}
              onClick={() => handleAddItem('unitTypeRates', { unitType: '1BHK', commissionRate: 5 })}
            >
              Add flat type
            </Button>
          </Box>
          
          {formData.unitTypeRates?.map((unitTypeRate, index) => (
            <Paper key={index} sx={{ p: 2 }}>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} md={4}>
                  <FormControl fullWidth>
                    <InputLabel>Flat type</InputLabel>
                    <Select
                      value={unitTypeRate.unitType}
                      onChange={(e) => handleNestedInputChange('unitTypeRates', index, 'unitType', e.target.value)}
                      label="Flat type"
                    >
                      {UNIT_TYPES.map((type) => (
                        <MenuItem key={type.value} value={type.value}>
                          {type.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} md={4}>
                  <TextField
                    fullWidth
                    label="Commission rate"
                    type="number"
                    value={unitTypeRate.commissionRate}
                    onChange={(e) => handleNestedInputChange('unitTypeRates', index, 'commissionRate', parseFloat(e.target.value))}
                    InputProps={{
                      endAdornment: <InputAdornment position="end">%</InputAdornment>,
                    }}
                    inputProps={{ min: 0, max: 100, step: 0.1 }}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <IconButton
                      color="error"
                      onClick={() => handleRemoveItem('unitTypeRates', index)}
                      disabled={formData.unitTypeRates.length <= 1}
                    >
                      <Delete />
                    </IconButton>
                  </Box>
                </Grid>
              </Grid>
            </Paper>
          ))}
          
          {errors.unitTypeRates && (
            <Alert severity="error">{errors.unitTypeRates}</Alert>
          )}
        </Stack>
      ),
    },
    {
      label: 'Deductions',
      content: (
        <Stack spacing={3}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="h6">Deductions</Typography>
            <Button
              variant="outlined"
              startIcon={<Add />}
              onClick={() => handleAddItem('deductions', { 
                deductionType: 'service_charge', 
                deductionPercentage: 2, 
                deductionAmount: 0, 
                isActive: true 
              })}
            >
              Add deduction
            </Button>
          </Box>
          
          {formData.deductions?.map((deduction, index) => (
            <Paper key={index} sx={{ p: 2 }}>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} md={3}>
                  <FormControl fullWidth>
                    <InputLabel>Deduction</InputLabel>
                    <Select
                      value={deduction.deductionType}
                      onChange={(e) => handleNestedInputChange('deductions', index, 'deductionType', e.target.value)}
                      label="Deduction"
                    >
                      {DEDUCTION_TYPES.map((type) => (
                        <MenuItem key={type.value} value={type.value}>
                          {type.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} md={3}>
                  <TextField
                    fullWidth
                    label="Percentage"
                    type="number"
                    value={deduction.deductionPercentage}
                    onChange={(e) => handleNestedInputChange('deductions', index, 'deductionPercentage', parseFloat(e.target.value))}
                    InputProps={{
                      endAdornment: <InputAdornment position="end">%</InputAdornment>,
                    }}
                    inputProps={{ min: 0, max: 100, step: 0.1 }}
                  />
                </Grid>
                <Grid item xs={12} md={2}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={deduction.isActive}
                        onChange={(e) => handleNestedInputChange('deductions', index, 'isActive', e.target.checked)}
                      />
                    }
                    label="Apply"
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <IconButton
                      color="error"
                      onClick={() => handleRemoveItem('deductions', index)}
                    >
                      <Delete />
                    </IconButton>
                  </Box>
                </Grid>
              </Grid>
            </Paper>
          ))}
        </Stack>
      ),
    },
    {
      label: 'Dates',
      content: (
        <Stack spacing={3}>
          <FormControlLabel
            control={
              <Switch
                checked={formData.validityPeriod?.isActive}
                onChange={(e) => handleInputChange('validityPeriod', {
                  ...formData.validityPeriod,
                  isActive: e.target.checked,
                })}
              />
            }
            label="Use this rule"
          />
          <TextField
            fullWidth
            label="From date"
            type="date"
            value={formData.validityPeriod?.startDate}
            onChange={(e) => handleInputChange('validityPeriod', {
              ...formData.validityPeriod,
              startDate: e.target.value,
            })}
            InputLabelProps={{ shrink: true }}
          />
          <TextField
            fullWidth
            label="To date (optional)"
            type="date"
            value={formData.validityPeriod?.endDate}
            onChange={(e) => handleInputChange('validityPeriod', {
              ...formData.validityPeriod,
              endDate: e.target.value,
            })}
            InputLabelProps={{ shrink: true }}
            helperText="Leave empty if it has no end"
          />
        </Stack>
      ),
    },
  ];

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6">
            {structure ? 'Edit commission rule' : 'New commission rule'}
          </Typography>
          <IconButton onClick={onClose}>
            <Close />
          </IconButton>
        </Box>
      </DialogTitle>
      <DialogContent>
        <Box sx={{ mt: 2 }}>
          {/* Tab Navigation */}
          <Tabs value={activeTab} onChange={(e, newValue) => setActiveTab(newValue)} sx={{ mb: 3 }}>
            {tabPanels.map((tab, index) => (
              <Tab key={index} label={tab.label} />
            ))}
          </Tabs>
          
          {/* Tab Content */}
          {tabPanels[activeTab]?.content}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button 
          onClick={handleSave} 
          variant="contained" 
          disabled={saving}
          startIcon={saving ? <CircularProgress size={16} /> : <Save />}
        >
          {saving ? 'Saving...' : 'Save rule'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/**
 * Commission Preview Dialog
 */
const CommissionPreviewDialog = ({ open, onClose, structure }) => {
  const [previewData, setPreviewData] = useState({
    saleAmount: 5000000, // 50 lakhs default
    unitType: '2BHK',
    salesVolume: 5,
  });

  const previewResult = useMemo(() => {
    if (!structure) return null;
    return calculatePreviewCommission(
      structure, 
      previewData.saleAmount, 
      previewData.unitType, 
      previewData.salesVolume
    );
  }, [structure, previewData]);

  if (!structure) return null;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6">Try with a sample</Typography>
          <IconButton onClick={onClose}>
            <Close />
          </IconButton>
        </Box>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={3} sx={{ mt: 2 }}>
          {/* Preview Parameters */}
          <Paper sx={{ p: 2, bgcolor: 'grey.50' }}>
            <Typography variant="subtitle1" gutterBottom>
              Sample booking
            </Typography>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Booking amount"
                  type="number"
                  value={previewData.saleAmount}
                  onChange={(e) => setPreviewData(prev => ({ 
                    ...prev, 
                    saleAmount: parseFloat(e.target.value) || 0 
                  }))}
                  InputProps={{
                    startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                  }}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Flat type</InputLabel>
                  <Select
                    value={previewData.unitType}
                    onChange={(e) => setPreviewData(prev => ({ 
                      ...prev, 
                      unitType: e.target.value 
                    }))}
                    label="Flat type"
                  >
                    {UNIT_TYPES.map((type) => (
                      <MenuItem key={type.value} value={type.value}>
                        {type.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Total booked so far (for slabs)"
                  type="number"
                  value={previewData.salesVolume}
                  onChange={(e) => setPreviewData(prev => ({ 
                    ...prev, 
                    salesVolume: parseInt(e.target.value) || 0 
                  }))}
                />
              </Grid>
            </Grid>
          </Paper>

          {/* Structure Information */}
          <Paper sx={{ p: 2 }}>
            <Typography variant="subtitle1" gutterBottom>
              Structure: {structure.structureName}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Method: {CALCULATION_METHODS.find(m => m.value === structure.calculationMethod)?.label}
            </Typography>
          </Paper>

          {/* Commission Calculation Results */}
          {previewResult && (
            <Paper sx={{ p: 2 }}>
              <Typography variant="subtitle1" gutterBottom>
                Commission
              </Typography>
              <Stack spacing={2}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2">Booking amount:</Typography>
                  <Typography variant="body2" fontWeight="medium">
                    {formatCurrency(previewData.saleAmount)}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2">Commission rate:</Typography>
                  <Typography variant="body2" fontWeight="medium">
                    {formatPercentage(previewResult.baseRate)}
                  </Typography>
                </Box>
                <Divider />
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body1" color="primary.main">Commission before deductions:</Typography>
                  <Typography variant="body1" fontWeight="bold" color="primary.main">
                    {formatCurrency(previewResult.grossCommission)}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body1" color="error.main">Total deductions:</Typography>
                  <Typography variant="body1" fontWeight="bold" color="error.main">
                    {formatCurrency(previewResult.totalDeductions)}
                  </Typography>
                </Box>
                <Divider />
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="h6" color="success.main">Commission to pay:</Typography>
                  <Typography variant="h6" fontWeight="bold" color="success.main">
                    {formatCurrency(previewResult.netCommission)}
                  </Typography>
                </Box>
              </Stack>
            </Paper>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};

// ============================================================================
// MAIN COMPONENT
// ============================================================================

/**
 * Commission Structure Management Page
 * Comprehensive commission structure management with creation, editing, and preview
 */
const CommissionStructurePage = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const { canAccess } = useAuth();

  // ============================================================================
  // STATE MANAGEMENT
  // ============================================================================

  const [structures, setStructures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  // Dialog states
  const [formDialog, setFormDialog] = useState({ open: false, structure: null });
  const [previewDialog, setPreviewDialog] = useState({ open: false, structure: null });
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    action: null,
    data: null,
  });

  // ============================================================================
  // COMPUTED VALUES
  // ============================================================================

  const canEdit = canAccess.projectManagement();

  // ============================================================================
  // DATA FETCHING
  // ============================================================================

  /**
   * Fetches commission structures from backend
   * FIXED: Added better error handling and API method validation
   */
  const fetchCommissionStructures = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Check if the API method exists
      if (typeof commissionAPI.getCommissionStructures !== 'function') {
        throw new Error('Commission structure API method not available. Please check your API configuration.');
      }

      const response = await commissionAPI.getCommissionStructures();
      const structuresData = response.data?.data || [];

      setStructures(structuresData);
    } catch (err) {
      console.error('Error fetching commission structures:', err);
      const errorMessage = err.message.includes('not a function') 
        ? 'Commission rules are not available right now. Ask your admin.'
        : 'We could not load commission rules. Check your internet and try again.';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, []);

  // Load data on component mount
  useEffect(() => {
    fetchCommissionStructures();
  }, [fetchCommissionStructures]);

  // ============================================================================
  // EVENT HANDLERS
  // ============================================================================

  /**
   * Handles creating new structure
   */
  const handleCreateStructure = useCallback(() => {
    setFormDialog({ open: true, structure: null });
  }, []);

  /**
   * Handles editing structure
   */
  const handleEditStructure = useCallback((structure) => {
    setFormDialog({ open: true, structure });
  }, []);

  /**
   * Handles structure preview
   */
  const handlePreviewStructure = useCallback((structure) => {
    setPreviewDialog({ open: true, structure });
  }, []);

  /**
   * Handles structure save
   * FIXED: Added API method validation and better error handling
   */
  const handleSaveStructure = useCallback(async (structureData) => {
    try {
      if (formDialog.structure) {
        // Update existing structure
        if (typeof commissionAPI.updateCommissionStructure !== 'function') {
          throw new Error('Update commission structure API method not available');
        }
        await commissionAPI.updateCommissionStructure(formDialog.structure._id, structureData);
        setSnackbar({ 
          open: true, 
          message: 'Commission rule saved', 
          severity: 'success' 
        });
      } else {
        // Create new structure
        if (typeof commissionAPI.createCommissionStructure !== 'function') {
          throw new Error('Create commission structure API method not available');
        }
        await commissionAPI.createCommissionStructure(structureData);
        setSnackbar({ 
          open: true, 
          message: 'Commission rule added', 
          severity: 'success' 
        });
      }

      // Refresh data
      fetchCommissionStructures();
    } catch (err) {
      console.error('Error saving commission structure:', err);
      throw err; // Re-throw to be handled by form dialog
    }
  }, [formDialog.structure, fetchCommissionStructures]);

  /**
   * Handles structure status toggle
   */
  const handleToggleStructureStatus = useCallback((structure) => {
    const action = structure.validityPeriod?.isActive ? 'deactivate' : 'activate';
    setConfirmDialog({
      open: true,
      title: action === 'activate' ? 'Use this rule' : 'Stop using this rule',
      message: action === 'activate' ? `Start using "${structure.structureName}"?` : `Stop using "${structure.structureName}"?`,
      action: 'toggle_status',
      data: structure,
    });
  }, []);

  /**
   * Handles structure deletion
   */
  const handleDeleteStructure = useCallback((structure) => {
    setConfirmDialog({
      open: true,
      title: 'Delete commission rule',
      message: `Delete "${structure.structureName}"? You cannot undo this.`,
      action: 'delete',
      data: structure,
    });
  }, []);

  /**
   * Handles confirmation dialog actions
   * FIXED: Added API method validation for delete operations
   */
  const handleConfirmAction = useCallback(async () => {
    const { action, data } = confirmDialog;

    try {
      switch (action) {
        case 'toggle_status':
          if (data.validityPeriod?.isActive) {
            if (typeof commissionAPI.deactivateCommissionStructure !== 'function') {
              throw new Error('Deactivate commission structure API method not available');
            }
            await commissionAPI.deactivateCommissionStructure(data._id);
            setSnackbar({ 
              open: true, 
              message: 'This rule is no longer in use', 
              severity: 'success' 
            });
          } else {
            // For now, just show a message since activate might not be implemented
            setSnackbar({ 
              open: true, 
              message: 'This rule cannot be turned on from here yet.', 
              severity: 'info' 
            });
          }
          break;
        case 'delete':
          if (typeof commissionAPI.deleteCommissionStructure !== 'function') {
            throw new Error('Delete commission structure API method not available');
          }
          await commissionAPI.deleteCommissionStructure(data._id);
          setSnackbar({ 
            open: true, 
            message: 'Commission rule deleted', 
            severity: 'success' 
          });
          break;
        default:
          break;
      }

      // Refresh data
      fetchCommissionStructures();
    } catch (err) {
      const errorMessage = err.message.includes('not available') 
        ? 'This is not available right now. Ask your admin.'
        : 'We could not do that. Check your internet and try again.';
      setSnackbar({
        open: true,
        message: errorMessage,
        severity: 'error',
      });
    }

    setConfirmDialog({ open: false, title: '', message: '', action: null, data: null });
  }, [confirmDialog, fetchCommissionStructures]);

  // ============================================================================
  // RENDER
  // ============================================================================

  // Check permissions
  if (!canEdit) {
    return (
      <Box sx={{ textAlign: 'center', py: 4 }}>
        <Warning sx={{ fontSize: 64, color: 'warning.main', mb: 2 }} />
        <Typography variant="h5" color="warning.main" gutterBottom>
          You cannot change commission rules
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Your login is not allowed to change commission rules. Ask your admin.
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%' }}>
      {/* Page Header */}
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Box>
          <Typography variant="h4" fontWeight="bold" gutterBottom>
            Commission rules
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Set how broker commission is worked out
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<Refresh />}
            onClick={fetchCommissionStructures}
            disabled={loading}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={handleCreateStructure}
          >
            New rule
          </Button>
        </Box>
      </Box>

      {/* Error Alert */}
      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* API Configuration Warning */}
      {!loading && typeof commissionAPI.getCommissionStructures !== 'function' && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          <Typography variant="body2">
            Commission rules are not available right now. Ask your admin.
          </Typography>
        </Alert>
      )}

      {/* Loading State */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress />
        </Box>
      ) : structures.length === 0 ? (
        /* Empty State */
        <Box sx={{ textAlign: 'center', py: 8 }}>
          <Settings sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
          <Typography variant="h5" color="text.secondary" gutterBottom>
            No commission rules yet
          </Typography>
          <Typography variant="body1" color="text.secondary" gutterBottom>
            Add your first rule to work out broker commission.
          </Typography>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={handleCreateStructure}
            sx={{ mt: 2 }}
          >
            New rule
          </Button>
        </Box>
      ) : (
        /* Commission Structures Grid */
        <Grid container spacing={3}>
          {structures.map((structure) => (
            <Grid item xs={12} sm={6} lg={4} key={structure._id}>
              <CommissionStructureCard
                structure={structure}
                onEdit={handleEditStructure}
                onToggleStatus={handleToggleStructureStatus}
                onDelete={handleDeleteStructure}
                onPreview={handlePreviewStructure}
                canEdit={canEdit}
              />
            </Grid>
          ))}
        </Grid>
      )}

      {/* Floating Action Button for Mobile */}
      {isMobile && (
        <Fab
          color="primary"
          onClick={handleCreateStructure}
          sx={{ position: 'fixed', bottom: 16, right: 16 }}
        >
          <Add />
        </Fab>
      )}

      {/* Form Dialog */}
      <CommissionStructureFormDialog
        open={formDialog.open}
        onClose={() => setFormDialog({ open: false, structure: null })}
        structure={formDialog.structure}
        onSave={handleSaveStructure}
      />

      {/* Preview Dialog */}
      <CommissionPreviewDialog
        open={previewDialog.open}
        onClose={() => setPreviewDialog({ open: false, structure: null })}
        structure={previewDialog.structure}
      />

      {/* Confirmation Dialog */}
      <Dialog
        open={confirmDialog.open}
        onClose={() => setConfirmDialog(prev => ({ ...prev, open: false }))}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>{confirmDialog.title}</DialogTitle>
        <DialogContent>
          <DialogContentText>{confirmDialog.message}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDialog(prev => ({ ...prev, open: false }))}>
            Go back
          </Button>
          <Button onClick={handleConfirmAction} variant="contained" autoFocus>
            {confirmDialog.title}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar(prev => ({ ...prev, open: false }))}
        message={snackbar.message}
      />
    </Box>
  );
};

export default CommissionStructurePage;