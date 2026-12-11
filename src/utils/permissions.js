// File: src/utils/permissions.js
// Pure utility functions for the dynamic module:action permission system.
// No React dependency — takes auth state as input.

/**
 * Check if user has a specific module:action permission.
 * Owner role bypasses all checks.
 */
export const checkPermission = (authState, permission) => {
  if (!authState) return false;
  if (authState.isOwner) return true;
  return (authState.permissions || []).includes(permission);
};

/**
 * Check if user has ALL specified permissions (AND logic).
 */
export const checkAllPermissions = (authState, ...perms) => {
  if (!authState) return false;
  if (authState.isOwner) return true;
  return perms.every(p => (authState.permissions || []).includes(p));
};

/**
 * Check if user has at least ONE of the specified permissions (OR logic).
 */
export const checkAnyPermission = (authState, ...perms) => {
  if (!authState) return false;
  if (authState.isOwner) return true;
  return perms.some(p => (authState.permissions || []).includes(p));
};

/**
 * Check if user can manage a target based on role level hierarchy.
 * Lower level number = higher authority.
 */
export const canManageLevel = (authState, targetLevel) => {
  if (!authState) return false;
  if (authState.isOwner) return true;
  return (authState.roleLevel ?? 100) < targetLevel;
};

/**
 * Maps legacy canAccess method names → new module:action permissions.
 * Each method resolves to true if user has ANY of the mapped permissions.
 */
export const LEGACY_PERMISSION_MAP = {
  userManagement:         ['users:view', 'users:update'],
  systemSettings:         ['roles:view'],
  organizationSettings:   ['roles:view'],
  projectManagement:      ['projects:create', 'projects:update'],
  financialReports:       ['payments:view', 'payments:reports'],
  salesReports:           ['sales:analytics', 'analytics:basic'],
  constructionManagement: ['construction:view', 'construction:update'],
  leadManagement:         ['leads:view'],
  salesPipeline:          ['sales:view'],
  customerInteractions:   ['leads:view', 'leads:update'],
  approveDocuments:       ['documents:approve'],
  viewFinancials:         ['payments:view', 'invoices:view'],
  manageContractors:      ['contractors:manage'],
  viewAllProjects:        ['projects:view'],
  viewOwnLeads:           ['leads:view'],
  editPricing:            ['pricing:dynamic_pricing'],
};

/**
 * Build a canAccess-compatible object from new permissions.
 */
export const buildCanAccess = (authState) => {
  const result = {};
  for (const [key, perms] of Object.entries(LEGACY_PERMISSION_MAP)) {
    result[key] = () => checkAnyPermission(authState, ...perms);
  }
  return result;
};

// ---------------------------------------------------------------------------
// Plain words for the role screens.
// The permission strings themselves ('leads:view') are what the server checks
// and never change. These maps only decide what a person reads on screen.
// ---------------------------------------------------------------------------

/** Plain name for each permission area (the part before the colon). */
export const PERMISSION_AREA_LABELS = {
  projects: 'Projects',
  project_access: 'Who sees which project',
  towers: 'Towers',
  units: 'Flats',
  leads: 'Leads',
  sales: 'Bookings',
  payments: 'Payments',
  project_payments: 'Payment set-up for a project',
  invoices: 'Invoices',
  commissions: 'Commission',
  documents: 'Documents',
  construction: 'Construction',
  contractors: 'Contractors',
  pricing: 'Prices',
  budgets: 'Budgets',
  analytics: 'Reports and numbers',
  dashboard: 'Leadership page',
  reports: 'Reports for owners',
  commission_invoices: 'Broker commission invoices',
  users: 'Team',
  roles: 'Roles',
  files: 'Files',
  ai: 'Assistant',
  chat: 'Chat',
  approvals: 'Approvals',
  competitive_analysis: 'Competitors',
  tasks: 'Tasks',
  channel_partners: 'Brokers',
  portfolio: 'Public page',
  data: 'Bringing in data',
  voice: 'Automatic calls',
  integrations: 'Accounts software',
  support: 'Help requests',
  // Broker portal roles
  cp_team: 'Team',
  cp_org: 'Firm details',
  cp_dashboard: 'Overview',
  cp_partnerships: 'Developers',
  cp_prospects: 'Leads',
  cp_external_developers: 'Other developers',
  cp_analytics: 'Reports and numbers',
  cp_commission_invoices: 'Commission invoices',
};

/** Plain sentence fragment for each permission the server knows. */
export const PERMISSION_LABELS = {
  'projects:view': 'See projects',
  'projects:create': 'Add projects',
  'projects:update': 'Change projects',
  'projects:delete': 'Delete projects',

  'project_access:view': 'See who can open each project',
  'project_access:manage': 'Choose who can open each project',

  'towers:view': 'See towers',
  'towers:create': 'Add towers',
  'towers:update': 'Change towers',
  'towers:delete': 'Delete towers',
  'towers:analytics': 'See tower numbers',
  'towers:bulk_create_units': 'Add many flats to a tower at once',

  'units:view': 'See flats',
  'units:create': 'Add flats',
  'units:update': 'Change flats',
  'units:delete': 'Delete flats',
  'units:statistics': 'See flat numbers',

  'leads:view': 'See leads',
  'leads:create': 'Add leads',
  'leads:update': 'Change leads',
  'leads:delete': 'Delete leads',
  'leads:assign': 'Give leads to people',
  'leads:scoring_view': 'See lead scores',
  'leads:scoring_config': 'Change how leads are scored',
  'leads:bulk_operations': 'Change many leads at once',

  'sales:view': 'See bookings',
  'sales:create': 'Add bookings',
  'sales:update': 'Change bookings',
  'sales:cancel': 'Cancel bookings',
  'sales:analytics': 'See booking numbers',
  'sales:pipeline': 'See booking stages',
  'sales:documents': 'Download booking papers',

  'payments:view': 'See payments',
  'payments:create_plan': 'Make payment plans',
  'payments:update_plan': 'Change payment plans',
  'payments:record': 'Enter payments',
  'payments:update_transaction': 'Change payments already entered',
  'payments:verify': 'Check and confirm payments',
  'payments:waive': 'Cancel a charge',
  'payments:reports': 'See payment reports',

  'project_payments:view_config': 'See payment set-up',
  'project_payments:update_config': 'Change payment set-up',
  'project_payments:view_templates': 'See ready-made payment plans',
  'project_payments:manage_templates': 'Add and change ready-made payment plans',
  'project_payments:manage_bank': 'Change bank details',
  'project_payments:calculate': 'Work out charges',

  'invoices:view': 'See invoices',
  'invoices:create': 'Make invoices',
  'invoices:update': 'Change invoices',
  'invoices:cancel': 'Cancel invoices',
  'invoices:record_payment': 'Enter payments on invoices',
  'invoices:statistics': 'See invoice numbers',
  'invoices:export': 'Download invoices',

  'commissions:view': 'See commission',
  'commissions:create': 'Add commission',
  'commissions:manage_structures': 'Set commission rates',
  'commissions:approve': 'Approve commission',
  'commissions:reject': 'Reject commission',
  'commissions:hold': 'Put commission on hold',
  'commissions:record_payment': 'Enter commission paid',
  'commissions:reports': 'See commission reports',
  'commissions:recalculate': 'Work out commission again',

  'documents:view': 'See documents',
  'documents:upload': 'Add documents',
  'documents:update': 'Change documents',
  'documents:delete': 'Delete documents',
  'documents:manage_categories': 'Set document types',
  'documents:approve': 'Approve documents',
  'documents:version_control': 'Replace a document with a newer one',
  'documents:share': 'Share documents',
  'documents:analytics': 'See document numbers',

  'construction:view': 'See construction work',
  'construction:create': 'Add construction work',
  'construction:update': 'Change construction work',
  'construction:progress': 'Update how far work has got',
  'construction:quality_control': 'Enter quality checks',
  'construction:issues': 'Report problems on site',
  'construction:upload_photos': 'Add site photos',
  'construction:timeline': 'See the work timeline',
  'construction:analytics': 'See construction numbers',

  'contractors:view': 'See contractors',
  'contractors:create': 'Add contractors',
  'contractors:update': 'Change contractors',
  'contractors:manage': 'Approve, block and rate contractors',
  'contractors:documents': 'Add contractor documents',
  'contractors:reviews': 'Write contractor reviews',
  'contractors:analytics': 'See contractor numbers',

  'pricing:cost_sheet': 'Make cost sheets',
  'pricing:dynamic_pricing': 'See price suggestions',

  'budgets:view': 'See budgets',
  'budgets:update_target': 'Change budget targets',
  'budgets:variance_view': 'See budget against actual',
  'budgets:dashboard': 'See the budget overview',

  'analytics:basic': 'See basic reports',
  'analytics:advanced': 'See detailed reports',
  'analytics:reports': 'See reports',
  'analytics:predictive': 'See forecasts',
  'analytics:budget_vs_actual': 'See budget against actual',
  'analytics:marketing_roi': 'See what marketing money brought in',

  'dashboard:leadership': 'See the leadership page',

  'reports:view': 'See reports for owners',
  'reports:manage': 'Make and change reports for owners',
  'reports:approve': 'Approve and send reports for owners',

  'commission_invoices:view': 'See invoices from brokers',
  'commission_invoices:approve': 'Approve or reject invoices from brokers',
  'commission_invoices:pay': 'Enter payments to brokers',

  'users:view': 'See the team',
  'users:update': 'Change team members',
  'users:delete': 'Remove team members',
  'users:invite': 'Invite people',

  'roles:view': 'See roles',
  'roles:create': 'Add roles',
  'roles:update': 'Change roles',
  'roles:delete': 'Delete roles',
  'roles:assign': 'Give roles to people',

  'files:upload': 'Add files',
  'files:view': 'See files',

  'ai:insights': 'See written summaries',
  'ai:conversation': 'Get help with lead conversations',
  'ai:copilot': 'Ask the assistant questions',

  'chat:view': 'See chats',
  'chat:send': 'Send messages',
  'chat:create_group': 'Start group chats',
  'chat:delete_any': 'Delete anyone\'s messages',
  'chat:manage_groups': 'Change group chats',

  'approvals:view': 'See own approval requests',
  'approvals:view_all': 'See all approval requests',
  'approvals:approve': 'Approve requests',
  'approvals:reject': 'Reject requests',
  'approvals:manage_policies': 'Set who approves what',

  'competitive_analysis:view': 'See competitors',
  'competitive_analysis:manage_data': 'Add and change competitor details',
  'competitive_analysis:ai_research': 'Ask for competitor research',
  'competitive_analysis:ai_recommendations': 'See suggestions about competitors',
  'competitive_analysis:manage_providers': 'Set where competitor details come from',

  'tasks:view': 'See own tasks',
  'tasks:view_team': 'See the team\'s tasks',
  'tasks:view_all': 'See all tasks',
  'tasks:create': 'Add tasks',
  'tasks:update': 'Change tasks',
  'tasks:delete': 'Delete tasks',
  'tasks:assign': 'Give tasks to people',
  'tasks:manage_templates': 'Add and change ready-made tasks',
  'tasks:analytics': 'See task numbers',
  'tasks:bulk_operations': 'Change many tasks at once',

  'channel_partners:view': 'See brokers',
  'channel_partners:create': 'Add brokers',
  'channel_partners:update': 'Change brokers',
  'channel_partners:manage_commission_rules': 'Set broker commission rules',
  'channel_partners:attribute': 'Say which broker brought a lead',
  'channel_partners:edit_booking_attribution': 'Change the broker on a booking',
  'channel_partners:manage_commissions': 'Approve and pay broker commission',

  'portfolio:manage': 'Change the public page',
  'data:import': 'Bring in data from Excel',
  'voice:manage_playbooks': 'Set up automatic calls',
  'integrations:manage': 'Connect accounts software',
  'support:configure': 'Set up help requests',

  // Broker portal roles
  'cp_team:view': 'See the team',
  'cp_team:manage': 'Add and remove team members',
  'cp_org:view': 'See firm details',
  'cp_org:manage': 'Change firm details',
  'cp_dashboard:view': 'See the overview',
  'cp_partnerships:view': 'See developers',
  'cp_partnerships:manage': 'Ask to work with developers',
  'cp_prospects:view': 'See leads',
  'cp_prospects:manage': 'Add and change leads',
  'cp_external_developers:manage': 'Add and change other developers',
  'cp_analytics:view': 'See reports',
  'cp_analytics:view_team': 'See the team\'s numbers',
  'cp_commission_invoices:view': 'See commission invoices',
  'cp_commission_invoices:manage': 'Make and send commission invoices',
};

// Raw text we have no label for: 'site_visits' -> 'Site visits'.
const tidyPermissionText = (text) => {
  const words = String(text || '').replace(/[_:-]+/g, ' ').trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
};

/** Plain name for a permission area ('channel_partners' -> 'Brokers'). */
export const permissionAreaLabel = (area) => {
  const key = String(area || '').toLowerCase().replace(/\s+/g, '_');
  return PERMISSION_AREA_LABELS[key] || tidyPermissionText(area);
};

/** Plain words for one permission ('leads:assign' -> 'Give leads to people'). */
export const permissionLabel = (permission) => {
  if (PERMISSION_LABELS[permission]) return PERMISSION_LABELS[permission];
  const [area, action] = String(permission || '').split(':');
  if (!action) return tidyPermissionText(area);
  return `${tidyPermissionText(action)} (${permissionAreaLabel(area).toLowerCase()})`;
};

/** One plain line that explains the role level number. */
export const ROLE_LEVEL_HELP =
  'A smaller number means more senior. People can only add, change or give out roles that are junior to their own.';
