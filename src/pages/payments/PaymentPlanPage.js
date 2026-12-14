/**
 * File: src/pages/payments/PaymentPlanPage.js
 * Description: COMPLETE FIXED - Comprehensive payment plan management page with installments and transactions
 * Version: 2.0 - Fixed payment plan creation flow and API integration
 * Location: src/pages/payments/PaymentPlanPage.js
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Avatar,
  Alert,
  CircularProgress,
  Stack,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogContentText,
  useTheme,
  useMediaQuery,
  Tabs,
  Tab,
  LinearProgress,
  Tooltip,
  Snackbar,
  InputAdornment,
  Stepper,
  Step,
  StepLabel,
  Collapse,
  Link,
} from '@mui/material';
import {
  ArrowBack,
  Add,
  Edit,
  Save,
  Cancel,
  CheckCircle,
  Receipt,
  AccountBalance,
  Refresh,
  Print,
  ArrowForward,
  Clear,
} from '@mui/icons-material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';

import { useAuth } from '../../context/AuthContext';
import { WAIVE_PERMISSION, showWaiveButton } from './waiveRules';
import { salesAPI, paymentAPI, projectPaymentAPI } from '../../services/api';
import { downloadFromApi, blobErrorMessage } from '../../utils/downloadFile';
import { formatCurrency, formatDate, formatDateTime, formatPercentage } from '../../utils/formatters';
import TallySentLine, { useTallySent } from '../../components/tally/TallySentLine';
import { serverReason } from '../../utils/plainError';
import PaymentEntryForm, { unpaidInOrder } from './PaymentEntryForm';
import AddToCalendarButton from '../../components/calendar/AddToCalendarButton';
import WhatsAppButton from '../../components/whatsapp/WhatsAppButton';

// Constants
const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash', icon: '' },
  { value: 'cheque', label: 'Cheque', icon: '' },
  { value: 'bank_transfer', label: 'Bank transfer', icon: '' },
  { value: 'online_payment', label: 'Online payment', icon: '' },
  { value: 'card_payment', label: 'Card', icon: '' },
  { value: 'demand_draft', label: 'Demand draft', icon: '' },
  { value: 'home_loan', label: 'Home loan', icon: '' },
];

const INSTALLMENT_STATUSES = [
  { value: 'pending', label: 'Pending', color: 'default' },
  { value: 'due', label: 'Due', color: 'warning' },
  { value: 'overdue', label: 'Overdue', color: 'error' },
  { value: 'partially_paid', label: 'Partially Paid', color: 'info' },
  { value: 'paid', label: 'Paid', color: 'success' },
  { value: 'waived', label: 'Waived', color: 'secondary' },
];

const TRANSACTION_STATUS_LABELS = {
  completed: 'Received', cleared: 'Cleared', pending: 'Not cleared yet', clearing: 'Clearing',
  processing: 'Clearing', verified: 'Checked', bounced: 'Bounced', cancelled: 'Cancelled',
  refunded: 'Refunded', failed: 'Failed',
};

const PLAN_STATUS_LABELS = {
  active: 'Active', completed: 'Fully paid', cancelled: 'Cancelled', suspended: 'On hold', defaulted: 'Defaulted',
};

const MILESTONE_LABELS = {
  booking: 'Booking', time_based: 'Time based', construction: 'Construction', possession: 'Possession', custom: 'Custom',
};
const milestoneLabel = (type) => MILESTONE_LABELS[type] || type?.replace('_', ' ');

const planTypeLabel = (type) => PLAN_TYPES.find(t => t.value === type)?.label || type?.replace('_', ' ');

const PLAN_TYPES = [
  { value: 'construction_linked', label: 'Construction linked', description: 'Instalments fall due as construction milestones are reached' },
  { value: 'time_based', label: 'Time based', description: 'Instalments fall due on fixed dates' },
  { value: 'milestone_based', label: 'Milestone based', description: 'Instalments fall due as project milestones are reached' },
  { value: 'custom', label: 'Custom', description: 'A plan made for this customer' },
];

// ============================================================================
// FIXED CREATE PAYMENT PLAN COMPONENT - FOLLOWING CreateSalePage.js PATTERN
// ============================================================================

const CreatePaymentPlan = ({ 
  sale, 
  onPlanCreated, 
  onClose,
  open = false 
}) => {
  const [step, setStep] = useState(0);
  const [templates, setTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [paymentSchedule, setPaymentSchedule] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [error, setError] = useState('');

  const steps = [
    'Choose a plan',
    'Check the instalments', 
    'Save the plan'
  ];

  // Load payment templates when component mounts or sale changes
  useEffect(() => {
    if (sale && open) {
      loadPaymentTemplates();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sale, open]);

  const loadPaymentTemplates = async () => {
    try {
      setLoadingTemplates(true);
      setError('');
      
      console.log('🔄 Loading payment templates for sale:', sale._id, 'project:', sale.project);
      
      // Get project ID - handle both populated and non-populated project
      const projectId = sale.project?._id || sale.project;
      
      if (!projectId) {
        throw new Error('Project information not found for this booking');
      }
      
      // FIXED: Use the correct API method that matches your CreateSalePage.js
      const response = await projectPaymentAPI.getPaymentPlanTemplates(projectId);
      const templatesData = response.data?.data || response.data || [];
      
      console.log('📊 Templates loaded:', templatesData.length);
      setTemplates(templatesData);
      
    } catch (error) {
      console.error('❌ Error loading templates:', error);
      setError('We could not load the payment plan templates. Check your internet and try again.');
      setTemplates([]);
    } finally {
      setLoadingTemplates(false);
    }
  };

  // Generate payment schedule when template is selected
  const generatePaymentSchedule = useCallback((template) => {
    if (!template || !sale) return [];

    const totalAmount = sale.salePrice || sale.finalAmount || 0;
    const startDate = new Date();

    return template.installments.map((installment, index) => {
      const amount = Math.round((totalAmount * installment.percentage) / 100);
      const dueDate = new Date(startDate);
      dueDate.setDate(dueDate.getDate() + (installment.dueAfterDays || 0));

      return {
        installmentNumber: installment.installmentNumber || index + 1,
        description: installment.description,
        percentage: installment.percentage,
        amount: amount,
        dueDate: dueDate,
        milestoneType: installment.milestoneType,
        status: 'pending',
        isOptional: installment.isOptional || false,
      };
    });
  }, [sale]);

  // Handle template selection
  const handleTemplateSelect = (template) => {
    setSelectedTemplate(template);
    const schedule = generatePaymentSchedule(template);
    setPaymentSchedule(schedule);
  };

  // Handle payment plan creation
  const handleCreatePlan = async () => {
    if (!selectedTemplate || !paymentSchedule.length) {
      setError('Choose a payment plan template first.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      
      // FIXED: Use the correct API method and data structure
      const planData = {
        saleId: sale._id,
        templateName: selectedTemplate.name,
        paymentPlanSnapshot: {
          templateId: selectedTemplate._id,
          templateName: selectedTemplate.name,
          planType: selectedTemplate.planType,
          installments: paymentSchedule,
          gracePeriodDays: selectedTemplate.gracePeriodDays || 7,
          lateFeeRate: selectedTemplate.lateFeeRate || 0,
        }
      };

      console.log('📝 Creating payment plan with data:', planData);
      
      // FIXED: Use the correct API method name that exists in your backend
      const response = await paymentAPI.createPaymentPlan(planData);
      
      console.log('✅ Payment plan created successfully:', response.data);
      
      // Call the callback to refresh parent data
      if (onPlanCreated) {
        onPlanCreated();
      }
      
      // Close the dialog
      if (onClose) {
        onClose();
      }
      
    } catch (error) {
      console.error('❌ Error creating payment plan:', error);
      setError(serverReason(error, 'We could not save the payment plan. Check your internet and try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleNext = () => {
    if (step === 0 && !selectedTemplate) {
      setError('Choose a payment plan template.');
      return;
    }
    setStep(prev => prev + 1);
    setError('');
  };

  const handleBack = () => {
    setStep(prev => prev - 1);
    setError('');
  };

  const renderStepContent = (stepIndex) => {
    switch (stepIndex) {
      case 0: // Select Payment Template
        if (loadingTemplates) {
          return (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
              <CircularProgress />
              <Typography sx={{ ml: 2 }}>Loading templates...</Typography>
            </Box>
          );
        }

        if (templates.length === 0) {
          return (
            <Alert severity="warning">
              <Typography variant="h6" gutterBottom>No payment plan templates yet</Typography>
              <Typography variant="body2">
                This project has no payment plan templates.
                Ask your admin to add one for this project.
              </Typography>
            </Alert>
          );
        }

        return (
          <Grid container spacing={2}>
            {templates.map(template => (
              <Grid item xs={12} sm={6} md={4} key={template._id}>
                <Card 
                  sx={{ 
                    cursor: 'pointer',
                    border: selectedTemplate?._id === template._id ? 2 : 1,
                    borderColor: selectedTemplate?._id === template._id ? 'primary.main' : 'divider',
                    '&:hover': { borderColor: 'primary.main' }
                  }}
                  onClick={() => handleTemplateSelect(template)}
                >
                  <CardHeader
                    avatar={
                      <Avatar sx={{ bgcolor: selectedTemplate?._id === template._id ? 'primary.main' : 'grey.400' }}>
                        {selectedTemplate?._id === template._id ? <CheckCircle /> : <AccountBalance />}
                      </Avatar>
                    }
                    title={template.name}
                    subheader={planTypeLabel(template.planType)}
                  />
                  <CardContent>
                    <Typography variant="body2" color="textSecondary" gutterBottom>
                      {template.description || 'Payment plan'}
                    </Typography>
                    
                    <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
                      <Chip 
                        label={`${template.installments?.length || 0} instalments`} 
                        size="small" 
                        variant="outlined"
                      />
                      <Chip 
                        label={`${template.gracePeriodDays || 0} days grace period`} 
                        size="small" 
                        variant="outlined"
                      />
                    </Stack>

                    <Typography variant="caption" color="textSecondary" gutterBottom>
                      Main instalments:
                    </Typography>
                    {template.installments?.slice(0, 3).map((installment, index) => (
                      <Box key={index} sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                        <Typography variant="caption" noWrap sx={{ maxWidth: '70%' }}>
                          {installment.description}
                        </Typography>
                        <Typography variant="caption" fontWeight="medium">
                          {formatPercentage(installment.percentage)}
                        </Typography>
                      </Box>
                    ))}
                    {(template.installments?.length || 0) > 3 && (
                      <Typography variant="caption" color="textSecondary">
                        +{(template.installments?.length || 0) - 3} more
                      </Typography>
                    )}
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        );

      case 1: // Review Payment Schedule
        if (!selectedTemplate || !paymentSchedule.length) {
          return (
            <Alert severity="warning">
              There are no instalments to show. Go back and choose a template.
            </Alert>
          );
        }

        return (
          <Box>
            <Typography variant="h6" gutterBottom>
              Instalments in this plan
            </Typography>
            <Typography variant="body2" color="textSecondary" gutterBottom>
              Template: {selectedTemplate.name} • Total: {formatCurrency(sale.salePrice || 0)}
            </Typography>

            <TableContainer component={Paper} variant="outlined" sx={{ mt: 2 }}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>#</TableCell>
                    <TableCell>Description</TableCell>
                    <TableCell>Milestone</TableCell>
                    <TableCell align="right">Share</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell>Due date</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {paymentSchedule.map((installment, index) => (
                    <TableRow key={index}>
                      <TableCell>#{installment.installmentNumber}</TableCell>
                      <TableCell>{installment.description}</TableCell>
                      <TableCell>
                        <Chip 
                          label={milestoneLabel(installment.milestoneType)} 
                          size="small" 
                          variant="outlined"
                          sx={{ textTransform: 'capitalize' }}
                        />
                      </TableCell>
                      <TableCell align="right">{formatPercentage(installment.percentage)}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                        {formatCurrency(installment.amount)}
                      </TableCell>
                      <TableCell>{formatDate(installment.dueDate)}</TableCell>
                    </TableRow>
                  ))}
                  
                  {/* Total Row */}
                  <TableRow sx={{ bgcolor: 'primary.50' }}>
                    <TableCell colSpan={3} align="right">
                      <Typography variant="h6" fontWeight="bold">Total</Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="h6" fontWeight="bold">100%</Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="h6" fontWeight="bold" color="primary">
                        {formatCurrency(paymentSchedule.reduce((sum, inst) => sum + inst.amount, 0))}
                      </Typography>
                    </TableCell>
                    <TableCell></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        );

      case 2: // Confirm & Create
        return (
          <Box>
            <Typography variant="h6" gutterBottom>
              Check and save the plan
            </Typography>
            
            <Grid container spacing={3}>
              <Grid item xs={12} md={6}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                      Booking
                    </Typography>
                    <Typography variant="body2">
                      Booking no.: {sale.saleNumber || '—'}
                    </Typography>
                    <Typography variant="body2">
                      Customer: {sale.lead?.firstName} {sale.lead?.lastName}
                    </Typography>
                    <Typography variant="body2">
                      Unit: {sale.unit?.unitNumber}
                    </Typography>
                    <Typography variant="body2">
                      Booking amount: {formatCurrency(sale.salePrice || 0)}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
              
              <Grid item xs={12} md={6}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                      Payment plan
                    </Typography>
                    <Typography variant="body2">
                      Template: {selectedTemplate?.name}
                    </Typography>
                    <Typography variant="body2">
                      Plan type: {planTypeLabel(selectedTemplate?.planType)}
                    </Typography>
                    <Typography variant="body2">
                      Instalments: {paymentSchedule.length}
                    </Typography>
                    <Typography variant="body2">
                      Grace period: {selectedTemplate?.gracePeriodDays || 0} days
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>

            <Alert severity="info" sx={{ mt: 2 }}>
              <Typography variant="body2">
                This will add a payment plan with {paymentSchedule.length} instalments to this booking.
                You cannot undo this.
              </Typography>
            </Alert>
          </Box>
        );

      default:
        return null;
    }
  };

  return (
    <Dialog 
      open={open} 
      onClose={onClose} 
      maxWidth="lg" 
      fullWidth
      PaperProps={{ sx: { minHeight: '70vh' } }}
    >
      <DialogTitle>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h5">
              Add payment plan
            </Typography>
            <Typography variant="body2" color="textSecondary">
              Set the instalments for booking {sale?.saleNumber || ''}
            </Typography>
          </Box>
          <IconButton onClick={onClose}>
            <Clear />
          </IconButton>
        </Box>
      </DialogTitle>
      
      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <Stepper activeStep={step} orientation="horizontal" sx={{ mb: 3 }}>
          {steps.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>
        
        <Box sx={{ minHeight: 400 }}>
          {renderStepContent(step)}
        </Box>
      </DialogContent>
      
      <DialogActions sx={{ p: 3 }}>
        <Button onClick={onClose}>
          Cancel
        </Button>
        
        {step > 0 && (
          <Button
            onClick={handleBack}
            startIcon={<ArrowBack />}
          >
            Back
          </Button>
        )}
        
        {step < steps.length - 1 ? (
          <Button
            variant="contained"
            onClick={handleNext}
            endIcon={<ArrowForward />}
            disabled={step === 0 && !selectedTemplate}
          >
            Next
          </Button>
        ) : (
          <Button
            variant="contained"
            onClick={handleCreatePlan}
            disabled={loading || !selectedTemplate}
            startIcon={loading ? <CircularProgress size={20} /> : <Save />}
          >
            {loading ? 'Saving plan...' : 'Save payment plan'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

// ============================================================================
// FIXED PAYMENT PLAN OVERVIEW COMPONENT
// ============================================================================

const PaymentPlanOverview = ({ paymentPlan, sale, onRefresh, financialSummary, installments }) => {
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  
  // FIXED: If no payment plan exists, show the create option with dialog
  if (!paymentPlan) {
    return (
      <>
        <Alert severity="info" sx={{ mb: 3 }}>
          <Typography variant="h6" gutterBottom>No payment plan yet</Typography>
          <Typography variant="body2" sx={{ mb: 2 }}>
            This booking has no payment plan yet. Add one from the
            templates for this project.
          </Typography>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => setShowCreateDialog(true)}
            size="large"
          >
            Add payment plan
          </Button>
        </Alert>

        {/* FIXED: Use the corrected CreatePaymentPlan component */}
        <CreatePaymentPlan
          open={showCreateDialog}
          onClose={() => setShowCreateDialog(false)}
          sale={sale}
          onPlanCreated={() => {
            setShowCreateDialog(false);
            onRefresh(); // Refresh the parent component to load the new payment plan
          }}
        />
      </>
    );
  }

  // Totals come from the server (the top-level financialSummary).
  const totalAmount = financialSummary?.totalAmount || paymentPlan.totalAmount || 0;
  const totalPaid = financialSummary?.totalPaid || 0;
  const totalOutstanding = financialSummary?.totalOutstanding || 0;
  const completionPercentage = totalAmount > 0 ? Math.min(100, (totalPaid / totalAmount) * 100) : 0;

  // The oldest instalment that still has money to pay.
  const nextUnpaid = unpaidInOrder(installments)[0];
  const nextLeft = nextUnpaid ? (nextUnpaid.pendingAmount || 0) : 0;
  const nextIsLate = nextUnpaid ? new Date(nextUnpaid.currentDueDate) < new Date(new Date().setHours(0, 0, 0, 0)) : false;

  const figures = [
    { label: 'Total to pay', value: totalAmount, color: 'text.primary' },
    { label: 'Paid so far', value: totalPaid, color: 'success.main' },
    { label: 'Outstanding', value: totalOutstanding, color: totalOutstanding > 0 ? 'warning.main' : 'text.primary' },
  ];

  return (
    <Card>
      <CardContent>
        <Grid container spacing={2}>
          {figures.map((figure) => (
            <Grid item xs={12} sm={4} key={figure.label}>
              <Typography variant="body2" color="textSecondary">{figure.label}</Typography>
              <Typography variant="h5" fontWeight="bold" color={figure.color}>
                {formatCurrency(figure.value)}
              </Typography>
            </Grid>
          ))}
        </Grid>

        <LinearProgress
          variant="determinate"
          value={completionPercentage}
          sx={{ height: 8, borderRadius: 4, mt: 2 }}
        />
        <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
          {formatPercentage(completionPercentage)} paid.{' '}
          {nextUnpaid
            ? `${nextIsLate ? 'Overdue' : 'Next'}: instalment ${nextUnpaid.installmentNumber}, ${formatCurrency(nextLeft)}, due ${formatDate(nextUnpaid.currentDueDate)}.`
            : 'All instalments are paid.'}
        </Typography>

        <Box sx={{ mt: 1 }}>
          <Link component="button" type="button" variant="body2" onClick={() => setShowDetails((open) => !open)}>
            {showDetails ? 'Hide more details' : 'More details'}
          </Link>
          <Collapse in={showDetails} unmountOnExit>
            <Grid container spacing={2} sx={{ mt: 0 }}>
              {[
                { label: 'Plan type', value: PLAN_TYPES.find(t => t.value === paymentPlan.planType)?.label || planTypeLabel(paymentPlan.planType) || 'Not set' },
                { label: 'Template', value: paymentPlan.templateUsed || 'Custom plan' },
                { label: 'Status', value: PLAN_STATUS_LABELS[paymentPlan.status] || 'Active' },
                { label: 'Grace period', value: `${paymentPlan.paymentTerms?.gracePeriodDays || 0} days` },
                { label: 'Interest on delayed payment', value: `${formatPercentage(paymentPlan.paymentTerms?.lateFeeRate || 0)} per month` },
                { label: 'Added on', value: formatDate(paymentPlan.createdAt) },
              ].map((detail) => (
                <Grid item xs={6} sm={4} key={detail.label}>
                  <Typography variant="body2" color="textSecondary">{detail.label}</Typography>
                  <Typography variant="body1" fontWeight="medium">{detail.value}</Typography>
                </Grid>
              ))}
            </Grid>
          </Collapse>
        </Box>
      </CardContent>
    </Card>
  );
};

// ============================================================================
// INSTALLMENTS MANAGEMENT COMPONENT
// ============================================================================

const InstallmentsManagement = ({ saleId, paymentPlan, installments, onRefresh }) => {
  const { checkPerm } = useAuth();
  const canWaive = typeof checkPerm === 'function' && checkPerm(WAIVE_PERMISSION);
  const [editingInstallment, setEditingInstallment] = useState(null);
  const [editDialog, setEditDialog] = useState(false);
  const [waiveDialog, setWaiveDialog] = useState({ open: false, installment: null });
  const [formData, setFormData] = useState({ amount: 0, dueDate: null, reason: '' });
  const [loading, setLoading] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const handleEditInstallment = (installment) => {
    setEditingInstallment(installment);
    setFormData({
      amount: installment.currentAmount,
      dueDate: new Date(installment.currentDueDate),
      reason: ''
    });
    setEditDialog(true);
  };

  const handleSaveInstallment = async () => {
    try {
      setLoading(true);
      await paymentAPI.updateInstallment(editingInstallment._id, {
        amount: formData.amount,
        dueDate: formData.dueDate,
        reason: formData.reason
      });
      
      setSnackbar({ open: true, message: 'Instalment saved', severity: 'success' });
      setEditDialog(false);
      onRefresh();
    } catch (error) {
      setSnackbar({ open: true, message: serverReason(error, 'We could not save this instalment. Try again.'), severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleWaiveInstallment = async () => {
    try {
      setLoading(true);
      await paymentAPI.waiveInstallment(waiveDialog.installment._id, {
        reason: formData.reason.trim()
      });
      
      setSnackbar({ open: true, message: 'Instalment waived', severity: 'success' });
      setWaiveDialog({ open: false, installment: null });
      onRefresh();
    } catch (error) {
      setSnackbar({ open: true, message: serverReason(error, 'We could not waive this instalment. Try again.'), severity: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const getStatusChip = (status) => {
    const config = INSTALLMENT_STATUSES.find(s => s.value === status) || INSTALLMENT_STATUSES[0];
    return <Chip label={config.label} color={config.color} size="small" />;
  };

  const getRowColor = (installment) => {
    if (installment.status === 'overdue') return 'error.50';
    if (installment.status === 'due') return 'warning.50';
    if (installment.status === 'paid') return 'success.50';
    return 'transparent';
  };

  return (
    <Box>
      <Card>
        <CardHeader title="Instalments" />
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>#</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell align="right">Paid</TableCell>
                  <TableCell align="right">Outstanding</TableCell>
                  <TableCell>Due date</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {installments?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} sx={{ textAlign: 'center', py: 4 }}>
                      <Typography variant="body2" color="textSecondary">
                        No instalments yet.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  installments?.map((installment) => (
                    <TableRow 
                      key={installment._id}
                      sx={{ backgroundColor: getRowColor(installment) }}
                    >
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium">
                          #{installment.installmentNumber}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {installment.description}
                        </Typography>
                        {installment.isOptional && (
                          <Chip label="Optional" size="small" color="info" sx={{ mt: 0.5 }} />
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip 
                          label={milestoneLabel(installment.milestoneType)} 
                          size="small" 
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" fontWeight="medium">
                          {formatCurrency(installment.currentAmount)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" color="success.main">
                          {formatCurrency(installment.paidAmount || 0)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" color="warning.main">
                          {formatCurrency(installment.pendingAmount || 0)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {formatDate(installment.currentDueDate)}
                        </Typography>
                        {installment.isOverdue && (
                          <Typography variant="caption" color="error">
                            {installment.daysOverdue} days overdue
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        {getStatusChip(installment.status)}
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', gap: 1 }}>
                          <Tooltip title="Change instalment">
                            <IconButton 
                              size="small" 
                              onClick={() => handleEditInstallment(installment)}
                              disabled={installment.status === 'paid' || installment.status === 'waived'}
                            >
                              <Edit fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {['pending', 'due', 'overdue', 'partially_paid'].includes(installment.status) && (
                            <AddToCalendarButton type="payment" id={installment._id} compact label="Add this due date to my calendar" />
                          )}
                          {/* Payment reminder for this instalment */}
                          {!['paid', 'waived'].includes(installment.status) && (
                            <WhatsAppButton type="installment" id={installment._id} variant="icon" size="small" />
                          )}
                          {showWaiveButton(installment, canWaive) && (
                            <Tooltip title="Waive instalment">
                              <IconButton 
                                size="small" 
                                color="secondary"
                                aria-label="Waive instalment"
                                onClick={() => {
                                  setFormData(prev => ({ ...prev, reason: '' }));
                                  setWaiveDialog({ open: true, installment });
                                }}
                              >
                                <Cancel fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Edit Installment Dialog */}
      <Dialog open={editDialog} onClose={() => setEditDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Change instalment</DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ pt: 1 }}>
            <TextField
              fullWidth
              label="Amount"
              type="number"
              value={formData.amount}
              onChange={(e) => setFormData(prev => ({ ...prev, amount: parseFloat(e.target.value) || 0 }))}
              InputProps={{
                startAdornment: <InputAdornment position="start">₹</InputAdornment>,
              }}
            />
            <LocalizationProvider dateAdapter={AdapterDateFns}>
              <DatePicker
                label="Due date"
                value={formData.dueDate}
                onChange={(date) => setFormData(prev => ({ ...prev, dueDate: date }))}
                slotProps={{ textField: { fullWidth: true } }}
              />
            </LocalizationProvider>
            <TextField
              fullWidth
              label="Why are you changing it?"
              multiline
              rows={3}
              value={formData.reason}
              onChange={(e) => setFormData(prev => ({ ...prev, reason: e.target.value }))}
              required
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditDialog(false)}>Cancel</Button>
          <Button 
            onClick={handleSaveInstallment} 
            variant="contained"
            disabled={loading || !formData.reason}
          >
            {loading ? <CircularProgress size={20} /> : 'Save changes'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Waive Installment Dialog */}
      <Dialog open={waiveDialog.open} onClose={() => setWaiveDialog({ open: false, installment: null })}>
        <DialogTitle>Waive instalment</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Waive this instalment? The customer will not have to pay it. You cannot undo this.
          </DialogContentText>
          <TextField
            fullWidth
            label="Why are you waiving it?"
            multiline
            rows={3}
            value={formData.reason}
            onChange={(e) => setFormData(prev => ({ ...prev, reason: e.target.value }))}
            required
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setWaiveDialog({ open: false, installment: null })}>Cancel</Button>
          <Button 
            onClick={handleWaiveInstallment} 
            color="warning" 
            variant="contained"
            disabled={loading || !formData.reason.trim()}
          >
            {loading ? <CircularProgress size={20} /> : 'Waive instalment'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar(prev => ({ ...prev, open: false }))}
      >
        <Alert severity={snackbar.severity} onClose={() => setSnackbar(prev => ({ ...prev, open: false }))}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

// ============================================================================
// PAYMENT TRANSACTIONS COMPONENT
// ============================================================================

const PaymentTransactions = ({ saleId, paymentPlan, transactions, onRefresh, onRecordPayment, canRecordPayment = true }) => {
  const [editDialog, setEditDialog] = useState({ open: false, transaction: null, amount: '', reason: '' });
  const [verifyDialog, setVerifyDialog] = useState({
    open: false, transaction: null, verificationStatus: 'verified', verificationNotes: '', bankStatementMatched: true,
  });
  const [saving, setSaving] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  // "Sent to Tally on …" under each payment (only for people with Tally access).
  const sentToTally = useTallySent('receipt', (transactions || []).map((t) => t._id));

  const handleDownloadReceipt = async (transaction) => {
    try {
      await downloadFromApi(
        paymentAPI.downloadReceiptPdf(transaction._id),
        `Receipt-${transaction.receiptNumber || transaction.transactionNumber || transaction._id}.pdf`
      );
    } catch (error) {
      setSnackbar({
        open: true,
        message: await blobErrorMessage(error, 'We could not download the receipt. Try again.'),
        severity: 'error',
      });
    }
  };

  const apiMessage = (error, fallback) =>
    error?.response?.data?.message || (error?.response ? fallback : 'No internet. Check your connection and try again.');

  const closeEditDialog = () => setEditDialog({ open: false, transaction: null, amount: '', reason: '' });
  const closeVerifyDialog = () => setVerifyDialog({
    open: false, transaction: null, verificationStatus: 'verified', verificationNotes: '', bankStatementMatched: true,
  });

  const editAmount = parseFloat(editDialog.amount);
  const editIsValid =
    editAmount > 0 &&
    editAmount !== editDialog.transaction?.amount &&
    editDialog.reason.trim().length >= 5;

  const handleSaveEdit = async () => {
    if (!editIsValid) return;
    try {
      setSaving(true);
      await paymentAPI.updatePaymentTransaction(editDialog.transaction._id, {
        amount: editAmount,
        reason: editDialog.reason.trim(),
      });
      setSnackbar({ open: true, message: 'Payment amount corrected', severity: 'success' });
      closeEditDialog();
      onRefresh();
    } catch (error) {
      setSnackbar({ open: true, message: apiMessage(error, serverReason(error, 'We could not change this payment. Try again.')), severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVerification = async () => {
    try {
      setSaving(true);
      await paymentAPI.verifyPaymentTransaction(verifyDialog.transaction._id, {
        verificationStatus: verifyDialog.verificationStatus,
        verificationNotes: verifyDialog.verificationNotes.trim(),
        bankStatementMatched: verifyDialog.bankStatementMatched,
      });
      setSnackbar({
        open: true,
        message: verifyDialog.verificationStatus === 'verified'
          ? 'Payment checked and marked as cleared'
          : 'Saved. This payment is marked as not matching.',
        severity: 'success',
      });
      closeVerifyDialog();
      onRefresh();
    } catch (error) {
      setSnackbar({ open: true, message: apiMessage(error, serverReason(error, 'We could not save the check. Try again.')), severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const isClosed = (transaction) => ['bounced', 'cancelled', 'refunded'].includes(transaction.status);
  const isVerified = (transaction) => transaction.verification?.verificationStatus === 'verified';

  const getPaymentMethodIcon = (method) => {
    const config = PAYMENT_METHODS.find(m => m.value === method);
    return config?.icon || '';
  };

  const getTransactionStatusColor = (status) => {
    switch (status) {
      case 'completed': return 'success';
      case 'cleared': return 'success';
      case 'pending': return 'warning';
      case 'cancelled': return 'error';
      case 'bounced': return 'error';
      case 'verified': return 'info';
      default: return 'default';
    }
  };

  return (
    <Box>
      <Card>
        <CardHeader title="Payments received" />
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Payment no.</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell>How paid</TableCell>
                  <TableCell>Payment date</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Notes</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {transactions?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} sx={{ textAlign: 'center', py: 4 }}>
                      <Typography variant="body2" color="textSecondary">
                        No payments yet.
                      </Typography>
                      {canRecordPayment && (
                        <Button
                          variant="contained"
                          startIcon={<Add />}
                          onClick={onRecordPayment}
                          sx={{ mt: 2 }}
                        >
                          Record payment
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ) : (
                  transactions?.map((transaction) => (
                    <TableRow key={transaction._id}>
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium">
                          {transaction.transactionNumber || transaction._id?.slice(-8)}
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          {formatDateTime(transaction.createdAt)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" fontWeight="bold" color="primary">
                          {formatCurrency(transaction.amount)}
                        </Typography>
                        {transaction.processingFee > 0 && (
                          <Typography variant="caption" color="textSecondary">
                            Fee: {formatCurrency(transaction.processingFee)}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Typography variant="body2">
                            {getPaymentMethodIcon(transaction.paymentMethod)}
                          </Typography>
                          <Typography variant="body2">
                            {PAYMENT_METHODS.find(m => m.value === transaction.paymentMethod)?.label || transaction.paymentMethod}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {formatDate(transaction.paymentDate)}
                        </Typography>
                        <TallySentLine info={sentToTally[transaction._id]} />
                      </TableCell>
                      <TableCell>
                        <Chip 
                          label={TRANSACTION_STATUS_LABELS[transaction.status] || transaction.status} 
                          color={getTransactionStatusColor(transaction.status)}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" noWrap sx={{ maxWidth: 150 }}>
                          {transaction.notes || '-'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', gap: 1 }}>
                          {!isClosed(transaction) && (
                            <Tooltip title="Correct the amount">
                              <IconButton
                                size="small"
                                onClick={() => setEditDialog({
                                  open: true, transaction, amount: String(transaction.amount ?? ''), reason: '',
                                })}
                              >
                                <Edit fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {!isClosed(transaction) && !isVerified(transaction) && (
                            <Tooltip title="Check against bank statement">
                              <IconButton
                                size="small"
                                color="info"
                                onClick={() => setVerifyDialog({
                                  open: true, transaction, verificationStatus: 'verified',
                                  verificationNotes: '', bankStatementMatched: true,
                                })}
                              >
                                <CheckCircle fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {!['bounced', 'cancelled', 'refunded'].includes(transaction.status) && (
                            <Tooltip title="Download receipt">
                              <IconButton size="small" onClick={() => handleDownloadReceipt(transaction)}>
                                <Receipt fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {/* Thank the buyer and share the receipt link */}
                          {!['bounced', 'cancelled', 'refunded', 'failed'].includes(transaction.status) && (
                            <WhatsAppButton type="transaction" id={transaction._id} variant="icon" size="small" />
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Correct Amount Dialog */}
      <Dialog open={editDialog.open} onClose={saving ? undefined : closeEditDialog} maxWidth="sm" fullWidth>
        <DialogTitle>Correct the amount</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            Amount entered: <strong>{formatCurrency(editDialog.transaction?.amount || 0)}</strong>.
            We save the change with your name and reason, and update the payment plan.
          </DialogContentText>
          <Stack spacing={2}>
            <TextField
              fullWidth
              label="Correct amount"
              type="number"
              value={editDialog.amount}
              onChange={(e) => setEditDialog(prev => ({ ...prev, amount: e.target.value }))}
              InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
              required
            />
            <TextField
              fullWidth
              label="Why are you correcting it?"
              value={editDialog.reason}
              onChange={(e) => setEditDialog(prev => ({ ...prev, reason: e.target.value }))}
              helperText="Needed. For example: typing mistake, cheque was for a different amount."
              multiline
              minRows={2}
              required
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeEditDialog} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={handleSaveEdit} disabled={!editIsValid || saving}>
            {saving ? 'Saving…' : 'Save correction'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Verify Payment Dialog */}
      <Dialog open={verifyDialog.open} onClose={saving ? undefined : closeVerifyDialog} maxWidth="sm" fullWidth>
        <DialogTitle>Check this payment</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            {formatCurrency(verifyDialog.transaction?.amount || 0)} received on{' '}
            {verifyDialog.transaction ? formatDate(verifyDialog.transaction.paymentDate) : ''}.
            Check it against the bank statement.
          </DialogContentText>
          <Stack spacing={2}>
            <FormControl fullWidth>
              <InputLabel>Result</InputLabel>
              <Select
                label="Result"
                value={verifyDialog.verificationStatus}
                onChange={(e) => setVerifyDialog(prev => ({
                  ...prev,
                  verificationStatus: e.target.value,
                  bankStatementMatched: e.target.value === 'verified',
                }))}
              >
                <MenuItem value="verified">Matches. Payment received, mark as cleared</MenuItem>
                <MenuItem value="discrepancy">Does not match the bank statement</MenuItem>
              </Select>
            </FormControl>
            <TextField
              fullWidth
              label="Notes"
              value={verifyDialog.verificationNotes}
              onChange={(e) => setVerifyDialog(prev => ({ ...prev, verificationNotes: e.target.value }))}
              helperText={verifyDialog.verificationStatus === 'discrepancy' ? 'Needed. Say what does not match.' : 'Optional'}
              multiline
              minRows={2}
              required={verifyDialog.verificationStatus === 'discrepancy'}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeVerifyDialog} disabled={saving}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleSaveVerification}
            disabled={saving || (verifyDialog.verificationStatus === 'discrepancy' && !verifyDialog.verificationNotes.trim())}
          >
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar(prev => ({ ...prev, open: false }))}
      >
        <Alert severity={snackbar.severity} onClose={() => setSnackbar(prev => ({ ...prev, open: false }))}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

// ============================================================================
// MAIN PAYMENT PLAN PAGE COMPONENT - FIXED VERSION
// ============================================================================

const PaymentPlanPage = () => {
  const { saleId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { hasPermission } = useAuth();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  // State management - ADDED financialSummary state
  const [sale, setSale] = useState(null);
  const [paymentPlan, setPaymentPlan] = useState(null);
  const [installments, setInstallments] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [financialSummary, setFinancialSummary] = useState(null); // NEW STATE
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState(0);
  const [openRecordPayment, setOpenRecordPayment] = useState(false);
  const [savedMessage, setSavedMessage] = useState(location.state?.message || '');
  const [refreshing, setRefreshing] = useState(false);

  // Check permissions
  const canViewPayments = hasPermission && typeof hasPermission === 'function' ? hasPermission('SALES') : true;
  const canEditPayments = hasPermission && typeof hasPermission === 'function' ? hasPermission('SALES') : true;

  // FIXED loadData function to handle the correct data structure
  const loadData = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true);
      setError(null);

      // Load sale data first
      const saleResponse = await salesAPI.getSale(saleId);
      const saleData = saleResponse.data.data || saleResponse.data;
      setSale(saleData);

      // Try to load payment plan
      try {
        const planResponse = await paymentAPI.getPaymentPlanDetails(saleId);
        const planData = planResponse.data.data;
        
        // Extract the correct data from API response
        setPaymentPlan(planData.paymentPlan);
        setInstallments(planData.installments || []);
        setTransactions(planData.transactions || []);
        setFinancialSummary(planData.financialSummary); // USE ROOT LEVEL financialSummary
        
        
      } catch (planError) {
        console.error('Payment plan loading error:', planError);
        // Payment plan doesn't exist - this is expected for new sales
        if (planError.response?.status === 404) {
          setPaymentPlan(null);
          setInstallments([]);
          setTransactions([]);
          setFinancialSummary(null);
        } else {
          throw planError; // Re-throw other errors
        }
      }

    } catch (error) {
      console.error('Error loading payment plan data:', error);
      setError('We could not load the payment plan. Check your internet and try again.');
    } finally {
      setLoading(false);
      if (showRefreshing) setRefreshing(false);
    }
  }, [saleId]);

  // Initial load
  useEffect(() => {
    if (saleId) {
      loadData();
    }
  }, [loadData, saleId]);

  // Handle refresh
  const handleRefresh = () => {
    loadData(true);
  };

  // Open the payment form
  const handleRecordPayment = () => {
    setOpenRecordPayment(true);
  };

  if (!canViewPayments) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">
          You are not allowed to see payment plans. Ask your admin.
        </Alert>
      </Box>
    );
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 400 }}>
        <CircularProgress size={60} />
        <Box sx={{ ml: 2 }}>
          <Typography variant="h6">Loading payment plan...</Typography>
          <Typography variant="body2" color="textSecondary">
            Please wait
          </Typography>
        </Box>
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
        <Button variant="contained" onClick={handleRefresh} startIcon={<Refresh />}>
          Try again
        </Button>
      </Box>
    );
  }

  if (!sale) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="warning">
          We could not find this booking.
        </Alert>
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
              Payment plan
            </Typography>
            <Typography variant="body1" color="textSecondary">
              {[`${sale.lead?.firstName || ''} ${sale.lead?.lastName || ''}`.trim(), sale.project?.name, sale.unit?.unitNumber ? `Unit ${sale.unit.unitNumber}` : ''].filter(Boolean).join(' · ')}
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Button
            variant="outlined"
            startIcon={<Receipt />}
            onClick={() => navigate(`/sales/${saleId}`)}
          >
            See booking
          </Button>
          <WhatsAppButton type="sale" id={saleId} />
          {paymentPlan && (
            <Button
              variant="outlined"
              startIcon={<Print />}
              onClick={() => window.print()}
            >
              Print
            </Button>
          )}
          {paymentPlan && canEditPayments && (
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={handleRecordPayment}
            >
              Record payment
            </Button>
          )}
        </Box>
      </Box>

      {/* Progress bar for refreshing */}
      {refreshing && <LinearProgress sx={{ mb: 2 }} />}

      {!paymentPlan ? (
        <PaymentPlanOverview
          paymentPlan={paymentPlan}
          sale={sale}
          onRefresh={handleRefresh}
        />
      ) : (
        <Stack spacing={3}>
          <PaymentPlanOverview
            paymentPlan={paymentPlan}
            sale={sale}
            onRefresh={handleRefresh}
            financialSummary={financialSummary}
            installments={installments}
          />

          <Card>
            <Tabs value={activeTab} onChange={(e, v) => setActiveTab(v)}>
              <Tab label={`Instalments (${installments.length})`} />
              <Tab label={`Payments received (${transactions.length})`} />
            </Tabs>
          </Card>

          {activeTab === 0 ? (
            <InstallmentsManagement
              saleId={saleId}
              paymentPlan={paymentPlan}
              installments={installments}
              onRefresh={handleRefresh}
            />
          ) : (
            <PaymentTransactions
              saleId={saleId}
              paymentPlan={paymentPlan}
              transactions={transactions}
              onRefresh={handleRefresh}
              onRecordPayment={handleRecordPayment}
              canRecordPayment={canEditPayments}
            />
          )}
        </Stack>
      )}

      {/* The one payment form, shared with the Record payment page */}
      <Dialog
        open={openRecordPayment}
        onClose={() => setOpenRecordPayment(false)}
        maxWidth="sm"
        fullWidth
        fullScreen={isMobile}
      >
        <DialogTitle>Record payment</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 1 }}>
            {openRecordPayment && (
              <PaymentEntryForm
                saleId={saleId}
                sale={sale}
                installments={installments}
                onCancel={() => setOpenRecordPayment(false)}
                onSaved={() => {
                  setOpenRecordPayment(false);
                  setSavedMessage('Payment saved');
                  loadData(true);
                }}
              />
            )}
          </Box>
        </DialogContent>
      </Dialog>

      <Snackbar
        open={Boolean(savedMessage)}
        autoHideDuration={6000}
        onClose={() => setSavedMessage('')}
      >
        <Alert severity="success" onClose={() => setSavedMessage('')}>
          {savedMessage}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default PaymentPlanPage;