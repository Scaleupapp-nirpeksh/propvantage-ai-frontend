// Centralized status → color/icon config for the entire platform.
// Import { STATUS_CONFIG } from 'constants/statusConfig' and use
// STATUS_CONFIG.lead[status] to get { label, color, icon }.

import {
  FiberNew,
  ThumbUp,
  LocationOn,
  Handshake,
  CheckCircle,
  Cancel,
  Block,
  Schedule,
  Sell,
  Lock,
  Home,
  Construction,
  PlayArrow,
  Pause,
  DoneAll,
  Receipt,
  Send,
  Paid,
  Warning,
  HourglassEmpty,
  Description,
  EventAvailable,
  Assignment,
  RateReview,
  PauseCircle,
} from '@mui/icons-material';

// Lead stages. The keys are the values the server uses and must not change;
// only the labels are shown to people. 'pending' is a broker lead waiting for review.
export const LEAD_STATUS = {
  'pending':              { label: 'Waiting for review',   color: 'default',   icon: HourglassEmpty },
  'New':                  { label: 'New',                  color: 'info',      icon: FiberNew },
  'Qualified':            { label: 'Interested',           color: 'primary',   icon: ThumbUp },
  'Site Visit Completed': { label: 'Site visit done',      color: 'primary',   icon: LocationOn },
  'Negotiating':          { label: 'Negotiating',          color: 'warning',   icon: Handshake },
  'Booked':               { label: 'Booked',               color: 'success',   icon: CheckCircle },
  'Lost':                 { label: 'Lost',                 color: 'error',     icon: Cancel },
  'Revived':              { label: 'Back again',           color: 'secondary', icon: PlayArrow },
};

// Lead priority (2026-06 refactor — replaces Hot/Warm/Cold "temperature").
export const LEAD_PRIORITY = {
  'High':     { label: 'High',     color: 'error' },
  'Medium':   { label: 'Medium',   color: 'warning' },
  'Low':      { label: 'Low',      color: 'info' },
  'Very Low': { label: 'Very low', color: 'default' },
};

// Unit statuses
export const UNIT_STATUS = {
  available: { label: 'Available', color: 'success', icon: Home },
  booked:    { label: 'Booked',    color: 'primary', icon: Sell },
  sold:      { label: 'Sold',      color: 'info',    icon: CheckCircle },
  blocked:   { label: 'Blocked',   color: 'error',   icon: Lock },
};

// Project statuses (backend uses hyphens)
export const PROJECT_STATUS = {
  'planning':            { label: 'Planning',            color: 'default', icon: Description },
  'pre-launch':          { label: 'Before launch',       color: 'info',    icon: Schedule },
  'launched':            { label: 'Launched',            color: 'primary', icon: PlayArrow },
  'under-construction':  { label: 'Being built',         color: 'warning', icon: Construction },
  'completed':           { label: 'Completed',           color: 'success', icon: DoneAll },
  'on-hold':             { label: 'On hold',             color: 'error',   icon: Pause },
};

// Tower statuses (backend uses underscores)
export const TOWER_STATUS = {
  'planning':            { label: 'Planning',            color: 'default', icon: Description },
  'under_construction':  { label: 'Being built',         color: 'warning', icon: Construction },
  'completed':           { label: 'Completed',           color: 'success', icon: DoneAll },
  'on_hold':             { label: 'On hold',             color: 'error',   icon: Pause },
  'cancelled':           { label: 'Cancelled',           color: 'error',   icon: Cancel },
};

// Sale statuses
export const SALE_STATUS = {
  'Pending Approval': { label: 'Waiting for approval', color: 'warning', icon: HourglassEmpty },
  'Booked':           { label: 'Booked',           color: 'primary', icon: Sell },
  'Agreement Signed': { label: 'Agreement signed', color: 'info',    icon: Description },
  'Registered':       { label: 'Registered',       color: 'success', icon: EventAvailable },
  'Completed':        { label: 'Completed',        color: 'success', icon: CheckCircle },
  'Cancelled':        { label: 'Cancelled',        color: 'error',   icon: Cancel },
};

// Payment / Invoice statuses
export const PAYMENT_STATUS = {
  pending:        { label: 'Not paid yet',   color: 'warning', icon: HourglassEmpty },
  paid:           { label: 'Paid',           color: 'success', icon: Paid },
  overdue:        { label: 'Late',           color: 'error',   icon: Warning },
  partially_paid: { label: 'Part paid',      color: 'info',    icon: Receipt },
  draft:          { label: 'Draft',          color: 'default', icon: Description },
  generated:      { label: 'Created',        color: 'primary', icon: Receipt },
  sent:           { label: 'Sent',           color: 'info',    icon: Send },
  cancelled:      { label: 'Cancelled',      color: 'error',   icon: Cancel },
};

// Task statuses
export const TASK_STATUS = {
  'Open':         { label: 'Open',         color: 'info',      icon: Assignment },
  'In Progress':  { label: 'In progress',  color: 'warning',   icon: PlayArrow },
  'Under Review': { label: 'Under review', color: 'secondary', icon: RateReview },
  'Completed':    { label: 'Completed',    color: 'success',   icon: CheckCircle },
  'On Hold':      { label: 'On hold',      color: 'default',   icon: PauseCircle },
  'Cancelled':    { label: 'Cancelled',    color: 'error',     icon: Cancel },
};

// Task priorities
export const TASK_PRIORITY = {
  'Critical': { label: 'Critical', color: 'error',   icon: Warning },
  'High':     { label: 'High',     color: 'warning', icon: Warning },
  'Medium':   { label: 'Medium',   color: 'info',    icon: null },
  'Low':      { label: 'Low',      color: 'success', icon: null },
};

// Approval request statuses
export const APPROVAL_STATUS = {
  pending:   { label: 'Waiting',   color: 'warning', icon: HourglassEmpty },
  approved:  { label: 'Approved',  color: 'success', icon: CheckCircle },
  rejected:  { label: 'Rejected',  color: 'error',   icon: Cancel },
  cancelled: { label: 'Cancelled', color: 'default', icon: Block },
  expired:   { label: 'Expired',   color: 'default', icon: Schedule },
};

// A value we have no label for: show it as plain words, not as code text.
const tidyStatus = (status) => {
  if (status === undefined || status === null || status === '') return '-';
  const text = String(status).replace(/[_-]+/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '-';
};

// Plain name for a lead stage value ('Site Visit Completed' -> 'Site visit done').
export const leadStageLabel = (status) => LEAD_STATUS[status]?.label || tidyStatus(status);

// Convenience lookup: getStatusConfig('lead', 'New') → { label, color, icon }
export const getStatusConfig = (type, status) => {
  const map = {
    lead: LEAD_STATUS,
    unit: UNIT_STATUS,
    project: PROJECT_STATUS,
    tower: TOWER_STATUS,
    sale: SALE_STATUS,
    payment: PAYMENT_STATUS,
    task: TASK_STATUS,
    approval: APPROVAL_STATUS,
    priority: LEAD_PRIORITY,
  };
  return map[type]?.[status] || { label: tidyStatus(status), color: 'default', icon: null };
};

// Chart colors - single source of truth
export const CHART_COLORS = [
  '#1e88e5', '#43a047', '#fb8c00', '#8e24aa',
  '#00acc1', '#e53935', '#ffb300', '#546e7a',
];
