/**
 * File: src/pages/payments/CollectionPerformancePage.js
 * Description: Advanced collection performance analytics with team metrics, efficiency tracking,
 *              and actionable insights for improving payment collection rates
 * Version: 1.1 - Cleaned of mock data, ready for API integration
 * Location: src/pages/payments/CollectionPerformancePage.js
 * 
 * Features:
 * - Collection efficiency metrics and KPIs
 * - Team performance tracking and leaderboards
 * - Project-wise collection analysis
 * - Performance improvement recommendations
 * - Comparative analysis across periods
 * - Collection strategy insights
 * - Export and reporting capabilities
 */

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
  Avatar,
  Chip,
  Stack,
  Alert,
  CircularProgress,
  useTheme,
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
  ListItemSecondaryAction,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Snackbar,
  LinearProgress,
} from '@mui/material';

import {
  Speed,
  TrendingUp,
  TrendingDown,
  Star,
  EmojiEvents,
  Refresh,
  FilterList,
  Analytics,
  Insights,
  CheckCircle,
  Warning,
  Business,
  Group,
  Flag,
  Schedule,
} from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { paymentAPI } from '../../services/api';
import { formatCurrency, formatPercentage } from '../../utils/formatters';

// ============================================================================
// CONSTANTS AND CONFIGURATIONS
// ============================================================================

/**
 * Performance metric configurations
 */
const PERFORMANCE_METRICS = [
  {
    id: 'collection_rate',
    label: 'Share received',
    description: 'Money received out of the money that became due in this period',
    icon: Speed,
    format: 'percentage',
    target: 85,
    color: 'primary',
  },
  {
    id: 'avg_collection_time',
    label: 'Average days to pay',
    description: 'Average days from due date to payment',
    icon: Schedule,
    format: 'days',
    target: 7,
    color: 'info',
  },
  {
    id: 'overdue_ratio',
    label: 'Share paid late',
    description: 'Share of instalments paid late or still not paid',
    icon: Warning,
    format: 'percentage',
    target: 15,
    color: 'warning',
    inverse: true, // Lower is better
  },
];

/**
 * Team performance ranking system
 */
const PERFORMANCE_RANKINGS = [
  { rank: 1, label: 'Excellent', color: 'gold', icon: EmojiEvents, threshold: 90 },
  { rank: 2, label: 'Good', color: 'silver', icon: Star, threshold: 75 },
  { rank: 3, label: 'Average', color: 'bronze', icon: Flag, threshold: 60 },
  { rank: 4, label: 'Needs work', color: 'grey', icon: TrendingDown, threshold: 0 },
];

/**
 * Time period options
 */
const TIME_PERIODS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '60', label: 'Last 60 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '180', label: 'Last 6 months' },
  { value: '365', label: 'Last 12 months' },
];

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Calculates performance score based on metrics
 * @param {Object} metrics - Performance metrics
 * @returns {number} Performance score (0-100)
 */
const calculatePerformanceScore = (metrics) => {
  let totalScore = 0;
  let validMetrics = 0;

  PERFORMANCE_METRICS.forEach(metric => {
    const value = metrics[metric.id];
    if (value !== undefined && value !== null) {
      const target = metric.target;
      let score;

      if (metric.inverse) {
        // Lower is better (e.g., overdue ratio)
        score = Math.max(0, Math.min(100, ((target - value) / target) * 100 + 100));
      } else {
        // Higher is better
        score = Math.max(0, Math.min(100, (value / target) * 100));
      }

      totalScore += score;
      validMetrics++;
    }
  });

  return validMetrics > 0 ? Math.round(totalScore / validMetrics) : 0;
};

/**
 * Gets performance ranking based on score
 * @param {number} score - Performance score
 * @returns {Object} Performance ranking
 */
const getPerformanceRanking = (score) => {
  return PERFORMANCE_RANKINGS.find(rank => score >= rank.threshold) || PERFORMANCE_RANKINGS[PERFORMANCE_RANKINGS.length - 1];
};

/**
 * Calculates percentage change between two values
 * @param {number} current - Current value
 * @param {number} previous - Previous value
 * @returns {Object} Change percentage and direction
 */
const calculateChange = (current, previous) => {
  if (!previous || previous === 0) return { percentage: 0, direction: 'neutral' };
  
  const change = ((current - previous) / previous) * 100;
  return {
    percentage: Math.abs(change),
    direction: change > 0 ? 'up' : change < 0 ? 'down' : 'neutral'
  };
};

/**
 * Formats metric value based on type
 * @param {number} value - Metric value
 * @param {string} format - Format type
 * @returns {string} Formatted value
 */
const formatMetricValue = (value, format) => {
  switch (format) {
    case 'percentage':
      return formatPercentage(value / 100);
    case 'days':
      return `${value} days`;
    case 'currency':
      return formatCurrency(value);
    default:
      return value?.toString() || '0';
  }
};

// ============================================================================
// PERFORMANCE OVERVIEW COMPONENT
// ============================================================================

/**
 * Performance overview with key metrics
 * @param {Object} performanceData - Performance data
 * @param {boolean} loading - Loading state
 */
const PerformanceOverview = ({ performanceData, loading }) => {
  const theme = useTheme();

  if (loading) {
    return (
      <Grid container spacing={3}>
        {PERFORMANCE_METRICS.map((_, index) => (
          <Grid item xs={12} sm={6} lg={3} key={index}>
            <Card sx={{ height: 140 }}>
              <CardContent sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                <CircularProgress size={30} />
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
    );
  }

  if (!performanceData || !performanceData.metrics) {
    return (
      <Card>
        <CardContent sx={{ textAlign: 'center', py: 6 }}>
          <Typography color="text.secondary">
            Nothing to show yet.
          </Typography>
        </CardContent>
      </Card>
    );
  }

  const { metrics, previousMetrics = {} } = performanceData;
  const hasAnyMetric = PERFORMANCE_METRICS.some((m) => typeof metrics[m.id] === 'number');
  if (!hasAnyMetric) {
    return (
      <Card>
        <CardContent sx={{ textAlign: 'center', py: 6 }}>
          <Typography color="text.secondary">
            No instalments became due in this period, so there is nothing to show yet.
            Choose a longer period.
          </Typography>
        </CardContent>
      </Card>
    );
  }
  const performanceScore = calculatePerformanceScore(metrics);
  const ranking = getPerformanceRanking(performanceScore);

  return (
    <Box>
      {/* Overall Performance Score */}
      <Card sx={{ mb: 3, background: `linear-gradient(135deg, ${theme.palette[ranking.color === 'gold' ? 'warning' : ranking.color === 'silver' ? 'info' : 'primary'].main} 0%, ${theme.palette[ranking.color === 'gold' ? 'warning' : ranking.color === 'silver' ? 'info' : 'primary'].dark} 100%)`, color: 'white' }}>
        <CardContent>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Box>
              <Typography variant="h6" sx={{ opacity: 0.9 }}>
                Overall score
              </Typography>
              <Typography variant="h3" fontWeight="bold" sx={{ my: 1 }}>
                {performanceScore}%
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <ranking.icon sx={{ fontSize: 20 }} />
                <Typography variant="body1">
                  {ranking.label}
                </Typography>
              </Box>
            </Box>
            <Box sx={{ textAlign: 'center' }}>
              <CircularProgress
                variant="determinate"
                value={performanceScore}
                size={80}
                thickness={4}
                sx={{
                  color: 'white',
                  '& .MuiCircularProgress-circle': {
                    strokeLinecap: 'round',
                  },
                }}
              />
              <Typography variant="caption" sx={{ mt: 1, display: 'block', opacity: 0.8 }}>
                Score
              </Typography>
            </Box>
          </Box>
        </CardContent>
      </Card>

      {/* Individual Metrics */}
      <Grid container spacing={3}>
        {PERFORMANCE_METRICS.map((metric) => {
          // null means "nothing to measure in this period" — shown as a dash,
          // never as a zero.
          const hasValue = typeof metrics[metric.id] === 'number';
          const currentValue = hasValue ? metrics[metric.id] : 0;
          const previousValue = typeof previousMetrics[metric.id] === 'number' ? previousMetrics[metric.id] : 0;
          const change = hasValue ? calculateChange(currentValue, previousValue) : { percentage: 0, direction: 'neutral' };
          const isOnTarget = hasValue && (metric.inverse 
            ? currentValue <= metric.target 
            : currentValue >= metric.target);

          return (
            <Grid item xs={12} sm={6} lg={4} key={metric.id}>
              <Card 
                sx={{ 
                  height: 140,
                  border: isOnTarget ? 2 : 1,
                  borderColor: isOnTarget ? 'success.main' : 'divider',
                  '&:hover': {
                    transform: 'translateY(-2px)',
                    boxShadow: theme.shadows[4],
                  },
                  transition: 'all 0.3s ease-in-out',
                }}
              >
                <CardContent>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                    <Box>
                      <Typography variant="body2" color="text.secondary" gutterBottom>
                        {metric.label}
                      </Typography>
                      <Typography variant="h5" fontWeight="bold" color={`${metric.color}.main`}>
                        {hasValue ? formatMetricValue(currentValue, metric.format) : '—'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Target: {formatMetricValue(metric.target, metric.format)}
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                      <metric.icon sx={{ fontSize: 32, color: `${metric.color}.main`, opacity: 0.8 }} />
                      {change.direction !== 'neutral' && (
                        <Box sx={{ display: 'flex', alignItems: 'center', mt: 1 }}>
                          {change.direction === 'up' ? (
                            <TrendingUp sx={{ fontSize: 16, color: metric.inverse ? 'error.main' : 'success.main' }} />
                          ) : (
                            <TrendingDown sx={{ fontSize: 16, color: metric.inverse ? 'success.main' : 'error.main' }} />
                          )}
                          <Typography 
                            variant="caption" 
                            color={change.direction === 'up' ? (metric.inverse ? 'error.main' : 'success.main') : (metric.inverse ? 'success.main' : 'error.main')}
                            sx={{ ml: 0.5 }}
                          >
                            {formatPercentage(change.percentage / 100)}
                          </Typography>
                        </Box>
                      )}
                    </Box>
                  </Box>
                  
                  {isOnTarget && (
                    <Chip 
                      size="small" 
                      label="On target" 
                      color="success" 
                      variant="outlined"
                      icon={<CheckCircle />}
                    />
                  )}
                </CardContent>
              </Card>
            </Grid>
          );
        })}
      </Grid>
    </Box>
  );
};

// ============================================================================
// TEAM PERFORMANCE COMPONENT
// ============================================================================

/**
 * Team performance leaderboard and analysis
 * @param {Array} teamData - Team performance data
 * @param {boolean} loading - Loading state
 */
const TeamPerformanceLeaderboard = ({ teamData, loading }) => {
  if (loading) {
    return (
      <Card>
        <CardHeader title="Team ranking" />
        <CardContent sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress size={40} />
        </CardContent>
      </Card>
    );
  }

  if (!teamData || teamData.length === 0) {
    return (
      <Card>
        <CardHeader
          title="Team ranking"
          subheader="Who brought in the most of the money that was due"
          avatar={<Group color="primary" />}
        />
        <CardContent sx={{ textAlign: 'center', py: 6 }}>
          <Typography color="text.secondary">
            No team numbers yet.
          </Typography>
        </CardContent>
      </Card>
    );
  }

  // Calculate performance scores and sort
  const sortedTeam = teamData
    .map(member => ({
      ...member,
      performanceScore: calculatePerformanceScore({
        collection_rate: member.collectionRate,
        avg_collection_time: member.avgCollectionTime,
        overdue_ratio: member.overdueRatio,
      }),
    }))
    .sort((a, b) => b.performanceScore - a.performanceScore);

  return (
    <Card>
      <CardHeader
        title="Team ranking"
        subheader="By salesperson, for instalments due in this period"
        avatar={<Group color="primary" />}
      />
      <CardContent>
        <List>
          {sortedTeam.map((member, index) => {
            const ranking = getPerformanceRanking(member.performanceScore);
            const isTopPerformer = index === 0;
            
            return (
              <ListItem key={member.id} divider={index < sortedTeam.length - 1}>
                <ListItemIcon>
                  <Box sx={{ position: 'relative' }}>
                    <Avatar sx={{ 
                      width: 40, 
                      height: 40, 
                      bgcolor: isTopPerformer ? 'gold' : 'primary.main',
                      color: isTopPerformer ? 'black' : 'white',
                    }}>
                      {member.avatar || member.name?.charAt(0)}
                    </Avatar>
                    {isTopPerformer && (
                      <EmojiEvents 
                        sx={{ 
                          position: 'absolute', 
                          top: -5, 
                          right: -5, 
                          fontSize: 16, 
                          color: 'gold' 
                        }} 
                      />
                    )}
                    <Typography 
                      variant="caption" 
                      sx={{ 
                        position: 'absolute', 
                        top: -8, 
                        left: -8, 
                        bgcolor: 'primary.main', 
                        color: 'white', 
                        borderRadius: '50%', 
                        width: 20, 
                        height: 20, 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center',
                        fontSize: '0.75rem',
                      }}
                    >
                      {index + 1}
                    </Typography>
                  </Box>
                </ListItemIcon>
                
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography variant="subtitle2" fontWeight="bold">
                        {member.name}
                      </Typography>
                      <Chip 
                        size="small" 
                        label={ranking.label} 
                        color={ranking.color === 'gold' ? 'warning' : ranking.color === 'silver' ? 'info' : 'primary'}
                        variant="outlined"
                      />
                    </Box>
                  }
                  secondary={
                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        {member.role ? `${member.role} • ` : ''}Received: {formatCurrency(member.collectedAmount || 0)} of {formatCurrency(member.dueAmount || 0)} due
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 2, mt: 0.5 }}>
                        <Typography variant="caption">
                          Share received: {typeof member.collectionRate === 'number' ? formatPercentage(member.collectionRate / 100) : '—'}
                        </Typography>
                        <Typography variant="caption">
                          Average delay: {typeof member.avgCollectionTime === 'number' ? `${member.avgCollectionTime} days` : '—'}
                        </Typography>
                      </Box>
                    </Box>
                  }
                />
                
                <ListItemSecondaryAction>
                  <Box sx={{ textAlign: 'right' }}>
                    <Typography variant="h6" fontWeight="bold" color="primary">
                      {member.performanceScore}%
                    </Typography>
                    <LinearProgress
                      variant="determinate"
                      value={member.performanceScore}
                      sx={{ 
                        width: 100, 
                        mt: 0.5,
                        height: 6,
                        borderRadius: 3,
                      }}
                      color={ranking.color === 'gold' ? 'warning' : ranking.color === 'silver' ? 'info' : 'primary'}
                    />
                  </Box>
                </ListItemSecondaryAction>
              </ListItem>
            );
          })}
        </List>
      </CardContent>
    </Card>
  );
};

// ============================================================================
// PROJECT PERFORMANCE COMPONENT
// ============================================================================

/**
 * Project-wise collection performance analysis
 * @param {Array} projectData - Project performance data
 * @param {boolean} loading - Loading state
 */
const ProjectPerformanceAnalysis = ({ projectData, loading }) => {
  if (loading) {
    return (
      <Card>
        <CardHeader title="Money received by project" />
        <CardContent sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress size={40} />
        </CardContent>
      </Card>
    );
  }

  if (!projectData || projectData.length === 0) {
    return (
      <Card>
        <CardHeader
          title="Money received by project"
          subheader="For each project: booking value, money received, still to pay and late"
          avatar={<Business color="primary" />}
        />
        <CardContent sx={{ textAlign: 'center', py: 6 }}>
          <Typography color="text.secondary">
            No project numbers yet.
          </Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        title="Money received by project"
        subheader="For each project: booking value, money received, still to pay and late"
        avatar={<Business color="primary" />}
      />
      <CardContent>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Project</TableCell>
                <TableCell align="right">Booking value</TableCell>
                <TableCell align="right">Received</TableCell>
                <TableCell align="right">Share received</TableCell>
                <TableCell align="right">Still to pay</TableCell>
                <TableCell align="right">Late</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {projectData.map((project) => (
                <TableRow key={project.id} hover>
                  <TableCell>
                    <Box>
                      <Typography variant="body2" fontWeight="medium">
                        {project.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {project.soldUnits || 0}/{project.totalUnits || 0} flats booked
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" fontWeight="medium">
                      {formatCurrency(project.totalSales || 0)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" color="success.main" fontWeight="medium">
                      {formatCurrency(project.totalCollected || 0)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 1 }}>
                      <LinearProgress
                        variant="determinate"
                        value={project.collectionRate || 0}
                        sx={{ width: 60, height: 6, borderRadius: 3 }}
                        color={(project.collectionRate || 0) >= 85 ? 'success' : 'warning'}
                      />
                      <Typography variant="body2" fontWeight="medium">
                        {typeof project.collectionRate === 'number' ? formatPercentage(project.collectionRate / 100) : '—'}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" color="warning.main">
                      {formatCurrency(project.pendingAmount || 0)}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" color="error.main">
                      {formatCurrency(project.overdueAmount || 0)}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </CardContent>
    </Card>
  );
};

// ============================================================================
// PERFORMANCE INSIGHTS COMPONENT
// ============================================================================

/**
 * Performance insights and recommendations
 * @param {Object} performanceData - Performance data
 * @param {boolean} loading - Loading state
 */
const INSIGHT_ICONS = { success: CheckCircle, warning: Warning, error: Warning, info: Insights };

const PerformanceInsights = ({ performanceData, loading, onAct }) => {
  if (loading) {
    return (
      <Card>
        <CardHeader title="Things to look at" />
        <CardContent sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress size={40} />
        </CardContent>
      </Card>
    );
  }

  const insights = performanceData?.insights || [];

  if (insights.length === 0) {
    return (
      <Card>
        <CardHeader
          title="Things to look at"
          subheader="Worked out from your instalments and payments"
          avatar={<Insights color="primary" />}
        />
        <CardContent sx={{ textAlign: 'center', py: 6 }}>
          <Typography color="text.secondary">
            Nothing to point out. Notes appear here once instalments become due in this period.
          </Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        title="Things to look at"
        subheader="Worked out from your instalments and payments"
        avatar={<Insights color="primary" />}
      />
      <CardContent>
        <Stack spacing={2}>
          {insights.map((insight, index) => (
            <Alert
              key={index}
              severity={insight.type}
              icon={React.createElement(INSIGHT_ICONS[insight.type] || Insights)}
              action={
                insight.link ? (
                  <Button size="small" color="inherit" onClick={() => onAct && onAct(insight.link)}>
                    Open
                  </Button>
                ) : null
              }
            >
              <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
                {insight.title}
              </Typography>
              <Typography variant="body2" gutterBottom>
                {insight.description}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                What to do: {insight.action}
              </Typography>
            </Alert>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
};

// ============================================================================
// COLLECTION FILTERS COMPONENT
// ============================================================================

/**
 * Collection performance filters
 * @param {Object} filters - Current filter values
 * @param {Function} onFilterChange - Filter change callback
 */
const CollectionFilters = ({ filters, onFilterChange }) => (
  <Card sx={{ mb: 3 }}>
    <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
      <FilterList color="primary" />
      <FormControl size="small" sx={{ minWidth: 220 }}>
        <InputLabel>Period</InputLabel>
        <Select
          value={filters.period || '30'}
          label="Period"
          onChange={(e) => onFilterChange({ ...filters, period: e.target.value })}
        >
          {TIME_PERIODS.map((period) => (
            <MenuItem key={period.value} value={period.value}>
              {period.label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <Typography variant="body2" color="text.secondary">
        Numbers are for instalments due in this period, compared with the period before.
      </Typography>
    </CardContent>
  </Card>
);

// ============================================================================
// MAIN COLLECTION PERFORMANCE PAGE COMPONENT
// ============================================================================

/**
 * Main collection performance page component
 * Comprehensive collection efficiency analytics and team performance tracking
 */
const CollectionPerformancePage = () => {
  const navigate = useNavigate();
  const { canAccess } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // ============================================================================
  // STATE MANAGEMENT
  // ============================================================================

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'info' });

  // Data state
  const [performanceData, setPerformanceData] = useState(null);
  const [teamData, setTeamData] = useState([]);
  const [projectData, setProjectData] = useState([]);

  // Filter state
  const [filters, setFilters] = useState({
    period: TIME_PERIODS.some((p) => p.value === searchParams.get('period')) ? searchParams.get('period') : '30',
  });

  // ============================================================================
  // PERMISSION CHECK
  // ============================================================================

  const canViewPerformance = canAccess && canAccess.viewFinancials ? canAccess.viewFinancials() : true;

  // ============================================================================
  // DATA FETCHING
  // ============================================================================

  /**
   * Fetches collection performance data
   * @param {boolean} showRefreshing - Whether to show refreshing indicator
   */
  const fetchPerformanceData = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true);
      setError(null);

      console.log('🔄 Fetching collection performance data...');

      const response = await paymentAPI.getCollectionPerformance({
        period: filters.period,
      });
      const data = response.data?.data || {};

      setPerformanceData({
        metrics: data.metrics || {},
        previousMetrics: data.previousMetrics || {},
        insights: data.insights || [],
      });
      setTeamData(data.team || []);
      setProjectData(data.projects || []);

      console.log('✅ Collection performance data loaded');

    } catch (err) {
      console.error('❌ Error fetching collection performance:', err);
      setError('We could not load these numbers. Check your internet and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filters]);

  // ============================================================================
  // EFFECTS
  // ============================================================================

  // Load data on component mount and when filters change
  useEffect(() => {
    fetchPerformanceData();
  }, [fetchPerformanceData]);

  // Update URL params when filters change
  useEffect(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) {
        params.set(key, value);
      }
    });
    setSearchParams(params);
  }, [filters, setSearchParams]);

  // ============================================================================
  // EVENT HANDLERS
  // ============================================================================

  /**
   * Handles filter changes
   * @param {Object} newFilters - New filter values
   */
  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
  };

  /**
   * Handles manual refresh
   */
  const handleRefresh = () => {
    fetchPerformanceData(true);
  };

  /**
   * Handles snackbar close
   */
  const handleSnackbarClose = () => {
    setSnackbar({ ...snackbar, open: false });
  };

  // ============================================================================
  // RENDER
  // ============================================================================

  // Permission check
  if (!canViewPerformance) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">
          You are not allowed to see this page. Ask your admin.
        </Alert>
      </Box>
    );
  }

  // Error state
  if (error && !loading) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert 
          severity="error" 
          action={
            <Button color="inherit" size="small" onClick={handleRefresh}>
              Try again
            </Button>
          }
        >
          {error}
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', p: { xs: 2, md: 3 } }}>
      {/* Page Header */}
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Box>
          <Typography variant="h4" fontWeight="bold" gutterBottom>
            Money received
          </Typography>
          <Typography variant="body1" color="text.secondary">
            How much of the money due has come in, by team and by project
          </Typography>
        </Box>
        <Stack direction="row" spacing={2} alignItems="center">
          <Button
            variant="outlined"
            startIcon={refreshing ? <CircularProgress size={16} /> : <Refresh />}
            onClick={handleRefresh}
            disabled={refreshing}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={<Analytics />}
            onClick={() => navigate('/payments/reports')}
          >
            Payment reports
          </Button>
        </Stack>
      </Box>

      {/* Collection Filters */}
      <CollectionFilters
        filters={filters}
        onFilterChange={handleFilterChange}
      />

      {/* Dashboard Content */}
      <Stack spacing={4}>
        {/* Performance Overview */}
        <Box>
          <Typography variant="h6" fontWeight="bold" gutterBottom>
            Summary
          </Typography>
          <PerformanceOverview 
            performanceData={performanceData} 
            loading={loading}
          />
        </Box>

        {/* Team Performance and Project Analysis */}
        <Grid container spacing={3}>
          <Grid item xs={12} lg={6}>
            <TeamPerformanceLeaderboard
              teamData={teamData}
              loading={loading}
            />
          </Grid>
          <Grid item xs={12} lg={6}>
            <PerformanceInsights
              performanceData={performanceData}
              loading={loading}
              onAct={(link) => navigate(link)}
            />
          </Grid>
        </Grid>

        {/* Project Performance */}
        <Box>
          <ProjectPerformanceAnalysis
            projectData={projectData}
            loading={loading}
          />
        </Box>
      </Stack>

      {/* Snackbar for notifications */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={handleSnackbarClose}
        message={snackbar.message}
      />
    </Box>
  );
};

export default CollectionPerformancePage;