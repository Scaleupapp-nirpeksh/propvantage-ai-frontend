import {
  BUDGET_RANGES, budgetRangeToNumbers, priorityFromTimeline,
  budgetRangeFromNumbers, splitName, joinName, phoneDigits, leadHasMoreDetails,
} from './leadForm';

describe('lead form helpers', () => {
  it('budget ladder starts at 1-5Cr, steps by 5Cr to 50Cr, then 50Cr+', () => {
    expect(BUDGET_RANGES[0]).toBe('₹1Cr - ₹5Cr');
    expect(BUDGET_RANGES).toContain('₹6Cr - ₹10Cr');
    expect(BUDGET_RANGES).toContain('₹46Cr - ₹50Cr');
    expect(BUDGET_RANGES[BUDGET_RANGES.length - 1]).toBe('₹50Cr+');
  });
  it('budgetRangeToNumbers maps to rupee min/max (1Cr = 1e7)', () => {
    expect(budgetRangeToNumbers('₹1Cr - ₹5Cr')).toEqual({ min: 10000000, max: 50000000 });
    expect(budgetRangeToNumbers('₹6Cr - ₹10Cr')).toEqual({ min: 60000000, max: 100000000 });
    expect(budgetRangeToNumbers('₹50Cr+')).toEqual({ min: 500000000, max: null });
    expect(budgetRangeToNumbers('nonsense')).toEqual({ min: '', max: '' });
  });
  it('priorityFromTimeline: immediate/1-3 → High, 3-6 → Medium, 6-12 → Low, 12+ → Very Low', () => {
    expect(priorityFromTimeline('immediate')).toBe('High');
    expect(priorityFromTimeline('1-3_months')).toBe('High');
    expect(priorityFromTimeline('3-6_months')).toBe('Medium');
    expect(priorityFromTimeline('6-12_months')).toBe('Low');
    expect(priorityFromTimeline('12+_months')).toBe('Very Low');
    expect(priorityFromTimeline('')).toBe('Very Low');
  });
  it('budgetRangeFromNumbers finds the ladder entry for saved numbers', () => {
    expect(budgetRangeFromNumbers(10000000, 50000000)).toBe('₹1Cr - ₹5Cr');
    expect(budgetRangeFromNumbers(500000000, null)).toBe('₹50Cr+');
    expect(budgetRangeFromNumbers(23000000, 31000000)).toBe('');
    expect(budgetRangeFromNumbers(undefined, undefined)).toBe('');
  });
  it('splitName and joinName turn one name into first and last and back', () => {
    expect(splitName('  Asha  ')).toEqual({ firstName: 'Asha', lastName: '' });
    expect(splitName('Asha Kumari Rao')).toEqual({ firstName: 'Asha', lastName: 'Kumari Rao' });
    expect(splitName('')).toEqual({ firstName: '', lastName: '' });
    expect(joinName('Asha', 'Rao')).toBe('Asha Rao');
    expect(joinName('Asha', undefined)).toBe('Asha');
  });
  it('phoneDigits keeps the last 10 digits', () => {
    expect(phoneDigits('+91 98765-43210')).toBe('9876543210');
    expect(phoneDigits('')).toBe('');
  });
  it('leadHasMoreDetails is true only when an optional detail is filled', () => {
    expect(leadHasMoreDetails({ firstName: 'A', phone: '9876543210', requirements: { floor: { preference: 'any' }, facing: 'Any', amenities: [] }, budget: { budgetSource: 'self_funded' } })).toBe(false);
    expect(leadHasMoreDetails({ email: 'a@b.in' })).toBe(true);
    expect(leadHasMoreDetails({ requirements: { timeline: 'immediate' } })).toBe(true);
    expect(leadHasMoreDetails({ enrichment: { sources: { articleUrls: [''] } } })).toBe(false);
    expect(leadHasMoreDetails(null)).toBe(false);
  });
});
