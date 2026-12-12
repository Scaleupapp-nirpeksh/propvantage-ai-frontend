import React from 'react';
import { render, screen, fireEvent, waitFor, within, configure } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CommissionRecordListPage from './CommissionRecordListPage';
import { channelPartnerAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  channelPartnerAPI: {
    getCommissionRecords: jest.fn(),
    getCommissionRecoveries: jest.fn(),
    markPayoutPaid: jest.fn(),
    recordCommissionRecovery: jest.fn(),
    writeOffCommissionRecovery: jest.fn(),
    editSaleAttribution: jest.fn(),
  },
  devCommissionInvoicesAPI: { list: jest.fn() },
}));
let mockPermissions = [];
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ checkPerm: (p) => mockPermissions.includes(p) }),
}));
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: jest.fn() }) }));
jest.mock('../../components/channel-partners/ChannelPartnerAttributionFields', () => () => null);
jest.mock('./CommissionRulesPanel', () => () => null);

configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(20000);

const record = {
  _id: 'rec1',
  channelPartner: { _id: 'cp1', firmName: 'Shree Realty' },
  sale: { _id: 's1', project: { name: 'Green Park' }, bookingDate: '2026-11-10T00:00:00.000Z', salePrice: 8000000 },
  sharePct: 100,
  status: 'partially_paid',
  rateSource: 'partnership_terms',
  rateUsed: { label: '3% of the booking price, as agreed with this channel partner' },
  payouts: [
    { label: 'Full commission', amount: 100000, paidAmount: 40000, trigger: 'on_booking', status: 'pending', paidOn: '2026-12-01T00:00:00.000Z' },
  ],
  payments: [{ amount: 40000, paidOn: '2026-12-01T00:00:00.000Z', method: 'upi', reference: 'UPI998', payoutIndex: 0 }],
};

const noRateRecord = {
  _id: 'rec2',
  channelPartner: { _id: 'cp1', firmName: 'Shree Realty' },
  sale: { _id: 's2', project: { name: 'Lake View' } },
  sharePct: 100,
  status: 'accrued',
  rateSource: 'none',
  rateUsed: { label: 'No commission rate was found for this booking' },
  payouts: [{ label: 'Full commission', amount: 0, paidAmount: 0, trigger: 'on_booking', status: 'pending' }],
};

const recovery = {
  _id: 'rcv1',
  channelPartner: { _id: 'cp1', firmName: 'Shree Realty' },
  sale: { _id: 's9', project: { name: 'Green Park' }, unit: { unitNumber: 'A-1203' } },
  amount: 50000,
  amountRecovered: 20000,
  outstandingAmount: 30000,
  bookingCancelledAt: '2026-12-05T00:00:00.000Z',
  status: 'to_recover',
  recoveries: [{ amount: 20000, recoveredOn: '2026-12-08T00:00:00.000Z', method: 'bank_transfer', reference: 'UTR555' }],
};

const renderPage = (tab = 'topay') =>
  render(
    <MemoryRouter initialEntries={[`/channel-partners/commission-records?tab=${tab}`]}>
      <CommissionRecordListPage />
    </MemoryRouter>
  );

// The table row that holds this text.
const rowWith = (text) => screen.getAllByRole('row').find((r) => within(r).queryByText(text));

beforeEach(() => {
  jest.clearAllMocks();
  mockPermissions = ['channel_partners:manage_commissions'];
  channelPartnerAPI.getCommissionRecords.mockResolvedValue({ data: { data: [record, noRateRecord] } });
  channelPartnerAPI.getCommissionRecoveries.mockResolvedValue({ data: { data: [recovery] } });
});

describe('Commission: To pay and Paid', () => {
  it('shows a partly paid part with what is paid and what is outstanding, and the rate in words', async () => {
    renderPage();
    expect(await screen.findByText('Partly paid: ₹40,000 paid, ₹60,000 outstanding')).toBeInTheDocument();
    expect(screen.getByText('Commission: 3% of the booking price, as agreed with this channel partner')).toBeInTheDocument();
    // The total to pay counts only what is still outstanding.
    expect(screen.getByText('₹60,000', { selector: 'strong' })).toBeInTheDocument();
    // The warning is driven by the server saying no rate was found.
    expect(screen.getByText(/1 payment shows/)).toBeInTheDocument();
  });

  it('lists the part payment under Paid with how it was paid', async () => {
    renderPage('paid');
    expect(await screen.findByText('UPI · Ref UPI998')).toBeInTheDocument();
    expect(screen.getByText('Partly paid: ₹40,000 paid, ₹60,000 outstanding')).toBeInTheDocument();
  });

  it('Mark paid asks for amount, date, mode and reference, and sends them', async () => {
    channelPartnerAPI.markPayoutPaid.mockResolvedValue({ data: { success: true } });
    renderPage();
    await screen.findByText('Partly paid: ₹40,000 paid, ₹60,000 outstanding');
    const row = rowWith('Partly paid: ₹40,000 paid, ₹60,000 outstanding');
    fireEvent.click(within(row).getByRole('button', { name: 'Mark paid' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(/Amount paid/)).toHaveValue('60000');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Mark paid' }));
    expect(await within(dialog).findByText(/Enter the reference/)).toBeInTheDocument();
    expect(channelPartnerAPI.markPayoutPaid).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/UTR or cheque number/), { target: { value: 'UTR001' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mark paid' }));
    await waitFor(() => expect(channelPartnerAPI.markPayoutPaid).toHaveBeenCalledWith(
      'rec1', 0,
      expect.objectContaining({ amount: 60000, method: 'bank_transfer', reference: 'UTR001', paidAt: expect.any(String) })
    ));
  });
});

describe('Commission: To recover', () => {
  it('lists commission to recover with amounts, date cancelled and status', async () => {
    renderPage('recover');
    expect(await screen.findByText('Unit A-1203 · Green Park')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'To recover (1)' })).toBeInTheDocument();
    const row = rowWith('Unit A-1203 · Green Park');
    expect(within(row).getByText('Shree Realty')).toBeInTheDocument();
    expect(within(row).getByText('₹50,000')).toBeInTheDocument();
    expect(within(row).getByText('₹20,000')).toBeInTheDocument();
    expect(within(row).getByText('₹30,000')).toBeInTheDocument();
    expect(within(row).getByText('Booking cancelled on 5 Dec 2026')).toBeInTheDocument();
    expect(within(row).getByText('To recover')).toBeInTheDocument();
    expect(within(row).getByText('8 Dec 2026 · ₹20,000 · Bank transfer · Ref UTR555')).toBeInTheDocument();
  });

  it('opens on the To recover tab from the link in a notice (?tab=recover)', async () => {
    renderPage('recover');
    expect(await screen.findByRole('tab', { name: 'To recover (1)' })).toHaveAttribute('aria-selected', 'true');
  });

  it('a channel partner removed from a booking is worded as that, with the customer\'s name', async () => {
    channelPartnerAPI.getCommissionRecoveries.mockResolvedValue({ data: { data: [{
      ...recovery,
      cause: 'attribution_removed',
      bookingCancelledAt: null,
      createdAt: '2026-12-09T00:00:00.000Z',
      sale: { ...recovery.sale, lead: { _id: 'l1', firstName: 'Meera', lastName: 'Iyer' } },
    }] } });
    renderPage('recover');
    await screen.findByText('Meera Iyer');
    const row = rowWith('Meera Iyer');
    expect(within(row).getByText('Channel partner removed from this booking on 9 Dec 2026')).toBeInTheDocument();
    expect(within(row).queryByText(/cancelled/i)).not.toBeInTheDocument();
    expect(screen.getByText(/or before the channel partner was\s+removed from the booking/)).toBeInTheDocument();

    fireEvent.click(within(row).getByRole('button', { name: 'Record recovery' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/for a booking they were removed from/)).toBeInTheDocument();
  });

  it('Record recovery starts from the outstanding amount and sends amount, date, mode and reference', async () => {
    channelPartnerAPI.recordCommissionRecovery.mockResolvedValue({ data: { success: true } });
    renderPage('recover');
    fireEvent.click(await screen.findByRole('button', { name: 'Record recovery' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(/Amount recovered/)).toHaveValue('30000');
    fireEvent.change(within(dialog).getByLabelText(/Amount recovered/), { target: { value: '10000' } });
    fireEvent.change(within(dialog).getByLabelText(/UTR or cheque number/), { target: { value: 'UTR900' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save recovery' }));

    await waitFor(() => expect(channelPartnerAPI.recordCommissionRecovery).toHaveBeenCalledWith(
      'rcv1',
      expect.objectContaining({ amount: 10000, method: 'bank_transfer', reference: 'UTR900', recoveredOn: expect.any(String) })
    ));
  });

  it('hides Write off from people who may not write off', async () => {
    renderPage('recover');
    await screen.findByRole('button', { name: 'Record recovery' });
    expect(screen.queryByRole('button', { name: 'Write off' })).not.toBeInTheDocument();
  });

  it('Write off needs a reason and sends it', async () => {
    mockPermissions = ['channel_partners:manage_commissions', 'channel_partners:write_off_commission_recovery'];
    channelPartnerAPI.writeOffCommissionRecovery.mockResolvedValue({ data: { success: true } });
    renderPage('recover');
    fireEvent.click(await screen.findByRole('button', { name: 'Write off' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Write off amount' }));
    expect(await within(dialog).findByText('Write why this amount is being written off.')).toBeInTheDocument();
    expect(channelPartnerAPI.writeOffCommissionRecovery).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Firm has closed down' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Write off amount' }));
    await waitFor(() => expect(channelPartnerAPI.writeOffCommissionRecovery).toHaveBeenCalledWith(
      'rcv1', { reason: 'Firm has closed down' }
    ));
  });
});
