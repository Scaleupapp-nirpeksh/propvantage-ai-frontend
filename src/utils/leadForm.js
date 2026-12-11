// src/utils/leadForm.js
// Pure helpers shared by the one lead form (Add lead and Edit lead).

// Budget ladder: 1-5Cr, then 5Cr steps to 50Cr, then 50Cr+. (1Cr = 10,000,000.)
export const BUDGET_RANGES = [
  '₹1Cr - ₹5Cr',
  '₹6Cr - ₹10Cr',
  '₹11Cr - ₹15Cr',
  '₹16Cr - ₹20Cr',
  '₹21Cr - ₹25Cr',
  '₹26Cr - ₹30Cr',
  '₹31Cr - ₹35Cr',
  '₹36Cr - ₹40Cr',
  '₹41Cr - ₹45Cr',
  '₹46Cr - ₹50Cr',
  '₹50Cr+',
];

const CR = 10000000;
const BUDGET_RANGE_NUMBERS = {
  '₹1Cr - ₹5Cr': { min: 1 * CR, max: 5 * CR },
  '₹6Cr - ₹10Cr': { min: 6 * CR, max: 10 * CR },
  '₹11Cr - ₹15Cr': { min: 11 * CR, max: 15 * CR },
  '₹16Cr - ₹20Cr': { min: 16 * CR, max: 20 * CR },
  '₹21Cr - ₹25Cr': { min: 21 * CR, max: 25 * CR },
  '₹26Cr - ₹30Cr': { min: 26 * CR, max: 30 * CR },
  '₹31Cr - ₹35Cr': { min: 31 * CR, max: 35 * CR },
  '₹36Cr - ₹40Cr': { min: 36 * CR, max: 40 * CR },
  '₹41Cr - ₹45Cr': { min: 41 * CR, max: 45 * CR },
  '₹46Cr - ₹50Cr': { min: 46 * CR, max: 50 * CR },
  '₹50Cr+': { min: 50 * CR, max: null },
};

export const budgetRangeToNumbers = (range) => BUDGET_RANGE_NUMBERS[range] || { min: '', max: '' };

// Occupancy timeline → priority (mirrors backend utils/leadPriority.js).
export const TIMELINE_PRIORITY = {
  immediate: 'High',
  '1-3_months': 'High',
  '3-6_months': 'Medium',
  '6-12_months': 'Low',
  '12+_months': 'Very Low',
};

export const priorityFromTimeline = (timeline) => TIMELINE_PRIORITY[timeline] || 'Very Low';

// Which ladder entry matches a saved budget min/max ('' when none does).
export const budgetRangeFromNumbers = (min, max) => {
  if (min === undefined || min === null || min === '') return '';
  const minNum = Number(min);
  const maxNum = max === undefined || max === null || max === '' ? null : Number(max);
  const match = BUDGET_RANGES.find((range) => {
    const nums = BUDGET_RANGE_NUMBERS[range];
    if (nums.min !== minNum) return false;
    return nums.max === null ? maxNum === null : nums.max === maxNum;
  });
  return match || '';
};

// The form asks for one "Name". The server keeps first name and last name.
export const splitName = (fullName) => {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') };
};

export const joinName = (firstName, lastName) =>
  [firstName, lastName].map((part) => String(part || '').trim()).filter(Boolean).join(' ');

// Last 10 digits of a phone number, used to spot the same number typed differently.
export const phoneDigits = (phone) => String(phone || '').replace(/\D/g, '').slice(-10);

// Does a saved lead have anything in the "More details" part of the form?
export const leadHasMoreDetails = (lead) => {
  if (!lead) return false;
  const r = lead.requirements || {};
  return Boolean(
    lead.email ||
    lead.notes ||
    r.timeline ||
    (r.floor?.preference && r.floor.preference !== 'any') ||
    (r.facing && r.facing !== 'Any') ||
    (Array.isArray(r.amenities) && r.amenities.length > 0) ||
    (lead.budget?.budgetSource && lead.budget.budgetSource !== 'self_funded') ||
    lead.sourceDetail?.text ||
    lead.sourceDetail?.management?.contactName ||
    lead.sourceDetail?.management?.note ||
    lead.followUpSchedule?.nextFollowUpDate
  );
};

// What the lead score means, in plain words. The server works it out
// (propvantage-ai-backend services/leadScoringService.js) from: how soon they
// want to move in, budget fit, calls and meetings, the source, and how new the lead is.
export const LEAD_SCORE_HELP =
  'Score out of 100. Higher means more likely to buy. It looks at how soon they want to move in, their budget, your calls and meetings, how they came, and how new the lead is.';
