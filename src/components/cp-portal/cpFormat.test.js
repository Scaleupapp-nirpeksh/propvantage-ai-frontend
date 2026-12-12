import {
  devTotals, partPaidAmount, invoiceMoney, invoiceChip, partPaidLine,
} from './cpFormat';

describe('developer commission totals', () => {
  test('a part paid in full counts in full', () => {
    expect(partPaidAmount({ amount: 50000, status: 'paid', paidAmount: 0 })).toBe(50000);
  });

  test('a part paid in part counts what was paid, not zero', () => {
    expect(partPaidAmount({ amount: 50000, status: 'pending', paidAmount: 20000 })).toBe(20000);
  });

  test('a part with nothing paid counts nothing', () => {
    expect(partPaidAmount({ amount: 50000, status: 'pending' })).toBe(0);
    expect(partPaidAmount(null)).toBe(0);
  });

  test('totals add paidAmount across parts and records', () => {
    const records = [
      {
        grossAmount: 300000,
        payouts: [
          { amount: 100000, status: 'paid', paidAmount: 100000 },
          { amount: 100000, status: 'pending', paidAmount: 40000 },
          { amount: 85000, status: 'pending', paidAmount: 0 },
        ],
      },
      { grossAmount: 100000, payouts: [{ amount: 95000, status: 'pending', paidAmount: 5000 }] },
    ];
    expect(devTotals(records)).toEqual({ expected: 400000, paid: 145000, count: 2 });
  });

  test('no records gives zeros', () => {
    expect(devTotals(undefined)).toEqual({ expected: 0, paid: 0, count: 0 });
  });
});

describe('invoice payments', () => {
  const partly = {
    status: 'approved', netPayable: 113000, amountPaid: 50000, outstandingAmount: 63000,
    paymentStatus: 'partly_paid', currency: 'INR',
  };

  test('partly paid invoice says what came and what is still to come', () => {
    expect(invoiceMoney(partly)).toMatchObject({ paid: 50000, outstanding: 63000, partlyPaid: true });
    expect(partPaidLine(partly)).toBe('Partly paid: ₹50,000 received, ₹63,000 still to come');
    expect(invoiceChip(partly)).toEqual({ label: 'Partly paid', color: 'warning' });
  });

  test('an unpaid or fully paid invoice has no part-paid line', () => {
    expect(partPaidLine({ status: 'approved', netPayable: 1000, amountPaid: 0, outstandingAmount: 1000, paymentStatus: 'unpaid' })).toBe('');
    expect(partPaidLine({ status: 'paid', netPayable: 1000, amountPaid: 1000, outstandingAmount: 0, paymentStatus: 'paid' })).toBe('');
    expect(invoiceChip({ status: 'paid', paymentStatus: 'paid' })).toEqual({ label: 'Paid', color: 'success' });
  });

  test('an older reply without the new fields is read from the status', () => {
    expect(invoiceMoney({ status: 'paid', netPayable: 1000 })).toMatchObject({ paid: 1000, outstanding: 0, paymentStatus: 'paid' });
    expect(invoiceMoney({ status: 'submitted', netPayable: 1000 })).toMatchObject({ paid: 0, outstanding: 1000, paymentStatus: 'unpaid' });
    expect(invoiceMoney({ status: 'cancelled', netPayable: 1000 })).toMatchObject({ outstanding: 0, partlyPaid: false });
  });
});
