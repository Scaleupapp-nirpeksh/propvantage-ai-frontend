// File: src/components/reports/reportWords.js
// Plain words for the values the server uses in reports, shared by the report screens.
// Only what is shown changes here; the values sent to the server stay as they are.
import { api } from '../../services/api';

// ─── Approval status of one created report (review.status) ───
export const REVIEW_LABELS = {
  draft: 'Not sent for approval',
  in_review: 'Waiting for approval',
  changes_requested: 'Sent back for changes',
  approved: 'Approved',
};
export const reviewLabel = (status) => REVIEW_LABELS[status || 'draft'] || REVIEW_LABELS.draft;
export const reviewColor = (status) => {
  if (status === 'approved') return 'success';
  if (status === 'in_review') return 'info';
  if (status === 'changes_requested') return 'warning';
  return 'default';
};

// ─── Email status of one created report (distribution.status) ───
export const EMAIL_LABELS = {
  not_sent: 'Not emailed',
  queued: 'Email going out',
  sending: 'Email going out',
  sent: 'Emailed',
  failed: 'Email did not go',
};
export const emailLabel = (status) => EMAIL_LABELS[status || 'not_sent'] || EMAIL_LABELS.not_sent;

// ─── How serious a marked problem is (flag.severity) ───
export const SEVERITY_LABELS = { info: 'Minor', warn: 'Needs fixing', critical: 'Serious' };

// ─── What a report covers ───
// The server turns every period choice into "the last N days" counted back from the day the
// report is created (services/reports/snapshotService.js, PRESET_TO_PERIOD), so say exactly that.
const PERIOD_DAYS = { last_30d: 30, mtd: 30, last_month: 30, qtd: 90, last_quarter: 90, ytd: 365 };

// Choices offered when building a report yourself. `value` is what the server stores.
export const PERIOD_CHOICES = [
  { value: 'last_30d', label: 'Last 30 days' },
  { value: 'last_quarter', label: 'Last 90 days' },
  { value: 'ytd', label: 'Last 365 days' },
];

/** The stored choice that means the same number of days as `preset`, for showing in the pick list. */
export const periodChoiceFor = (preset) => {
  const days = PERIOD_DAYS[preset] || 30;
  if (days === 90) return 'last_quarter';
  if (days === 365) return 'ytd';
  return 'last_30d';
};

export const formatDate = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const formatDateTime = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
  return `${date}, ${time}`;
};

export const periodLabel = (scope) => {
  const period = scope?.period || {};
  if (period.preset === 'custom' && period.customStart && period.customEnd) {
    return `${formatDate(period.customStart)} to ${formatDate(period.customEnd)}`;
  }
  return `Last ${PERIOD_DAYS[period.preset] || 30} days`;
};

export const projectsLabel = (scope) => {
  const count = Array.isArray(scope?.projects) ? scope.projects.length : 0;
  if (scope?.mode === 'compare' && count) return `Comparing ${count} projects`;
  if (count === 1) return '1 project';
  if (count > 1) return `${count} projects`;
  return 'All projects';
};

/** 'Last 30 days · All projects' */
export const coversLabel = (scope) => `${periodLabel(scope)} · ${projectsLabel(scope)}`;

// ─── Sections you can add when building a report yourself ───
// The server sends each section's name. Most are already industry words (Collected, Outstanding,
// Overdue, Bookings, Lead Funnel …) and are shown as sent. Only the software-sounding ones are renamed.
const SECTION_NAMES = {
  'ai.narrative': 'Written summary',
  'layout.hero': 'Cover',
  'media.gallery': 'Pictures',
  'text.note': 'Your own text',
  'layout.divider': 'Dividing line',
};
const SECTION_HELP = {
  'ai.narrative': 'A short summary of this report’s numbers, written for you.',
  'layout.hero': 'A cover with the report title and a picture.',
  'media.gallery': 'Project pictures, side by side.',
  'text.note': 'A paragraph you type yourself.',
  'layout.divider': 'A line between two parts of the report.',
};
const GROUP_NAMES = { AI: 'Summary', Layout: 'Cover, text and pictures' };

export const sectionName = (block) => SECTION_NAMES[block?.type] || block?.label || 'Section';
export const sectionHelp = (block) => SECTION_HELP[block?.type] || block?.description || '';
export const groupName = (category) => GROUP_NAMES[category] || category;

/**
 * How a section is drawn (number, chart, table …). Saved reports do not carry this, so it is
 * taken from the server's list of sections when we have it, else worked out from the section type.
 */
export const kindForBlock = (block, catalog = []) => {
  if (block?.kind) return block.kind;
  const fromCatalog = catalog.find((c) => c.type === block?.type)?.kind;
  if (fromCatalog) return fromCatalog;
  const prefix = String(block?.type || '').split('.')[0];
  if (prefix === 'kpi' || prefix === 'chart' || prefix === 'table') return prefix;
  return 'layout';
};

/**
 * Create a report from a saved report set-up, with today's numbers.
 * POST /reports/templates/:id/generate — the server builds it, marks it approved and returns it.
 * A report with a written summary can take longer than the usual 30 seconds, so allow 2 minutes.
 */
export const createReportNow = async (templateId) => {
  const res = await api.post(`/reports/templates/${templateId}/generate`, undefined, { timeout: 120000 });
  return res.data?.data || null;
};
