// File: src/pages/sales/bookingStatus.js
// The one list of booking statuses, in order. Values match the server
// (models/salesModel.js `status`); only the labels are ours.
// Used by the bookings list, the edit page and the sales pipeline page.

export const BOOKING_STATUSES = [
  { value: 'Pending Approval', label: 'Pending Approval', color: 'warning' },
  { value: 'Booked', label: 'Booked', color: 'info' },
  { value: 'Agreement Signed', label: 'Agreement Signed', color: 'primary' },
  { value: 'Registered', label: 'Registered', color: 'secondary' },
  { value: 'Completed', label: 'Completed', color: 'success' },
  { value: 'Cancelled', label: 'Cancelled', color: 'error' },
];

// Stages a person can move a booking to by hand. "Pending Approval" is set by
// the approval step and "Cancelled" by the cancel action, so neither is here.
export const BOOKING_MOVE_STAGES = BOOKING_STATUSES.filter(
  (s) => s.value !== 'Pending Approval' && s.value !== 'Cancelled'
);

const byValue = BOOKING_STATUSES.reduce((map, s) => {
  map[s.value] = s;
  return map;
}, {});

export const bookingStatusLabel = (value) => byValue[value]?.label || 'Not set';

export const bookingStatusColor = (value) => byValue[value]?.color || 'default';
