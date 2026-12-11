// File: src/pages/dashboard/FinanceHeadDashboard.js
// Description: Finance Head Dashboard with REAL backend data integration (NO MOCK DATA)
// Version: 3.0 - All mock data removed, uses real backend APIs only
// Location: src/pages/dashboard/FinanceHeadDashboard.js

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Paper,
  Stack,
  Alert,
  CircularProgress,
  Tooltip,
  Fade,
  Badge,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  ListItemSecondaryAction,
  Divider,
} from '@mui/material';
import {
  AttachMoney,
  Assessment,
  Analytics,
  Warning,
  CheckCircle,
  AccountBalance,
  Receipt,
  Payment,
  Refresh,
  ShowChart,
  Speed,
  CompareArrows,
  NotificationsActive,
  ArrowUpward,
  ArrowDownward,
  Timeline,
} from '@mui/icons-material';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from 'recharts';

import { useAuth } from '../../context/AuthContext';
import { analyticsAPI, leadAPI, paymentAPI } from '../../services/api';

// =============================================================================
// CONSTANTS & HELPERS
// =============================================================================

const formatCurrency = (amount) => {
  if (typeof amount !== 'number' || isNaN(amount)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

const formatPercentage = (value) => {
  if (typeof value !== 'number' || isNaN(value)) return '0%';
  return `${value.toFixed(1)}%`;
};

// =============================================================================
// COMPONENTS
// =============================================================================

// Financial KPI Card Component
const FinancialKPICard = ({ title, value, subtitle, change, icon: Icon, color = 'primary', isLoading, onClick }) => {
  if (isLoading) {
    return (
      <Card sx={{ cursor: onClick ? 'pointer' : 'default' }}>
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Box sx={{ flex: 1 }}>
              <CircularProgress size={24} />
              <Typography variant="h6" sx={{ mt: 1 }}>Getting numbers...</Typography>
            </Box>
            <Avatar sx={{ bgcolor: `${color}.main` }}>
              <Icon />
            </Avatar>
          </Box>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card 
      sx={{ 
        cursor: onClick ? 'pointer' : 'default',
        '&:hover': onClick ? { elevation: 4 } : {},
        transition: 'all 0.2s ease-in-out'
      }}
      onClick={onClick}
    >
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              {title}
            </Typography>
            <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
              {value}
            </Typography>
            {subtitle && (
              <Typography variant="caption" color="text.secondary">
                {subtitle}
              </Typography>
            )}
            {change !== undefined && (
              <Box sx={{ display: 'flex', alignItems: 'center', mt: 1 }}>
                {change >= 0 ? (
                  <ArrowUpward sx={{ fontSize: 16, color: 'success.main', mr: 0.5 }} />
                ) : (
                  <ArrowDownward sx={{ fontSize: 16, color: 'error.main', mr: 0.5 }} />
                )}
                <Typography
                  variant="caption"
                  color={change >= 0 ? 'success.main' : 'error.main'}
                  sx={{ fontWeight: 600 }}
                >
                  {formatPercentage(Math.abs(change))}
                </Typography>
              </Box>
            )}
          </Box>
          <Avatar sx={{ bgcolor: `${color}.main`, width: 56, height: 56 }}>
            <Icon fontSize="large" />
          </Avatar>
        </Box>
      </CardContent>
    </Card>
  );
};

// Quick Actions Component
const QuickActionsCard = ({ navigate }) => (
  <Card>
    <CardHeader 
      title="Shortcuts" 
      titleTypographyProps={{ variant: 'h6', fontWeight: 600 }}
    />
    <CardContent>
      <Grid container spacing={2}>
        <Grid item xs={6}>
          <Button
            fullWidth
            variant="outlined"
            startIcon={<Receipt />}
            onClick={() => navigate('/sales/invoices')}
          >
            Invoices
          </Button>
        </Grid>
        <Grid item xs={6}>
          <Button
            fullWidth
            variant="outlined"
            startIcon={<Payment />}
            onClick={() => navigate('/payments/due-today')}
          >
            Payments due today
          </Button>
        </Grid>
        <Grid item xs={6}>
          <Button
            fullWidth
            variant="outlined"
            startIcon={<Assessment />}
            onClick={() => navigate('/analytics/budget')}
          >
            Budget report
          </Button>
        </Grid>
        <Grid item xs={6}>
          <Button
            fullWidth
            variant="outlined"
            startIcon={<ShowChart />}
            onClick={() => navigate('/analytics/revenue')}
          >
            Booking value report
          </Button>
        </Grid>
      </Grid>
    </CardContent>
  </Card>
);

// Financial Alerts Component - Now uses real data
const FinancialAlertsCard = ({ alerts, isLoading }) => (
  <Card>
    <CardHeader 
      title={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Money warnings
          </Typography>
          {alerts.length > 0 && (
            <Badge badgeContent={alerts.length} color="error">
              <NotificationsActive color="error" />
            </Badge>
          )}
        </Box>
      }
    />
    <CardContent>
      {isLoading ? (
        <Box>
          {[1, 2, 3].map((i) => (
            <Box key={i} sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
              <CircularProgress size={20} sx={{ mr: 1 }} />
              <Typography variant="body2">Checking...</Typography>
            </Box>
          ))}
        </Box>
      ) : alerts.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 3 }}>
          <CheckCircle sx={{ fontSize: 48, color: 'success.main', mb: 1 }} />
          <Typography variant="body2" color="text.secondary">
            Nothing to worry about right now
          </Typography>
        </Box>
      ) : (
        <List>
          {alerts.slice(0, 5).map((alert, index) => (
            <React.Fragment key={index}>
              <ListItem sx={{ px: 0 }}>
                <ListItemIcon>
                  <Warning color={alert.severity || 'warning'} />
                </ListItemIcon>
                <ListItemText
                  primary={alert.title}
                  secondary={alert.description}
                  primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                  secondaryTypographyProps={{ variant: 'caption' }}
                />
                {alert.amount && (
                  <ListItemSecondaryAction>
                    <Chip 
                      label={formatCurrency(alert.amount)} 
                      size="small" 
                      color={alert.severity || 'warning'}
                    />
                  </ListItemSecondaryAction>
                )}
              </ListItem>
              {index < alerts.length - 1 && <Divider />}
            </React.Fragment>
          ))}
        </List>
      )}
    </CardContent>
  </Card>
);

// Revenue Trend Chart Component
const RevenueTrendChart = ({ data, isLoading }) => {
  if (isLoading) {
    return (
      <Card>
        <CardHeader title="Booking value, last 6 months" />
        <CardContent>
          <Box sx={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CircularProgress />
          </Box>
        </CardContent>
      </Card>
    );
  }

  if (!data || data.length === 0) {
    return (
      <Card>
        <CardHeader title="Booking value, last 6 months" />
        <CardContent>
          <Box sx={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
            <Timeline sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
            <Typography variant="h6" color="text.secondary" gutterBottom>
              No bookings yet
            </Typography>
            <Typography variant="body2" color="text.secondary">
              This chart fills in once bookings are made.
            </Typography>
          </Box>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader 
        title="Booking value, last 6 months"
        titleTypographyProps={{ variant: 'h6', fontWeight: 600 }}
      />
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="period" />
            <YAxis tickFormatter={(value) => `₹${(value / 100000).toFixed(0)} lakh`} />
            <RechartsTooltip formatter={(value) => [formatCurrency(value), 'Booking value']} />
            <Line type="monotone" dataKey="revenue" stroke="#8884d8" strokeWidth={3} />
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
};

// Main Finance Head Dashboard Component
const FinanceHeadDashboard = () => {
  const { getOrganizationDisplayName } = useAuth();
  const navigate = useNavigate();

  // State management
  const [dashboardData, setDashboardData] = useState({
    kpis: {
      totalRevenue: 0,
      totalSales: 0,
      collectionsAvailable: false,
      pendingPayments: null,
      overdueAmount: null,
      collectionRate: null,
      totalCollected: null,
      dueToDate: null,
    },
    revenueTrends: [],
    alerts: [],
  });

  const [loading, setLoading] = useState({
    kpis: true,
    trends: true,
    alerts: true,
  });

  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // Fetch financial KPIs from real sales data
  const fetchFinancialKPIs = useCallback(async () => {
    try {
      setLoading(prev => ({ ...prev, kpis: true }));
      
      console.log('🔄 Fetching real financial KPIs...');
      
      // Revenue comes from the sales report; every collections figure comes from
      // the payment statistics endpoint (instalments actually due / paid).
      // Nothing on this dashboard is estimated.
      const [salesResponse, paymentResponse] = await Promise.all([
        analyticsAPI.getSalesReport({
          period: 'current_month',
          include: 'detailed'
        }),
        // A user without payment-report permission still sees revenue.
        paymentAPI.getPaymentStatistics({ period: 30 }).catch(() => null),
      ]);

      const summary = salesResponse.data?.summary || {};
      const position = paymentResponse?.data?.data?.position || null;

      setDashboardData(prev => ({
        ...prev,
        kpis: {
          totalRevenue: summary.totalRevenue || 0,
          totalSales: summary.totalSales || 0,
          collectionsAvailable: !!position,
          // All outstanding instalment money (includes the overdue part)
          pendingPayments: position ? position.totalOutstanding : null,
          // Outstanding money that is already past its due date
          overdueAmount: position ? position.overdueOutstanding : null,
          // Collected ÷ fallen due to date; null when nothing has fallen due yet
          collectionRate: position ? position.collectionRate : null,
          totalCollected: position ? position.totalCollected : null,
          dueToDate: position ? position.dueToDate : null,
        }
      }));

    } catch (error) {
      console.error('❌ Error fetching financial KPIs:', error);
      setError('We could not get the money numbers. Check your internet and try again.');
    } finally {
      setLoading(prev => ({ ...prev, kpis: false }));
    }
  }, []);

  // Fetch revenue trends from real sales data
  const fetchRevenueTrends = useCallback(async () => {
    try {
      setLoading(prev => ({ ...prev, trends: true }));
      
      console.log('🔄 Fetching real revenue trends...');
      
      const response = await analyticsAPI.getSalesReport({ 
        period: 'last_6_months',
        include: 'trends,monthly'
      });
      
      console.log('✅ Revenue Trends Response:', response.data);
      
      const salesData = response.data?.sales || [];
      
      // Group sales by month to create trends
      const monthlyRevenue = salesData.reduce((acc, sale) => {
        const saleDate = new Date(sale.bookingDate);
        const monthKey = `${saleDate.getFullYear()}-${String(saleDate.getMonth() + 1).padStart(2, '0')}`;
        
        if (!acc[monthKey]) {
          acc[monthKey] = {
            period: monthKey,
            revenue: 0,
            count: 0
          };
        }
        
        acc[monthKey].revenue += Number(sale.salePrice || 0);
        acc[monthKey].count += 1;
        
        return acc;
      }, {});
      
      // Convert to array and sort by date
      const trendsData = Object.values(monthlyRevenue)
        .sort((a, b) => a.period.localeCompare(b.period))
        .slice(-6); // Last 6 months

      console.log('✅ Processed Revenue Trends:', trendsData);

      setDashboardData(prev => ({
        ...prev,
        revenueTrends: trendsData
      }));

    } catch (error) {
      console.error('❌ Error fetching revenue trends:', error);
      setDashboardData(prev => ({
        ...prev,
        revenueTrends: []
      }));
    } finally {
      setLoading(prev => ({ ...prev, trends: false }));
    }
  }, []);

  // Fetch financial alerts from real data analysis
  const fetchFinancialAlerts = useCallback(async () => {
    try {
      setLoading(prev => ({ ...prev, alerts: true }));
      
      console.log('🔄 Generating real financial alerts...');
      
      // Get real sales and lead data for alert generation
      const [salesResponse, leadsResponse] = await Promise.all([
        analyticsAPI.getSalesReport({ 
          period: 'current_month',
          include: 'detailed'
        }),
        leadAPI.getLeads({ 
          limit: 1000 
        }).catch(() => ({ data: { data: [] } }))
      ]);

      const summary = salesResponse.data?.summary || {};

      // Extract leads data safely
      let leadsData = [];
      if (leadsResponse.data) {
        if (Array.isArray(leadsResponse.data)) {
          leadsData = leadsResponse.data;
        } else if (leadsResponse.data.data && Array.isArray(leadsResponse.data.data)) {
          leadsData = leadsResponse.data.data;
        }
      }

      // Generate real alerts based on actual data
      const realAlerts = [];

      // Revenue milestone alerts
      const totalRevenue = summary.totalRevenue || 0;
      if (totalRevenue > 500000000) { // 50 Crores+
        realAlerts.push({
          title: 'Big month',
          description: `Booking value this month crossed ₹${(totalRevenue / 10000000).toFixed(0)} Cr`,
          severity: 'success',
          amount: totalRevenue
        });
      }

      // Low sales volume alert
      const totalSales = summary.totalSales || 0;
      if (totalSales < 5 && totalSales > 0) {
        realAlerts.push({
          title: 'Few bookings',
          description: `Only ${totalSales} ${totalSales === 1 ? 'booking' : 'bookings'} so far this month`,
          severity: 'warning',
          amount: totalRevenue
        });
      }

      // High performing sales period
      if (totalSales >= 20) {
        realAlerts.push({
          title: 'Many bookings',
          description: `${totalSales} bookings this month`,
          severity: 'success',
          amount: totalRevenue
        });
      }

      // Lead conversion insights
      const bookedLeads = leadsData.filter(lead => lead.status === 'Booked').length;
      const totalLeads = leadsData.length;
      
      if (totalLeads > 0) {
        const conversionRate = (bookedLeads / totalLeads) * 100;
        
        if (conversionRate < 10) {
          realAlerts.push({
            title: 'Few leads booked',
            description: `Only ${conversionRate.toFixed(1)}% of leads booked`,
            severity: 'warning'
          });
        } else if (conversionRate > 15) {
          realAlerts.push({
            title: 'Many leads booked',
            description: `${conversionRate.toFixed(1)}% of leads booked`,
            severity: 'success'
          });
        }
      }

      // Average deal size analysis
      const avgDealSize = summary.averageSalePrice || 0;
      if (avgDealSize > 35000000) { // 3.5 Crores+
        realAlerts.push({
          title: 'High value bookings',
          description: `Average booking is ₹${(avgDealSize / 10000000).toFixed(1)} Cr`,
          severity: 'info',
          amount: avgDealSize
        });
      }

      // If no alerts generated, create a neutral status
      if (realAlerts.length === 0) {
        realAlerts.push({
          title: 'All normal',
          description: 'No money problems found this month',
          severity: 'info'
        });
      }

      console.log('✅ Generated Real Financial Alerts:', realAlerts);

      setDashboardData(prev => ({
        ...prev,
        alerts: realAlerts.slice(0, 5) // Limit to top 5 alerts
      }));

    } catch (error) {
      console.error('❌ Error generating financial alerts:', error);
      setDashboardData(prev => ({
        ...prev,
        alerts: []
      }));
    } finally {
      setLoading(prev => ({ ...prev, alerts: false }));
    }
  }, []);

  // Fetch all dashboard data
  const fetchDashboardData = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true);
      setError(null);
      
      console.log('🔄 Starting Finance Head Dashboard data fetch...');
      
      await Promise.all([
        fetchFinancialKPIs(),
        fetchRevenueTrends(),
        fetchFinancialAlerts()
      ]);
      
      console.log('✅ Finance Head Dashboard data fetch completed');

    } catch (error) {
      console.error('❌ Error fetching Finance Head dashboard data:', error);
      setError('We could not get the money numbers. Check your internet and try again.');
    } finally {
      if (showRefreshing) setRefreshing(false);
    }
  }, [fetchFinancialKPIs, fetchRevenueTrends, fetchFinancialAlerts]);

  // Initial data load
  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Handle refresh
  const handleRefresh = () => {
    fetchDashboardData(true);
  };

  // Show a dash rather than a zero when a collections figure is unavailable
  // (no payment-report permission, or nothing has fallen due yet).
  const money = (value) => (typeof value === 'number' ? formatCurrency(value) : '—');
  const percent = (value) => (typeof value === 'number' ? formatPercentage(value) : '—');
  const { kpis } = dashboardData;

  return (
    <Box>
      {/* Header */}
      <Fade in timeout={500}>
        <Box sx={{ mb: 4 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
            <Box>
              <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
                Money overview
              </Typography>
              <Typography variant="body1" color="text.secondary">
                Bookings and payments at {getOrganizationDisplayName()}.
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Tooltip title="Get latest">
                <IconButton 
                  onClick={handleRefresh}
                  disabled={refreshing}
                >
                  <Refresh sx={{ 
                    animation: refreshing ? 'spin 1s linear infinite' : 'none',
                    '@keyframes spin': {
                      '0%': { transform: 'rotate(0deg)' },
                      '100%': { transform: 'rotate(360deg)' },
                    }
                  }} />
                </IconButton>
              </Tooltip>
              <Button 
                variant="outlined" 
                startIcon={<Analytics />}
                onClick={() => navigate('/analytics/financial')}
              >
                See reports
              </Button>
            </Box>
          </Box>
        </Box>
      </Fade>

      {/* Error Alert */}
      {error && (
        <Fade in>
          <Alert 
            severity="error" 
            sx={{ mb: 3 }}
            action={
              <Button color="inherit" size="small" onClick={handleRefresh}>
                Try again
              </Button>
            }
          >
            {error}
          </Alert>
        </Fade>
      )}

      {/* Financial KPIs */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={4}>
          <FinancialKPICard
            title="Booking value this month"
            value={formatCurrency(kpis.totalRevenue)}
            subtitle={`${kpis.totalSales} ${kpis.totalSales === 1 ? 'booking' : 'bookings'} this month`}
            icon={AttachMoney}
            color="success"
            isLoading={loading.kpis}
            onClick={() => navigate('/analytics/revenue')}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <FinancialKPICard
            title="Still to collect"
            value={money(kpis.pendingPayments)}
            subtitle={kpis.collectionsAvailable ? `Late: ${money(kpis.overdueAmount)}` : 'You do not have access to payment reports'}
            icon={AccountBalance}
            color="warning"
            isLoading={loading.kpis}
            onClick={() => navigate('/payments/overdue')}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <FinancialKPICard
            title="Collected so far"
            value={percent(kpis.collectionRate)}
            subtitle={
              typeof kpis.collectionRate === 'number'
                ? 'Of all money due till today'
                : kpis.collectionsAvailable
                  ? 'No instalments are due yet'
                  : 'You do not have access to payment reports'
            }
            icon={Speed}
            color="info"
            isLoading={loading.kpis}
            onClick={() => navigate('/payments/collections')}
          />
        </Grid>
      </Grid>

      {/* Main Content */}
      <Grid container spacing={3}>
        {/* Revenue Trends Chart */}
        <Grid item xs={12} lg={8}>
          <RevenueTrendChart 
            data={dashboardData.revenueTrends}
            isLoading={loading.trends}
          />
        </Grid>

        {/* Right Column */}
        <Grid item xs={12} lg={4}>
          <Stack spacing={3}>
            {/* Quick Actions */}
            <QuickActionsCard navigate={navigate} />
            
            {/* Financial Alerts */}
            <FinancialAlertsCard 
              alerts={dashboardData.alerts}
              isLoading={loading.alerts}
            />
          </Stack>
        </Grid>

        {/* Collections position — real instalment figures */}
        <Grid item xs={12}>
          <Card>
            <CardHeader
              title="Money collected"
              subheader="All projects, from instalment plans and payments entered"
              titleTypographyProps={{ variant: 'h6', fontWeight: 600 }}
              action={
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<CompareArrows />}
                  onClick={() => navigate('/payments/collections')}
                >
                  See details
                </Button>
              }
            />
            <CardContent>
              <Grid container spacing={3}>
                <Grid item xs={12} md={3}>
                  <Paper sx={{ p: 2, textAlign: 'center' }}>
                    <Typography variant="h6" color="primary">
                      {money(kpis.dueToDate)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Due till today
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={12} md={3}>
                  <Paper sx={{ p: 2, textAlign: 'center' }}>
                    <Typography variant="h6" color="success.main">
                      {money(kpis.totalCollected)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Collected
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={12} md={3}>
                  <Paper sx={{ p: 2, textAlign: 'center' }}>
                    <Typography variant="h6" color="warning.main">
                      {money(kpis.pendingPayments)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Still to collect
                    </Typography>
                  </Paper>
                </Grid>
                <Grid item xs={12} md={3}>
                  <Paper sx={{ p: 2, textAlign: 'center' }}>
                    <Typography variant="h6" color="error.main">
                      {money(kpis.overdueAmount)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Late
                    </Typography>
                  </Paper>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default FinanceHeadDashboard;