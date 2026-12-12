import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CommissionPaymentDialog, { todayForDateField } from './CommissionPaymentDialog';

const renderDialog = (props = {}) => {
  const onSave = props.onSave || jest.fn().mockResolvedValue();
  const onClose = jest.fn();
  render(
    <CommissionPaymentDialog
      open
      title="Enter payment"
      outstanding={60000}
      onSave={onSave}
      onClose={onClose}
      {...props}
    />
  );
  return { onSave, onClose };
};

describe('CommissionPaymentDialog', () => {
  it('starts with the outstanding amount, today and bank transfer', () => {
    renderDialog();
    expect(screen.getByLabelText(/Amount paid/)).toHaveValue('60000');
    expect(screen.getByLabelText(/Payment date/)).toHaveValue(todayForDateField());
    expect(screen.getByText('Bank transfer')).toBeInTheDocument();
    expect(screen.getByText(/Outstanding is ₹60,000/)).toBeInTheDocument();
  });

  it('does not save without a reference', async () => {
    const { onSave } = renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
    expect(await screen.findByText(/Enter the reference: the UTR, cheque number or receipt number/)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('does not save more than what is outstanding', async () => {
    const { onSave } = renderDialog();
    fireEvent.change(screen.getByLabelText(/Amount paid/), { target: { value: '70000' } });
    fireEvent.change(screen.getByLabelText(/UTR or cheque number/), { target: { value: 'UTR123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
    expect(await screen.findByText(/cannot be more than what is outstanding/)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves a part payment with amount, date, mode and reference', async () => {
    const { onSave } = renderDialog();
    fireEvent.change(screen.getByLabelText(/Amount paid/), { target: { value: '25,000' } });
    fireEvent.change(screen.getByLabelText(/UTR or cheque number/), { target: { value: '  UTR123  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({
      amount: 25000,
      date: todayForDateField(),
      method: 'bank_transfer',
      reference: 'UTR123',
    }));
  });

  it("shows the server's reason when the payment is refused", async () => {
    const refusal = {
      response: {
        status: 409,
        data: { message: 'The channel partner has an invoice for this commission. Record the payment on that invoice so it is not paid twice.' },
      },
    };
    renderDialog({ onSave: jest.fn().mockRejectedValue(refusal) });
    fireEvent.change(screen.getByLabelText(/UTR or cheque number/), { target: { value: 'UTR123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save payment' }));
    expect(await screen.findByText(/Record the payment on that invoice so it is not paid twice/)).toBeInTheDocument();
  });
});
