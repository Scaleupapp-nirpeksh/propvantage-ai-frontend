import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import IdentityChecksSettingsPage from './IdentityChecksSettingsPage';
import kycAPI from '../../../services/kycAPI';

jest.mock('../../../services/kycAPI', () => ({
  __esModule: true,
  default: {
    getProvider: jest.fn(),
    saveProvider: jest.fn(),
    testProvider: jest.fn(),
    disconnectProvider: jest.fn(),
    getLog: jest.fn(),
  },
}));
jest.mock('../../../components/common', () => ({
  PageHeader: ({ title }) => <h1>{title}</h1>,
}));

const providers = [
  { id: 'surepass', name: 'Surepass', tried: false, credentialFields: [{ key: 'key', label: 'Your key from Surepass', help: 'From your Surepass dashboard.' }], environments: ['live', 'test'], supports: { pan: true, gstin: true, panAadhaarLink: true } },
  { id: 'signzy', name: 'Signzy', tried: false, credentialFields: [{ key: 'key', label: 'Your key from Signzy', help: '' }], environments: ['live', 'test'], supports: { pan: true, gstin: true, panAadhaarLink: true } },
  { id: 'karza', name: 'Karza', tried: false, credentialFields: [{ key: 'key', label: 'Your key from Karza', help: '' }], environments: ['live', 'test'], supports: { pan: true, gstin: true, panAadhaarLink: false } },
];
const usage = {
  thisMonth: { month: '2026-12', total: 7, byKind: { pan: 5, gstin: 2 } },
  months: [{ month: '2026-12', total: 7, byKind: {} }, { month: '2026-11', total: 3, byKind: {} }],
};
const log = { items: [{ id: '1', at: '2026-12-13T10:00:00.000Z', by: 'Asha Rao', what: 'PAN', number: 'XXXXXX234K', how: 'Surepass', result: 'Checked ✓ name matches', paid: true }], page: 1, pages: 1, total: 1 };

describe('IdentityChecksSettingsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    kycAPI.getLog.mockResolvedValue({ data: { data: log } });
  });

  it('connects a provider with the company\'s own key', async () => {
    kycAPI.getProvider.mockResolvedValue({ data: { data: { connection: null, providers, usage } } });
    kycAPI.saveProvider.mockResolvedValue({ data: { data: { connection: {} } } });
    render(<IdentityChecksSettingsPage />);
    expect(await screen.findByText('Your checking service')).toBeInTheDocument();
    expect(screen.getAllByText(/not yet tried with a real account/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByLabelText(/Signzy/));
    fireEvent.change(screen.getByLabelText('Your key from Signzy'), { target: { value: 'sig-key-1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() => expect(kycAPI.saveProvider).toHaveBeenCalledWith({ provider: 'signzy', environment: 'live', key: 'sig-key-1234' }));
  });

  it('shows the connected service (key hint only), usage this month and every check', async () => {
    kycAPI.getProvider.mockResolvedValue({
      data: { data: { connection: { provider: 'surepass', providerName: 'Surepass', tried: false, environment: 'live', status: 'connected', keyHint: '••••9F3K', lastTestOk: true, lastTestMessage: 'Surepass accepted your key.', lastTestedAt: '2026-12-13T09:00:00.000Z' }, providers, usage } },
    });
    kycAPI.testProvider.mockResolvedValue({ data: { data: { ok: true, message: 'Surepass accepted your key.' } } });
    render(<IdentityChecksSettingsPage />);
    expect(await screen.findByText('••••9F3K')).toBeInTheDocument();
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('November 2026')).toBeInTheDocument();
    expect(await screen.findByText('XXXXXX234K')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Test the connection' }));
    await waitFor(() => expect(kycAPI.testProvider).toHaveBeenCalled());
  });
});
