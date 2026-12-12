// src/components/layout/ChannelPartnerLayout.test.js
import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ChannelPartnerLayout from './ChannelPartnerLayout';

let mockAuth;
jest.mock('../../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../notifications/NotificationBell', () => () => null);
jest.mock('../ai/CpCopilotDrawer', () => () => null);

const AGENT = [
  'cp_org:view', 'cp_dashboard:view', 'cp_partnerships:view', 'cp_prospects:view',
  'cp_prospects:manage', 'cp_analytics:view', 'cp_commission_invoices:view',
  'cp_commission_invoices:manage',
];

const show = () => render(<MemoryRouter><ChannelPartnerLayout><div>page</div></ChannelPartnerLayout></MemoryRouter>);

describe('ChannelPartnerLayout menu', () => {
  it('hides from an agent the items the server refuses to agents', () => {
    mockAuth = { user: { firstName: 'A', lastName: 'B' }, organization: { name: 'Shree Realty' }, logout: jest.fn(), isOwner: false, permissions: AGENT };
    show();
    expect(screen.getAllByText('Clients').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Marketplace').length).toBeGreaterThan(0);
    expect(screen.queryByText('Other developers')).not.toBeInTheDocument();
    expect(screen.queryByText('My team')).not.toBeInTheDocument();
  });

  it('shows the owner everything', () => {
    mockAuth = { user: { firstName: 'A', lastName: 'B' }, organization: { name: 'Shree Realty' }, logout: jest.fn(), isOwner: true, permissions: [] };
    show();
    expect(screen.getAllByText('Other developers').length).toBeGreaterThan(0);
    expect(screen.getAllByText('My team').length).toBeGreaterThan(0);
  });
});
