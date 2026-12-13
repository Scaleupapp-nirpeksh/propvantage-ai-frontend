// src/pages/settings/tally/TallyPage.test.js
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { tallyAPI } from '../../../services/api';
import { downloadFromApi } from '../../../utils/downloadFile';
import TallyPage from './TallyPage';

jest.mock('../../../services/api', () => ({
  tallyAPI: {
    getSettings: jest.fn(),
    saveSettings: jest.fn(),
    preview: jest.fn(),
    makeFile: jest.fn(),
    listFiles: jest.fn(),
    downloadFile: jest.fn(),
    sendAgain: jest.fn(),
    getAttention: jest.fn(),
    markFixed: jest.fn(),
    compare: jest.fn(),
  },
}));

jest.mock('../../../utils/downloadFile', () => ({
  downloadFromApi: jest.fn(() => Promise.resolve('file.xml')),
  blobErrorMessage: jest.fn(() => Promise.resolve('failed')),
}));

const mockAuth = { isOwner: false, checkPerm: (p) => p === 'accounting:tally' };
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => mockAuth }));

const mockSnack = jest.fn();
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mockSnack }) }));

const GUIDE = {
  warning: 'Take a backup of your Tally company before you import anything.',
  steps: [{ title: 'Bring in buyers first', detail: 'Gateway of Tally, Import, Masters.' }],
};

const SETTINGS = {
  buyerGroup: 'Sundry Debtors', partnerGroup: 'Sundry Creditors', salesLedger: 'Sales - Flats', cgstLedger: '', sgstLedger: '', igstLedger: '',
  roundOffLedger: '', bankLedger: 'HDFC Bank', cashLedger: '', projectBankLedgers: [], commissionExpenseLedger: '', tdsLedger: '',
  commissionGstLedger: '', commissionBankLedger: '', voucherTypes: { sales: 'Sales', journal: 'Journal', receipt: 'Receipt', payment: 'Payment' },
  bookingVoucher: 'sales', include: { buyers: true, sales: true, receipts: true, commission: false }, billWise: true, bankDetails: false,
};

const settingsReply = (over = {}) => ({
  data: { data: { settings: SETTINGS, savedAt: '2024-12-01T00:00:00Z', problems: [], guide: GUIDE, projects: [{ id: 'p1', name: 'Skyline' }], ...over } },
});

const renderPage = () => render(<MemoryRouter><TallyPage /></MemoryRouter>);

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.isOwner = false;
  mockAuth.checkPerm = (p) => p === 'accounting:tally';
  tallyAPI.getSettings.mockResolvedValue(settingsReply());
  tallyAPI.listFiles.mockResolvedValue({ data: { data: [] } });
  tallyAPI.getAttention.mockResolvedValue({ data: { data: [] } });
});

describe('TallyPage', () => {
  it('stays closed without the Tally permission', async () => {
    mockAuth.checkPerm = () => false;
    renderPage();
    expect(await screen.findByText(/Only the owner, or a role allowed to use Tally files/)).toBeInTheDocument();
    expect(tallyAPI.getSettings).not.toHaveBeenCalled();
  });

  it('starts on "Your Tally names" the first time and saves the names', async () => {
    tallyAPI.getSettings.mockResolvedValue(settingsReply({
      savedAt: null, settings: { ...SETTINGS, salesLedger: '', bankLedger: '' }, problems: ['Fill in your sales ledger name.'],
    }));
    tallyAPI.saveSettings.mockResolvedValue({ data: { data: { settings: SETTINGS, savedAt: 'now', problems: [], guide: GUIDE }, message: 'Your Tally names are saved.' } });
    renderPage();
    const sales = await screen.findByLabelText(/Sales ledger/);
    fireEvent.change(sales, { target: { value: 'Sales - Flats' } });
    fireEvent.change(screen.getByLabelText(/Bank ledger for buyer payments/), { target: { value: 'HDFC Bank' } });
    fireEvent.change(screen.getByLabelText('Skyline'), { target: { value: 'ICICI RERA Skyline' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save my Tally names' }));
    await waitFor(() => expect(tallyAPI.saveSettings).toHaveBeenCalled());
    const sent = tallyAPI.saveSettings.mock.calls[0][0];
    expect(sent).toMatchObject({ salesLedger: 'Sales - Flats', bankLedger: 'HDFC Bank', projectBankLedgers: [{ project: 'p1', ledger: 'ICICI RERA Skyline' }] });
    expect(await screen.findByRole('button', { name: 'See what will be sent' })).toBeInTheDocument();
  });

  it('shows what will be sent, makes the file, and offers the two files in order with the backup warning', async () => {
    tallyAPI.preview.mockResolvedValue({
      data: {
        data: {
          period: { from: '2024-12-01', to: '2024-12-31' }, everything: false, problems: [],
          counts: {
            buyers: { total: 2, new: 2, changed: 0, again: 0 }, receipts: { total: 2, new: 1, changed: 1, again: 0, amountPaise: 35000000 },
            masters: 2, vouchers: 2, alreadySent: 3, heldBack: 1, attention: 0,
          },
          items: [{ kind: 'receipt', key: 't1', label: 'Payment TXN-1 — Rohan Shah', date: '20241205', amountPaise: 25000000, state: 'changed' }],
          moreItems: 0,
          heldBack: [{ kind: 'receipt', key: 't2', label: 'Payment TXN-2 — Rohan Shah', reason: 'This is a cash payment and your Cash ledger name is not filled in.', date: '20241206', amountPaise: 5000000 }],
          attention: [],
        },
      },
    });
    tallyAPI.makeFile.mockResolvedValue({
      data: { data: { id: 'e1', from: '2024-12-01', to: '2024-12-31', files: { masters: true, vouchers: true }, counts: {}, status: 'made' }, message: 'Your Tally file is ready.' },
    });
    tallyAPI.downloadFile.mockReturnValue('request');
    renderPage();

    expect(await screen.findByText(/First, take a backup/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'See what will be sent' }));
    expect(await screen.findByText('Payments received')).toBeInTheDocument();
    expect(screen.getByText('1 new, 1 changed · ₹3,50,000')).toBeInTheDocument();
    expect(screen.getByText(/3 items were sent to Tally before and have not changed/)).toBeInTheDocument();
    expect(screen.getByText(/cash payment and your Cash ledger name is not filled in/)).toBeInTheDocument();
    expect(screen.getByText('Changed since sent')).toBeInTheDocument();
    expect(tallyAPI.preview).toHaveBeenCalledWith(expect.objectContaining({ everything: false, project: null }));

    fireEvent.click(screen.getByRole('button', { name: 'Make the Tally file' }));
    expect(await screen.findByText('Your Tally file is ready')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Step 1 · Buyers file/ }));
    await waitFor(() => expect(downloadFromApi).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('button', { name: /Step 2 · Entries file/ })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /Step 2 · Entries file/ }));
    await waitFor(() => expect(downloadFromApi).toHaveBeenCalledTimes(2));
    expect(tallyAPI.downloadFile).toHaveBeenCalledWith('e1', 'masters');
    expect(tallyAPI.downloadFile).toHaveBeenCalledWith('e1', 'vouchers');
  });

  it('lists entries to fix by hand in Tally, and earlier files that can be sent again', async () => {
    tallyAPI.getAttention.mockResolvedValue({ data: { data: [{ id: 'a1', kind: 'receipt', todo: 'Cancel the receipt Payment TXN-4 in Tally.', reason: 'This payment bounced in PropVantage after it was sent.', sentAt: '2024-12-08T10:00:00Z' }] } });
    tallyAPI.listFiles.mockResolvedValue({ data: { data: [{ id: 'e1', from: '2024-12-01', to: '2024-12-31', createdAt: '2024-12-08T10:00:00Z', createdByName: 'Meena', counts: { masters: 2, vouchers: 5 }, files: { masters: true, vouchers: true }, status: 'made' }] } });
    tallyAPI.markFixed.mockResolvedValue({ data: { data: {} } });
    tallyAPI.sendAgain.mockResolvedValue({ data: { message: '7 items will come again in your next Tally file.' } });
    renderPage();

    expect(await screen.findByText('Cancel the receipt Payment TXN-4 in Tally.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fixed in Tally' }));
    await waitFor(() => expect(tallyAPI.markFixed).toHaveBeenCalledWith('a1'));
    await waitFor(() => expect(screen.queryByText('Cancel the receipt Payment TXN-4 in Tally.')).not.toBeInTheDocument());

    expect(screen.getByText('Sent to Tally on 8 Dec 2024')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send these again' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send again next time' }));
    await waitFor(() => expect(tallyAPI.sendAgain).toHaveBeenCalledWith('e1'));
  });

  it('compares a file from Tally and shows the differences per buyer in plain words', async () => {
    tallyAPI.compare.mockResolvedValue({
      data: {
        data: {
          headline: '2 differences found across 1 buyer.',
          summary: { matched: 1, dateDiffers: 0, amountDiffers: 1, onlyInPropVantage: 1, onlyInTally: 0, pvTotalPaise: 45000000, tallyTotalPaise: 40500000 },
          buyers: [{
            key: 'sale:s1', saleId: 's1', name: 'Rohan Shah - B-602 Skyline', pvTotalPaise: 45000000, tallyTotalPaise: 40500000, differencePaise: 4500000, problems: 2,
            items: [
              { status: 'amount_differs', words: 'Payment (UTR111) on 5 Dec 2024: PropVantage has ₹2,50,000, Tally has ₹2,05,000.' },
              { status: 'only_pv', words: '₹1,00,000 received on 7 Dec 2024 is in PropVantage but not in Tally.' },
            ],
          }],
          file: { receipts: 2 }, period: { from: '2024-12-01', to: '2024-12-31' }, scopeWords: 'All buyer payments in this period.', noReceipts: false,
        },
      },
    });
    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Check against Tally' }));
    const file = new File(['<ENVELOPE/>'], 'DayBook.xml', { type: 'text/xml' });
    fireEvent.change(screen.getByTestId('tally-file-input'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    expect(await screen.findByText('2 differences found across 1 buyer.')).toBeInTheDocument();
    expect(screen.getByText('Payment (UTR111) on 5 Dec 2024: PropVantage has ₹2,50,000, Tally has ₹2,05,000.')).toBeInTheDocument();
    expect(screen.getByText('₹1,00,000 received on 7 Dec 2024 is in PropVantage but not in Tally.')).toBeInTheDocument();
    const sent = tallyAPI.compare.mock.calls[0][0];
    expect(sent.get('file').name).toBe('DayBook.xml');
    expect(sent.get('from')).toBeNull();
  });
});
