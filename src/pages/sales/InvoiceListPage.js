// File: src/pages/sales/InvoiceListPage.js
// Description: Invoice list and management page for PropVantage AI
// Version: 1.0 - Complete invoice management with filtering, pagination, and actions
// Location: src/pages/sales/InvoiceListPage.js

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
  TablePagination,
  Avatar,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogContentText,
  Snackbar,
  Menu,
  ListItemIcon,
  ListItemText,
  Divider,
  LinearProgress,
} from '@mui/material';

import {
  Receipt,
  Search,
  Clear,
  Refresh,
  FileDownload,
  Visibility,
  Edit,
  Payment,
  Cancel,
  Warning,
  CheckCircle,
  Schedule,
  MoreVert,
  PictureAsPdf,
  AttachMoney,
  Person,
  TrendingUp,
  TrendingDown,
} from '@mui/icons-material';

import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';

import { api, invoiceAPI, projectAPI, userAPI } from '../../services/api';
import { downloadFromApi, blobErrorMessage } from '../../utils/downloadFile';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { serverReason } from '../../utils/plainError';

// ============================================================================
// CONSTANTS AND CONFIGURATIONS
// ============================================================================

// Invoice status configurations with colors and icons
const INVOICE_STATUS_CONFIG = {
  draft: { 
    label: 'Draft', 
    color: 'default', 
    icon: Edit,
    bgColor: '#f5f5f5',
    textColor: '#757575'
  },
  generated: { 
    label: 'Generated', 
    color: 'info', 
    icon: Receipt,
    bgColor: '#e3f2fd',
    textColor: '#1976d2'
  },
  sent: { 
    label: 'Sent', 
    color: 'primary', 
    icon: CheckCircle,
    bgColor: '#e8f5e8',
    textColor: '#2e7d32'
  },
  paid: { 
    label: 'Paid', 
    color: 'success', 
    icon: CheckCircle,
    bgColor: '#e8f5e8',
    textColor: '#2e7d32'
  },
  overdue: { 
    label: 'Overdue', 
    color: 'error', 
    icon: Warning,
    bgColor: '#ffebee',
    textColor: '#c62828'
  },
  partially_paid: { 
    label: 'Partially Paid', 
    color: 'warning', 
    icon: Schedule,
    bgColor: '#fff3e0',
    textColor: '#ef6c00'
  },
  cancelled: { 
    label: 'Cancelled', 
    color: 'error', 
    icon: Cancel,
    bgColor: '#ffebee',
    textColor: '#c62828'
  },
};

// Invoice type configurations
const INVOICE_TYPE_CONFIG = {
  booking_invoice: { label: 'Booking invoice', color: 'primary' },
  milestone_invoice: { label: 'Milestone invoice', color: 'info' },
  final_invoice: { label: 'Final invoice', color: 'success' },
  adjustment_invoice: { label: 'Adjustment invoice', color: 'warning' },
  cancellation_invoice: { label: 'Cancellation invoice', color: 'error' },
  additional_charges: { label: 'Other charges', color: 'secondary' },
};

// Filter options
const SORT_OPTIONS = [
  { value: 'invoiceDate', label: 'Invoice date' },
  { value: 'dueDate', label: 'Due date' },
  { value: 'financialSummary.totalAmount', label: 'Amount' },
  { value: 'status', label: 'Status' },
  { value: 'createdAt', label: 'Date added' },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

// Helper function to get customer name
const getCustomerName = (invoice) => {
  if (!invoice.customer) return 'Unknown customer';
  
  const { firstName, lastName, email, phone } = invoice.customer;
  if (firstName && lastName) {
    return `${firstName} ${lastName}`;
  }
  if (firstName) return firstName;
  if (lastName) return lastName;
  if (email) return email;
  if (phone) return phone;
  return 'Unknown customer';
};

// Helper function to calculate payment progress
const getPaymentProgress = (invoice) => {
  if (!invoice.financialSummary || invoice.financialSummary.totalAmount === 0) return 0;
  return Math.round((invoice.paymentDetails.totalPaid / invoice.financialSummary.totalAmount) * 100);
};

// Helper function to get days overdue
const getDaysOverdue = (invoice) => {
  if (invoice.status !== 'overdue' && invoice.status !== 'partially_paid') return 0;
  const today = new Date();
  const dueDate = new Date(invoice.dueDate);
  const diffTime = today - dueDate;
  return Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
};

// ============================================================================
// MAIN COMPONENT
// ============================================================================

const InvoiceListPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  // ============================================================================
  // STATE MANAGEMENT
  // ============================================================================

  // Data state
  const [invoices, setInvoices] = useState([]);
  const [projects, setProjects] = useState([]);
  // eslint-disable-next-line no-unused-vars
  const [_users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filter state
  const [filters, setFilters] = useState({
    search: searchParams.get('search') || '',
    status: searchParams.get('status') || 'all',
    type: searchParams.get('type') || 'all',
    project: searchParams.get('project') || 'all',
    customer: searchParams.get('customer') || 'all',
    dateFrom: searchParams.get('dateFrom') ? new Date(searchParams.get('dateFrom')) : null,
    dateTo: searchParams.get('dateTo') ? new Date(searchParams.get('dateTo')) : null,
    overdue: searchParams.get('overdue') || 'false',
    sortBy: searchParams.get('sortBy') || 'invoiceDate',
    sortOrder: searchParams.get('sortOrder') || 'desc',
  });

  // UI state
  const [searchInput, setSearchInput] = useState(filters.search);
  const [pagination, setPagination] = useState({
    page: parseInt(searchParams.get('page')) || 1,
    limit: parseInt(searchParams.get('limit')) || 25,
    totalPages: 0,
    totalInvoices: 0,
  });

  // Summary state
  const [summary, setSummary] = useState({
    totalAmount: 0,
    totalPaid: 0,
    totalPending: 0,
  });

  // Dialog and menu state
  const [actionMenu, setActionMenu] = useState({ open: false, anchorEl: null, invoice: null });
  const [cancelDialog, setCancelDialog] = useState({ open: false, invoice: null });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'info' });

  // ============================================================================
  // DATA FETCHING
  // ============================================================================

  // Fetch all required data
  const fetchAllData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      // Build query parameters
      const queryParams = {
        page: pagination.page,
        limit: pagination.limit,
        search: filters.search,
        status: filters.status !== 'all' ? filters.status : '',
        type: filters.type !== 'all' ? filters.type : '',
        project: filters.project !== 'all' ? filters.project : '',
        customer: filters.customer !== 'all' ? filters.customer : '',
        dateFrom: filters.dateFrom ? filters.dateFrom.toISOString().split('T')[0] : '',
        dateTo: filters.dateTo ? filters.dateTo.toISOString().split('T')[0] : '',
        overdue: filters.overdue,
        sortBy: filters.sortBy,
        sortOrder: filters.sortOrder,
      };

      // Remove empty parameters
      Object.keys(queryParams).forEach(key => {
        if (queryParams[key] === '' || queryParams[key] === null) {
          delete queryParams[key];
        }
      });

      // Fetch invoices
      const [invoicesResponse, projectsResponse, usersResponse] = await Promise.all([
        invoiceAPI.getInvoices(queryParams),
        projectAPI.getProjects({ limit: 1000 }),
        userAPI.getUsers({ limit: 1000 }),
      ]);

      if (invoicesResponse.data.success) {
        setInvoices(invoicesResponse.data.data.invoices);
        setPagination(prev => ({
          ...prev,
          totalPages: invoicesResponse.data.data.pagination.totalPages,
          totalInvoices: invoicesResponse.data.data.pagination.totalInvoices,
        }));
        setSummary(invoicesResponse.data.data.summary);
      }

      if (projectsResponse.data.success) {
        setProjects(projectsResponse.data.data.projects || projectsResponse.data.data);
      }

      if (usersResponse.data.success) {
        setUsers(usersResponse.data.data.users || usersResponse.data.data);
      }

    } catch (error) {
      console.error('Error fetching data:', error);
      setSnackbar({ 
        open: true, 
        message: 'We could not load the invoices. Check your internet and try again.', 
        severity: 'error' 
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filters, pagination.page, pagination.limit]);

  // ============================================================================
  // EFFECTS
  // ============================================================================

  // Initial data load
  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // Update URL search params when filters change
  useEffect(() => {
    const params = new URLSearchParams();
    
    Object.entries(filters).forEach(([key, value]) => {
      if (value && value !== 'all' && value !== 'false') {
        if (value instanceof Date) {
          params.set(key, value.toISOString().split('T')[0]);
        } else {
          params.set(key, value.toString());
        }
      }
    });
    
    params.set('page', pagination.page.toString());
    params.set('limit', pagination.limit.toString());
    
    setSearchParams(params);
  }, [filters, pagination.page, pagination.limit, setSearchParams]);

  // ============================================================================
  // EVENT HANDLERS
  // ============================================================================

  // Handle search
  const handleSearch = useCallback(() => {
    setFilters(prev => ({ ...prev, search: searchInput }));
    setPagination(prev => ({ ...prev, page: 1 }));
  }, [searchInput]);

  // Handle filter change
  const handleFilterChange = (filterName, value) => {
    setFilters(prev => ({ ...prev, [filterName]: value }));
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  // Handle pagination change
  const handlePageChange = (event, newPage) => {
    setPagination(prev => ({ ...prev, page: newPage + 1 }));
  };

  // Handle rows per page change
  const handleRowsPerPageChange = (event) => {
    const newLimit = parseInt(event.target.value);
    setPagination(prev => ({ ...prev, limit: newLimit, page: 1 }));
  };

  // Handle action menu
  const handleActionMenuOpen = (event, invoice) => {
    setActionMenu({ open: true, anchorEl: event.currentTarget, invoice });
  };

  const handleActionMenuClose = () => {
    setActionMenu({ open: false, anchorEl: null, invoice: null });
  };

  // Handle invoice actions
  const handleViewInvoice = (invoice) => {
    navigate(`/sales/invoices/${invoice._id}`);
    handleActionMenuClose();
  };

  const handleRecordPayment = (invoice) => {
    navigate(`/sales/invoices/${invoice._id}?tab=payment`);
    handleActionMenuClose();
  };

  const handleDownloadInvoice = async (invoice) => {
    handleActionMenuClose();
    if (!invoice?._id) return;
    try {
      await downloadFromApi(
        invoiceAPI.downloadInvoicePdf(invoice._id),
        `Invoice-${invoice.invoiceNumber || invoice._id}.pdf`
      );
    } catch (error) {
      setSnackbar({
        open: true,
        message: await blobErrorMessage(error, 'We could not download the invoice. Try again.'),
        severity: 'error'
      });
    }
  };

  const handleCancelInvoice = (invoice) => {
    setCancelDialog({ open: true, invoice });
    handleActionMenuClose();
  };

  // Confirm cancel invoice
  const confirmCancelInvoice = async () => {
    try {
      await invoiceAPI.cancelInvoice(cancelDialog.invoice._id, {
        reason: 'Cancelled by user'
      });
      
      setCancelDialog({ open: false, invoice: null });
      setSnackbar({ 
        open: true, 
        message: 'Invoice cancelled', 
        severity: 'success' 
      });
      fetchAllData(true);
    } catch (error) {
      setSnackbar({ 
        open: true, 
        message: serverReason(error, 'We could not cancel this invoice. Try again.'), 
        severity: 'error' 
      });
    }
  };

  // Clear all filters
  const clearFilters = () => {
    setFilters({
      search: '',
      status: 'all',
      type: 'all',
      project: 'all',
      customer: 'all',
      dateFrom: null,
      dateTo: null,
      overdue: 'false',
      sortBy: 'invoiceDate',
      sortOrder: 'desc',
    });
    setSearchInput('');
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  // Refresh data
  const refreshData = () => {
    fetchAllData(true);
  };

  // Download the invoices in the list as a spreadsheet file (CSV).
  // GET /api/invoices/export sends the file itself, so it is fetched as a
  // file and saved; we only say it worked once the file is really saved.
  const [exporting, setExporting] = useState(false);
  const exportData = async () => {
    try {
      setExporting(true);
      const queryParams = {
        status: filters.status !== 'all' ? filters.status : '',
        type: filters.type !== 'all' ? filters.type : '',
        project: filters.project !== 'all' ? filters.project : '',
        dateFrom: filters.dateFrom ? filters.dateFrom.toISOString().split('T')[0] : '',
        dateTo: filters.dateTo ? filters.dateTo.toISOString().split('T')[0] : '',
        format: 'csv'
      };
      const params = {};
      Object.entries(queryParams).forEach(([key, value]) => {
        if (value) params[key] = value;
      });

      const response = await api.get('/invoices/export', { params, responseType: 'blob' });

      // With nothing to send, the server answers with one sentence instead of rows.
      const firstWords = response.data instanceof Blob ? await response.data.slice(0, 40).text() : '';
      if (firstWords.startsWith('No invoices found')) {
        setSnackbar({ open: true, message: 'No invoices to download for these filters.', severity: 'info' });
        return;
      }

      await downloadFromApi(Promise.resolve(response), 'invoices.csv', 'text/csv');
      setSnackbar({ open: true, message: 'Invoices downloaded', severity: 'success' });
    } catch (error) {
      console.error('Error downloading invoices:', error);
      setSnackbar({
        open: true,
        message: error?.response?.status === 403
          ? 'Your login is not allowed to download invoices. Ask your admin.'
          : 'We could not download the invoices. Check your internet and try again.',
        severity: 'error'
      });
    } finally {
      setExporting(false);
    }
  };

  // ============================================================================
  // RENDER HELPERS
  // ============================================================================

  const renderInvoiceStatusChip = (status) => {
    const config = INVOICE_STATUS_CONFIG[status] || INVOICE_STATUS_CONFIG.draft;
    const StatusIcon = config.icon;
    
    return (
      <Chip
        icon={<StatusIcon sx={{ fontSize: 16 }} />}
        label={config.label}
        color={config.color}
        size="small"
        sx={{
          backgroundColor: config.bgColor,
          color: config.textColor,
          fontWeight: 500,
          '& .MuiChip-icon': {
            color: config.textColor,
          },
        }}
      />
    );
  };

  const renderInvoiceTypeChip = (type) => {
    const config = INVOICE_TYPE_CONFIG[type] || INVOICE_TYPE_CONFIG.booking_invoice;
    
    return (
      <Chip
        label={config.label}
        color={config.color}
        size="small"
        variant="outlined"
      />
    );
  };

  const renderPaymentProgress = (invoice) => {
    const progress = getPaymentProgress(invoice);
    const color = progress === 100 ? 'success' : progress > 50 ? 'warning' : 'error';
    
    return (
      <Box sx={{ minWidth: 120 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
          <Typography variant="body2" color="text.secondary" sx={{ minWidth: 35 }}>
            {progress}%
          </Typography>
        </Box>
        <LinearProgress 
          variant="determinate" 
          value={progress} 
          color={color}
          sx={{ height: 6, borderRadius: 3 }}
        />
        <Typography variant="caption" color="text.secondary">
          {formatCurrency(invoice.paymentDetails.totalPaid)} / {formatCurrency(invoice.financialSummary.totalAmount)}
        </Typography>
      </Box>
    );
  };

  // ============================================================================
  // LOADING STATE
  // ============================================================================

  if (loading && !refreshing) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 400 }}>
        <CircularProgress />
      </Box>
    );
  }

  // ============================================================================
  // MAIN RENDER
  // ============================================================================

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <Box sx={{ flexGrow: 1, p: 3 }}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Box>
            <Typography variant="h4" component="h1" gutterBottom>
              Invoices
            </Typography>
            <Typography variant="body1" color="textSecondary">
              Invoices sent to customers
            </Typography>
          </Box>
          
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              variant="outlined"
              startIcon={<FileDownload />}
              onClick={exportData}
              disabled={invoices.length === 0 || exporting}
            >
              {exporting ? 'Downloading...' : 'Download'}
            </Button>
            
            <Button
              variant="outlined"
              startIcon={<Refresh />}
              onClick={refreshData}
              disabled={refreshing}
            >
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </Button>
          </Box>
        </Box>

        {/* Summary Cards */}
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                  <Avatar sx={{ bgcolor: 'primary.main', mr: 2 }}>
                    <Receipt />
                  </Avatar>
                  <Box>
                    <Typography color="textSecondary" gutterBottom variant="body2">
                      Total invoices
                    </Typography>
                    <Typography variant="h6">
                      {pagination.totalInvoices}
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                  <Avatar sx={{ bgcolor: 'success.main', mr: 2 }}>
                    <AttachMoney />
                  </Avatar>
                  <Box>
                    <Typography color="textSecondary" gutterBottom variant="body2">
                      Total amount
                    </Typography>
                    <Typography variant="h6">
                      {formatCurrency(summary.totalAmount)}
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                  <Avatar sx={{ bgcolor: 'info.main', mr: 2 }}>
                    <CheckCircle />
                  </Avatar>
                  <Box>
                    <Typography color="textSecondary" gutterBottom variant="body2">
                      Paid
                    </Typography>
                    <Typography variant="h6">
                      {formatCurrency(summary.totalPaid)}
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                  <Avatar sx={{ bgcolor: 'warning.main', mr: 2 }}>
                    <Schedule />
                  </Avatar>
                  <Box>
                    <Typography color="textSecondary" gutterBottom variant="body2">
                      Still to come
                    </Typography>
                    <Typography variant="h6">
                      {formatCurrency(summary.totalPending)}
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Filters */}
        <Card sx={{ mb: 3 }}>
          <CardHeader 
            title="Filter" 
            action={
              <Button 
                startIcon={<Clear />} 
                onClick={clearFilters}
                size="small"
              >
                Clear filters
              </Button>
            }
          />
          <CardContent>
            <Grid container spacing={2}>
              {/* Search */}
              <Grid item xs={12} md={3}>
                <TextField
                  fullWidth
                  label="Search"
                  placeholder="Invoice no. or customer"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                  InputProps={{
                    endAdornment: (
                      <IconButton onClick={handleSearch} size="small">
                        <Search />
                      </IconButton>
                    ),
                  }}
                />
              </Grid>

              {/* Status Filter */}
              <Grid item xs={12} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Status</InputLabel>
                  <Select
                    value={filters.status}
                    onChange={(e) => handleFilterChange('status', e.target.value)}
                    label="Status"
                  >
                    <MenuItem value="all">All statuses</MenuItem>
                    {Object.entries(INVOICE_STATUS_CONFIG).map(([status, config]) => (
                      <MenuItem key={status} value={status}>
                        {config.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              {/* Type Filter */}
              <Grid item xs={12} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Type</InputLabel>
                  <Select
                    value={filters.type}
                    onChange={(e) => handleFilterChange('type', e.target.value)}
                    label="Type"
                  >
                    <MenuItem value="all">All types</MenuItem>
                    {Object.entries(INVOICE_TYPE_CONFIG).map(([type, config]) => (
                      <MenuItem key={type} value={type}>
                        {config.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              {/* Project Filter */}
              <Grid item xs={12} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Project</InputLabel>
                  <Select
                    value={filters.project}
                    onChange={(e) => handleFilterChange('project', e.target.value)}
                    label="Project"
                  >
                    <MenuItem value="all">All projects</MenuItem>
                    {projects.map((project) => (
                      <MenuItem key={project._id} value={project._id}>
                        {project.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              {/* Date From */}
              <Grid item xs={12} md={1.5}>
                <DatePicker
                  label="From date"
                  value={filters.dateFrom}
                  onChange={(date) => handleFilterChange('dateFrom', date)}
                  renderInput={(params) => <TextField {...params} fullWidth />}
                />
              </Grid>

              {/* Date To */}
              <Grid item xs={12} md={1.5}>
                <DatePicker
                  label="To date"
                  value={filters.dateTo}
                  onChange={(date) => handleFilterChange('dateTo', date)}
                  renderInput={(params) => <TextField {...params} fullWidth />}
                />
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {/* Invoice Table */}
        <Card>
          <CardHeader 
            title={`Invoices (${pagination.totalInvoices})`}
            action={
              <Box sx={{ display: 'flex', gap: 1 }}>
                <FormControl size="small" sx={{ minWidth: 120 }}>
                  <InputLabel>Sort by</InputLabel>
                  <Select
                    value={filters.sortBy}
                    onChange={(e) => handleFilterChange('sortBy', e.target.value)}
                    label="Sort by"
                  >
                    {SORT_OPTIONS.map((option) => (
                      <MenuItem key={option.value} value={option.value}>
                        {option.label}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                
                <Button
                  size="small"
                  onClick={() => handleFilterChange('sortOrder', filters.sortOrder === 'asc' ? 'desc' : 'asc')}
                  startIcon={filters.sortOrder === 'asc' ? <TrendingUp /> : <TrendingDown />}
                >
                  {filters.sortOrder === 'asc' ? 'Asc' : 'Desc'}
                </Button>
              </Box>
            }
          />
          
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Invoice</TableCell>
                  <TableCell>Customer</TableCell>
                  <TableCell>Project / Unit</TableCell>
                  <TableCell>Amount</TableCell>
                  <TableCell>Paid so far</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Due date</TableCell>
                  <TableCell align="center"></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {invoices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} align="center" sx={{ py: 8 }}>
                      <Typography variant="body1" color="textSecondary">
                        No invoices found. Try changing the filters.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  invoices.map((invoice) => (
                    <TableRow 
                      key={invoice._id} 
                      hover 
                      sx={{ cursor: 'pointer' }}
                      onClick={() => handleViewInvoice(invoice)}
                    >
                      {/* Invoice Details */}
                      <TableCell>
                        <Box>
                          <Typography variant="subtitle2" fontWeight="bold">
                            {invoice.invoiceNumber}
                          </Typography>
                          <Typography variant="caption" color="textSecondary">
                            {formatDate(invoice.invoiceDate)}
                          </Typography>
                          <Box sx={{ mt: 0.5 }}>
                            {renderInvoiceTypeChip(invoice.type)}
                          </Box>
                        </Box>
                      </TableCell>

                      {/* Customer */}
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <Avatar sx={{ mr: 1, width: 32, height: 32 }}>
                            <Person />
                          </Avatar>
                          <Box>
                            <Typography variant="body2" fontWeight="medium">
                              {getCustomerName(invoice)}
                            </Typography>
                            <Typography variant="caption" color="textSecondary">
                              {invoice.customer?.email}
                            </Typography>
                          </Box>
                        </Box>
                      </TableCell>

                      {/* Project/Unit */}
                      <TableCell>
                        <Box>
                          <Typography variant="body2" fontWeight="medium">
                            {invoice.project?.name}
                          </Typography>
                          <Typography variant="caption" color="textSecondary">
                            Unit: {invoice.unit?.unitNumber}
                          </Typography>
                        </Box>
                      </TableCell>

                      {/* Amount */}
                      <TableCell>
                        <Typography variant="subtitle2" fontWeight="bold">
                          {formatCurrency(invoice.financialSummary.totalAmount)}
                        </Typography>
                        {invoice.financialSummary.discountAmount > 0 && (
                          <Typography variant="caption" color="textSecondary">
                            Discount: {formatCurrency(invoice.financialSummary.discountAmount)}
                          </Typography>
                        )}
                      </TableCell>

                      {/* Payment Progress */}
                      <TableCell>
                        {renderPaymentProgress(invoice)}
                      </TableCell>

                      {/* Status */}
                      <TableCell>
                        <Box>
                          {renderInvoiceStatusChip(invoice.status)}
                          {invoice.status === 'overdue' && (
                            <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5 }}>
                              {getDaysOverdue(invoice)} days overdue
                            </Typography>
                          )}
                        </Box>
                      </TableCell>

                      {/* Due Date */}
                      <TableCell>
                        <Typography variant="body2">
                          {formatDate(invoice.dueDate)}
                        </Typography>
                        {new Date(invoice.dueDate) < new Date() && invoice.status !== 'paid' && (
                          <Chip
                            label="Overdue"
                            color="error"
                            size="small"
                            sx={{ mt: 0.5 }}
                          />
                        )}
                      </TableCell>

                      {/* Actions */}
                      <TableCell align="center" onClick={(e) => e.stopPropagation()}>
                        <IconButton 
                          onClick={(e) => handleActionMenuOpen(e, invoice)}
                          size="small"
                        >
                          <MoreVert />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>

          {/* Pagination */}
          <TablePagination
            component="div"
            count={pagination.totalInvoices}
            page={pagination.page - 1}
            onPageChange={handlePageChange}
            rowsPerPage={pagination.limit}
            onRowsPerPageChange={handleRowsPerPageChange}
            rowsPerPageOptions={PAGE_SIZE_OPTIONS}
            showFirstButton
            showLastButton
          />
        </Card>

        {/* Action Menu */}
        <Menu
          anchorEl={actionMenu.anchorEl}
          open={actionMenu.open}
          onClose={handleActionMenuClose}
          PaperProps={{ sx: { minWidth: 180 } }}
        >
          <MenuItem onClick={() => handleViewInvoice(actionMenu.invoice)}>
            <ListItemIcon><Visibility fontSize="small" /></ListItemIcon>
            <ListItemText>View invoice</ListItemText>
          </MenuItem>
          
          {actionMenu.invoice?.status !== 'paid' && actionMenu.invoice?.status !== 'cancelled' && (
            <MenuItem onClick={() => handleRecordPayment(actionMenu.invoice)}>
              <ListItemIcon><Payment fontSize="small" /></ListItemIcon>
              <ListItemText>Record payment</ListItemText>
            </MenuItem>
          )}
          
          <MenuItem onClick={() => handleDownloadInvoice(actionMenu.invoice)}>
            <ListItemIcon><PictureAsPdf fontSize="small" /></ListItemIcon>
            <ListItemText>Download PDF</ListItemText>
          </MenuItem>
          
          <Divider />
          
          {actionMenu.invoice?.status !== 'paid' && actionMenu.invoice?.status !== 'cancelled' && (
            <MenuItem 
              onClick={() => handleCancelInvoice(actionMenu.invoice)}
              sx={{ color: 'error.main' }}
            >
              <ListItemIcon><Cancel fontSize="small" color="error" /></ListItemIcon>
              <ListItemText>Cancel invoice</ListItemText>
            </MenuItem>
          )}
        </Menu>

        {/* Cancel Confirmation Dialog */}
        <Dialog
          open={cancelDialog.open}
          onClose={() => setCancelDialog({ open: false, invoice: null })}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle>Cancel invoice</DialogTitle>
          <DialogContent>
            <DialogContentText>
              Cancel invoice <strong>{cancelDialog.invoice?.invoiceNumber}</strong>? 
              You cannot undo this.
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCancelDialog({ open: false, invoice: null })}>
              Keep invoice
            </Button>
            <Button 
              onClick={confirmCancelInvoice} 
              color="error" 
              variant="contained"
            >
              Cancel invoice
            </Button>
          </DialogActions>
        </Dialog>

        {/* Snackbar */}
        <Snackbar
          open={snackbar.open}
          autoHideDuration={6000}
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          message={snackbar.message}
        />
      </Box>
    </LocalizationProvider>
  );
};

export default InvoiceListPage;