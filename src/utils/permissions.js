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

/** Name for each permission area (the part before the colon). */
export const PERMISSION_AREA_LABELS = {
  projects: 'Projects',
  project_access: 'Who sees which project',
  towers: 'Towers',
  units: 'Units',
  leads: 'Leads',
  sales: 'Bookings',
  payments: 'Payments',
  project_payments: 'Payment set-up for a project',
  invoices: 'Invoices',
  commissions: 'Commission',
  documents: 'Documents',
  construction: 'Construction',
  contractors: 'Contractors',
  pricing: 'Cost sheets and pricing',
  budgets: 'Budgets',
  analytics: 'Reports and analytics',
  dashboard: 'Leadership dashboard',
  reports: 'Leadership reports',
  commission_invoices: 'Channel partner commission invoices',
  users: 'Team',
  roles: 'Roles',
  files: 'Files',
  ai: 'Assistant',
  chat: 'Chat',
  approvals: 'Approvals',
  competitive_analysis: 'Competitors',
  tasks: 'Tasks',
  channel_partners: 'Channel partners',
  portfolio: 'Public page',
  data: 'Data import',
  voice: 'Automatic calls',
  integrations: 'Accounting software',
  support: 'Support tickets',
  calendar: 'Calendar',
  kyc: 'Identity checks',
  cp_kyc: 'Identity checks',
  accounting: 'Tally',
  messages: 'WhatsApp messages',
  lead_sources: 'Lead sources',
  esign: 'Signing documents',
  // Channel partner portal roles
  cp_team: 'Team',
  cp_org: 'Firm details',
  cp_dashboard: 'Dashboard',
  cp_partnerships: 'Developers',
  cp_prospects: 'Prospects',
  cp_external_developers: 'Other developers',
  cp_analytics: 'Reports and analytics',
  cp_commission_invoices: 'Commission invoices',
};

/** Short plain label for each permission the server knows. */
export const PERMISSION_LABELS = {
  'projects:view': 'View projects',
  'projects:create': 'Add projects',
  'projects:update': 'Change projects',
  'projects:delete': 'Delete projects',

  'project_access:view': 'View who can open each project',
  'project_access:manage': 'Choose who can open each project',

  'towers:view': 'View towers',
  'towers:create': 'Add towers',
  'towers:update': 'Change towers',
  'towers:delete': 'Delete towers',
  'towers:analytics': 'View tower analytics',
  'towers:bulk_create_units': 'Add many units to a tower at once',

  'units:view': 'View units',
  'units:create': 'Add units',
  'units:update': 'Change units',
  'units:delete': 'Delete units',
  'units:statistics': 'View inventory numbers',

  'leads:view': 'View leads',
  'leads:create': 'Add leads',
  'leads:update': 'Change leads',
  'leads:delete': 'Delete leads',
  'leads:assign': 'Assign leads to people',
  'leads:scoring_view': 'View lead scores',
  'leads:scoring_config': 'Change how leads are scored',
  'leads:bulk_operations': 'Change many leads at once',

  'sales:view': 'View bookings',
  'sales:create': 'Add bookings',
  'sales:update': 'Change bookings',
  'sales:cancel': 'Cancel bookings',
  'sales:analytics': 'View sales analytics',
  'sales:pipeline': 'View the sales pipeline',
  'sales:documents': 'Download booking documents',

  'payments:view': 'View payments',
  'payments:create_plan': 'Create payment plans',
  'payments:update_plan': 'Change payment plans',
  'payments:record': 'Record payments',
  'payments:update_transaction': 'Change payments already recorded',
  'payments:verify': 'Verify payments',
  'payments:waive': 'Waive charges',
  'payments:reports': 'View payment reports',
  'payments:bank_statement': 'Match bank statements',

  'project_payments:view_config': 'View payment set-up',
  'project_payments:update_config': 'Change payment set-up',
  'project_payments:view_templates': 'View payment plan templates',
  'project_payments:manage_templates': 'Add and change payment plan templates',
  'project_payments:manage_bank': 'Change bank details',
  'project_payments:calculate': 'Calculate charges',

  'invoices:view': 'View invoices',
  'invoices:create': 'Create invoices',
  'invoices:update': 'Change invoices',
  'invoices:cancel': 'Cancel invoices',
  'invoices:record_payment': 'Record payments on invoices',
  'invoices:statistics': 'View invoice numbers',
  'invoices:export': 'Download invoices',

  'commissions:view': 'View commission',
  'commissions:create': 'Add commission',
  'commissions:manage_structures': 'Set commission rates',
  'commissions:approve': 'Approve commission',
  'commissions:reject': 'Reject commission',
  'commissions:hold': 'Put commission on hold',
  'commissions:record_payment': 'Record commission paid',
  'commissions:reports': 'View commission reports',
  'commissions:recalculate': 'Recalculate commission',

  'documents:view': 'View documents',
  'documents:upload': 'Add documents',
  'documents:update': 'Change documents',
  'documents:delete': 'Delete documents',
  'documents:manage_categories': 'Set document types',
  'documents:approve': 'Approve documents',
  'documents:version_control': 'Replace a document with a newer version',
  'documents:share': 'Share documents',
  'documents:analytics': 'View document numbers',

  'construction:view': 'View construction work',
  'construction:create': 'Add construction work',
  'construction:update': 'Change construction work',
  'construction:progress': 'Update construction progress',
  'construction:quality_control': 'Record quality checks',
  'construction:issues': 'Report problems on site',
  'construction:upload_photos': 'Add site photos',
  'construction:timeline': 'View the construction timeline',
  'construction:analytics': 'View construction analytics',

  'contractors:view': 'View contractors',
  'contractors:create': 'Add contractors',
  'contractors:update': 'Change contractors',
  'contractors:manage': 'Approve, block and rate contractors',
  'contractors:documents': 'Add contractor documents',
  'contractors:reviews': 'Write contractor reviews',
  'contractors:analytics': 'View contractor analytics',

  'pricing:cost_sheet': 'Create cost sheets',
  'pricing:dynamic_pricing': 'View price suggestions',

  'budgets:view': 'View budgets',
  'budgets:update_target': 'Change budget targets',
  'budgets:variance_view': 'View budget against actual',
  'budgets:dashboard': 'View the budget dashboard',

  'analytics:basic': 'View basic reports',
  'analytics:advanced': 'View detailed reports',
  'analytics:reports': 'View reports',
  'analytics:predictive': 'View forecasts',
  'analytics:budget_vs_actual': 'View budget against actual',
  'analytics:marketing_roi': 'View marketing spend against results',

  'dashboard:leadership': 'View the leadership dashboard',

  'reports:view': 'View leadership reports',
  'reports:manage': 'Create and change leadership reports',
  'reports:approve': 'Approve and send leadership reports',

  'commission_invoices:view': 'View channel partner commission invoices',
  'commission_invoices:approve': 'Approve or reject channel partner commission invoices',
  'commission_invoices:pay': 'Record payments to channel partners',

  'users:view': 'View the team',
  'users:update': 'Change team members',
  'users:delete': 'Remove team members',
  'users:invite': 'Invite people',

  'roles:view': 'View roles',
  'roles:create': 'Add roles',
  'roles:update': 'Change roles',
  'roles:delete': 'Delete roles',
  'roles:assign': 'Give roles to people',

  'files:upload': 'Add files',
  'files:view': 'View files',

  'ai:insights': 'View written summaries',
  'ai:conversation': 'Get help with lead conversations',
  'ai:copilot': 'Ask the assistant questions',

  'chat:view': 'View chats',
  'chat:send': 'Send messages',
  'chat:create_group': 'Start group chats',
  'chat:delete_any': 'Delete anyone\'s messages',
  'chat:manage_groups': 'Change group chats',

  'approvals:view': 'View own approval requests',
  'approvals:view_all': 'View all approval requests',
  'approvals:approve': 'Approve requests',
  'approvals:reject': 'Reject requests',
  'approvals:manage_policies': 'Set who approves what',

  'competitive_analysis:view': 'View competitors',
  'competitive_analysis:manage_data': 'Add and change competitor details',
  'competitive_analysis:ai_research': 'Ask for competitor research',
  'competitive_analysis:ai_recommendations': 'View suggestions about competitors',
  'competitive_analysis:manage_providers': 'Set where competitor details come from',

  'tasks:view': 'View own tasks',
  'tasks:view_team': 'View the team\'s tasks',
  'tasks:view_all': 'View all tasks',
  'tasks:create': 'Add tasks',
  'tasks:update': 'Change tasks',
  'tasks:delete': 'Delete tasks',
  'tasks:assign': 'Assign tasks to people',
  'tasks:manage_templates': 'Add and change task templates',
  'tasks:analytics': 'View task analytics',
  'tasks:bulk_operations': 'Change many tasks at once',

  'channel_partners:view': 'View channel partners',
  'channel_partners:create': 'Add channel partners',
  'channel_partners:update': 'Change channel partners',
  'channel_partners:manage_commission_rules': 'Set channel partner commission rules',
  'channel_partners:attribute': 'Say which channel partner brought a lead',
  'channel_partners:edit_booking_attribution': 'Change the channel partner on a booking',
  'channel_partners:manage_commissions': 'Approve and pay channel partner commission',
  'channel_partners:write_off_commission_recovery': 'Write off commission that could not be recovered',

  'portfolio:manage': 'Change the public page',
  'data:import': 'Import data from Excel',
  'voice:manage_playbooks': 'Set up automatic calls',
  'integrations:manage': 'Connect accounting software',
  'accounting:tally': 'Make Tally files and check Tally',
  'support:configure': 'Set up support tickets',
  'calendar:feed': 'See my diary in my own calendar (private calendar link)',
  'kyc:check': 'Check PAN, Aadhaar and GST',
  'kyc:manage_provider': 'Connect the identity-check service',
  'cp_kyc:check': "Check the firm's PAN and GST",
  'messages:manage_templates': 'Change WhatsApp message texts',
  'lead_sources:view': 'View lead sources and the leads they bring in',
  'lead_sources:manage': 'Set up lead sources',
  'esign:send': 'Send documents for signing',
  'esign:manage_provider': 'Connect the signing service',

  // Channel partner portal roles
  'cp_team:view': 'View the team',
  'cp_team:manage': 'Add and remove team members',
  'cp_org:view': 'View firm details',
  'cp_org:manage': 'Change firm details',
  'cp_dashboard:view': 'View the dashboard',
  'cp_partnerships:view': 'View developers',
  'cp_partnerships:manage': 'Ask to work with developers',
  'cp_prospects:view': 'View prospects',
  'cp_prospects:manage': 'Add and change prospects',
  'cp_external_developers:manage': 'Add and change other developers',
  'cp_analytics:view': 'View reports',
  'cp_analytics:view_team': 'View the team\'s numbers',
  'cp_commission_invoices:view': 'View commission invoices',
  'cp_commission_invoices:manage': 'Create and send commission invoices',
};

// Raw text we have no label for: 'site_visits' -> 'Site visits'.
const tidyPermissionText = (text) => {
  const words = String(text || '').replace(/[_:-]+/g, ' ').trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
};

/** Name for a permission area ('channel_partners' -> 'Channel partners'). */
export const permissionAreaLabel = (area) => {
  const key = String(area || '').toLowerCase().replace(/\s+/g, '_');
  return PERMISSION_AREA_LABELS[key] || tidyPermissionText(area);
};

/** Plain words for one permission ('leads:assign' -> 'Assign leads to people'). */
export const permissionLabel = (permission) => {
  if (PERMISSION_LABELS[permission]) return PERMISSION_LABELS[permission];
  const [area, action] = String(permission || '').split(':');
  if (!action) return tidyPermissionText(area);
  return `${tidyPermissionText(action)} (${permissionAreaLabel(area).toLowerCase()})`;
};

/** One plain line that explains seniority (the role level the server keeps). */
export const ROLE_LEVEL_HELP =
  'People can only add, change or give out roles that are junior to their own.';
