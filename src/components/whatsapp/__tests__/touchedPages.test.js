// src/components/whatsapp/__tests__/touchedPages.test.js
// The WhatsApp buttons are wired into these screens. Each must still import
// cleanly; the dues list and the channel partner leads list are also rendered.
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { paymentAPI, leadRegistrationsAPI } from '../../../services/api';
import { whatsappAPI } from '../../../services/whatsappApi';
import WhoOwesPage from '../../../pages/payments/WhoOwesPage';
import LeadRegistrationsPage from '../../../pages/leads/LeadRegistrationsPage';

jest.setTimeout(60000);

jest.mock('../../../services/api', () => {
  const actual = jest.requireActual('../../../services/api');
  return {
    ...actual,
    paymentAPI: { ...actual.paymentAPI, getOverduePayments: jest.fn(), getPaymentsDueToday: jest.fn() },
    leadRegistrationsAPI: { list: jest.fn(), decide: jest.fn(), decideProposal: jest.fn() },
  };
});

jest.mock('../../../services/whatsappApi', () => ({
  whatsappAPI: { getReminders: jest.fn(), getOptions: jest.fn(), compose: jest.fn(), log: jest.fn() },
}));

jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({
    isOwner: false,
    permissions: ['payments:view', 'leads:view', 'sales:view'],
    checkPerm: (p) => ['payments:view', 'leads:view', 'sales:view'].includes(p),
    canAccess: { salesPipeline: () => true },
  }),
}));

describe('pages with WhatsApp buttons', () => {
  beforeEach(() => jest.clearAllMocks());

  it('every touched page still imports', () => {
    const modules = [
      require('../../../pages/leads/LeadDetailPage'),
      require('../../../pages/sales/SaleDetailPage'),
      require('../../../pages/payments/OverduePaymentsPage'),
      require('../../../pages/payments/DueTodayPage'),
      require('../../../pages/payments/PaymentPlanPage'),
      require('../../../pages/sales/InvoiceDetailPage'),
      require('../../../pages/channel-partners/ChannelPartnerFormPage'),
      require('../../../pages/channel-partners/CommissionBillsPanel'),
      require('../../../components/leads/DevCommissionInvoiceCard'),
      require('../../../pages/settings/SettingsPage'),
      require('../../../pages/settings/whatsapp/WhatsAppSettingsPage'),
      require('../WhatsAppActivityCard'),
    ];
    modules.forEach((m) => expect(typeof m.default).toBe('function'));
  });

  it('overdue list: a WhatsApp button per buyer and "Remind each on WhatsApp"', async () => {
    paymentAPI.getOverduePayments.mockResolvedValue({
      data: {
        data: {
          customerGroups: [{
            installments: [
              { _id: 'inst-new', sale: 's1', customer: { firstName: 'Rahul', lastName: 'Sharma', phone: '9876543210' }, project: { name: 'Skyline Heights' }, unit: { unitNumber: 'A-1203' }, currentAmount: 50000, paidAmount: 0, currentDueDate: '2026-12-05T00:00:00.000Z', installmentNumber: 4 },
              { _id: 'inst-old', sale: 's1', customer: { firstName: 'Rahul', lastName: 'Sharma', phone: '9876543210' }, project: { name: 'Skyline Heights' }, unit: { unitNumber: 'A-1203' }, currentAmount: 50000, paidAmount: 0, currentDueDate: '2026-11-01T00:00:00.000Z', installmentNumber: 3 },
            ],
          }],
        },
      },
    });
    paymentAPI.getPaymentsDueToday.mockResolvedValue({ data: { data: [] } });
    whatsappAPI.getReminders.mockResolvedValue({ data: { success: true, data: { kind: 'overdue', count: 0, withoutPhone: 0, items: [] } } });
    whatsappAPI.getOptions.mockResolvedValue({ data: { success: true, data: { recipient: { name: 'Rahul Sharma', hasPhone: true, phone: '919876543210', phoneDisplay: '+91 98765 43210' }, templates: [], documents: [] } } });

    render(<MemoryRouter><WhoOwesPage tab="late" /></MemoryRouter>);

    expect(await screen.findByText('Rahul Sharma')).toBeInTheDocument();
    // The row reminds about the oldest instalment still owed.
    fireEvent.click(screen.getByText('Message on WhatsApp').closest('button'));
    await waitFor(() => expect(whatsappAPI.getOptions).toHaveBeenCalledWith('installment', 'inst-old'));
    fireEvent.click(screen.getByLabelText('Close'));

    fireEvent.click(screen.getByText('Remind each on WhatsApp').closest('button'));
    await waitFor(() => expect(whatsappAPI.getReminders).toHaveBeenCalledWith({ kind: 'overdue' }));
    expect(await screen.findByText('No buyer needs a reminder right now.')).toBeInTheDocument();
  });

  it('channel partner leads: after accepting, the channel partner can be messaged on WhatsApp', async () => {
    const lead = { _id: 'lead1', firstName: 'Asha', lastName: 'Rao', phone: '9876500000', cpOrgName: 'Shree Realty', project: { name: 'Skyline Heights' }, createdAt: new Date().toISOString() };
    leadRegistrationsAPI.list.mockResolvedValueOnce({ data: { data: [lead] } }).mockResolvedValue({ data: { data: [] } });
    leadRegistrationsAPI.decide.mockResolvedValue({ data: { success: true } });
    whatsappAPI.getOptions.mockResolvedValue({ data: { success: true, data: { recipient: { name: 'Shree Realty', hasPhone: true, phone: '919800000000', phoneDisplay: '+91 98000 00000' }, templates: [], documents: [] } } });

    render(<MemoryRouter><LeadRegistrationsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByText('Asha Rao'));
    fireEvent.click(screen.getByText('Accept lead').closest('button'));

    expect(await screen.findByText('Decided just now')).toBeInTheDocument();
    expect(screen.getByText('Shree Realty · Accepted')).toBeInTheDocument();
    const buttons = screen.getAllByText('Message on WhatsApp');
    expect(buttons).toHaveLength(2); // in the "Lead accepted" note and in the decided list
    fireEvent.click(buttons[1].closest('button'));
    await waitFor(() => expect(whatsappAPI.getOptions).toHaveBeenCalledWith('cp_registration', 'lead1'));
  });
});
