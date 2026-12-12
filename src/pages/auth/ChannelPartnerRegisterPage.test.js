// src/pages/auth/ChannelPartnerRegisterPage.test.js
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ChannelPartnerRegisterPage from './ChannelPartnerRegisterPage';
import { partnershipAPI } from '../../services/api';
import { readInviteClaim } from '../../components/cp-portal/inviteClaimNotice';

jest.mock('../../services/api', () => ({
  partnershipAPI: { getOffPlatformInvite: jest.fn(), claimInvite: jest.fn() },
}));
const mockRegister = jest.fn();
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ register: mockRegister }) }));

const show = (url = '/register/channel-partner?inviteToken=tok&cpId=cp1') => render(
  <MemoryRouter initialEntries={[url]}><ChannelPartnerRegisterPage /></MemoryRouter>,
);
const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('ChannelPartnerRegisterPage with an invite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.sessionStorage.clear();
  });

  it('shows the server’s reason when the invitation has expired', async () => {
    const expired = 'This invitation has expired. Invitations work for 14 days — ask the developer to send you a new one.';
    partnershipAPI.getOffPlatformInvite.mockRejectedValue({ response: { status: 410, data: { message: expired } } });
    show();
    expect(await screen.findByText(new RegExp('This invitation has expired'))).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).not.toHaveAttribute('readonly');
  });

  it('locks the email to the invited one', async () => {
    partnershipAPI.getOffPlatformInvite.mockResolvedValue({ data: { data: {
      developerName: 'Skyline Homes', firmName: 'Shree Realty', email: 'owner@shree.in', category: 'broker_firm',
    } } });
    show();
    expect(await screen.findByText(/Skyline Homes has invited you/)).toBeInTheDocument();
    const email = screen.getByLabelText('Email');
    expect(email).toHaveValue('owner@shree.in');
    expect(email).toHaveAttribute('readonly');
  });

  it('keeps the reason when the invitation cannot be accepted after sign-up', async () => {
    partnershipAPI.getOffPlatformInvite.mockResolvedValue({ data: { data: {
      developerName: 'Skyline Homes', firmName: 'Shree Realty', email: 'owner@shree.in', category: 'broker_firm',
    } } });
    mockRegister.mockResolvedValue({ success: true });
    const used = 'This invitation has already been used. If you have already joined, sign in to see your partnership.';
    partnershipAPI.claimInvite.mockRejectedValue({ response: { status: 409, data: { message: used } } });
    show();
    await screen.findByText(/Skyline Homes has invited you/);
    fill('RERA number', 'A51900000001');
    fill('City', 'Mumbai');
    fill('Your first name', 'Asha');
    fill('Your last name', 'Rao');
    fill('Password', 'secret-pass-1');
    fireEvent.click(screen.getByRole('button', { name: 'Create channel partner account' }));

    await waitFor(() => expect(partnershipAPI.claimInvite).toHaveBeenCalledWith({ channelPartnerId: 'cp1', token: 'tok' }));
    await waitFor(() => expect(readInviteClaim()).toEqual({ state: 'failed', developerName: 'Skyline Homes', message: used }));
  });
});
