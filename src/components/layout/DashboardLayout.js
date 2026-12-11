// File: src/components/layout/DashboardLayout.js
// Description: Redesigned layout - collapsible sidebar, command palette, clean minimal design
// Version: 2.0
// Location: src/components/layout/DashboardLayout.js

import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Box,
  Drawer,
  AppBar,
  Toolbar,
  List,
  Typography,
  Divider,
  IconButton,
  Avatar,
  Menu,
  MenuItem,
  Tooltip,
  Collapse,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Breadcrumbs,
  Link,
  useTheme,
  useMediaQuery,
  Chip,
  Badge,
  alpha,
  Fade,
} from '@mui/material';
import {
  Menu as MenuIcon,
  Dashboard,
  Business,
  People,
  TrendingUp,
  Analytics,
  Assignment,
  Settings,
  Logout,
  Notifications,
  ExpandLess,
  ExpandMore,
  Home,
  AccountCircle,
  ChevronRight,
  ChevronLeft,
  Apartment,
  LocationCity,
  PersonPin,
  AttachMoney,
  Receipt,
  Payment,
  Assessment,
  Timeline,
  BarChart,
  Handshake,
  AccountBalanceWallet,
  AccountBalance,
  MonetizationOn,
  Today,
  Warning,
  NoteAdd,
  PieChart,
  TrendingFlat,
  CompareArrows,
  AutoGraph,
  PsychologyAlt,
  QueryStats,
  PersonAdd,
  Search,
  AdminPanelSettings,
  AccountTree,
  TaskAlt,
  ConfirmationNumber,
  ViewKanban,
  GroupWork,
  ListAlt,
  Description,
  Leaderboard,
  Chat as ChatIcon,
  VpnKey,
  RuleFolder,
  Insights,
  Storefront,
  Visibility,
  Summarize,
  ViewQuilt,
  Home as HomeIcon,
  RecordVoiceOver,
  CloudUpload,
} from '@mui/icons-material';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import CommandPalette from '../navigation/CommandPalette';
import NotificationBell from '../notifications/NotificationBell';
import CopilotFAB from '../copilot/CopilotFAB';
import { useCoachMark } from '../onboarding';
import ProjectSwitcher from './ProjectSwitcher';
import { useProjectContext } from '../../context/ProjectContext';
import { isSimpleMode } from '../../pages/today/simpleMode';
import { TODAY_PAGES, pickTodayPage } from '../../pages/today/todayConfig';
import ReflectionPrompt from '../people/ReflectionPrompt';

// --- Constants ---
const DRAWER_WIDTH = 260;
const COLLAPSED_WIDTH = 72;

// Icons for the short menu shown with the new look (see pages/today/todayConfig.js).
const SIMPLE_MENU_ICONS = {
  leads: PersonPin,
  projects: Apartment,
  bookings: Assignment,
  team: People,
  money: MonetizationOn,
  payments: Receipt,
  approvals: RuleFolder,
  reports: Assessment,
};

// --- Navigation Items ---
// Each item's requiredAccess must be the same check as the guard on its route in
// App.js, so the menu never offers a page that then shows "Access Denied".
const getNavigationItems = (userRole, canAccess, isOwner, checkPerm) => {
  const allItems = [
    // MAIN
    {
      section: 'MAIN',
      items: [
        {
          id: 'home',
          title: 'Home',
          icon: HomeIcon,
          path: '/',
          requiredAccess: () => true,
        },
        {
          id: 'workspace',
          title: 'My View',
          icon: ViewQuilt,
          path: '/workspace',
          requiredAccess: () => true,
        },
      ],
    },
    // OPERATIONS
    {
      section: 'OPERATIONS',
      items: [
        {
          id: 'projects',
          title: 'Projects',
          icon: Business,
          path: '/projects',
          requiredAccess: () => canAccess.viewAllProjects(),
          children: [
            { id: 'projects-list', title: 'All Projects', icon: Apartment, path: '/projects' },
            { id: 'projects-create', title: 'Create Project', icon: LocationCity, path: '/projects/create', requiredAccess: () => canAccess.projectManagement() },
          ],
        },
        {
          id: 'leads',
          title: 'Leads',
          icon: People,
          path: '/leads',
          requiredAccess: () => canAccess.leadManagement(),
          children: [
            { id: 'leads-list', title: 'All Leads', icon: PersonPin, path: '/leads' },
            { id: 'leads-pipeline', title: 'Funnel', icon: TrendingUp, path: '/leads/pipeline' },
            { id: 'leads-create', title: 'Add Lead', icon: PersonAdd, path: '/leads/create' },
          ],
        },
        {
          id: 'sales',
          title: 'Sales & Bookings',
          icon: AttachMoney,
          path: '/sales',
          requiredAccess: () => canAccess.salesPipeline(),
          children: [
            { id: 'sales-list', title: 'All Sales', icon: Assignment, path: '/sales' },
            { id: 'sales-create', title: 'New Booking', icon: NoteAdd, path: '/sales/create' },
            { id: 'sales-pipeline', title: 'Pipeline', icon: Timeline, path: '/sales/pipeline', requiredAccess: () => canAccess.salesPipeline() },
            { id: 'sales-reports', title: 'Sales Reports', icon: BarChart, path: '/sales/reports', requiredAccess: () => canAccess.salesReports() },
            { id: 'invoices', title: 'Invoices', icon: Receipt, path: '/sales/invoices', requiredAccess: () => canAccess.salesReports() },
          ],
        },
        {
          id: 'payments',
          title: 'Payments',
          icon: Payment,
          path: '/payments/dashboard',
          requiredAccess: () => canAccess.salesPipeline(),
          children: [
            { id: 'payment-dashboard', title: 'Overview', icon: MonetizationOn, path: '/payments/dashboard' },
            { id: 'due-today', title: 'Due Today', icon: Today, path: '/payments/due-today' },
            { id: 'overdue', title: 'Overdue', icon: Warning, path: '/payments/overdue' },
            { id: 'payment-reports', title: 'Reports', icon: Assessment, path: '/payments/reports', requiredAccess: () => canAccess.salesReports() },
            { id: 'payment-plans', title: 'Payment Plans', icon: AccountBalanceWallet, path: '/sales/payment-plans', requiredAccess: () => canAccess.salesPipeline() },
          ],
        },
        {
          id: 'tasks',
          title: 'Tasks',
          icon: TaskAlt,
          path: '/tasks',
          requiredAccess: () => canAccess.taskManagement(),
          children: [
            { id: 'my-tasks', title: 'My Tasks', icon: Assignment, path: '/tasks' },
            { id: 'all-tasks', title: 'All Tasks', icon: ListAlt, path: '/tasks/all' },
            { id: 'kanban', title: 'Kanban Board', icon: ViewKanban, path: '/tasks/kanban' },
            { id: 'team-tasks', title: 'Team View', icon: GroupWork, path: '/tasks/team', requiredAccess: () => canAccess.taskTeamView() },
            { id: 'task-analytics', title: 'Analytics', icon: Assessment, path: '/tasks/analytics', requiredAccess: () => canAccess.taskAnalytics() },
            { id: 'task-templates', title: 'Templates', icon: Description, path: '/tasks/templates', requiredAccess: () => canAccess.taskTemplates() },
          ],
        },
        {
          id: 'tickets',
          title: 'Tickets',
          icon: ConfirmationNumber,
          path: '/support',
          requiredAccess: () => true,
        },
        {
          id: 'approvals',
          title: 'Approvals',
          icon: RuleFolder,
          path: '/approvals',
          requiredAccess: () => canAccess.approvalsView(),
        },
        {
          id: 'chat',
          title: 'Chat',
          icon: ChatIcon,
          path: '/chat',
          requiredAccess: () => canAccess.chatAccess(),
        },
        {
          id: 'channel-partners',
          title: 'Channel Partners',
          icon: Handshake,
          path: '/channel-partners',
          requiredAccess: () => canAccess.channelPartners(),
          children: [
            { id: 'cp-dashboard',     title: 'Performance',         icon: BarChart,       path: '/channel-partners/dashboard' },
            { id: 'cp-list',          title: 'All Partners',         icon: People,         path: '/channel-partners' },
            { id: 'cp-partnerships',  title: 'Partnerships',         icon: Handshake,      path: '/channel-partners/requests', requiredAccess: () => checkPerm('channel_partners:view') },
            { id: 'cp-lead-registrations', title: 'Pending Registrations', icon: PersonAdd, path: '/leads/registrations', requiredAccess: () => checkPerm('leads:view') },
            { id: 'cp-rules',         title: 'Commission Rules',     icon: MonetizationOn, path: '/channel-partners/commission-rules' },
            { id: 'cp-records',       title: 'Commission Records',   icon: Receipt,        path: '/channel-partners/commission-records' },
          ],
        },
        {
          id: 'portfolio',
          title: 'Portfolio',
          icon: Storefront,
          path: '/portfolio/preview',
          requiredAccess: () => canAccess.portfolioManage(),
          children: [
            { id: 'portfolio-preview', title: 'Preview', icon: Visibility, path: '/portfolio/preview' },
            { id: 'portfolio-profile', title: 'Public Profile', icon: Settings, path: '/portfolio/profile', requiredAccess: () => checkPerm('portfolio:manage') },
          ],
        },
      ],
    },
    // INTELLIGENCE
    {
      section: 'INTELLIGENCE',
      items: [
        {
          id: 'reports',
          title: 'Reports',
          icon: Summarize,
          path: '/reports',
          requiredAccess: () => checkPerm('reports:view'),
        },
        {
          id: 'leadership',
          title: 'Leadership',
          icon: Leaderboard,
          path: '/analytics/leadership',
          requiredAccess: () => canAccess.projectManagement(),
        },
        {
          id: 'analytics',
          title: 'Analytics',
          icon: Analytics,
          path: '/analytics',
          requiredAccess: () => canAccess.salesReports(),
          children: [
            { id: 'analytics-dashboard', title: 'Overview', icon: PieChart, path: '/analytics', requiredAccess: () => canAccess.projectManagement() },
            { id: 'analytics-intelligence', title: 'Sales Intelligence', icon: Insights, path: '/analytics/intelligence' },
            { id: 'analytics-sales', title: 'Sales Analytics', icon: TrendingUp, path: '/analytics/sales' },
            { id: 'analytics-revenue', title: 'Revenue', icon: AttachMoney, path: '/analytics/revenue', requiredAccess: () => canAccess.viewFinancials() },
            { id: 'analytics-leads', title: 'Lead Analytics', icon: People, path: '/analytics/leads', requiredAccess: () => canAccess.leadManagement() },
            { id: 'budget-variance', title: 'Budget Planning', icon: QueryStats, path: '/analytics/budget-variance', requiredAccess: () => canAccess.viewFinancials() },
            { id: 'budget-vs-actual', title: 'Budget vs Actual', icon: CompareArrows, path: '/analytics/budget', requiredAccess: () => canAccess.viewFinancials() },
            { id: 'financial-realtime', title: 'Real-time Financial', icon: TrendingFlat, path: '/analytics/financial', requiredAccess: () => canAccess.viewFinancials() },
            { id: 'predictive', title: 'Predictions', icon: PsychologyAlt, path: '/analytics/predictions', requiredAccess: () => canAccess.projectManagement() },
            // SP5 — dev-side channel-partner analytics
            { id: 'analytics-cp-scorecard',  title: 'Channel Partners',   icon: People,      path: '/analytics/channel-partners' },
            { id: 'analytics-cp-payouts',    title: 'Commission Payouts', icon: AttachMoney, path: '/analytics/commission-payouts' },
            { id: 'analytics-lead-quality',  title: 'Lead Quality',       icon: TrendingUp,  path: '/analytics/lead-quality' },
          ],
        },
        {
          id: 'pricing',
          title: 'Pricing',
          icon: MonetizationOn,
          path: '/pricing/dynamic',
          requiredAccess: () => canAccess.editPricing(),
          children: [
            { id: 'dynamic-pricing', title: 'Dynamic Pricing', icon: AutoGraph, path: '/pricing/dynamic', requiredAccess: () => canAccess.editPricing() },
          ],
        },
        {
          id: 'competitive-analysis',
          title: 'Comp. Analysis',
          icon: Insights,
          path: '/competitive-analysis',
          beta: true,
          requiredAccess: () => canAccess.compAnalysisView(),
          children: [
            { id: 'ca-dashboard', title: 'Dashboard', icon: Dashboard, path: '/competitive-analysis' },
            { id: 'ca-competitors', title: 'Competitors', icon: Business, path: '/competitive-analysis/competitors' },
            { id: 'ca-research', title: 'AI Research', icon: PsychologyAlt, path: '/competitive-analysis/research', requiredAccess: () => canAccess.compAnalysisAIResearch() },
            { id: 'ca-market', title: 'Market Intel', icon: TrendingUp, path: '/competitive-analysis/market/overview' },
            { id: 'ca-analysis', title: 'AI Analysis', icon: AutoGraph, path: '/competitive-analysis/analysis', requiredAccess: () => canAccess.compAnalysisAIRecommendations() },
          ],
        },
      ],
    },
    // PEOPLE
    {
      section: 'PEOPLE',
      items: [
        {
          id: 'people-me',
          title: 'My Performance',
          icon: People,
          path: '/people/me',
          requiredAccess: () => true,
        },
        {
          id: 'people-team',
          title: 'Team Performance',
          icon: GroupWork,
          path: '/people/team',
          requiredAccess: () => [
            'Sales Head', 'Marketing Head', 'Finance Head', 'Legal Head',
            'CRM Head', 'Project Director', 'Business Head'
          ].includes(userRole),
        },
        {
          id: 'people-org',
          title: 'Organization',
          icon: AccountTree,
          path: '/people/org',
          requiredAccess: () => isOwner || userRole === 'Business Head',
        },
      ].filter(Boolean),
    },
    // SYSTEM
    {
      section: 'SYSTEM',
      items: [
        {
          id: 'settings',
          title: 'Admin',
          icon: Settings,
          path: '/settings',
          requiredAccess: () => canAccess.userManagement() || canAccess.projectManagement(),
          children: [
            { id: 'user-management', title: 'Users', icon: People, path: '/settings/users', requiredAccess: () => canAccess.userManagement() },
            { id: 'roles', title: 'Roles', icon: AdminPanelSettings, path: '/roles', requiredAccess: () => canAccess.systemSettings() },
            { id: 'project-access', title: 'Project Access', icon: VpnKey, path: '/settings/project-access', requiredAccess: () => canAccess.projectManagement() },
            { id: 'support-settings', title: 'Helpdesk', icon: ConfirmationNumber, path: '/settings/support', requiredAccess: () => true },
            { id: 'voice-settings', title: 'Voice Agent', icon: RecordVoiceOver, path: '/settings/voice', requiredAccess: () => true },
            { id: 'accounting', title: 'Accounting', icon: AccountBalance, path: '/settings/accounting', requiredAccess: () => isOwner || canAccess.integrations() },
            { id: 'import-data', title: 'Import Data', icon: CloudUpload, path: '/settings/import-data', requiredAccess: () => isOwner || userRole === 'Business Head' },
            { id: 'notification-settings', title: 'Notifications', icon: Notifications, path: '/settings/notifications' },
          ],
        },
        {
          id: 'org-hierarchy',
          title: 'Org Hierarchy',
          icon: AccountTree,
          path: '/org-hierarchy',
        },
      ],
    },
  ];

  // Filter based on access
  return allItems.map(section => ({
    ...section,
    items: section.items.filter(item => {
      if (item.requiredAccess && !item.requiredAccess()) return false;
      if (item.children) {
        const opensChild = item.children.some(c => c.path === item.path);
        item.children = item.children.filter(c => !c.requiredAccess || c.requiredAccess());
        // The parent opens one of its own sub-pages (used when the sidebar is
        // collapsed). If that sub-page is hidden, open the first one that is left.
        if (opensChild && !item.children.some(c => c.path === item.path)) {
          if (item.children.length === 0) return false;
          item.path = item.children[0].path;
        }
      }
      return true;
    }),
  })).filter(section => section.items.length > 0);
};

// --- Navigation Item Component ---
const NavItem = ({ item, isActive, onNavigate, isOpen, onToggle, collapsed, level = 0 }) => {
  const theme = useTheme();
  const hasChildren = item.children && item.children.length > 0;
  const Icon = item.icon;

  const handleClick = () => {
    if (hasChildren && !collapsed) {
      onToggle();
    } else {
      onNavigate(item.path);
    }
  };

  const isChildActive = hasChildren && item.children.some(c =>
    window.location.pathname === c.path || window.location.pathname.startsWith(c.path + '/')
  );
  const active = isActive && !hasChildren;

  return (
    <>
      <Tooltip title={collapsed ? item.title : ''} placement="right" arrow>
        <ListItemButton
          onClick={handleClick}
          sx={{
            minHeight: 38,
            borderRadius: 2,
            mx: collapsed ? 0.75 : 1,
            my: 0.25,
            px: collapsed ? 0 : 1.5,
            justifyContent: collapsed ? 'center' : 'flex-start',
            pl: collapsed ? 0 : 1.5 + level * 2,
            position: 'relative',
            // Active state: left border accent
            ...(active && {
              bgcolor: alpha(theme.palette.primary.main, 0.08),
              '&::before': {
                content: '""',
                position: 'absolute',
                left: 0,
                top: 6,
                bottom: 6,
                width: 3,
                borderRadius: '0 3px 3px 0',
                bgcolor: 'primary.main',
              },
            }),
            // Parent with active child
            ...(isChildActive && !active && {
              bgcolor: alpha(theme.palette.primary.main, 0.04),
            }),
            '&:hover': {
              bgcolor: active
                ? alpha(theme.palette.primary.main, 0.12)
                : alpha(theme.palette.grey[500], 0.08),
            },
          }}
        >
          <ListItemIcon
            sx={{
              minWidth: collapsed ? 0 : 36,
              justifyContent: 'center',
              color: active || isChildActive ? 'primary.main' : 'text.secondary',
            }}
          >
            {item.badge ? (
              <Badge badgeContent={item.badge > 99 ? '99+' : item.badge} color="error" sx={{ '& .MuiBadge-badge': { fontSize: '0.6rem', height: 16, minWidth: 16 } }}>
                <Icon sx={{ fontSize: level > 0 ? 18 : 20 }} />
              </Badge>
            ) : (
              <Icon sx={{ fontSize: level > 0 ? 18 : 20 }} />
            )}
          </ListItemIcon>
          {!collapsed && (
            <>
              <ListItemText
                primary={item.title}
                primaryTypographyProps={{
                  fontSize: level > 0 ? '0.75rem' : '0.813rem',
                  fontWeight: active || isChildActive ? 600 : 400,
                  color: active ? 'primary.main' : 'text.primary',
                  noWrap: true,
                }}
              />
              {item.beta && (
                <Chip label="BETA" size="small" sx={{ height: 18, fontSize: '0.55rem', fontWeight: 700, bgcolor: 'warning.main', color: '#fff', mr: 0.5 }} />
              )}
              {hasChildren && (isOpen ? <ExpandLess sx={{ fontSize: 18 }} /> : <ExpandMore sx={{ fontSize: 18 }} />)}
            </>
          )}
        </ListItemButton>
      </Tooltip>

      {hasChildren && !collapsed && (
        <Collapse in={isOpen} timeout="auto" unmountOnExit>
          <List component="div" disablePadding>
            {item.children.map(child => (
              <NavItem
                key={child.id}
                item={child}
                isActive={window.location.pathname === child.path || window.location.pathname.startsWith(child.path + '/')}
                onNavigate={onNavigate}
                isOpen={false}
                onToggle={() => {}}
                collapsed={false}
                level={1}
              />
            ))}
          </List>
        </Collapse>
      )}
    </>
  );
};

// --- Breadcrumbs ---
const DashboardBreadcrumbs = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const labelMap = {
    'projects': 'Projects', 'leads': 'Leads', 'sales': 'Sales',
    'analytics': 'Analytics', 'settings': 'Settings', 'create': 'Create',
    'pipeline': 'Pipeline', 'reports': 'Reports', 'edit': 'Edit',
    'commissions': 'Commissions', 'list': 'All', 'structures': 'Structures',
    'payments': 'Payments', 'dashboard': 'Dashboard',
    'due-today': 'Due Today', 'overdue': 'Overdue',
    'record': 'Record Payment', 'plans': 'Plans',
    'invoices': 'Invoices', 'generate': 'Generate',
    'budget': 'Budget vs Actual', 'financial': 'Financial',
    'revenue': 'Revenue', 'budget-variance': 'Budget Planning',
    'predictions': 'Predictions', 'pricing': 'Pricing',
    'dynamic': 'Dynamic Pricing', 'cost-sheet': 'Cost Sheet',
    'users': 'User Management', 'profile': 'Profile', 'roles': 'Roles', 'org-hierarchy': 'Org Hierarchy',
    'payment-plans': 'Payment Plans', 'collections': 'Collections',
    'tasks': 'Tasks', 'kanban': 'Kanban Board', 'team': 'Team',
    'templates': 'Templates', 'all': 'All Tasks',
    'notifications': 'Notifications',
    'leadership': 'Leadership Dashboard',
    'chat': 'Chat',
    'competitive-analysis': 'Competitive Analysis',
    'channel-partners': 'Channel Partners',
    'commission-rules': 'Commission Rules',
    'competitors': 'Competitors',
    'market': 'Market',
    'research': 'AI Research',
    'import': 'Import CSV', 'import-data': 'Import Data', 'intelligence': 'Sales Intelligence',
    'overview': 'Overview',
    'trends': 'Trends',
    'demand': 'Demand & Supply',
    'analysis': 'AI Analysis',
    'providers': 'Data Providers',
    'people': 'People', 'me': 'My Performance', 'org': 'Organization',
  };

  const segments = location.pathname.split('/').filter(Boolean);
  if (segments.length <= 1 && segments[0] === 'dashboard') return null;

  const isObjectId = (s) => /^[a-f0-9]{24}$/i.test(s);
  let path = '';
  const crumbs = segments.map((seg, i) => {
    path += `/${seg}`;
    // Raw Mongo ids (detail routes) shouldn't show as an ugly hex string.
    const label = labelMap[seg]
      || (isObjectId(seg) ? 'Detail' : seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, ' '));
    return { label, path, isLast: i === segments.length - 1 };
  });

  return (
    <Breadcrumbs separator={<ChevronRight sx={{ fontSize: 16 }} />} sx={{ fontSize: '0.75rem' }}>
      <Link
        component="button"
        variant="body2"
        onClick={() => navigate('/dashboard')}
        underline="hover"
        sx={{ display: 'flex', alignItems: 'center', fontSize: '0.75rem', color: 'text.secondary' }}
      >
        <Home sx={{ fontSize: 15, mr: 0.5 }} />
        Home
      </Link>
      {crumbs.map((c, i) =>
        c.isLast ? (
          <Typography key={i} variant="body2" sx={{ fontSize: '0.75rem', fontWeight: 500, color: 'text.primary' }}>
            {c.label}
          </Typography>
        ) : (
          <Link
            key={i}
            component="button"
            variant="body2"
            onClick={() => navigate(c.path)}
            underline="hover"
            sx={{ fontSize: '0.75rem', color: 'text.secondary' }}
          >
            {c.label}
          </Link>
        )
      )}
    </Breadcrumbs>
  );
};

// --- User Menu ---
const UserMenu = () => {
  const navigate = useNavigate();
  const { user, logout, getUserDisplayName, canAccess } = useAuth();
  // Same check as the /settings route in App.js.
  const canOpenSettings = canAccess.systemSettings() || canAccess.userManagement() || canAccess.projectManagement();
  const [anchorEl, setAnchorEl] = useState(null);

  return (
    <>
      <Tooltip title="Account">
        <IconButton onClick={(e) => setAnchorEl(e.currentTarget)} size="small">
          <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: '0.75rem' }}>
            {user?.firstName?.charAt(0)}{user?.lastName?.charAt(0)}
          </Avatar>
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
      >
        <Box sx={{ px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider', minWidth: 220 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{getUserDisplayName()}</Typography>
          <Typography variant="caption" color="text.secondary">{user?.roleRef?.name || user?.role}</Typography>
        </Box>
        <MenuItem onClick={() => { navigate('/profile'); setAnchorEl(null); }} sx={{ mt: 0.5 }}>
          <ListItemIcon><AccountCircle fontSize="small" /></ListItemIcon>
          Profile
        </MenuItem>
        {canOpenSettings && (
          <MenuItem onClick={() => { navigate('/settings'); setAnchorEl(null); }}>
            <ListItemIcon><Settings fontSize="small" /></ListItemIcon>
            Settings
          </MenuItem>
        )}
        {canAccess.userManagement() && (
          <MenuItem onClick={() => { navigate('/settings/users'); setAnchorEl(null); }}>
            <ListItemIcon><People fontSize="small" /></ListItemIcon>
            User Management
          </MenuItem>
        )}
        <Divider />
        <MenuItem onClick={() => { logout(); setAnchorEl(null); }} sx={{ color: 'error.main' }}>
          <ListItemIcon><Logout fontSize="small" sx={{ color: 'error.main' }} /></ListItemIcon>
          Logout
        </MenuItem>
      </Menu>
    </>
  );
};

// =============================================================================
// MAIN LAYOUT
// =============================================================================
const DashboardLayout = ({ children }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const location = useLocation();
  const { user, canAccess, isOwner, checkPerm, roleRef, roleLevel, permissions } = useAuth();
  const { totalUnreadCount } = useChat();
  const { startFlow, isFlowComplete } = useCoachMark();
  const { activeProjectId } = useProjectContext();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('sidebar_collapsed') === 'true'; } catch { return false; }
  });
  const [openMenus, setOpenMenus] = useState({});
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [showFullMenu, setShowFullMenu] = useState(false);

  const sections = useMemo(() => {
    const items = getNavigationItems(user?.role, canAccess, isOwner, checkPerm);
    // Inject chat unread badge
    items.forEach((section) => {
      section.items.forEach((item) => {
        if (item.id === 'chat' && totalUnreadCount > 0) {
          item.badge = totalUnreadCount;
        }
      });
    });
    return items;
  }, [user?.role, canAccess, isOwner, checkPerm, totalUnreadCount]);

  // New look: a short menu for this person's role. An entry is shown only if
  // its page is also in the full menu, which already applies permissions.
  const simpleMenu = useMemo(() => {
    if (!isSimpleMode()) return null;
    const allowed = new Set();
    sections.forEach((section) => section.items.forEach((item) => {
      allowed.add(item.path);
      (item.children || []).forEach((c) => allowed.add(c.path));
    }));
    const page = TODAY_PAGES[pickTodayPage({
      roleName: roleRef?.name || user?.role,
      isOwner,
      roleLevel: roleLevel ?? 100,
      permissions,
      checkPerm,
    })] || TODAY_PAGES.executive;
    return [
      { id: 'simple-today', title: 'Today', icon: Today, path: '/today' },
      ...page.menu
        .filter((m) => allowed.has(m.path))
        .map((m) => ({ id: `simple-${m.path}`, title: m.label, icon: SIMPLE_MENU_ICONS[m.icon] || Apartment, path: m.path })),
    ];
  }, [sections, roleRef, user?.role, isOwner, roleLevel, permissions, checkPerm]);

  // Open parent menu of active route
  useEffect(() => {
    sections.forEach(section => {
      section.items.forEach(item => {
        if (item.children) {
          const isActive = item.children.some(c =>
            location.pathname === c.path || location.pathname.startsWith(c.path + '/')
          );
          if (isActive) {
            setOpenMenus(prev => ({ ...prev, [item.id]: true }));
          }
        }
      });
    });
  }, [location.pathname, sections]);

  // Cmd+K
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setPaletteOpen(p => !p);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Auto-start dashboard coach marks for first-time users
  useEffect(() => {
    if (location.pathname === '/dashboard' && !isFlowComplete('dashboard')) {
      startFlow('dashboard');
    }
  }, [location.pathname, isFlowComplete, startFlow]);

  const handleCollapse = () => {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem('sidebar_collapsed', String(next)); } catch {}
  };

  const handleNavigate = (path) => {
    navigate(path);
    if (isMobile) setMobileOpen(false);
  };

  const currentWidth = collapsed && !isMobile ? COLLAPSED_WIDTH : DRAWER_WIDTH;

  const sidebarContent = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', bgcolor: 'background.paper' }}>
      {/* Logo */}
      <Box sx={{ p: collapsed ? 1.5 : 2, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 1.5, minHeight: 56 }}>
        <Avatar sx={{ bgcolor: 'primary.main', width: 36, height: 36, fontSize: '0.813rem', fontWeight: 700 }}>PV</Avatar>
        {!collapsed && (
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, lineHeight: 1.2 }}>PropVantage</Typography>
            <Typography variant="caption" sx={{ color: 'text.disabled', fontSize: '0.625rem', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
              AI CRM
            </Typography>
          </Box>
        )}
      </Box>

      {/* Search shortcut */}
      {!collapsed && !isMobile && (
        <Box sx={{ px: 1.5, py: 1.5 }}>
          <Box
            onClick={() => setPaletteOpen(true)}
            data-coach="search-shortcut"
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              px: 1.5,
              py: 0.75,
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'divider',
              cursor: 'pointer',
              '&:hover': { borderColor: 'grey.400', bgcolor: 'grey.50' },
              transition: 'all 150ms ease',
            }}
          >
            <Search sx={{ fontSize: 16, color: 'text.disabled' }} />
            <Typography variant="body2" sx={{ color: 'text.disabled', flex: 1, fontSize: '0.75rem' }}>
              Search...
            </Typography>
            <Chip label="⌘K" size="small" sx={{ height: 20, fontSize: '0.625rem', bgcolor: 'grey.100' }} />
          </Box>
        </Box>
      )}

      {/* Navigation */}
      <Box data-coach="sidebar-nav" sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', py: 0.5 }}>
        {simpleMenu && (
          <List disablePadding sx={{ pt: 0.5 }}>
            {simpleMenu.map(item => (
              <NavItem
                key={item.id}
                item={item}
                isActive={location.pathname === item.path || location.pathname.startsWith(item.path + '/')}
                onNavigate={handleNavigate}
                isOpen={false}
                onToggle={() => {}}
                collapsed={collapsed && !isMobile}
              />
            ))}
            <NavItem
              item={{ id: 'simple-more', title: showFullMenu ? 'Show less' : 'More', icon: showFullMenu ? ExpandLess : ExpandMore, path: '' }}
              isActive={false}
              onNavigate={() => setShowFullMenu(v => !v)}
              isOpen={false}
              onToggle={() => {}}
              collapsed={collapsed && !isMobile}
            />
          </List>
        )}
        {(!simpleMenu || showFullMenu) && sections.map((section, si) => (
          <React.Fragment key={section.section}>
            {(si > 0 || simpleMenu) && <Divider sx={{ my: 1, mx: collapsed ? 1 : 2 }} />}
            {!collapsed && (
              <Typography
                variant="overline"
                sx={{ px: 2.5, pt: 1.5, pb: 0.5, display: 'block', fontSize: '0.625rem' }}
              >
                {section.section}
              </Typography>
            )}
            <List disablePadding>
              {section.items.map(item => (
                <NavItem
                  key={item.id}
                  item={item}
                  isActive={location.pathname === item.path || location.pathname.startsWith(item.path + '/')}
                  onNavigate={handleNavigate}
                  isOpen={!!openMenus[item.id]}
                  onToggle={() => setOpenMenus(prev => ({ ...prev, [item.id]: !prev[item.id] }))}
                  collapsed={collapsed && !isMobile}
                />
              ))}
            </List>
          </React.Fragment>
        ))}
      </Box>

      {/* Footer - collapse toggle */}
      {!isMobile && (
        <Box sx={{ borderTop: '1px solid', borderColor: 'divider', p: 1 }}>
          <Tooltip title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} placement="right">
            <IconButton
              onClick={handleCollapse}
              size="small"
              sx={{ width: '100%', borderRadius: 2, justifyContent: collapsed ? 'center' : 'flex-start', px: collapsed ? 0 : 1.5 }}
            >
              {collapsed ? <ChevronRight sx={{ fontSize: 18 }} /> : <ChevronLeft sx={{ fontSize: 18 }} />}
              {!collapsed && (
                <Typography variant="caption" sx={{ ml: 1, color: 'text.secondary' }}>Collapse</Typography>
              )}
            </IconButton>
          </Tooltip>
        </Box>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      {/* AppBar */}
      <AppBar
        position="fixed"
        sx={{
          width: { md: `calc(100% - ${currentWidth}px)` },
          ml: { md: `${currentWidth}px` },
          transition: 'width 200ms ease, margin-left 200ms ease',
        }}
      >
        <Toolbar sx={{ minHeight: '56px !important', gap: 1 }}>
          {/* Mobile: hamburger menu */}
          <IconButton
            edge="start"
            onClick={() => setMobileOpen(!mobileOpen)}
            sx={{ display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>

          {/* Desktop: sidebar collapse toggle */}
          <Tooltip title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <IconButton
              edge="start"
              onClick={handleCollapse}
              size="small"
              sx={{ display: { xs: 'none', md: 'flex' } }}
            >
              {collapsed ? <ChevronRight sx={{ fontSize: 20 }} /> : <ChevronLeft sx={{ fontSize: 20 }} />}
            </IconButton>
          </Tooltip>

          <Box sx={{ flex: 1 }}>
            <DashboardBreadcrumbs />
          </Box>

          {/* Project switcher */}
          <ProjectSwitcher />

          {/* Search button */}
          <Tooltip title="Search (⌘K)">
            <IconButton size="small" onClick={() => setPaletteOpen(true)}>
              <Search sx={{ fontSize: 20 }} />
            </IconButton>
          </Tooltip>

          {/* Notifications */}
          <NotificationBell />

          <UserMenu />
        </Toolbar>
      </AppBar>

      {/* Sidebar - Mobile */}
      <Box component="nav" sx={{ width: { md: currentWidth }, flexShrink: { md: 0 }, transition: 'width 200ms ease' }}>
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': { width: DRAWER_WIDTH, borderRight: 'none' },
          }}
        >
          {sidebarContent}
        </Drawer>

        {/* Sidebar - Desktop */}
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': {
              width: currentWidth,
              borderRight: '1px solid',
              borderColor: 'divider',
              transition: 'width 200ms ease',
              overflowX: 'hidden',
            },
          }}
          open
        >
          {sidebarContent}
        </Drawer>
      </Box>

      {/* Main Content */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: { md: `calc(100% - ${currentWidth}px)` },
          height: '100vh',
          overflow: 'auto',
          bgcolor: 'background.default',
          transition: 'width 200ms ease',
        }}
      >
        <Toolbar sx={{ minHeight: '56px !important' }} />
        <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 1400, mx: 'auto' }}>
          <ReflectionPrompt />
          <Fade in timeout={200} key={`${location.pathname}|${activeProjectId || ''}`}>
            <Box>
              {children}
            </Box>
          </Fade>
        </Box>
      </Box>

      {/* Command Palette */}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />

      {/* AI Copilot FAB */}
      <CopilotFAB />
    </Box>
  );
};

export default DashboardLayout;
