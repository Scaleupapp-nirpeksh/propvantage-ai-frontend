import React from 'react';
import { render, screen, fireEvent, waitFor, configure } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SigningPanel from './SigningPanel';
import { esignAPI } from '../../services/esignAPI';
import { canSendForSigning, canManageSigningProvider, signingBasePath } from './esignText';

jest.mock('../../services/esignAPI', () => {
  const actual = jest.requireActual('../../services/esignAPI');
  return { ...actual, esignAPI: { list: jest.fn(), getOptions: jest.fn(), send: jest.fn() } };
});
let mockAuth;
jest.mock('../../context/AuthContext', () => ({ useAuth: () => mockAuth }));

const item = {
  id: 'r1', title: 'Booking form - Booking B-101', documentKindLabel: 'Booking form', status: 'in_progress',
  progress: { signed: 0, total: 1 }, createdAt: '2026-12-10T05:00:00.000Z',
};

configure({ asyncUtilTimeout: 10000 });
jest.setTimeout(40000);

describe('SigningPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth = { isOwner: false, checkPerm: (p) => p === 'esign:send' };
  });

  it('lists what was sent from this record and opens the send form', async () => {
    esignAPI.list.mockResolvedValue({ data: { data: { items: [item], pagination: { total: 1 } } } });
    esignAPI.getOptions.mockReturnValue(new Promise(() => {}));
    render(<MemoryRouter><SigningPanel linkedKind="sale" linkedId="s1" /></MemoryRouter>);
    expect(await screen.findByText('Booking form - Booking B-101')).toBeInTheDocument();
    expect(esignAPI.list).toHaveBeenCalledWith({ linkedKind: 'sale', linkedId: 's1', limit: 5 });
    expect(screen.getByText('Waiting for signatures')).toBeInTheDocument();
    expect(screen.getByText(/0 of 1 signed/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Send for signing' }));
    await waitFor(() => expect(esignAPI.getOptions).toHaveBeenCalledWith('sale', 's1'));
  });

  it('shows nothing to people who may not send documents', () => {
    mockAuth = { isOwner: false, checkPerm: () => false };
    const { container } = render(<MemoryRouter><SigningPanel linkedKind="sale" linkedId="s1" /></MemoryRouter>);
    expect(container).toBeEmptyDOMElement();
    expect(esignAPI.list).not.toHaveBeenCalled();
  });
});

describe('who may do what', () => {
  it('goes by permission, the owner may do everything', () => {
    expect(canSendForSigning({ isOwner: true })).toBe(true);
    expect(canSendForSigning({ checkPerm: (p) => p === 'esign:send' })).toBe(true);
    expect(canManageSigningProvider({ checkPerm: (p) => p === 'esign:send' })).toBe(false);
    // Screens whose sign-in only gives a list of permissions.
    expect(canSendForSigning({ permissions: ['esign:send'] })).toBe(true);
    expect(canSendForSigning({ permissions: ['cp_prospects:view'] })).toBe(false);
    expect(canSendForSigning(null)).toBe(false);
  });

  it('keeps the channel partner portal inside its own pages', () => {
    expect(signingBasePath({ isChannelPartnerOrg: true })).toBe('/partner/signing');
    expect(signingBasePath({ isChannelPartnerOrg: false })).toBe('/documents/signing');
  });
});
