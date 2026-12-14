import { duplicateOfError, duplicatePaymentQuestion, recordPaymentConfirmingDuplicates } from './duplicatePayment';

const dupError = () => {
  const err = new Error('Request failed with status code 409');
  err.response = {
    status: 409,
    data: {
      success: false,
      code: 'POSSIBLE_DUPLICATE_PAYMENT',
      message: 'This payment looks already recorded.',
      duplicateOf: { transactionNumber: 'PAY-0042', amount: 250000, paymentDate: '2026-12-10T00:00:00.000Z', paymentMethod: 'upi' },
    },
  };
  return err;
};

describe('recording a payment the server thinks is already recorded', () => {
  test('the question names the amount in rupees, the date and the receipt', () => {
    const q = duplicatePaymentQuestion(dupError().response.data.duplicateOf);
    expect(q).toMatch(/^This looks like a payment already recorded \(₹2,50,000 on .+, receipt PAY-0042\)\. Record it again\?$/);
  });

  test('on yes, the same body is sent again with allowDuplicate: true', async () => {
    const send = jest.fn().mockRejectedValueOnce(dupError()).mockResolvedValueOnce({ data: { data: { _id: 't2' } } });
    const confirm = jest.fn().mockResolvedValue(true);
    const body = { sale: 's1', amount: 250000, paymentMethod: 'upi' };
    const res = await recordPaymentConfirmingDuplicates(send, body, confirm);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenNthCalledWith(2, { ...body, allowDuplicate: true });
    expect(res.data.data._id).toBe('t2');
  });

  test('on no, nothing more is sent', async () => {
    const send = jest.fn().mockRejectedValueOnce(dupError());
    const res = await recordPaymentConfirmingDuplicates(send, { sale: 's1' }, async () => false);
    expect(res).toBeNull();
    expect(send).toHaveBeenCalledTimes(1);
  });

  test('other errors are passed on, unasked', async () => {
    const err = new Error('bad'); err.response = { status: 400, data: { message: 'Amount is required' } };
    const confirm = jest.fn();
    await expect(recordPaymentConfirmingDuplicates(jest.fn().mockRejectedValue(err), {}, confirm)).rejects.toBe(err);
    expect(confirm).not.toHaveBeenCalled();
    expect(duplicateOfError(err)).toBeNull();
  });
});
