// src/pages/today/todayConfig.js
// What each kind of person sees on their Today page, and their short menu.
// `main` and `side` are names of sections exported from ./sections/*.
// Menu entries are only shown if the person can open that page (the layout
// checks each path against the full menu, which already applies permissions).
// Keep each menu short: at most one integration page per kind of person
// (Lead sources, Bank statements, Tally, Signing), the one they use daily.

export const TODAY_PAGES = {
  executive: {
    main: ['CallFirst', 'GoingCold'],
    side: ['MyMonth'],
    actions: [
      { label: '+ Add lead', to: '/leads/create', perm: 'leads:create', primary: true },
      { label: '+ New booking', to: '/sales/create', perm: 'sales:create' },
    ],
    menu: [
      { label: 'My leads', path: '/leads', icon: 'leads' },
      { label: 'Projects', path: '/projects', icon: 'projects' },
      { label: 'Bookings', path: '/sales', icon: 'bookings' },
    ],
  },
  salesManager: {
    main: ['TeamNeedsYou', 'Decisions', 'TeamToday'],
    side: ['TeamMonth'],
    menu: [
      { label: 'Leads', path: '/leads', icon: 'leads' },
      { label: 'Team', path: '/people/team', icon: 'team' },
      { label: 'Bookings', path: '/sales', icon: 'bookings' },
      { label: 'Signing', path: '/documents/signing', icon: 'signing' },
    ],
  },
  salesHead: {
    main: ['Decisions', 'BookingsByProject', 'NotSelling'],
    side: [],
    menu: [
      { label: 'Bookings', path: '/sales', icon: 'bookings' },
      { label: 'Projects', path: '/projects', icon: 'projects' },
      { label: 'Team', path: '/people/team', icon: 'team' },
      { label: 'Reports', path: '/reports', icon: 'reports' },
      { label: 'Lead sources', path: '/settings/lead-sources', icon: 'sources' },
    ],
  },
  marketing: {
    main: ['LeadSources', 'MarketingAttention'],
    side: ['MarketingWeek'],
    menu: [
      { label: 'Leads', path: '/leads', icon: 'leads' },
      { label: 'Lead sources', path: '/settings/lead-sources', icon: 'sources' },
      { label: 'Channel partners', path: '/channel-partners', icon: 'team' },
      { label: 'Reports', path: '/reports', icon: 'reports' },
    ],
  },
  financeManager: {
    main: ['DueToday', 'LatePayments'],
    side: ['PaymentsToEnter', 'EnterPaymentButton', 'CollectedThisMonth'],
    menu: [
      { label: 'Overdue', path: '/payments/overdue', icon: 'money' },
      { label: 'Payments', path: '/payments/dashboard', icon: 'payments' },
      { label: 'Bank statements', path: '/payments/bank-statements', icon: 'bank' },
      { label: 'Bookings', path: '/sales', icon: 'bookings' },
    ],
  },
  financeHead: {
    main: ['CollectedThisMonth', 'LateByAge', 'Decisions'],
    side: ['AccountsMismatch'],
    menu: [
      { label: 'Overdue', path: '/payments/overdue', icon: 'money' },
      { label: 'Approvals', path: '/approvals', icon: 'approvals' },
      { label: 'Tally', path: '/settings/accounting/tally', icon: 'tally' },
      { label: 'Reports', path: '/reports', icon: 'reports' },
    ],
  },
  director: {
    main: ['SiteWork', 'FinishedThisWeek', 'Decisions'],
    side: ['MoneySpent'],
    menu: [
      { label: 'Projects', path: '/projects', icon: 'projects' },
      { label: 'Approvals', path: '/approvals', icon: 'approvals' },
      { label: 'Reports', path: '/reports', icon: 'reports' },
    ],
  },
  business: {
    main: ['MonthThreeNumbers', 'Decisions', 'KeepAnEyeOn'],
    side: [],
    menu: [
      { label: 'Sales', path: '/sales', icon: 'bookings' },
      { label: 'Collections', path: '/payments/dashboard', icon: 'money' },
      { label: 'Projects', path: '/projects', icon: 'projects' },
      { label: 'Approvals', path: '/approvals', icon: 'approvals' },
    ],
  },
  owner: {
    main: ['OwnerMonth', 'Decisions', 'KeepAnEyeOn', 'AskBox'],
    side: [],
    menu: [
      { label: 'Sales', path: '/sales', icon: 'bookings' },
      { label: 'Collections', path: '/payments/dashboard', icon: 'money' },
      { label: 'Projects', path: '/projects', icon: 'projects' },
      { label: 'Approvals', path: '/approvals', icon: 'approvals' },
    ],
  },
};

const PAGE_BY_ROLE_NAME = {
  'Organization Owner': 'owner',
  'Business Head': 'business',
  'Project Director': 'director',
  'Sales Head': 'salesHead',
  'Marketing Head': 'marketing',
  'Finance Head': 'financeHead',
  'Sales Manager': 'salesManager',
  'Finance Manager': 'financeManager',
  'Sales Executive': 'executive',
  'Channel Partner Agent': 'executive',
};

// Which Today page a person gets. The nine standard roles go by name. A role a
// company made up itself is placed by what it is allowed to do. Sections hide
// themselves when the server refuses them, so a near miss still gives a clean page.
export const pickTodayPage = ({ roleName, isOwner, roleLevel, permissions, checkPerm }) => {
  if (isOwner) return 'owner';
  if (PAGE_BY_ROLE_NAME[roleName]) return PAGE_BY_ROLE_NAME[roleName];
  if (!permissions || permissions.length === 0) return 'executive';
  if (roleLevel <= 1) return 'business';
  if (checkPerm('leads:assign')) return 'salesManager';
  if (checkPerm('payments:reports') && !checkPerm('leads:create')) return 'financeManager';
  if (checkPerm('projects:create') || checkPerm('projects:update')) return 'director';
  return 'executive';
};
