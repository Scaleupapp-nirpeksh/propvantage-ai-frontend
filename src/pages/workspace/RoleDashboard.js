// src/pages/workspace/RoleDashboard.js
// Renders the role-appropriate dashboard inline (used by WorkspacePage Standard mode).
// Extracted from App.js DashboardRouter.getDashboardComponent().
import React, { Suspense } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { useAuth } from '../../context/AuthContext';

// Lazy-load the same dashboard components that App.js uses.
const BusinessHeadDashboard    = React.lazy(() => import('../dashboard/BusinessHeadDashboard'));
const ProjectDirectorDashboard = React.lazy(() => import('../dashboard/ProjectDirectorDashboard'));
const SalesManagerDashboard    = React.lazy(() => import('../dashboard/SalesManagerDashboard'));
const FinanceHeadDashboard     = React.lazy(() => import('../dashboard/FinanceHeadDashboard'));
const SalesExecutiveDashboard  = React.lazy(() => import('../dashboard/SalesExecutiveDashboard'));

const DashboardFallback = () => (
  <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 320 }}>
    <CircularProgress />
  </Box>
);

// Which dashboard each built-in role was designed for. Custom roles are not in
// this list and are placed by their permissions instead (see pickDashboard).
const DASHBOARD_BY_ROLE_NAME = {
  'Organization Owner': 'business',
  'Business Head': 'business',
  'Project Director': 'director',
  'Sales Head': 'sales',
  'Marketing Head': 'sales',
  'Sales Manager': 'sales',
  'Finance Head': 'finance',
  'Finance Manager': 'finance',
  'Sales Executive': 'executive',
  'Channel Partner Agent': 'executive',
};

const DASHBOARDS = {
  business: BusinessHeadDashboard,
  director: ProjectDirectorDashboard,
  sales: SalesManagerDashboard,
  finance: FinanceHeadDashboard,
  executive: SalesExecutiveDashboard,
};

// Picks the dashboard for the signed-in user.
//  1. The dashboard built for their role name, if the role is allowed to load
//     the data that dashboard needs.
//  2. Otherwise the dashboard that best matches what they are allowed to do.
//  3. Otherwise the simplest one (never the most senior one).
const pickDashboard = ({ roleName, isOwner, roleLevel, permissions, checkPerm }) => {
  const preferred = DASHBOARD_BY_ROLE_NAME[roleName];

  // Old accounts with no permission list: go by role name only.
  if (!isOwner && !(permissions && permissions.length > 0)) {
    return preferred || 'executive';
  }

  const can = (...perms) => perms.every((p) => checkPerm(p));

  // The permissions the server asks for on the data each dashboard loads.
  // (Without them the dashboard only shows "Failed to load".)
  const works = {
    business: can('projects:view', 'analytics:predictive'), // GET /projects, /analytics/predictions/sales-forecast
    director: can('projects:view'),                          // GET /projects
    sales: can('analytics:reports', 'leads:view'),           // GET /analytics/sales-report, /leads
    finance: can('analytics:reports'),                       // GET /analytics/sales-report
    executive: can('leads:view'),                            // GET /leads
  };

  if (isOwner) return 'business';
  if (preferred && works[preferred]) return preferred;

  // Custom roles (or a built-in role whose own dashboard would not load).
  if (works.business && roleLevel <= 1) return 'business';
  if (works.sales && checkPerm('leads:assign')) return 'sales';
  if (works.finance && checkPerm('payments:reports') && !checkPerm('leads:create')) return 'finance';
  if (works.director && (checkPerm('projects:create') || checkPerm('projects:update'))) return 'director';
  if (works.executive && checkPerm('leads:create')) return 'executive';
  if (works.director) return 'director';
  return 'executive';
};

const RoleDashboard = () => {
  const { user, roleRef, roleLevel, isOwner, permissions, checkPerm } = useAuth();

  const getDashboardComponent = () => {
    const Dashboard = DASHBOARDS[pickDashboard({
      roleName: roleRef?.name || user?.role,
      isOwner,
      roleLevel: roleLevel ?? 100,
      permissions,
      checkPerm,
    })];
    return <Dashboard />;
  };

  return (
    <Suspense fallback={<DashboardFallback />}>
      {getDashboardComponent()}
    </Suspense>
  );
};

export default RoleDashboard;
