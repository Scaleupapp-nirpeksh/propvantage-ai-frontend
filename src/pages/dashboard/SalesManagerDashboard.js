// File: src/pages/dashboard/SalesManagerDashboard.js
// Description: Sales Manager Dashboard - team bookings this month, pipeline and shortcuts
// Location: src/pages/dashboard/SalesManagerDashboard.js

import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  Paper,
  Stack,
  Alert,
  CircularProgress,
  Tooltip,
  Fade,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
} from '@mui/material';
import {
  TrendingUp,
  People,
  Timeline,
  Refresh,
  AttachMoney,
  PersonAdd,
  Assessment,
  Leaderboard,
  EmojiEvents,
} from '@mui/icons-material';
import { PieChart as RechartsPieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend } from 'recharts';

import { useAuth } from '../../context/AuthContext';
import { analyticsAPI, leadAPI } from '../../services/api';
import { leadStageLabel } from '../../constants/statusConfig';

// =============================================================================
// CONSTANTS & HELPERS
// =============================================================================

const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff7300', '#8dd1e1', '#0088fe'];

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

// Sales KPI Card Component
const SalesKPICard = ({ title, value, subtitle, icon: Icon, color = 'primary', isLoading, onClick }) => {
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
          </Box>
          <Avatar sx={{ bgcolor: `${color}.main`, width: 56, height: 56 }}>
            <Icon fontSize="large" />
          </Avatar>
        </Box>
      </CardContent>
    </Card>
  );
};

// Team Performance Table Component
const TeamPerformanceTable = ({ teamData, isLoading, navigate }) => {
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);

  if (isLoading) {
    return (
      <Card>
        <CardHeader title="How the team is doing" />
        <CardContent>
          <Box>
            {[1, 2, 3, 4, 5].map((i) => (
              <Box key={i} sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <CircularProgress size={20} sx={{ mr: 2 }} />
                <Typography variant="body2">Getting team numbers...</Typography>
              </Box>
            ))}
          </Box>
        </CardContent>
      </Card>
    );
  }

  if (!teamData || teamData.length === 0) {
    return (
      <Card>
        <CardHeader title="How the team is doing" />
        <CardContent>
          <Box sx={{ textAlign: 'center', py: 4 }}>
            <People sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
            <Typography variant="h6" color="text.secondary" gutterBottom>
              No bookings this month yet
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              When someone in your team makes a booking, it shows here.
            </Typography>
            <Button
              variant="outlined"
              startIcon={<Refresh />}
              onClick={() => window.location.reload()}
            >
              Check again
            </Button>
          </Box>
        </CardContent>
      </Card>
    );
  }

  const sortedTeamData = [...teamData].sort((a, b) => (b.totalRevenue || 0) - (a.totalRevenue || 0));
  const displayedTeam = sortedTeamData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

  return (
    <Card>
      <CardHeader 
        title="Team ranking this month"
        titleTypographyProps={{ variant: 'h6', fontWeight: 600 }}
        action={
          <Button
            variant="outlined"
            size="small"
            startIcon={<Leaderboard />}
            onClick={() => navigate('/analytics/sales')}
          >
            See reports
          </Button>
        }
      />
      <CardContent sx={{ px: 0 }}>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Rank</TableCell>
                <TableCell>Salesperson</TableCell>
                <TableCell align="right">Bookings</TableCell>
                <TableCell align="right">Booking value</TableCell>
                <TableCell align="right">Conversion</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {displayedTeam.map((member, index) => {
                const actualRank = page * rowsPerPage + index + 1;

                return (
                  <TableRow key={member._id} hover>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {actualRank <= 3 && (
                          <EmojiEvents 
                            sx={{ 
                              color: actualRank === 1 ? '#FFD700' : actualRank === 2 ? '#C0C0C0' : '#CD7F32',
                              fontSize: 20
                            }} 
                          />
                        )}
                        <Typography variant="h6" sx={{ fontWeight: 600 }}>
                          #{actualRank}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <Avatar sx={{ bgcolor: 'primary.main', width: 32, height: 32 }}>
                          {member.salesPersonName?.charAt(0) || ''}
                        </Avatar>
                        <Typography variant="body2" fontWeight={600}>
                          {member.salesPersonName || 'Name not set'}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" fontWeight={600}>
                        {member.totalSales || 0}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Average: {formatCurrency((member.totalRevenue || 0) / (member.totalSales || 1))}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" fontWeight={600}>
                        {formatCurrency(member.totalRevenue || 0)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      {typeof member.conversionRate === 'number' ? (
                        <>
                          <Typography variant="body2" fontWeight={600}>
                            {formatPercentage(member.conversionRate)}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {member.convertedLeads} of {member.totalAssignedLeads} leads booked
                          </Typography>
                        </>
                      ) : (
                        <Typography variant="body2" color="text.secondary">—</Typography>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={sortedTeamData.length}
          page={page}
          onPageChange={(event, newPage) => setPage(newPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(event) => {
            setRowsPerPage(parseInt(event.target.value, 10));
            setPage(0);
          }}
          rowsPerPageOptions={[5, 10, 15]}
        />
      </CardContent>
    </Card>
  );
};

// Sales Pipeline Chart Component
const SalesPipelineChart = ({ pipelineData, isLoading }) => {
  if (isLoading) {
    return (
      <Card>
        <CardHeader title="Pipeline" />
        <CardContent>
          <Box sx={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CircularProgress />
          </Box>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader 
        title="Pipeline"
        titleTypographyProps={{ variant: 'h6', fontWeight: 600 }}
      />
      <CardContent>
        {pipelineData.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
            No leads yet
          </Typography>
        ) : (
        <ResponsiveContainer width="100%" height={300}>
          <RechartsPieChart>
            <Pie
              data={pipelineData}
              cx="50%"
              cy="50%"
              labelLine={false}
              label={({ name, percentage }) => `${name} (${percentage}%)`}
              outerRadius={80}
              fill="#8884d8"
              dataKey="value"
            >
              {pipelineData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <RechartsTooltip />
            <Legend />
          </RechartsPieChart>
        </ResponsiveContainer>
        )}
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
            startIcon={<PersonAdd />}
            onClick={() => navigate('/leads/create')}
          >
            Add lead
          </Button>
        </Grid>
        <Grid item xs={6}>
          <Button
            fullWidth
            variant="outlined"
            startIcon={<Timeline />}
            onClick={() => navigate('/leads/pipeline')}
          >
            Pipeline
          </Button>
        </Grid>
        <Grid item xs={6}>
          <Button
            fullWidth
            variant="outlined"
            startIcon={<Assessment />}
            onClick={() => navigate('/sales/reports')}
          >
            Booking reports
          </Button>
        </Grid>
        <Grid item xs={6}>
          <Button
            fullWidth
            variant="outlined"
            startIcon={<People />}
            onClick={() => navigate('/settings/users')}
          >
            My team
          </Button>
        </Grid>
      </Grid>
    </CardContent>
  </Card>
);

// Main Sales Manager Dashboard Component
const SalesManagerDashboard = () => {
  const { getOrganizationDisplayName } = useAuth();
  const navigate = useNavigate();

  const [dashboardData, setDashboardData] = useState({
    kpis: {
      totalTeamSales: 0,
      totalTeamRevenue: 0,
      totalLeads: 0,
      bookedLeads: 0,
      negotiatingLeads: 0,
    },
    teamPerformance: [],
    pipelineData: [],
  });

  const [loading, setLoading] = useState({
    kpis: true,
    team: true,
    pipeline: true,
  });

  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // Fetch team performance data
  const fetchTeamPerformance = useCallback(async () => {
    try {
      setLoading(prev => ({ ...prev, team: true, kpis: true }));

      // The sales report filters only by startDate/endDate (it ignores `period`),
      // so the dates are what make these "this month" figures.
      const now = new Date();
      const [salesResponse, leadsResponse] = await Promise.all([
        analyticsAPI.getSalesReport({ 
          period: 'current_month',
          include: 'detailed',
          startDate: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(),
          endDate: now.toISOString(),
        }),
        leadAPI.getLeads({ 
          limit: 1000
        }).catch((error) => {
          console.warn('Leads API failed:', error.message);
          return null;
        }),
      ]);

      const summary = salesResponse.data?.summary || {};
      const salesData = Array.isArray(salesResponse.data?.sales) ? salesResponse.data.sales : [];

      // The lead list comes back as { data: { leads, pagination } }.
      const leadsBody = leadsResponse?.data;
      let leadsData = [];
      if (Array.isArray(leadsBody?.data?.leads)) leadsData = leadsBody.data.leads;
      else if (Array.isArray(leadsBody?.leads)) leadsData = leadsBody.leads;
      else if (Array.isArray(leadsBody?.data)) leadsData = leadsBody.data;
      else if (Array.isArray(leadsBody)) leadsData = leadsBody;

      // Per-person conversion is shown only when every lead was received.
      // With a partial list the percentage would be wrong, so it is left blank.
      const totalLeadCount = leadsBody?.data?.pagination?.total;
      const haveAllLeads = !!leadsResponse
        && (typeof totalLeadCount === 'number' ? totalLeadCount <= leadsData.length : leadsData.length < 1000);

      // Aggregate sales data by salesperson
      const salesByPerson = salesData.reduce((acc, sale) => {
        const salesPerson = sale.salesPersonName || '';
        if (!acc[salesPerson]) {
          acc[salesPerson] = {
            salesPersonName: salesPerson,
            totalSales: 0,
            totalRevenue: 0,
          };
        }
        acc[salesPerson].totalSales += 1;
        acc[salesPerson].totalRevenue += Number(sale.salePrice || 0);
        return acc;
      }, {});

      // Leads by assigned person: how many they have and how many are Booked
      const leadsByPerson = leadsData.reduce((acc, lead) => {
        if (!lead.assignedTo || typeof lead.assignedTo !== 'object' || !lead.assignedTo.firstName) return acc;
        const assignedName = `${lead.assignedTo.firstName} ${lead.assignedTo.lastName || ''}`.trim();

        if (!acc[assignedName]) {
          acc[assignedName] = { totalAssignedLeads: 0, convertedLeads: 0 };
        }
        acc[assignedName].totalAssignedLeads += 1;
        if (lead.status === 'Booked' || lead.status === 'Converted') {
          acc[assignedName].convertedLeads += 1;
        }
        return acc;
      }, {});

      const teamData = Object.values(salesByPerson)
        .map(member => {
          const leadData = haveAllLeads ? leadsByPerson[member.salesPersonName.trim()] : null;
          return {
            _id: member.salesPersonName.replace(/\s+/g, '') || 'no-name',
            salesPersonName: member.salesPersonName,
            totalSales: member.totalSales,
            totalRevenue: member.totalRevenue,
            totalAssignedLeads: leadData ? leadData.totalAssignedLeads : null,
            convertedLeads: leadData ? leadData.convertedLeads : null,
            conversionRate: leadData && leadData.totalAssignedLeads > 0
              ? (leadData.convertedLeads / leadData.totalAssignedLeads) * 100
              : null,
          };
        })
        .sort((a, b) => b.totalRevenue - a.totalRevenue);

      setDashboardData(prev => ({
        ...prev,
        kpis: {
          ...prev.kpis,
          totalTeamSales: summary.totalSales || 0,
          totalTeamRevenue: summary.totalRevenue || 0,
        },
        teamPerformance: teamData
      }));

    } catch (error) {
      console.error('Error fetching team performance:', error);
      setError('We could not get your team numbers. Check your internet and try again.');
    } finally {
      setLoading(prev => ({ ...prev, team: false, kpis: false }));
    }
  }, []);

  // Fetch lead pipeline data
  const fetchPipelineData = useCallback(async () => {
    try {
      setLoading(prev => ({ ...prev, pipeline: true }));

      const response = await analyticsAPI.getLeadConversion({ 
        focus: 'conversion'
      });

      // Response format: { "Booked": 23, "Qualified": 60, ... }
      const statusData = response.data || {};

      if (typeof statusData !== 'object' || Array.isArray(statusData)) {
        throw new Error('Unexpected pipeline data format');
      }

      const pipelineData = Object.entries(statusData).map(([status, count]) => ({
        name: leadStageLabel(status),
        value: Number(count) || 0,
      }));

      const totalLeads = pipelineData.reduce((sum, item) => sum + item.value, 0);
      const pipelineDataWithPercentages = pipelineData.map(item => ({
        ...item,
        percentage: totalLeads > 0 ? ((item.value / totalLeads) * 100).toFixed(1) : '0'
      }));

      setDashboardData(prev => ({
        ...prev,
        kpis: {
          ...prev.kpis,
          totalLeads,
          bookedLeads: Number(statusData['Booked']) || 0,
          negotiatingLeads: Number(statusData['Negotiating']) || 0,
        },
        pipelineData: pipelineDataWithPercentages
      }));

    } catch (error) {
      console.error('Error fetching pipeline data:', error);
      setDashboardData(prev => ({
        ...prev,
        kpis: {
          ...prev.kpis,
          totalLeads: 0,
          bookedLeads: 0,
          negotiatingLeads: 0,
        },
        pipelineData: []
      }));
    } finally {
      setLoading(prev => ({ ...prev, pipeline: false }));
    }
  }, []);

  // Fetch all dashboard data
  const fetchDashboardData = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true);
      setError(null);
      
      await Promise.all([
        fetchTeamPerformance(),
        fetchPipelineData()
      ]);

    } catch (error) {
      console.error('Error fetching Sales Manager dashboard data:', error);
      setError('We could not get your team numbers. Check your internet and try again.');
    } finally {
      if (showRefreshing) setRefreshing(false);
    }
  }, [fetchTeamPerformance, fetchPipelineData]);

  // Initial data load
  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Handle refresh
  const handleRefresh = () => {
    fetchDashboardData(true);
  };

  // Calculate derived metrics
  const derivedMetrics = useMemo(() => {
    const { kpis, teamPerformance } = dashboardData;
    
    return {
      // teamPerformance is already sorted by booking value, highest first
      topPerformer: teamPerformance[0]?.salesPersonName || '—',
      teamSize: teamPerformance.length,
      averageDealSize: kpis.totalTeamSales > 0 ? kpis.totalTeamRevenue / kpis.totalTeamSales : 0,
      conversion: kpis.totalLeads > 0 ? (kpis.bookedLeads / kpis.totalLeads) * 100 : null,
    };
  }, [dashboardData]);

  return (
    <Box>
      {/* Header */}
      <Fade in timeout={500}>
        <Box sx={{ mb: 4 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
            <Box>
              <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
                My team's sales
              </Typography>
              <Typography variant="body1" color="text.secondary">
                How your team is doing this month at {getOrganizationDisplayName()}.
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
                startIcon={<Assessment />}
                onClick={() => navigate('/analytics/sales')}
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

      {/* Team KPIs */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={4}>
          <SalesKPICard
            title="Booking value this month"
            value={formatCurrency(dashboardData.kpis.totalTeamRevenue)}
            icon={AttachMoney}
            color="success"
            isLoading={loading.kpis}
            onClick={() => navigate('/analytics/revenue')}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <SalesKPICard
            title="Bookings this month"
            value={dashboardData.kpis.totalTeamSales}
            subtitle={`Average booking: ${formatCurrency(derivedMetrics.averageDealSize)}`}
            icon={TrendingUp}
            color="primary"
            isLoading={loading.kpis}
            onClick={() => navigate('/sales')}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <SalesKPICard
            title="Conversion"
            value={derivedMetrics.conversion === null ? '—' : formatPercentage(derivedMetrics.conversion)}
            subtitle={`${dashboardData.kpis.bookedLeads} of ${dashboardData.kpis.totalLeads} leads booked`}
            icon={Timeline}
            color="info"
            isLoading={loading.pipeline}
            onClick={() => navigate('/leads/pipeline')}
          />
        </Grid>
      </Grid>

      {/* Secondary KPIs */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={4}>
          <Paper sx={{ p: 2, textAlign: 'center' }}>
            <Typography variant="h6" color="primary">
              {derivedMetrics.teamSize}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              People with bookings
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <Paper sx={{ p: 2, textAlign: 'center' }}>
            <Typography variant="h6" color="success.main">
              {dashboardData.kpis.negotiatingLeads}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Leads negotiating
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          <Paper sx={{ p: 2, textAlign: 'center' }}>
            <Typography variant="h6" color="info.main">
              {derivedMetrics.topPerformer}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Highest booking value this month
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      {/* Main Content */}
      <Grid container spacing={3}>
        {/* Team Performance Table */}
        <Grid item xs={12} lg={8}>
          <TeamPerformanceTable 
            teamData={dashboardData.teamPerformance}
            isLoading={loading.team}
            navigate={navigate}
          />
        </Grid>

        {/* Right Column */}
        <Grid item xs={12} lg={4}>
          <Stack spacing={3}>
            {/* Sales Pipeline Chart */}
            <SalesPipelineChart 
              pipelineData={dashboardData.pipelineData}
              isLoading={loading.pipeline}
            />
            
            {/* Quick Actions */}
            <QuickActionsCard navigate={navigate} />
          </Stack>
        </Grid>
      </Grid>
    </Box>
  );
};

export default SalesManagerDashboard;