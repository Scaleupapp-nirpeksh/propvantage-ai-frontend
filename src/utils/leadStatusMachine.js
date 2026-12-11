// File: src/utils/leadStatusMachine.js
// Frontend mirror of backend utils/leadStatusMachine.js — drives the quick
// status-change menu so users only see valid next transitions. Stage VALUES
// stay as the server has them; statusLabel gives the plain name to show.

import { leadStageLabel } from '../constants/statusConfig';

export const LEAD_STATUSES = ['New', 'Qualified', 'Site Visit Completed', 'Negotiating', 'Booked', 'Lost', 'Revived'];

export const LEAD_STATUS_TRANSITIONS = {
  New: ['Qualified', 'Lost'],
  Qualified: ['Site Visit Completed', 'Lost'],
  'Site Visit Completed': ['Negotiating', 'Booked', 'Lost'],
  Negotiating: ['Booked', 'Lost'],
  Booked: ['Lost'],
  Lost: ['Revived'],
  Revived: ['Site Visit Completed', 'Negotiating'],
};

export function allowedNextStatuses(from) {
  return LEAD_STATUS_TRANSITIONS[from] || [];
}

// Plain name shown to people for a stage value. The values above never change.
export function statusLabel(status) {
  if (!status) return status;
  return leadStageLabel(status);
}

// One rule for every place that changes a stage (board, dialog, edit page).
export function canMoveLeadStage(from, to) {
  return allowedNextStatuses(from).includes(to);
}

// One plain sentence saying why a move is refused. Empty when the move is allowed.
export function stageMoveRefusal(from, to) {
  if (canMoveLeadStage(from, to)) return '';
  const next = allowedNextStatuses(from).map(statusLabel);
  const here = statusLabel(from) || 'this stage';
  if (next.length === 0) return `A lead in "${here}" cannot be moved from here.`;
  const list = next.length === 1
    ? next[0]
    : `${next.slice(0, -1).join(', ')} or ${next[next.length - 1]}`;
  return `A lead in "${here}" can only move to ${list}.`;
}
