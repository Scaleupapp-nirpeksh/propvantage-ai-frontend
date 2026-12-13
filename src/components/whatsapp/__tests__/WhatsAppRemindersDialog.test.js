// src/components/whatsapp/__tests__/WhatsAppRemindersDialog.test.js
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import WhatsAppRemindersDialog from '../WhatsAppRemindersDialog';
import { whatsappAPI } from '../../../services/whatsappApi';

jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ isOwner: true, permissions: [], checkPerm: () => true }),
}));

jest.mock('../../../services/whatsappApi', () => ({
  whatsappAPI: { getReminders: jest.fn(), log: jest.fn() },
}));

jest.setTimeout(30000);

const item = (n, extra = {}) => ({
  installmentId: `inst${n}`,
  saleId: `sale${n}`,
  leadId: `lead${n}`,
  buyerName: `Buyer ${['One', 'Two', 'Three'][n - 1]}`,
  project: 'Skyline Heights',
  unit: `A-10${n}`,
  instalment: 'On completion of 5th slab',
  amount: 250000,
  amountText: '₹2,50,000',
  dueDate: '2026-12-01T00:00:00.000Z',
  daysOverdue: 12,
  phone: `91987654321${n}`,
  phoneDisplay: `+91 98765 4321${n}`,
  hasPhone: true,
  text: `Dear buyer ${n}, your instalment is overdue.`,
  lastPreparedAt: null,
  ...extra,
});

const answer = {
  kind: 'overdue',
  templateKey: 'payment_overdue',
  language: 'en',
  count: 3,
  withoutPhone: 1,
  items: [
    item(1),
    item(2, { phone: null, phoneDisplay: null, hasPhone: false }),
    item(3),
  ],
};

describe('WhatsAppRemindersDialog', () => {
  const realOpen = window.open;
  beforeEach(() => {
    jest.clearAllMocks();
    window.open = jest.fn();
    whatsappAPI.getReminders.mockResolvedValue({ data: { success: true, data: answer } });
    whatsappAPI.log.mockResolvedValue({ data: { success: true, data: { logId: 'l' } } });
  });
  afterAll(() => { window.open = realOpen; });

  it('walks buyer by buyer: open WhatsApp with the edited text, then next; buyers without a phone are skipped', async () => {
    render(<WhatsAppRemindersDialog open kind="overdue" onClose={jest.fn()} />);

    await waitFor(() => expect(whatsappAPI.getReminders).toHaveBeenCalledWith({ kind: 'overdue' }));
    expect(await screen.findByText('Buyer 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Buyer One')).toBeInTheDocument();
    expect(screen.getByText('₹2,50,000')).toBeInTheDocument();
    expect(screen.getByText('1 buyer has no phone number and will be skipped.')).toBeInTheDocument();

    const box = screen.getByLabelText('Message');
    expect(box).toHaveValue('Dear buyer 1, your instalment is overdue.');
    fireEvent.change(box, { target: { value: 'Dear Buyer One, a gentle reminder.' } });

    const next = screen.getByRole('button', { name: /Next buyer/ });
    expect(next).toHaveAttribute('data-highlight', 'false');

    fireEvent.click(screen.getByRole('button', { name: /^Open WhatsApp$/ }));
    expect(window.open).toHaveBeenCalledWith(
      `https://wa.me/919876543211?text=${encodeURIComponent('Dear Buyer One, a gentle reminder.')}`,
      '_blank',
      'noopener,noreferrer'
    );
    await waitFor(() => expect(whatsappAPI.log).toHaveBeenCalledWith({
      type: 'installment',
      id: 'inst1',
      templateKey: 'payment_overdue',
      language: 'en',
      text: 'Dear Buyer One, a gentle reminder.',
      method: 'text',
      bulk: true,
    }));
    expect(screen.getByText(/WhatsApp is open. Press Send there/)).toBeInTheDocument();

    // Coming back to this tab points the person to "Next buyer".
    act(() => { window.dispatchEvent(new Event('focus')); });
    expect(screen.getByRole('button', { name: /Next buyer/ })).toHaveAttribute('data-highlight', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Next buyer/ }));
    expect(screen.getByText('Buyer 2 of 3')).toBeInTheDocument();
    expect(screen.getByText('Buyer Two')).toBeInTheDocument();
    expect(screen.getByText('No phone number — skip')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Open WhatsApp/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Message')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByText('Buyer 3 of 3')).toBeInTheDocument();
    expect(screen.getByText('Buyer Three')).toBeInTheDocument();
    expect(screen.getByLabelText('Message')).toHaveValue('Dear buyer 3, your instalment is overdue.');

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByText('All done')).toBeInTheDocument();
    expect(screen.getByText(/You prepared 1 WhatsApp reminder\./)).toBeInTheDocument();
    expect(whatsappAPI.log).toHaveBeenCalledTimes(1);
  });

  it('asks for the due list on the due tab and says so when nobody needs a reminder', async () => {
    whatsappAPI.getReminders.mockResolvedValue({ data: { success: true, data: { ...answer, kind: 'due', count: 0, withoutPhone: 0, items: [] } } });
    render(<WhatsAppRemindersDialog open kind="due" onClose={jest.fn()} />);
    await waitFor(() => expect(whatsappAPI.getReminders).toHaveBeenCalledWith({ kind: 'due' }));
    expect(await screen.findByText('No buyer needs a reminder right now.')).toBeInTheDocument();
  });
});
