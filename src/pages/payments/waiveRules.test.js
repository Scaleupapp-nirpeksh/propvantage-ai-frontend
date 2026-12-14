import { showWaiveButton, isOpenInstallment, WAIVE_PERMISSION } from './waiveRules';

describe('the Waive button', () => {
  test('shows on every open instalment for someone with payments:waive', () => {
    for (const status of ['pending', 'due', 'overdue', 'partially_paid']) {
      // canBeWaived from the server no longer decides it
      expect(showWaiveButton({ status, canBeWaived: false }, true)).toBe(true);
    }
  });

  test('does not show on paid, waived or cancelled instalments', () => {
    for (const status of ['paid', 'waived', 'cancelled']) {
      expect(showWaiveButton({ status, canBeWaived: true }, true)).toBe(false);
      expect(isOpenInstallment({ status })).toBe(false);
    }
  });

  test('does not show for someone without the permission', () => {
    expect(showWaiveButton({ status: 'overdue', canBeWaived: true }, false)).toBe(false);
    expect(WAIVE_PERMISSION).toBe('payments:waive');
  });
});
