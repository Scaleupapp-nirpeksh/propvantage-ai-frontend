import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box, Grid, Avatar, Chip, IconButton, Tooltip, Menu, MenuItem,
  ListItemIcon, ListItemText, Divider, Alert, Typography, Snackbar,
  Dialog, DialogTitle, DialogContent, DialogActions, DialogContentText,
  Button, LinearProgress, Fab,
  useTheme, useMediaQuery,
} from '@mui/material';
import {
  Add, Visibility, Edit, Delete, AttachMoney, FileDownload, Refresh,
  Phone, Email, MoreVert, AccountBalance, CalendarToday, Assessment,
  TrendingUp,
} from '@mui/icons-material';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';

import { useAuth } from '../../context/AuthContext';
import { salesAPI, projectAPI, userAPI, channelPartnerAPI } from '../../services/api';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { PageHeader, KPICard, FilterBar, DataTable } from '../../components/common';
import { downloadCsv } from '../../utils/exportCsv';
import { useProjectContext } from '../../context/ProjectContext';
import { serverReason } from '../../utils/plainError';

// Status configs
const SALE_STATUSES = [
  { value: 'Pending Approval', label: 'Waiting for approval', color: 'warning' },
  { value: 'booked', label: 'Booked', color: 'success' },
  { value: 'agreement_signed', label: 'Agreement signed', color: 'info' },
  { value: 'registration_pending', label: 'Registration pending', color: 'warning' },
  { value: 'registration_complete', label: 'Registration done', color: 'success' },
  { value: 'cancelled', label: 'Cancelled', color: 'error' },
  { value: 'on_hold', label: 'On hold', color: 'default' },
  { value: 'pending', label: 'Pending', color: 'default' },
];

const PAYMENT_STATUSES = [
  { value: 'on_track', label: 'On track', color: 'success' },
  { value: 'delayed', label: 'Delayed', color: 'warning' },
  { value: 'overdue', label: 'Late', color: 'error' },
  { value: 'advance', label: 'Advance', color: 'info' },
  { value: 'pending', label: 'Pending', color: 'default' },
];

// Helpers
const getCustomerName = (sale) => {
  if (!sale.lead) return 'Unknown buyer';
  if (typeof sale.lead === 'object') {
    const { firstName, lastName, email, phone } = sale.lead;
    if (firstName && lastName) return `${firstName} ${lastName}`;
    return firstName || lastName || email || phone || 'Unknown buyer';
  }
  return 'Unknown buyer';
};

const getUnitName = (sale) => {
  if (typeof sale.unit === 'object') return sale.unit.unitNumber || sale.unit.fullAddress || 'Flat not set';
  return 'Flat not set';
};

const getProjectName = (sale) => {
  if (typeof sale.project === 'object') return sale.project.name || 'Project not set';
  return 'Project not set';
};

const getSalespersonName = (sale) => {
  if (!sale.salesPerson) return 'Not assigned';
  if (typeof sale.salesPerson === 'object') {
    const { firstName, lastName, email } = sale.salesPerson;
    if (firstName && lastName) return `${firstName} ${lastName}`;
    return firstName || lastName || email || 'Not assigned';
  }
  return 'Not assigned';
};

const getStatusConfig = (status, arr) => arr.find(s => s.value === status) || { label: status, color: 'default' };

// Mobile card renderer
const SaleMobileCard = ({ sale, onAction }) => {
  const [anchorEl, setAnchorEl] = useState(null);
  const statusCfg = getStatusConfig(sale.status || 'pending', SALE_STATUSES);
  const paymentCfg = getStatusConfig(sale.paymentStatus || 'pending', PAYMENT_STATUSES);

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }} noWrap>
            {getCustomerName(sale)}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap>
            #{sale.saleNumber || sale._id?.slice(-6)?.toUpperCase()} · {getProjectName(sale)}
          </Typography>
        </Box>
        <IconButton size="small" onClick={(e) => { e.stopPropagation(); setAnchorEl(e.currentTarget); }}>
          <MoreVert fontSize="small" />
        </IconButton>
        <SaleActionMenu sale={sale} anchorEl={anchorEl} onClose={() => setAnchorEl(null)} onAction={onAction} />
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
        <Typography variant="body2" sx={{ fontWeight: 700, color: 'primary.main' }}>
          {formatCurrency(sale.salePrice || 0)}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {getUnitName(sale)}
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
        <Chip label={statusCfg.label} color={statusCfg.color} size="small" variant="outlined" sx={{ height: 22, fontSize: '0.688rem' }} />
        <Chip label={paymentCfg.label} color={paymentCfg.color} size="small" sx={{ height: 22, fontSize: '0.688rem' }} />
      </Box>
    </Box>
  );
};

// Shared action menu
const SaleActionMenu = ({ sale, anchorEl, onClose, onAction }) => (
  <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={onClose}>
    <MenuItem onClick={() => { onAction('view', sale); onClose(); }}>
      <ListItemIcon><Visibility fontSize="small" /></ListItemIcon>
      <ListItemText>View booking</ListItemText>
    </MenuItem>
    <MenuItem onClick={() => { onAction('edit', sale); onClose(); }}>
      <ListItemIcon><Edit fontSize="small" /></ListItemIcon>
      <ListItemText>Edit booking</ListItemText>
    </MenuItem>
    <MenuItem onClick={() => { onAction('payment', sale); onClose(); }}>
      <ListItemIcon><AccountBalance fontSize="small" /></ListItemIcon>
      <ListItemText>Payment plan</ListItemText>
    </MenuItem>
    <Divider />
    <MenuItem onClick={() => { onAction('contact', sale); onClose(); }}>
      <ListItemIcon><Phone fontSize="small" /></ListItemIcon>
      <ListItemText>Call buyer</ListItemText>
    </MenuItem>
    <MenuItem onClick={() => { onAction('email', sale); onClose(); }}>
      <ListItemIcon><Email fontSize="small" /></ListItemIcon>
      <ListItemText>Email buyer</ListItemText>
    </MenuItem>
    <Divider />
    <MenuItem onClick={() => { onAction('cancel', sale); onClose(); }} sx={{ color: 'error.main' }}>
      <ListItemIcon><Delete fontSize="small" color="error" /></ListItemIcon>
      <ListItemText>Cancel booking</ListItemText>
    </MenuItem>
  </Menu>
);

// Main component
const SalesListPage = () => {
  const navigate = useNavigate();
  const { user, canAccess } = useAuth();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeProjectId } = useProjectContext();

  // State
  const [sales, setSales] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [channelPartners, setChannelPartners] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [menuState, setMenuState] = useState({ anchorEl: null, sale: null });
  const [cancelDialog, setCancelDialog] = useState({ open: false, sale: null });
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

  const [pagination, setPagination] = useState({
    page: 1, limit: 25, total: 0, totalPages: 0,
  });

  const [filters, setFilters] = useState({
    search: searchParams.get('search') || '',
    status: searchParams.get('status') || '',
    paymentStatus: searchParams.get('paymentStatus') || '',
    project: searchParams.get('project') || activeProjectId || '',
    salesperson: searchParams.get('salesperson') || '',
    channelPartner: searchParams.get('channelPartner') || '',
    sortBy: searchParams.get('sortBy') || 'bookingDate',
    sortOrder: searchParams.get('sortOrder') || 'desc',
  });

  // Debounced search
  const [exporting, setExporting] = useState(false);
  const [searchInput, setSearchInput] = useState(filters.search);
  const [searchTimeout, setSearchTimeout] = useState(null);

  const handleSearchInput = (value) => {
    setSearchInput(value);
    if (searchTimeout) clearTimeout(searchTimeout);
    const timeout = setTimeout(() => {
      setFilters(prev => ({ ...prev, search: value }));
      setPagination(prev => ({ ...prev, page: 1 }));
    }, 500);
    setSearchTimeout(timeout);
  };

  useEffect(() => () => { if (searchTimeout) clearTimeout(searchTimeout); }, [searchTimeout]);

  // Fetch data
  const fetchAllData = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true);
      setError(null);

      const queryParams = {
        page: pagination.page, limit: pagination.limit,
        search: filters.search || undefined,
        status: filters.status || undefined,
        paymentStatus: filters.paymentStatus || undefined,
        project: filters.project || undefined,
        salesperson: filters.salesperson || undefined,
        channelPartner: filters.channelPartner || undefined,
        sortBy: filters.sortBy, sortOrder: filters.sortOrder,
      };
      Object.keys(queryParams).forEach(k => queryParams[k] === undefined && delete queryParams[k]);

      const [salesResult, projectsResult, usersResult, channelPartnersResult] = await Promise.allSettled([
        salesAPI.getSales(queryParams),
        projectAPI.getProjects(),
        canAccess.userManagement() ? userAPI.getUsers() : Promise.resolve({ data: { data: [] } }),
        channelPartnerAPI.getChannelPartners({ status: 'active' }),
      ]);

      if (salesResult.status === 'fulfilled') {
        const response = salesResult.value.data;
        if (response.success) {
          setSales(response.data || []);
          setPagination(response.pagination || { page: 1, limit: 25, total: 0, totalPages: 0 });
          setStats(response.stats || {});
        } else {
          setSales(response.data || []);
          setPagination(prev => ({ ...prev, total: response.count || 0 }));
        }
      } else {
        setSales([]);
        setError('We could not load bookings. Check your internet and try again.');
      }

      if (projectsResult.status === 'fulfilled') {
        const data = projectsResult.value.data.data || projectsResult.value.data || [];
        setProjects(Array.isArray(data) ? data : []);
      }

      if (usersResult.status === 'fulfilled') {
        const data = usersResult.value.data.data || usersResult.value.data || [];
        setUsers(Array.isArray(data) ? data : []);
      }

      if (channelPartnersResult.status === 'fulfilled') {
        const data = channelPartnersResult.value.data.data || channelPartnersResult.value.data || [];
        setChannelPartners(Array.isArray(data) ? data : []);
      }

      setLoading(false);
    } catch (err) {
      setError('We could not load bookings. Check your internet and try again.');
      setLoading(false);
      setSales([]);
    } finally {
      if (showRefreshing) setRefreshing(false);
    }
  }, [pagination.page, pagination.limit, filters, canAccess]);

  useEffect(() => { fetchAllData(); }, [fetchAllData]);

  // Sync filters → URL
  useEffect(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, v); });
    setSearchParams(params, { replace: true });
  }, [filters, setSearchParams]);

  // Handlers
  const handleFilterChange = (key, value) => {
    if (key === 'search') {
      handleSearchInput(value);
      return;
    }
    setFilters(prev => ({ ...prev, [key]: value }));
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  const clearFilters = () => {
    setFilters({ search: '', status: '', paymentStatus: '', project: '', salesperson: '', channelPartner: '', sortBy: 'bookingDate', sortOrder: 'desc' });
    setSearchInput('');
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  // Export every sale that matches the current filters, not just this page.
  const handleExport = async () => {
    const PAGE_SIZE = 100;
    const MAX_ROWS = 10000;
    try {
      setExporting(true);
      const baseParams = {
        search: filters.search || undefined,
        status: filters.status || undefined,
        paymentStatus: filters.paymentStatus || undefined,
        project: filters.project || undefined,
        salesperson: filters.salesperson || undefined,
        channelPartner: filters.channelPartner || undefined,
        sortBy: filters.sortBy, sortOrder: filters.sortOrder,
      };
      Object.keys(baseParams).forEach(k => baseParams[k] === undefined && delete baseParams[k]);

      const rows = [];
      let page = 1;
      let totalPages = 1;
      do {
        const { data } = await salesAPI.getSales({ ...baseParams, page, limit: PAGE_SIZE });
        const batch = data?.data || [];
        rows.push(...batch);
        totalPages = data?.pagination?.totalPages || 1;
        if (!batch.length) break;
        page += 1;
      } while (page <= totalPages && rows.length < MAX_ROWS);

      if (!rows.length) {
        setSnackbar({ open: true, message: 'No bookings to download', severity: 'info' });
        return;
      }

      const label = (value, list) => getStatusConfig(value || 'pending', list).label;
      const isoDate = (value) => {
        const d = value ? new Date(value) : null;
        return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '';
      };
      const columns = [
        { header: 'Booking no.', value: s => s.saleNumber || s._id?.slice(-6)?.toUpperCase() },
        { header: 'Booking date', value: s => isoDate(s.bookingDate || s.createdAt) },
        { header: 'Buyer', value: getCustomerName },
        { header: 'Phone', value: s => s.lead?.phone },
        { header: 'Email', value: s => s.lead?.email },
        { header: 'Project', value: getProjectName },
        { header: 'Flat', value: getUnitName },
        { header: 'Price (INR)', value: s => s.salePrice ?? 0 },
        { header: 'Discount (INR)', value: s => s.discountAmount ?? 0 },
        { header: 'Status', value: s => label(s.status, SALE_STATUSES) },
        { header: 'Payment status', value: s => label(s.paymentStatus, PAYMENT_STATUSES) },
        { header: 'Salesperson', value: getSalespersonName },
        {
          header: 'Broker',
          value: s => (s.channelPartnerAttribution?.viaChannelPartner ? s.channelPartnerAttribution.partners || [] : [])
            .map(p => p?.channelPartner?.firmName).filter(Boolean).join('; '),
        },
      ];
      downloadCsv(`Bookings-${new Date().toISOString().slice(0, 10)}.csv`, columns, rows);
      setSnackbar({
        open: true,
        message: rows.length >= MAX_ROWS
          ? `Downloaded the first ${MAX_ROWS} bookings. Use the filters to download the rest.`
          : `Downloaded ${rows.length} booking${rows.length === 1 ? '' : 's'}`,
        severity: 'success',
      });
    } catch (err) {
      setSnackbar({ open: true, message: 'We could not download the file. Try again.', severity: 'error' });
    } finally {
      setExporting(false);
    }
  };

  const handleAction = async (action, sale) => {
    switch (action) {
      case 'view': navigate(`/sales/${sale._id}`); break;
      case 'edit': navigate(`/sales/${sale._id}/edit`); break;
      case 'payment': navigate(`/payments/plans/${sale._id}`); break;
      case 'contact': if (sale.lead?.phone) window.open(`tel:${sale.lead.phone}`); break;
      case 'email': if (sale.lead?.email) window.open(`mailto:${sale.lead.email}`); break;
      case 'cancel': setCancelDialog({ open: true, sale }); break;
      default: break;
    }
  };

  const handleCancelSale = async () => {
    try {
      await salesAPI.cancelSale(cancelDialog.sale._id, { reason: 'Cancelled by user', cancelledBy: user._id });
      setCancelDialog({ open: false, sale: null });
      setSnackbar({ open: true, message: 'Booking cancelled', severity: 'success' });
      fetchAllData(true);
    } catch (err) {
      setSnackbar({ open: true, message: serverReason(err, 'We could not cancel this booking. Try again.'), severity: 'error' });
    }
  };

  // Filter config
  const filterConfig = [
    { key: 'search', type: 'search', label: 'Bookings', placeholder: 'Search buyer, booking no. or flat' },
    { key: 'status', type: 'select', label: 'Status', options: SALE_STATUSES.map(s => ({ value: s.value, label: s.label })) },
    { key: 'paymentStatus', type: 'select', label: 'Payment', options: PAYMENT_STATUSES.map(s => ({ value: s.value, label: s.label })) },
    { key: 'project', type: 'select', label: 'Project', options: projects.map(p => ({ value: p._id, label: p.name })) },
    { key: 'salesperson', type: 'select', label: 'Salesperson', options: users.filter(u => u.role?.includes('Sales')).map(u => ({ value: u._id, label: `${u.firstName} ${u.lastName}` })) },
    { key: 'channelPartner', type: 'select', label: 'Broker', options: channelPartners.map(cp => ({ value: cp._id, label: cp.firmName })) },
  ];

  // Table columns
  const columns = [
    {
      id: 'customer', label: 'Booking / Buyer', sortable: true,
      render: (_, sale) => (
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
            #{sale.saleNumber || sale._id?.slice(-6)?.toUpperCase()}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap>
            {getCustomerName(sale)}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'project', label: 'Project / Flat', sortable: false, hideOnMobile: true,
      render: (_, sale) => (
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>{getProjectName(sale)}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap>{getUnitName(sale)}</Typography>
        </Box>
      ),
    },
    {
      id: 'salePrice', label: 'Amount', sortable: true, width: 120,
      render: (_, sale) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700, color: 'primary.main' }}>
            {formatCurrency(sale.salePrice || 0)}
          </Typography>
          {(sale.discountAmount || 0) > 0 && (
            <Typography variant="caption" color="success.main">-{formatCurrency(sale.discountAmount)}</Typography>
          )}
        </Box>
      ),
    },
    {
      id: 'status', label: 'Status', sortable: true, width: 130,
      render: (_, sale) => {
        const cfg = getStatusConfig(sale.status || 'pending', SALE_STATUSES);
        return <Chip label={cfg.label} color={cfg.color} size="small" variant="outlined" sx={{ height: 24, fontSize: '0.75rem' }} />;
      },
    },
    {
      id: 'paymentStatus', label: 'Payment', sortable: false, width: 110, hideOnMobile: true,
      render: (_, sale) => {
        const cfg = getStatusConfig(sale.paymentStatus || 'pending', PAYMENT_STATUSES);
        return <Chip label={cfg.label} color={cfg.color} size="small" sx={{ height: 24, fontSize: '0.75rem' }} />;
      },
    },
    {
      id: 'salesPerson', label: 'Salesperson', sortable: false, hideOnMobile: true, width: 140,
      render: (_, sale) => {
        const name = getSalespersonName(sale);
        const initials = name.split(' ').map(n => n[0]).join('').toUpperCase();
        return (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Avatar sx={{ width: 24, height: 24, fontSize: '0.688rem' }}>{initials}</Avatar>
            <Typography variant="body2" noWrap>{name}</Typography>
          </Box>
        );
      },
    },
    {
      id: 'channelPartner', label: 'Broker', sortable: false, hideOnMobile: true,
      render: (_, row) => {
        const a = row.channelPartnerAttribution;
        if (!a || !a.viaChannelPartner || !(a.partners || []).length) {
          return <Typography variant="body2" color="text.secondary">—</Typography>;
        }
        const first = (a.partners[0]?.channelPartner?.firmName) || 'Broker';
        const extra = a.partners.length > 1 ? ` +${a.partners.length - 1}` : '';
        return <Chip size="small" label={`${first}${extra}`} />;
      },
    },
    {
      id: 'bookingDate', label: 'Date', sortable: true, width: 90, hideOnMobile: true,
      render: (_, sale) => (
        <Typography variant="caption" color="text.secondary">
          {formatDate(sale.bookingDate || sale.createdAt)}
        </Typography>
      ),
    },
    {
      id: 'actions', label: '', sortable: false, width: 48, align: 'right',
      render: (_, sale) => (
        <IconButton size="small" onClick={(e) => { e.stopPropagation(); setMenuState({ anchorEl: e.currentTarget, sale }); }}>
          <MoreVert fontSize="small" />
        </IconButton>
      ),
    },
  ];

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <Box>
        {/* Header */}
        <PageHeader
          title="Bookings"
          subtitle="All flats booked by buyers"
          icon={AttachMoney}
          actions={
            <>
              <Tooltip title={exporting ? 'Preparing file…' : 'Download as Excel (CSV)'}>
                <IconButton onClick={handleExport} disabled={!sales.length || exporting}>
                  <FileDownload />
                </IconButton>
              </Tooltip>
              <Tooltip title="Refresh">
                <IconButton onClick={() => fetchAllData(true)} disabled={refreshing}>
                  <Refresh />
                </IconButton>
              </Tooltip>
              {canAccess.salesPipeline() && (
                <Button variant="contained" startIcon={<Add />} onClick={() => navigate('/sales/create')} size="small">
                  {!isMobile && 'New booking'}
                </Button>
              )}
            </>
          }
        />

        {refreshing && <LinearProgress sx={{ mb: 2, mx: -3, width: 'calc(100% + 48px)' }} />}

        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

        {/* KPI Cards */}
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} sm={6} md={3}>
            <KPICard title="Total bookings" value={stats?.totalSales || 0} icon={AttachMoney} color="primary" loading={loading} />
          </Grid>
          <Grid item xs={6} sm={6} md={3}>
            <KPICard title="Total value" value={formatCurrency(stats?.totalRevenue || 0)} icon={TrendingUp} color="success" loading={loading}
              onClick={() => navigate('/analytics/revenue')} />
          </Grid>
          <Grid item xs={6} sm={6} md={3}>
            <KPICard title="This month" value={stats?.monthlyStats?.count || 0}
              subtitle={formatCurrency(stats?.monthlyStats?.revenue || 0)} icon={CalendarToday} color="info" loading={loading} />
          </Grid>
          <Grid item xs={6} sm={6} md={3}>
            <KPICard title="Average booking value" value={formatCurrency(stats?.averageSaleValue || 0)} icon={Assessment} color="warning" loading={loading}
              onClick={() => navigate('/analytics/sales')} />
          </Grid>
        </Grid>

        {/* Filters */}
        <FilterBar
          filters={filterConfig}
          values={{ ...filters, search: searchInput }}
          onChange={handleFilterChange}
          onClear={clearFilters}
        />

        {/* Data Table */}
        <DataTable
          columns={columns}
          rows={sales}
          loading={loading}
          onRowClick={(sale) => navigate(`/sales/${sale._id}`)}
          currentSort={{ field: filters.sortBy, direction: filters.sortOrder }}
          onSort={(field) => {
            const dir = filters.sortBy === field && filters.sortOrder === 'desc' ? 'asc' : 'desc';
            setFilters(prev => ({ ...prev, sortBy: field, sortOrder: dir }));
            setPagination(prev => ({ ...prev, page: 1 }));
          }}
          pagination={{
            page: pagination.page - 1,
            rowsPerPage: pagination.limit,
            total: pagination.total,
            onPageChange: (p) => setPagination(prev => ({ ...prev, page: p + 1 })),
            onRowsPerPageChange: (rpp) => setPagination(prev => ({ ...prev, page: 1, limit: rpp })),
          }}
          emptyState={{
            icon: AttachMoney,
            title: 'No bookings found',
            description: filters.search || filters.status ? 'Try changing the filters.' : 'No bookings yet. Add your first booking.',
            action: canAccess.salesPipeline() ? { label: 'New booking', onClick: () => navigate('/sales/create') } : undefined,
          }}
          mobileCardRenderer={(sale) => <SaleMobileCard sale={sale} onAction={handleAction} />}
          responsive="card"
        />

        {/* Desktop action menu */}
        <SaleActionMenu
          sale={menuState.sale}
          anchorEl={menuState.anchorEl}
          onClose={() => setMenuState({ anchorEl: null, sale: null })}
          onAction={handleAction}
        />

        {/* Mobile FAB */}
        {isMobile && canAccess.salesPipeline() && (
          <Fab color="primary" sx={{ position: 'fixed', bottom: 16, right: 16 }} onClick={() => navigate('/sales/create')}>
            <Add />
          </Fab>
        )}

        {/* Cancel dialog */}
        <Dialog open={cancelDialog.open} onClose={() => setCancelDialog({ open: false, sale: null })} maxWidth="sm" fullWidth>
          <DialogTitle>Cancel booking</DialogTitle>
          <DialogContent>
            <DialogContentText>
              Cancel this booking? You cannot undo this.
              {cancelDialog.sale && (
                <>
                  <br /><br />
                  <strong>Booking:</strong> #{cancelDialog.sale.saleNumber || cancelDialog.sale._id?.slice(-6)?.toUpperCase()}<br />
                  <strong>Buyer:</strong> {getCustomerName(cancelDialog.sale)}<br />
                  <strong>Amount:</strong> {formatCurrency(cancelDialog.sale.salePrice || 0)}
                </>
              )}
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCancelDialog({ open: false, sale: null })}>Keep booking</Button>
            <Button onClick={handleCancelSale} color="error" variant="contained">Cancel booking</Button>
          </DialogActions>
        </Dialog>

        {/* Snackbar */}
        <Snackbar open={snackbar.open} autoHideDuration={6000} onClose={() => setSnackbar({ ...snackbar, open: false })}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
          <Alert onClose={() => setSnackbar({ ...snackbar, open: false })} severity={snackbar.severity}>
            {snackbar.message}
          </Alert>
        </Snackbar>
      </Box>
    </LocalizationProvider>
  );
};

export default SalesListPage;
