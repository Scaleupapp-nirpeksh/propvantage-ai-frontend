// DEPRECATED (2026-05-20): superseded by the Channel Partners module. No longer routed. Pending removal.
// File: src/pages/sales/CommissionDetailPage.js
// Description: Detailed commission view page with comprehensive information, actions, and status management
// Version: 1.0 - Complete commission detail page with backend integration
// Location: src/pages/sales/CommissionDetailPage.js

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box,
  Grid,
  Card,
  CardContent,
  CardHeader,
  Typography,
  Button,
  IconButton,
  Avatar,
  Chip,
  Stack,
  Alert,
  CircularProgress,
  useTheme,
  useMediaQuery,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Tabs,
  Tab,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogContentText,
  Snackbar,
  Breadcrumbs,
  Link,
  Menu,
  MenuItem,
} from '@mui/material';

// Timeline components from @mui/lab
import {
  Timeline,
  TimelineItem,
  TimelineSeparator,
  TimelineConnector,
  TimelineContent,
  TimelineDot,
} from '@mui/lab';

import {
  ArrowBack,
  Edit,
  CheckCircle,
  Cancel,
  Schedule,
  Payment,
  AttachMoney,
  Person,
  Business,
  Assignment,
  CalendarToday,
  AccountBalanceWallet,
  Error as ErrorIcon,
  Info,
  Timeline as TimelineIcon,
  Print,
  MoreVert,
  History,
  Calculate,
  Phone,
  Email,
  Home,
  ChevronRight,
  MonetizationOn,
  PendingActions,
  Handshake,
  Settings,
} from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { commissionAPI } from '../../services/api';
import { formatCurrency, formatDate, formatDateTime, formatPercentage } from '../../utils/formatters';

// ============================================================================
// CONSTANTS AND CONFIGURATIONS
// ============================================================================

// Commission status configurations
const COMMISSION_STATUS_CONFIG = {
  pending: { 
    label: 'Waiting for approval', 
    color: 'warning', 
    icon: Schedule,
    bgColor: '#fff3cd',
    description: 'A manager has to approve this'
  },
  approved: { 
    label: 'Approved', 
    color: 'success', 
    icon: CheckCircle,
    bgColor: '#d4edda',
    description: 'Approved. Ready to pay'
  },
  paid: { 
    label: 'Paid', 
    color: 'info', 
    icon: AccountBalanceWallet,
    bgColor: '#d1ecf1',
    description: 'Commission has been paid'
  },
  rejected: { 
    label: 'Rejected', 
    color: 'error', 
    icon: ErrorIcon,
    bgColor: '#f8d7da',
    description: 'Commission was rejected'
  },
  on_hold: { 
    label: 'On hold', 
    color: 'default', 
    icon: PendingActions,
    bgColor: '#e2e3e5',
    description: 'Stopped for now'
  },
};

// Tab panel configuration
const TAB_PANELS = [
  { id: 'overview', label: 'Overview', icon: Info },
  { id: 'calculation', label: 'How it is worked out', icon: Calculate },
  { id: 'payments', label: 'Payments', icon: Payment },
  { id: 'history', label: 'History', icon: History },
];

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Gets commission status configuration
 */
const getCommissionStatusConfig = (status) => {
  return COMMISSION_STATUS_CONFIG[status] || COMMISSION_STATUS_CONFIG.pending;
};

/**
 * Formats commission timeline events
 */
const formatTimelineEvent = (event) => {
  const eventTypes = {
    created: { icon: Assignment, color: 'primary', label: 'Commission added' },
    approved: { icon: CheckCircle, color: 'success', label: 'Commission approved' },
    rejected: { icon: ErrorIcon, color: 'error', label: 'Commission rejected' },
    paid: { icon: AccountBalanceWallet, color: 'info', label: 'Payment entered' },
    on_hold: { icon: PendingActions, color: 'warning', label: 'Put on hold' },
    recalculated: { icon: Calculate, color: 'secondary', label: 'Worked out again' },
  };
  
  return eventTypes[event.type] || eventTypes.created;
};

// ============================================================================
// COMPONENT DEFINITIONS
// ============================================================================

/**
 * Commission Status Badge Component
 */
const CommissionStatusBadge = ({ status, size = 'large' }) => {
  const config = getCommissionStatusConfig(status);
  const StatusIcon = config.icon;

  return (
    <Paper 
      sx={{ 
        p: 2, 
        bgcolor: config.bgColor, 
        display: 'flex', 
        alignItems: 'center', 
        gap: 2,
        border: '1px solid',
        borderColor: `${config.color}.200`
      }}
    >
      <Avatar sx={{ bgcolor: `${config.color}.main` }}>
        <StatusIcon />
      </Avatar>
      <Box>
        <Typography variant="h6" fontWeight="bold">
          {config.label}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {config.description}
        </Typography>
      </Box>
    </Paper>
  );
};

/**
 * Commission Overview Tab Component
 */
const CommissionOverviewTab = ({ commission }) => {
  if (!commission) return null;

  return (
    <Grid container spacing={3}>
      {/* Partner Information */}
      <Grid item xs={12} md={6}>
        <Card>
          <CardHeader 
            title="Broker"
            avatar={<Person />}
          />
          <CardContent>
            <List>
              <ListItem>
                <ListItemIcon><Person /></ListItemIcon>
                <ListItemText 
                  primary="Name"
                  secondary={`${commission.partner?.firstName || ''} ${commission.partner?.lastName || ''}`.trim() || 'Not set'}
                />
              </ListItem>
              <ListItem>
                <ListItemIcon><Email /></ListItemIcon>
                <ListItemText 
                  primary="Email"
                  secondary={commission.partner?.email || 'Not set'}
                />
              </ListItem>
              <ListItem>
                <ListItemIcon><Phone /></ListItemIcon>
                <ListItemText 
                  primary="Phone"
                  secondary={commission.partner?.phone || 'Not set'}
                />
              </ListItem>
              <ListItem>
                <ListItemIcon><Handshake /></ListItemIcon>
                <ListItemText 
                  primary="Broker type"
                  secondary={commission.partner?.partnerType || 'Broker'}
                />
              </ListItem>
            </List>
          </CardContent>
        </Card>
      </Grid>

      {/* Sale Information */}
      <Grid item xs={12} md={6}>
        <Card>
          <CardHeader 
            title="Booking"
            avatar={<Business />}
          />
          <CardContent>
            <List>
              <ListItem>
                <ListItemIcon><Business /></ListItemIcon>
                <ListItemText 
                  primary="Project"
                  secondary={commission.project?.name || 'Project not set'}
                />
              </ListItem>
              <ListItem>
                <ListItemIcon><Home /></ListItemIcon>
                <ListItemText 
                  primary="Flat"
                  secondary={commission.unit?.unitNumber || 'Flat not set'}
                />
              </ListItem>
              <ListItem>
                <ListItemIcon><AttachMoney /></ListItemIcon>
                <ListItemText 
                  primary="Booking amount"
                  secondary={formatCurrency(commission.saleDetails?.salePrice || 0)}
                />
              </ListItem>
              <ListItem>
                <ListItemIcon><CalendarToday /></ListItemIcon>
                <ListItemText 
                  primary="Booking date"
                  secondary={commission.saleDetails?.saleDate ? formatDate(commission.saleDetails.saleDate) : 'Not set'}
                />
              </ListItem>
            </List>
          </CardContent>
        </Card>
      </Grid>

      {/* Commission Summary */}
      <Grid item xs={12}>
        <Card>
          <CardHeader 
            title="Commission"
            avatar={<MonetizationOn />}
          />
          <CardContent>
            <Grid container spacing={3}>
              <Grid item xs={12} sm={6} md={3}>
                <Box sx={{ textAlign: 'center', p: 2 }}>
                  <Typography variant="h4" color="primary.main" fontWeight="bold">
                    {formatCurrency(commission.commissionCalculation?.grossCommission || 0)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Commission before deductions
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Box sx={{ textAlign: 'center', p: 2 }}>
                  <Typography variant="h4" color="error.main" fontWeight="bold">
                    {formatCurrency(commission.commissionCalculation?.totalDeductions || 0)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Total deductions
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Box sx={{ textAlign: 'center', p: 2 }}>
                  <Typography variant="h4" color="success.main" fontWeight="bold">
                    {formatCurrency(commission.commissionCalculation?.netCommission || 0)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Commission to pay
                  </Typography>
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Box sx={{ textAlign: 'center', p: 2 }}>
                  <Typography variant="h4" color="info.main" fontWeight="bold">
                    {formatPercentage(commission.commissionCalculation?.commissionRate || 0)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Commission rate
                  </Typography>
                </Box>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
};

/**
 * Commission Calculation Tab Component
 */
const CommissionCalculationTab = ({ commission }) => {
  if (!commission?.commissionCalculation) {
    return (
      <Alert severity="info">
        We do not have the details of how this commission was worked out.
      </Alert>
    );
  }

  const calculation = commission.commissionCalculation;

  return (
    <Grid container spacing={3}>
      {/* Calculation Breakdown */}
      <Grid item xs={12} md={8}>
        <Card>
          <CardHeader 
            title="How it is worked out"
            avatar={<Calculate />}
          />
          <CardContent>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Item</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell>Description</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  <TableRow>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        Booking amount
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2">
                        {formatCurrency(commission.saleDetails?.salePrice || 0)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        Price of the flat booked
                      </Typography>
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        Commission rate
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2">
                        {formatPercentage(calculation.commissionRate || 0)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        Rate used
                      </Typography>
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium" color="primary.main">
                        Commission before deductions
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" color="primary.main" fontWeight="bold">
                        {formatCurrency(calculation.grossCommission || 0)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        Booking amount × rate
                      </Typography>
                    </TableCell>
                  </TableRow>
                  
                  {/* Deductions */}
                  {calculation.deductions && Object.entries(calculation.deductions).map(([key, value]) => {
                    if (value > 0) {
                      return (
                        <TableRow key={key}>
                          <TableCell>
                            <Typography variant="body2" fontWeight="medium" color="error.main">
                              {key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1')}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">
                            <Typography variant="body2" color="error.main">
                              -{formatCurrency(value)}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" color="text.secondary">
                              Deduction
                            </Typography>
                          </TableCell>
                        </TableRow>
                      );
                    }
                    return null;
                  })}

                  <TableRow sx={{ borderTop: '2px solid', borderColor: 'divider' }}>
                    <TableCell>
                      <Typography variant="h6" fontWeight="bold" color="success.main">
                        Commission to pay
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="h6" color="success.main" fontWeight="bold">
                        {formatCurrency(calculation.netCommission || 0)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary" fontWeight="medium">
                        Amount to pay the broker
                      </Typography>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      </Grid>

      {/* Commission Structure */}
      <Grid item xs={12} md={4}>
        <Card>
          <CardHeader 
            title="Commission rule"
            avatar={<Settings />}
          />
          <CardContent>
            <List>
              <ListItem>
                <ListItemText 
                  primary="Rule name"
                  secondary={commission.commissionStructure?.structureName || 'Standard rule'}
                />
              </ListItem>
              <ListItem>
                <ListItemText 
                  primary="Worked out by"
                  secondary={commission.commissionStructure?.calculationMethod || 'Percentage'}
                />
              </ListItem>
              <ListItem>
                <ListItemText 
                  primary="Flat type"
                  secondary={commission.saleDetails?.unitType || 'Standard'}
                />
              </ListItem>
              <ListItem>
                <ListItemText 
                  primary="Broker level"
                  secondary={commission.partnerPerformance?.tier || 'Standard'}
                />
              </ListItem>
            </List>
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
};

/**
 * Commission Payments Tab Component
 */
const CommissionPaymentsTab = ({ commission }) => {
  const payments = commission.paymentHistory || [];

  return (
    <Grid container spacing={3}>
      {/* Payment Summary */}
      <Grid item xs={12} md={4}>
        <Card>
          <CardHeader 
            title="Payment summary"
            avatar={<AccountBalanceWallet />}
          />
          <CardContent>
            <Stack spacing={2}>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Total commission
                </Typography>
                <Typography variant="h5" fontWeight="bold">
                  {formatCurrency(commission.commissionCalculation?.netCommission || 0)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Paid
                </Typography>
                <Typography variant="h5" fontWeight="bold" color="success.main">
                  {formatCurrency(commission.paymentStatus?.totalPaid || 0)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Still to pay
                </Typography>
                <Typography variant="h5" fontWeight="bold" color="warning.main">
                  {formatCurrency((commission.commissionCalculation?.netCommission || 0) - (commission.paymentStatus?.totalPaid || 0))}
                </Typography>
              </Box>
            </Stack>
          </CardContent>
        </Card>
      </Grid>

      {/* Payment History */}
      <Grid item xs={12} md={8}>
        <Card>
          <CardHeader 
            title="Payments"
            avatar={<History />}
          />
          <CardContent>
            {payments.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 4 }}>
                <AccountBalanceWallet sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                <Typography variant="h6" color="text.secondary">
                  No payments yet
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Payments show here after the commission is paid.
                </Typography>
              </Box>
            ) : (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Date</TableCell>
                      <TableCell align="right">Amount</TableCell>
                      <TableCell>Paid by</TableCell>
                      <TableCell>Reference no.</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {payments.map((payment, index) => (
                      <TableRow key={index}>
                        <TableCell>
                          {formatDate(payment.paymentDate)}
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" fontWeight="bold" color="success.main">
                            {formatCurrency(payment.amount)}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          {payment.paymentMethod || 'Not set'}
                        </TableCell>
                        <TableCell>
                          {payment.paymentReference || 'Not set'}
                        </TableCell>
                        <TableCell>
                          <Chip 
                            label={payment.status || 'Completed'} 
                            color="success" 
                            size="small" 
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  );
};

/**
 * Commission History Tab Component
 */
const CommissionHistoryTab = ({ commission }) => {
  const history = commission.auditTrail || [];

  return (
    <Card>
      <CardHeader 
        title="History"
        avatar={<TimelineIcon />}
      />
      <CardContent>
        {history.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 4 }}>
            <TimelineIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
            <Typography variant="h6" color="text.secondary">
              No history yet
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Changes to this commission show here.
            </Typography>
          </Box>
        ) : (
          <Timeline>
            {history.map((event, index) => {
              const eventConfig = formatTimelineEvent(event);
              const EventIcon = eventConfig.icon;
              
              return (
                <TimelineItem key={index}>
                  <TimelineSeparator>
                    <TimelineDot color={eventConfig.color}>
                      <EventIcon />
                    </TimelineDot>
                    {index < history.length - 1 && <TimelineConnector />}
                  </TimelineSeparator>
                  <TimelineContent>
                    <Typography variant="h6" component="span">
                      {eventConfig.label}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {formatDateTime(event.timestamp)}
                    </Typography>
                    {event.description && (
                      <Typography variant="body2" sx={{ mt: 1 }}>
                        {event.description}
                      </Typography>
                    )}
                    {event.performedBy && (
                      <Typography variant="caption" color="text.secondary">
                        by {event.performedBy.firstName} {event.performedBy.lastName}
                      </Typography>
                    )}
                  </TimelineContent>
                </TimelineItem>
              );
            })}
          </Timeline>
        )}
      </CardContent>
    </Card>
  );
};

/**
 * Commission Actions Component
 */
const CommissionActions = ({ 
  commission, 
  canEdit, 
  canApprove, 
  canPayment, 
  onAction 
}) => {
  const [anchorEl, setAnchorEl] = useState(null);

  const handleMenuOpen = (event) => setAnchorEl(event.currentTarget);
  const handleMenuClose = () => setAnchorEl(null);

  const handleAction = (action) => {
    onAction(action);
    handleMenuClose();
  };

  const primaryActions = [];
  const secondaryActions = [];

  // Determine available actions based on status and permissions
  if (commission.status === 'pending' && canApprove) {
    primaryActions.push(
      { id: 'approve', label: 'Approve', icon: CheckCircle, color: 'success', variant: 'contained' },
      { id: 'reject', label: 'Reject', icon: Cancel, color: 'error', variant: 'outlined' }
    );
  }

  if (commission.status === 'approved' && canPayment) {
    primaryActions.push(
      { id: 'payment', label: 'Enter payment', icon: Payment, color: 'primary', variant: 'contained' }
    );
  }

  if (canEdit) {
    secondaryActions.push(
      { id: 'edit', label: 'Edit commission', icon: Edit },
      { id: 'recalculate', label: 'Work out again', icon: Calculate }
    );
  }

  if (canApprove && commission.status !== 'on_hold') {
    secondaryActions.push(
      { id: 'hold', label: 'Put on hold', icon: Schedule }
    );
  }

  secondaryActions.push(
    { id: 'print', label: 'Print', icon: Print }
  );

  return (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
      {/* Primary Actions */}
      {primaryActions.map((action) => (
        <Button
          key={action.id}
          variant={action.variant}
          color={action.color}
          startIcon={<action.icon />}
          onClick={() => handleAction(action.id)}
        >
          {action.label}
        </Button>
      ))}

      {/* Secondary Actions Menu */}
      {secondaryActions.length > 0 && (
        <>
          <IconButton onClick={handleMenuOpen}>
            <MoreVert />
          </IconButton>
          <Menu
            anchorEl={anchorEl}
            open={Boolean(anchorEl)}
            onClose={handleMenuClose}
            PaperProps={{ sx: { minWidth: 180 } }}
          >
            {secondaryActions.map((action) => (
              <MenuItem key={action.id} onClick={() => handleAction(action.id)}>
                <ListItemIcon>
                  <action.icon fontSize="small" />
                </ListItemIcon>
                <ListItemText>{action.label}</ListItemText>
              </MenuItem>
            ))}
          </Menu>
        </>
      )}
    </Box>
  );
};

// ============================================================================
// MAIN COMPONENT
// ============================================================================

/**
 * Commission Detail Page Component
 * Comprehensive commission detail view with tabs, actions, and full information
 */
const CommissionDetailPage = () => {
  const { commissionId } = useParams();
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const { canAccess } = useAuth();

  // ============================================================================
  // STATE MANAGEMENT
  // ============================================================================

  const [commission, setCommission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState(0);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  // Dialog states
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    action: null,
  });

  // ============================================================================
  // COMPUTED VALUES
  // ============================================================================

  const canEdit = canAccess.salesPipeline();
  const canApprove = canAccess.projectManagement();
  const canPayment = canAccess.viewFinancials();

  // ============================================================================
  // DATA FETCHING
  // ============================================================================

  /**
   * Fetches commission details from backend
   */
  const fetchCommissionDetails = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await commissionAPI.getCommission(commissionId);
      const commissionData = response.data?.data;

      if (!commissionData) {
        throw new Error('Commission not found');
      }

      setCommission(commissionData);
    } catch (err) {
      console.error('Error fetching commission details:', err);
      setError('We could not load this commission. Check your internet and try again.');
    } finally {
      setLoading(false);
    }
  }, [commissionId]);

  // Load commission details on component mount
  useEffect(() => {
    if (commissionId) {
      fetchCommissionDetails();
    }
  }, [commissionId, fetchCommissionDetails]);

  // ============================================================================
  // EVENT HANDLERS
  // ============================================================================

  /**
   * Handles commission actions
   */
  const handleCommissionAction = useCallback(async (action) => {
    switch (action) {
      case 'approve':
        setConfirmDialog({
          open: true,
          title: 'Approve commission',
          message: `Approve this commission of ${formatCurrency(commission?.commissionCalculation?.netCommission || 0)}?`,
          action: 'approve',
        });
        break;
      case 'reject':
        setConfirmDialog({
          open: true,
          title: 'Reject commission',
          message: 'Reject this commission?',
          action: 'reject',
        });
        break;
      case 'payment':
        navigate(`/sales/commissions/payments/${commissionId}`);
        break;
      case 'edit':
        navigate(`/sales/commissions/list/${commissionId}/edit`);
        break;
      case 'hold':
        setConfirmDialog({
          open: true,
          title: 'Put commission on hold',
          message: 'Put this commission on hold?',
          action: 'hold',
        });
        break;
      case 'recalculate':
        await handleRecalculateCommission();
        break;
      case 'download':
        handleDownloadReport();
        break;
      case 'print':
        window.print();
        break;
      default:
        console.log('Unknown action:', action);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commission, navigate, commissionId]);

  /**
   * Handles dialog confirmation
   */
  const handleConfirmAction = useCallback(async () => {
    const { action } = confirmDialog;

    try {
      switch (action) {
        case 'approve':
          await commissionAPI.approveCommission(commissionId);
          setSnackbar({ open: true, message: 'Commission approved', severity: 'success' });
          break;
        case 'reject':
          await commissionAPI.rejectCommission(commissionId, { reason: 'Rejected from detail view' });
          setSnackbar({ open: true, message: 'Commission rejected', severity: 'success' });
          break;
        case 'hold':
          await commissionAPI.putCommissionOnHold(commissionId);
          setSnackbar({ open: true, message: 'Commission put on hold', severity: 'success' });
          break;
        default:
          break;
      }

      // Refresh commission data
      fetchCommissionDetails();
    } catch (err) {
      setSnackbar({
        open: true,
        message: 'We could not do that. Check your internet and try again.',
        severity: 'error',
      });
    }

    setConfirmDialog({ open: false, title: '', message: '', action: null });
  }, [confirmDialog, commissionId, fetchCommissionDetails]);

  /**
   * Handles commission recalculation
   */
  const handleRecalculateCommission = useCallback(async () => {
    try {
      await commissionAPI.recalculateCommission(commissionId);
      setSnackbar({ open: true, message: 'Commission worked out again', severity: 'success' });
      fetchCommissionDetails();
    } catch (err) {
      setSnackbar({
        open: true,
        message: 'We could not work out the commission again. Try again.',
        severity: 'error',
      });
    }
  }, [commissionId, fetchCommissionDetails]);

  /**
   * Handles report download
   */
  const handleDownloadReport = useCallback(() => {
    // Implement report download functionality
    setSnackbar({
      open: true,
      message: 'Download is not ready yet.',
      severity: 'info',
    });
  }, []);

  // ============================================================================
  // RENDER
  // ============================================================================

  // Show loading state
  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <CircularProgress size={40} />
      </Box>
    );
  }

  // Show error state
  if (error) {
    return (
      <Box sx={{ textAlign: 'center', py: 4 }}>
        <ErrorIcon sx={{ fontSize: 64, color: 'error.main', mb: 2 }} />
        <Typography variant="h5" color="error.main" gutterBottom>
          We could not open this commission
        </Typography>
        <Typography variant="body1" color="text.secondary" gutterBottom>
          {error}
        </Typography>
        <Button
          variant="contained"
          startIcon={<ArrowBack />}
          onClick={() => navigate('/sales/commissions/list')}
        >
          Back to commissions
        </Button>
      </Box>
    );
  }

  // Show commission not found
  if (!commission) {
    return (
      <Box sx={{ textAlign: 'center', py: 4 }}>
        <Assignment sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
        <Typography variant="h5" color="text.secondary" gutterBottom>
          Commission not found
        </Typography>
        <Typography variant="body1" color="text.secondary" gutterBottom>
          Go back and open it from the list.
        </Typography>
        <Button
          variant="contained"
          startIcon={<ArrowBack />}
          onClick={() => navigate('/sales/commissions/list')}
        >
          Back to commissions
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%' }}>
      {/* Page Header */}
      <Box sx={{ mb: 3 }}>
        {/* Breadcrumbs */}
        <Breadcrumbs separator={<ChevronRight fontSize="small" />} sx={{ mb: 2 }}>
          <Link
            component="button"
            variant="body2"
            onClick={() => navigate('/dashboard')}
            sx={{ textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
          >
            <Home sx={{ mr: 0.5, fontSize: 16 }} />
            Home
          </Link>
          <Link
            component="button"
            variant="body2"
            onClick={() => navigate('/sales/commissions/list')}
            sx={{ textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
          >
            Commissions
          </Link>
          <Typography variant="body2" color="text.primary">
            Commission
          </Typography>
        </Breadcrumbs>

        {/* Header with Actions */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
          <Box>
            <Typography variant="h4" fontWeight="bold" gutterBottom>
              Commission
            </Typography>
            <Typography variant="body1" color="text.secondary">
              {`${commission.partner?.firstName || ''} ${commission.partner?.lastName || ''}`.trim()}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <Button
              variant="outlined"
              startIcon={<ArrowBack />}
              onClick={() => navigate('/sales/commissions/list')}
            >
              Back to commissions
            </Button>
            <CommissionActions
              commission={commission}
              canEdit={canEdit}
              canApprove={canApprove}
              canPayment={canPayment}
              onAction={handleCommissionAction}
            />
          </Box>
        </Box>

        {/* Status Badge */}
        <CommissionStatusBadge status={commission.status} />
      </Box>

      {/* Tab Navigation */}
      <Paper sx={{ mb: 3 }}>
        <Tabs
          value={activeTab}
          onChange={(e, newValue) => setActiveTab(newValue)}
          variant={isMobile ? 'scrollable' : 'standard'}
          scrollButtons="auto"
        >
          {TAB_PANELS.map((tab, index) => (
            <Tab
              key={tab.id}
              label={tab.label}
              icon={<tab.icon />}
              iconPosition="start"
            />
          ))}
        </Tabs>
      </Paper>

      {/* Tab Content */}
      <Box>
        {activeTab === 0 && <CommissionOverviewTab commission={commission} />}
        {activeTab === 1 && <CommissionCalculationTab commission={commission} />}
        {activeTab === 2 && <CommissionPaymentsTab commission={commission} />}
        {activeTab === 3 && <CommissionHistoryTab commission={commission} />}
      </Box>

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

export default CommissionDetailPage;