import { unpaidInOrder, splitOldestFirst, coverageSentence } from './PaymentEntryForm';
import { groupByBooking, totalOf } from './whoOwesData';

const inst = (n, due, pending, status = 'pending') => ({
  _id: `i${n}`,
  installmentNumber: n,
  currentDueDate: due,
  currentAmount: 100000,
  pendingAmount: pending,
  status,
});

describe('filling instalments oldest first', () => {
  const plan = [
    inst(4, '2026-04-01', 100000),
    inst(1, '2026-01-01', 0, 'paid'),
    inst(3, '2026-03-01', 100000, 'overdue'),
    inst(2, '2026-02-01', 40000, 'partially_paid'),
    inst(5, '2026-05-01', 100000, 'waived'),
  ];

  test('leaves out paid and waived instalments and sorts by due date', () => {
    expect(unpaidInOrder(plan).map((i) => i.installmentNumber)).toEqual([2, 3, 4]);
  });

  test('says which instalments an amount pays', () => {
    const { parts, extra } = splitOldestFirst(unpaidInOrder(plan), 190000);
    expect(parts.map((p) => [p.inst.installmentNumber, p.amount, p.full])).toEqual([
      [2, 40000, true],
      [3, 100000, true],
      [4, 50000, false],
    ]);
    expect(extra).toBe(0);
    expect(coverageSentence(parts)).toBe('This pays instalments 2 and 3 and part of instalment 4.');
  });

  test('one full and one part', () => {
    const { parts } = splitOldestFirst(unpaidInOrder([inst(3, '2026-03-01', 100000), inst(4, '2026-04-01', 100000)]), 150000);
    expect(coverageSentence(parts)).toBe('This pays instalment 3 and part of instalment 4.');
  });

  test('reports money beyond what is owed', () => {
    const { parts, extra } = splitOldestFirst(unpaidInOrder(plan), 250000);
    expect(parts).toHaveLength(3);
    expect(extra).toBe(10000);
  });
});

describe('outstanding dues rows', () => {
  test('one row per booking with the total still to pay', () => {
    const customer = { firstName: 'Asha', lastName: 'Rao', phone: '9876543210' };
    const rows = groupByBooking([
      { _id: 'a', sale: 's1', customer, project: { name: 'Skyline' }, pendingAmount: 5000, currentDueDate: '2026-01-10' },
      { _id: 'b', sale: 's1', customer, project: { name: 'Skyline' }, pendingAmount: 7000, currentDueDate: '2026-01-01' },
      { _id: 'c', sale: 's2', customer, project: { name: 'Lakeview' }, pendingAmount: 0, currentDueDate: '2026-01-01' },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ saleId: 's1', name: 'Asha Rao', amount: 12000, oldestDue: '2026-01-01' });
    expect(rows[0].installments).toHaveLength(2);
    expect(totalOf(rows)).toBe(12000);
  });
});
