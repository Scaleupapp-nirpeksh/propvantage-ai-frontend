// Task Management constants — state machine, categories, kanban columns, colors

// Valid status transitions (state machine)
export const STATUS_TRANSITIONS = {
  'Open': ['In Progress', 'On Hold', 'Cancelled'],
  'In Progress': ['Under Review', 'On Hold', 'Cancelled', 'Completed'],
  'Under Review': ['In Progress', 'Completed', 'On Hold'],
  'On Hold': ['Open', 'In Progress', 'Cancelled'],
  'Completed': ['Open'],
  'Cancelled': ['Open'],
};

// What the person sees for each status. The VALUES above go to the server unchanged.
export const TASK_STATUS_LABELS = {
  'Open': 'Open',
  'In Progress': 'In Progress',
  'Under Review': 'Under Review',
  'On Hold': 'On Hold',
  'Completed': 'Completed',
  'Cancelled': 'Cancelled',
};
export const taskStatusLabel = (status) => TASK_STATUS_LABELS[status] || status || '-';

// Status options for filters, in the order work moves
export const TASK_STATUS_OPTIONS = [
  'Open', 'In Progress', 'Under Review', 'Completed', 'On Hold', 'Cancelled',
].map((value) => ({ value, label: TASK_STATUS_LABELS[value] }));

// Task categories
export const TASK_CATEGORIES = [
  'Lead & Sales',
  'Payment & Collection',
  'Construction',
  'Document & Compliance',
  'Customer Service',
  'Approval',
  'General',
];

export const TASK_CATEGORY_LABELS = {
  'Lead & Sales': 'Lead & Sales',
  'Payment & Collection': 'Payment & Collection',
  'Construction': 'Construction',
  'Document & Compliance': 'Document & Compliance',
  'Customer Service': 'Customer Service',
  'Approval': 'Approval',
  'General': 'General',
};
export const taskCategoryLabel = (category) => TASK_CATEGORY_LABELS[category] || category || '-';

// Priority options
export const TASK_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];

export const TASK_PRIORITY_LABELS = {
  Critical: 'Critical',
  High: 'High',
  Medium: 'Medium',
  Low: 'Low',
};
export const taskPriorityLabel = (priority) => TASK_PRIORITY_LABELS[priority] || priority || '-';

// Linked entity types
export const LINKED_ENTITY_TYPES = [
  'Lead', 'Sale', 'PaymentPlan', 'PaymentTransaction', 'Installment',
  'Invoice', 'ConstructionMilestone', 'Project', 'Unit', 'Contractor', 'User', 'File',
];

export const LINKED_ENTITY_LABELS = {
  Lead: 'Lead', Sale: 'Booking', PaymentPlan: 'Payment plan', PaymentTransaction: 'Payment',
  Installment: 'Instalment', Invoice: 'Invoice', ConstructionMilestone: 'Construction milestone',
  Project: 'Project', Unit: 'Unit', Contractor: 'Contractor', User: 'Team member', File: 'File',
  ApprovalRequest: 'Approval request', SupportTicket: 'Help request',
};

// The kinds of thing a person can pick by searching when linking a task.
// (Other kinds are linked by the app itself and have no search.)
export const LINKABLE_ENTITY_TYPES = [
  { value: 'Lead', label: 'Lead', searchHint: 'Type a name or phone number' },
  { value: 'Sale', label: 'Booking', searchHint: 'Type the customer name, phone or unit no.' },
  { value: 'Unit', label: 'Unit', searchHint: 'Type the unit no.' },
  { value: 'Project', label: 'Project', searchHint: 'Type the project name' },
];

// Entity type → route prefix mapping for linked entity navigation
export const ENTITY_ROUTE_MAP = {
  Lead: '/leads',
  Sale: '/sales',
  Project: '/projects',
  Invoice: '/sales/invoices',
  Installment: '/payments/installments',
  ConstructionMilestone: '/construction/milestones',
};

// Escalation level color mapping
export const ESCALATION_COLORS = {
  1: '#ED6C02', // warning orange
  2: '#EF6C00', // deeper orange
  3: '#D32F2F', // red
};

// Kanban board column config
export const KANBAN_COLUMNS = [
  { id: 'Open', label: TASK_STATUS_LABELS['Open'], color: '#3B82F6' },
  { id: 'In Progress', label: TASK_STATUS_LABELS['In Progress'], color: '#F59E0B' },
  { id: 'Under Review', label: TASK_STATUS_LABELS['Under Review'], color: '#8B5CF6' },
  { id: 'Completed', label: TASK_STATUS_LABELS['Completed'], color: '#10B981' },
  { id: 'On Hold', label: TASK_STATUS_LABELS['On Hold'], color: '#6B7280' },
];

// Priority colors for borders, dots, etc.
export const PRIORITY_COLORS = {
  Critical: '#DC2626',
  High: '#EA580C',
  Medium: '#CA8A04',
  Low: '#16A34A',
};

// Recurrence patterns
export const RECURRENCE_PATTERNS = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every week' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Every month' },
  { value: 'quarterly', label: 'Every 3 months' },
];
export const recurrenceLabel = (pattern) =>
  RECURRENCE_PATTERNS.find((p) => p.value === pattern)?.label || 'Repeats';

// Why the app added a task by itself (server trigger codes → plain words)
export const TASK_TRIGGER_LABELS = {
  overdue_payment: 'Overdue payment',
  missed_follow_up: 'Missed follow-up',
  delayed_milestone: 'Construction milestone delayed',
  pending_approval: 'Approval waiting',
  new_sale_onboarding: 'New booking',
  recurring_schedule: 'Repeating task',
  manual: 'Added by a person',
};
export const taskTriggerLabel = (trigger) => TASK_TRIGGER_LABELS[trigger] || 'Other';

// Category icons (MUI icon name strings for dynamic rendering)
export const CATEGORY_COLORS = {
  'Lead & Sales': '#1e88e5',
  'Payment & Collection': '#43a047',
  'Construction': '#fb8c00',
  'Document & Compliance': '#8e24aa',
  'Customer Service': '#00acc1',
  'Approval': '#e53935',
  'General': '#546e7a',
};

// What to say when the server refuses a status change.
export const taskStatusErrorText = (error) => (
  /sub-task/i.test(error?.response?.data?.message || '')
    ? 'Finish the smaller tasks first. Then mark this task as done.'
    : 'We could not change the status. Try again.'
);
