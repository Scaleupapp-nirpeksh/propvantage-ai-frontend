// File: src/pages/dashboard/ProjectDirectorDashboard.js
// Description: Project Director Dashboard - project list, status split and shortcuts
// Location: src/pages/dashboard/ProjectDirectorDashboard.js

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
  Business,
  Timeline,
  Assessment,
  Refresh,
  Visibility,
  Domain,
  Apartment,
  LocationOn,
} from '@mui/icons-material';
import { PieChart as RechartsPieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend } from 'recharts';

import { useAuth } from '../../context/AuthContext';
import { useProjectContext } from '../../context/ProjectContext';
import { projectAPI } from '../../services/api';
import { getStatusConfig } from '../../constants/statusConfig';

// =============================================================================
// CONSTANTS & HELPERS
// =============================================================================

const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff7300', '#8dd1e1', '#0088fe'];

const formatNumber = (num) => {
  if (typeof num !== 'number' || isNaN(num)) return '0';
  return new Intl.NumberFormat('en-IN').format(num);
};

const getStatusColor = (status) => {
  const statusColors = {
    'planning': 'info',
    'pre-launch': 'warning',
    'launched': 'success',
    'under-construction': 'primary',
    'completed': 'success',
    'on-hold': 'error',
  };
  return statusColors[status] || 'default';
};

// =============================================================================
// COMPONENTS
// =============================================================================

// Project KPI Card Component
const ProjectKPICard = ({ title, value, subtitle, icon: Icon, color = 'primary', isLoading, onClick }) => {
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

// Project Status Distribution Chart
const ProjectStatusChart = ({ projects, isLoading }) => {
  if (isLoading) {
    return (
      <Card>
        <CardHeader title="Projects by status" />
        <CardContent>
          <Box sx={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CircularProgress />
          </Box>
        </CardContent>
      </Card>
    );
  }

  // Process project data for chart
  const statusCounts = projects.reduce((acc, project) => {
    const status = project.status || '';
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {});

  const chartData = Object.entries(statusCounts).map(([status, count]) => ({
    name: status ? getStatusConfig('project', status).label : 'Status not set',
    value: count,
    percentage: ((count / projects.length) * 100).toFixed(1)
  }));

  return (
    <Card>
      <CardHeader 
        title="Projects by status"
        titleTypographyProps={{ variant: 'h6', fontWeight: 600 }}
      />
      <CardContent>
        {projects.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
            No projects yet
          </Typography>
        ) : (
        <ResponsiveContainer width="100%" height={300}>
          <RechartsPieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              labelLine={false}
              label={({ name, percentage }) => `${name} (${percentage}%)`}
              outerRadius={80}
              fill="#8884d8"
              dataKey="value"
            >
              {chartData.map((entry, index) => (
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

// Project List Table Component
const ProjectListTable = ({ projects, isLoading, navigate }) => {
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);

  if (isLoading) {
    return (
      <Card>
        <CardHeader title="Projects" />
        <CardContent>
          <Box>
            {[1, 2, 3, 4, 5].map((i) => (
              <Box key={i} sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <CircularProgress size={20} sx={{ mr: 2 }} />
                <Typography variant="body2">Getting projects...</Typography>
              </Box>
            ))}
          </Box>
        </CardContent>
      </Card>
    );
  }

  const displayedProjects = projects.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

  return (
    <Card>
      <CardHeader 
        title="Projects"
        titleTypographyProps={{ variant: 'h6', fontWeight: 600 }}
        action={
          <Button
            variant="outlined"
            size="small"
            startIcon={<Visibility />}
            onClick={() => navigate('/projects')}
          >
            See all
          </Button>
        }
      />
      <CardContent sx={{ px: 0 }}>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Project</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Units</TableCell>
                <TableCell>Open</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {projects.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} sx={{ border: 0 }}>
                    <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                      No projects yet
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
              {displayedProjects.map((project) => {
                const place = [project.location?.area, project.location?.city].filter(Boolean).join(', ');

                return (
                  <TableRow key={project._id} hover>
                    <TableCell>
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          {project.name}
                        </Typography>
                        {place && (
                          <Typography variant="caption" color="text.secondary">
                            <LocationOn sx={{ fontSize: 12, mr: 0.5 }} />
                            {place}
                          </Typography>
                        )}
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Chip 
                        label={getStatusConfig('project', project.status).label} 
                        size="small" 
                        color={getStatusColor(project.status)}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2">
                        {formatNumber(project.totalUnits)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <IconButton
                        size="small"
                        onClick={() => navigate(`/projects/${project._id}`)}
                      >
                        <Visibility fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={projects.length}
          page={page}
          onPageChange={(event, newPage) => setPage(newPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(event) => {
            setRowsPerPage(parseInt(event.target.value, 10));
            setPage(0);
          }}
          rowsPerPageOptions={[5, 10, 25]}
        />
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
            startIcon={<Business />}
            onClick={() => navigate('/projects/create')}
          >
            Add project
          </Button>
        </Grid>
        <Grid item xs={6}>
          <Button
            fullWidth
            variant="outlined"
            startIcon={<Domain />}
            onClick={() => navigate('/projects')}
          >
            All projects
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
            startIcon={<Timeline />}
            onClick={() => navigate('/analytics')}
          >
            Project reports
          </Button>
        </Grid>
      </Grid>
    </CardContent>
  </Card>
);

// Main Project Director Dashboard Component
const ProjectDirectorDashboard = () => {
  const { getOrganizationDisplayName } = useAuth();
  const { activeProjectId } = useProjectContext();
  const navigate = useNavigate();

  const [allProjects, setAllProjects] = useState([]);

  const [dashboardData, setDashboardData] = useState({
    kpis: { totalProjects: 0, totalUnits: 0 },
    projects: [],
  });

  const [loading, setLoading] = useState({ kpis: true, projects: true });

  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // Fetch project portfolio data
  const fetchProjectData = useCallback(async () => {
    try {
      setLoading(prev => ({ ...prev, projects: true, kpis: true }));
      const projectsResponse = await projectAPI.getProjects();
      setAllProjects(projectsResponse.data?.data || projectsResponse.data || []);
    } catch (error) {
      console.error('Error fetching project data:', error);
      setError('We could not get your projects. Check your internet and try again.');
    } finally {
      setLoading(prev => ({ ...prev, projects: false, kpis: false }));
    }
  }, []);

  // Fetch all dashboard data
  const fetchDashboardData = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true);
      setError(null);
      
      await fetchProjectData();

    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      setError('We could not get your projects. Check your internet and try again.');
    } finally {
      if (showRefreshing) setRefreshing(false);
    }
  }, [fetchProjectData]);

  // Initial data load
  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Recompute KPIs whenever raw projects or active project changes
  useEffect(() => {
    const projects = activeProjectId
      ? allProjects.filter((p) => p._id === activeProjectId)
      : allProjects;
    const totalProjects = projects.length;
    const totalUnits = projects.reduce((sum, p) => sum + (p.totalUnits || 0), 0);
    setDashboardData({
      kpis: { totalProjects, totalUnits },
      projects,
    });
  }, [allProjects, activeProjectId]);

  // Handle refresh
  const handleRefresh = () => {
    fetchDashboardData(true);
  };

  return (
    <Box>
      {/* Header */}
      <Fade in timeout={500}>
        <Box sx={{ mb: 4 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
            <Box>
              <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
                Projects dashboard
              </Typography>
              <Typography variant="body1" color="text.secondary">
                All projects at {getOrganizationDisplayName()}.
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
                onClick={() => navigate('/analytics')}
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

      {/* Project KPIs */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6}>
          <ProjectKPICard
            title="Projects"
            value={dashboardData.kpis.totalProjects}
            icon={Business}
            color="primary"
            isLoading={loading.kpis}
            onClick={() => navigate('/projects')}
          />
        </Grid>
        <Grid item xs={12} sm={6}>
          <ProjectKPICard
            title="Total units"
            value={formatNumber(dashboardData.kpis.totalUnits)}
            subtitle="All projects"
            icon={Apartment}
            color="info"
            isLoading={loading.kpis}
            onClick={() => navigate('/projects')}
          />
        </Grid>
      </Grid>

      {/* Main Content */}
      <Grid container spacing={3}>
        {/* Project List Table */}
        <Grid item xs={12} lg={8}>
          <ProjectListTable 
            projects={dashboardData.projects}
            isLoading={loading.projects}
            navigate={navigate}
          />
        </Grid>

        {/* Right Column */}
        <Grid item xs={12} lg={4}>
          <Stack spacing={3}>
            {/* Project Status Chart */}
            <ProjectStatusChart 
              projects={dashboardData.projects}
              isLoading={loading.projects}
            />
            
            {/* Quick Actions */}
            <QuickActionsCard navigate={navigate} />
          </Stack>
        </Grid>
      </Grid>
    </Box>
  );
};

export default ProjectDirectorDashboard;