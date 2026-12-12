import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CommissionBillsPanel from './CommissionBillsPanel';
import { devCommissionInvoicesAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  devCommissionInvoicesAPI: { approve: jest.fn(), reject: jest.fn(), recordPayment: jest.fn() },
}));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ checkPerm: () => true }),
}));

const bill = {
  _id: 'inv1',
  invoiceNumber: 'CP-INV-2026-27-0001',
  status: 'approved',
  cpOrg: { name: 'Shree Realty' },
  cpParty: { bankAccountName: 'Shree Realty', bankAccountNumber: 'XXXXXXXX9012', bankIfsc: 'HDFC0001234', bankName: 'HDFC Bank' },
  payoutDetailsHidden: true,
  lead: { firstName: 'Asha', lastName: 'Rao' },
  netPayable: 100000,
  baseAmount: 90000,
  gstAmount: 16200,
  tdsAmount: 6200,
  paymentStatus: 'partly_paid',
  amountPaid: 40000,
  outstandingAmount: 60000,
  payments: [{ amount: 40000, paidAt: '2026-12-01T00:00:00.000Z', method: 'cheque', reference: 'CHQ0042' }],
};

describe('CommissionBillsPanel', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows a partly paid invoice with what is paid, what is outstanding and each payment', () => {
    render(<CommissionBillsPanel bills={[bill]} onChanged={jest.fn()} />);
    expect(screen.getByText('Partly paid: ₹40,000 paid, ₹60,000 outstanding')).toBeInTheDocument();
    expect(screen.getByText('1 Dec 2026 · ₹40,000 · Cheque · Ref CHQ0042')).toBeInTheDocument();
    expect(screen.getByText(/settles\s+that invoice's share of the commission/)).toBeInTheDocument();
  });

  it('enters a payment starting from the outstanding amount and needs a reference', async () => {
    devCommissionInvoicesAPI.recordPayment.mockResolvedValue({ data: { success: true } });
    const onChanged = jest.fn();
    render(<CommissionBillsPanel bills={[bill]} onChanged={onChanged} />);

    fireEvent.click(screen.getByRole('button', { name: 'Enter payment' }));
    expect(await screen.findByLabelText(/Amount paid/)).toHaveValue('60000');
    // Bank details are shown as they arrive, with a line saying who sees them in full.
    expect(screen.getByText(/A\/c XXXXXXXX9012/)).toBeInTheDocument();
    expect(screen.getByText('The bank account number, PAN and GSTIN are shown in part. People who handle commission payments see them in full.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
    expect(await screen.findByText(/Enter the reference/)).toBeInTheDocument();
    expect(devCommissionInvoicesAPI.recordPayment).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/UTR or cheque number/), { target: { value: 'UTR777' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
    await waitFor(() => expect(devCommissionInvoicesAPI.recordPayment).toHaveBeenCalledWith(
      'inv1',
      expect.objectContaining({ amount: 60000, method: 'bank_transfer', reference: 'UTR777', paidAt: expect.any(String) })
    ));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });
});
