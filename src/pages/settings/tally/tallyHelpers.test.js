// src/pages/settings/tally/tallyHelpers.test.js
import { rupees, dayWords, defaultPeriod, countTiles, setIn, withProjectBank, projectBankMap } from './tallyHelpers';

describe('tally helpers', () => {
  it('writes paise as Indian rupees', () => {
    expect(rupees(12345650)).toBe('₹1,23,456.50');
    expect(rupees(100)).toBe('₹1');
    expect(rupees(-5000)).toBe('-₹50');
  });

  it('writes dates in words from either date form', () => {
    expect(dayWords('20241205')).toBe('5 Dec 2024');
    expect(dayWords('2024-04-01')).toBe('1 Apr 2024');
    expect(dayWords('')).toBe('');
  });

  it('starts the period on the first of this month', () => {
    expect(defaultPeriod(new Date(2024, 11, 13))).toEqual({ from: '2024-12-01', to: '2024-12-13' });
  });

  it('builds summary tiles only for what is in the file', () => {
    const tiles = countTiles({ buyers: { total: 2, new: 2 }, receipts: { total: 3, new: 2, changed: 1, amountPaise: 100000 }, sales: { total: 0 } });
    expect(tiles.map((t) => t.title)).toEqual(['Buyers', 'Payments received']);
    expect(tiles[0].note).toBe('2 new');
    expect(tiles[1].note).toBe('2 new, 1 changed · ₹1,000');
  });

  it('edits settings without touching the rest', () => {
    const s = { voucherTypes: { sales: 'Sales', receipt: 'Receipt' }, bankLedger: 'A' };
    expect(setIn(s, ['voucherTypes', 'receipt'], 'Bank Receipt')).toEqual({ voucherTypes: { sales: 'Sales', receipt: 'Bank Receipt' }, bankLedger: 'A' });
    const withBank = withProjectBank(s, 'p1', 'ICICI');
    expect(withBank.projectBankLedgers).toEqual([{ project: 'p1', ledger: 'ICICI' }]);
    expect(projectBankMap(withProjectBank(withBank, 'p1', ''))).toEqual({});
  });
});
