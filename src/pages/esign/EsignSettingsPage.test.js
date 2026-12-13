import React from 'react';
import { render, screen, fireEvent, waitFor, within, configure } from '@testing-library/react';
import EsignSettingsPage from './EsignSettingsPage';
import { esignAPI } from '../../services/esignAPI';

jest.mock('../../services/esignAPI', () => ({
  esignAPI: {
    getProvider: jest.fn(), getOptions: jest.fn(), connectProvider: jest.fn(), testProvider: jest.fn(),
    saveProviderSettings: jest.fn(), newProviderAddress: jest.fn(), disconnectProvider: jest.fn(), getProviderUpdates: jest.fn(),
  },
}));
let mockAuth;
jest.mock('../../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: jest.fn() }) }));

const providers = [
  {
    id: 'leegality', name: 'Leegality', description: 'Aadhaar e-sign and e-stamp through your own Leegality account.', verified: false,
    signMethods: ['aadhaar', 'dsc', 'virtual'], supportsStamp: true, callbackHelp: 'Paste this private address in Leegality.',
    credentialFields: [
      { key: 'authToken', label: 'Your key from Leegality (Auth token)', help: 'Leegality dashboard → API settings.', secret: true, required: true },
      { key: 'privateSalt', label: 'Private salt from Leegality', help: 'Optional.', secret: true, required: false },
      { key: 'profileId', label: 'Workflow id (profile id)', help: 'The Leegality workflow to use.', secret: false, required: true },
    ],
  },
  {
    id: 'digio', name: 'Digio', description: 'Aadhaar e-sign through your own Digio account.', verified: false,
    signMethods: ['aadhaar'], supportsStamp: true, callbackHelp: 'Paste this in Digio.',
    credentialFields: [{ key: 'clientId', label: 'Your client id from Digio', help: '', secret: true, required: true }],
  },
];

const connection = {
  id: 'c1', provider: 'leegality', providerName: 'Leegality', verified: false, mode: 'sandbox', status: 'connected', credentialHint: '1234',
  defaults: { signMethod: 'aadhaar', stampState: 'Maharashtra', stampSeries: '', profileId: 'wf1' },
  callbackUrl: 'https://api.example.com/api/public/esign/callback/secret-address', callbackIssuedAt: '2026-12-12T05:00:00.000Z',
  callbackHelp: 'Paste this private address in Leegality.', lastTestedAt: '2026-12-12T05:00:00.000Z', lastTestOk: true,
  lastTestMessage: 'Leegality accepted the key.', connectedAt: '2026-12-12T05:00:00.000Z',
};

const legalPoints = ['An agreement for sale needs stamping and registration under your state\'s rules.'];

configure({ asyncUtilTimeout: 10000 });
jest.setTimeout(40000);

describe('EsignSettingsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth = { isOwner: true, checkPerm: () => true };
    esignAPI.getOptions.mockResolvedValue({ data: { data: { legalPoints } } });
    esignAPI.getProviderUpdates.mockResolvedValue({ data: { data: [] } });
  });

  it('says code signing is ready and connects a provider after testing the keys', async () => {
    esignAPI.getProvider.mockResolvedValue({ data: { data: { providers, connection: null, notes: ['You bring your own Leegality or Digio account.'] } } });
    esignAPI.connectProvider.mockResolvedValue({ data: { message: 'Connected to Leegality.', data: connection } });
    render(<EsignSettingsPage />);

    expect(await screen.findByText('One-time code by email')).toBeInTheDocument();
    expect(screen.getByText('Ready, nothing to set up')).toBeInTheDocument();
    expect(screen.getByText(legalPoints[0])).toBeInTheDocument();
    expect(screen.getAllByText('Not yet tried with a real account').length).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: 'Test and connect' }));
    expect(await screen.findByText('Your key from Leegality (Auth token) is needed.')).toBeInTheDocument();
    expect(esignAPI.connectProvider).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Your key from Leegality/, { selector: 'input' }), { target: { value: 'key-abc' } });
    fireEvent.change(screen.getByLabelText(/Workflow id/, { selector: 'input' }), { target: { value: 'wf1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Test and connect' }));
    await waitFor(() => expect(esignAPI.connectProvider).toHaveBeenCalledWith('leegality', 'sandbox', { authToken: 'key-abc', profileId: 'wf1' }));

    expect(await screen.findByText(/Key ending ••••1234/)).toBeInTheDocument();
    expect(screen.getByDisplayValue(connection.callbackUrl)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
  });

  it('shows the connection, the updates received, and makes a new address after a warning', async () => {
    esignAPI.getProvider.mockResolvedValue({ data: { data: { providers, connection, notes: [] } } });
    esignAPI.getProviderUpdates.mockResolvedValue({
      data: { data: [{ id: 'u1', at: '2026-12-12T06:00:00.000Z', outcome: 'rejected', reason: 'The check did not match.', summary: 'Document signed' }] },
    });
    esignAPI.newProviderAddress.mockResolvedValue({ data: { message: 'New private address made.', data: { ...connection, callbackUrl: 'https://api.example.com/new' } } });
    render(<EsignSettingsPage />);

    expect(await screen.findByText(/Key ending ••••1234/)).toBeInTheDocument();
    expect(screen.getByText('Test system')).toBeInTheDocument();
    expect(await screen.findByText('Turned away')).toBeInTheDocument();
    expect(screen.getByText('The check did not match.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Make a new address' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/The old address stops working at once/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make a new address' }));
    await waitFor(() => expect(esignAPI.newProviderAddress).toHaveBeenCalled());
    expect(await screen.findByDisplayValue('https://api.example.com/new')).toBeInTheDocument();
  });

  it('only the owner or a role allowed to manage signing can change it', async () => {
    mockAuth = { isOwner: false, checkPerm: (p) => p === 'esign:send' };
    render(<EsignSettingsPage />);
    expect(await screen.findByText(/Only the owner, or a role allowed to manage signing/)).toBeInTheDocument();
    expect(esignAPI.getProvider).not.toHaveBeenCalled();
  });
});
