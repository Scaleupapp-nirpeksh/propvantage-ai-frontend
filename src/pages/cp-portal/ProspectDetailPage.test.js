// src/pages/cp-portal/ProspectDetailPage.test.js
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import ProspectDetailPage from './ProspectDetailPage';
import {
  cpProspectsAPI, leadAPI, cpAnalyticsAPI, cpCommissionInvoicesAPI,
} from '../../services/api';

jest.mock('../../services/api', () => ({
  cpProspectsAPI: {
    get: jest.fn(), update: jest.fn(), delete: jest.fn(), addActivity: jest.fn(), push: jest.fn(),
    proposeStatus: jest.fn(), withdrawProposedStatus: jest.fn(), recordBooking: jest.fn(),
    addPayment: jest.fn(), updateCommission: jest.fn(),
  },
  leadAPI: { getLead: jest.fn() },
  cpAnalyticsAPI: { getReconciliationDetail: jest.fn() },
  cpPortalAPI: { getTeam: jest.fn() },
  portfolioAPI: { getPortfolio: jest.fn() },
  cpCommissionInvoicesAPI: { list: jest.fn() },
  cpCommissionRecoveriesAPI: { list: jest.fn(() => Promise.resolve({ data: { data: [] } })) },
}));

const AGENT_PERMS = [
  'cp_org:view', 'cp_dashboard:view', 'cp_partnerships:view', 'cp_prospects:view',
  'cp_prospects:manage', 'cp_analytics:view', 'cp_commission_invoices:view',
  'cp_commission_invoices:manage',
];
let mockAuth;
jest.mock('../../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: jest.fn() }) }));

const registered = {
  _id: 'p1',
  firstName: 'Asha',
  lastName: 'Rao',
  phone: '9876543210',
  status: 'New',
  developerContext: { type: 'platform', partnership: { _id: 'ps1', developerOrg: { _id: 'd1', name: 'Skyline Homes' } } },
  project: { platform: { _id: 'pr1', name: 'Skyline One' } },
  pushedToLead: { _id: 'l1', status: 'New' },
  pushedAt: '2026-12-01T10:00:00.000Z',
  assignedAgent: { _id: 'u1', firstName: 'Ravi', lastName: 'K' },
  activities: [],
};

const show = () => render(
  <MemoryRouter initialEntries={['/partner/prospects/p1']}>
    <Routes><Route path="/partner/prospects/:id" element={<ProspectDetailPage />} /></Routes>
  </MemoryRouter>,
);

describe('ProspectDetailPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth = { user: { _id: 'u1' }, isOwner: false, roleRef: { name: 'CP Agent', slug: 'cp-agent' }, permissions: AGENT_PERMS };
    cpProspectsAPI.get.mockResolvedValue({ data: { data: registered } });
    cpAnalyticsAPI.getReconciliationDetail.mockRejectedValue(new Error('none'));
    cpCommissionInvoicesAPI.list.mockResolvedValue({ data: { data: [] } });
  });

  it('shows the steps with the developer and offers only statuses the server accepts', async () => {
    // An agent is refused the developer's lead view today.
    leadAPI.getLead.mockRejectedValue({ response: { status: 403 } });
    show();

    expect(await screen.findByText('Where this client stands with Skyline Homes')).toBeInTheDocument();
    expect(screen.getByText('Registered with Skyline Homes')).toBeInTheDocument();
    expect(screen.getByText('1 Dec 2026')).toBeInTheDocument();
    expect(screen.getByText('Site visit')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Propose status change' }));
    fireEvent.mouseDown(await screen.findByLabelText(/New status/));
    const options = within(await screen.findByRole('listbox')).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Qualified', 'Site Visit Completed', 'Negotiating', 'Booked', 'Lost']);
  });

  it('an agent sees the waiting proposal and can withdraw it, from the reply to "propose"', async () => {
    leadAPI.getLead.mockRejectedValue({ response: { status: 403 } });
    cpProspectsAPI.proposeStatus.mockResolvedValue({
      data: { data: { lead: { status: 'New', registrationStatus: 'approved', statusHistory: [], siteVisits: [], booking: null,
        proposedStatusChange: { status: 'Qualified', proposedAt: '2026-12-06T00:00:00.000Z', note: '' } } } },
    });
    show();

    fireEvent.click(await screen.findByRole('button', { name: 'Propose status change' }));
    fireEvent.mouseDown(await screen.findByLabelText(/New status/));
    fireEvent.click(within(await screen.findByRole('listbox')).getByText('Qualified'));
    fireEvent.click(screen.getByRole('button', { name: 'Send to developer' }));

    expect(await screen.findByRole('button', { name: 'Withdraw proposed status change' })).toBeInTheDocument();
    expect(cpProspectsAPI.proposeStatus).toHaveBeenCalledWith('p1', { status: 'Qualified', note: undefined });
    expect(screen.queryByRole('button', { name: 'Propose status change' })).not.toBeInTheDocument();
  });

  it('shows a proposal already waiting when the developer side can be read', async () => {
    leadAPI.getLead.mockResolvedValue({
      data: { data: { _id: 'l1', status: 'New', registrationStatus: 'approved',
        statusHistory: [{ status: 'New', changedAt: '2026-12-03T00:00:00.000Z' }], siteVisits: [], booking: null,
        proposedStatusChange: { status: 'Negotiating', proposedAt: '2026-12-06T00:00:00.000Z', note: 'Client is ready' } } },
    });
    show();
    expect(await screen.findByRole('button', { name: 'Withdraw proposed status change' })).toBeInTheDocument();
    expect(screen.getByText('Your note: Client is ready')).toBeInTheDocument();
    expect(screen.getByText('3 Dec 2026')).toBeInTheDocument(); // accepted on
  });

  it('an agent sees the developer side on a fresh open, from the client itself', async () => {
    cpProspectsAPI.get.mockResolvedValue({ data: { data: { ...registered, leadView: {
      _id: 'l1', status: 'New', registrationStatus: 'approved',
      registrationDecision: { status: 'approved', at: '2026-12-03T00:00:00.000Z', reason: '' },
      statusHistory: [], siteVisits: [{ date: '2026-12-05T00:00:00.000Z' }], booking: null,
      proposedStatusChange: { status: 'Negotiating', proposedAt: '2026-12-06T00:00:00.000Z', note: 'Client is ready' },
    } } } });
    show();
    expect(await screen.findByRole('button', { name: 'Withdraw proposed status change' })).toBeInTheDocument();
    expect(screen.getByText('Your note: Client is ready')).toBeInTheDocument();
    expect(screen.getByText('3 Dec 2026')).toBeInTheDocument(); // accepted on
    expect(screen.getByText('5 Dec 2026')).toBeInTheDocument(); // site visit
    // The developer's lead is not asked for separately.
    expect(leadAPI.getLead).not.toHaveBeenCalled();
  });

  it('shows the developer\'s reason when the registration was not accepted', async () => {
    cpProspectsAPI.get.mockResolvedValue({ data: { data: { ...registered, status: 'Lost', pushedToLead: { _id: 'l1', status: 'Lost' }, leadView: {
      _id: 'l1', status: 'Lost', registrationStatus: 'rejected',
      registrationDecision: { status: 'rejected', at: '2026-12-03T00:00:00.000Z', reason: 'This client walked in to our site office in October' },
      statusHistory: [], siteVisits: [], booking: null, proposedStatusChange: null,
    } } } });
    show();
    expect(await screen.findByText('This client walked in to our site office in October')).toBeInTheDocument();
    expect(screen.getByText('Not accepted')).toBeInTheDocument();
    expect(screen.queryByText(/in your notifications/)).not.toBeInTheDocument();
    expect(leadAPI.getLead).not.toHaveBeenCalled();
  });

  it('says so when the developer wrote no reason', async () => {
    cpProspectsAPI.get.mockResolvedValue({ data: { data: { ...registered, status: 'Lost', pushedToLead: { _id: 'l1', status: 'Lost' }, leadView: {
      _id: 'l1', status: 'Lost', registrationStatus: 'rejected', registrationDecision: { status: 'rejected', at: null, reason: '' },
      statusHistory: [], siteVisits: [], booking: null, proposedStatusChange: null,
    } } } });
    show();
    expect(await screen.findByText('Skyline Homes did not write a reason. You can call them to ask.')).toBeInTheDocument();
  });

  it('saves corrected client details', async () => {
    leadAPI.getLead.mockRejectedValue({ response: { status: 403 } });
    cpProspectsAPI.update.mockResolvedValue({ data: { data: registered } });
    show();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit client details' }));
    fireEvent.change(await screen.findByLabelText(/Phone/), { target: { value: '9000000001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save client details' }));

    await waitFor(() => expect(cpProspectsAPI.update).toHaveBeenCalled());
    const [id, body] = cpProspectsAPI.update.mock.calls[0];
    expect(id).toBe('p1');
    expect(body).toMatchObject({ firstName: 'Asha', lastName: 'Rao', phone: '9000000001' });
    // Registered: the project is not sent again.
    expect(body.project).toBeUndefined();
  });

  it('does not offer an agent the hand-over, and offers delete only before registering', async () => {
    leadAPI.getLead.mockRejectedValue({ response: { status: 403 } });
    show();
    await screen.findByText('Where this client stands with Skyline Homes');
    expect(screen.queryByRole('button', { name: 'Hand over to a team member' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete this client' })).not.toBeInTheDocument();
  });

  it('a manager can hand over, and a client not yet registered can be deleted', async () => {
    mockAuth = { user: { _id: 'u2' }, isOwner: false, roleRef: { name: 'CP Manager', slug: 'cp-manager' },
      permissions: [...AGENT_PERMS, 'cp_team:view', 'cp_team:manage', 'cp_external_developers:manage'] };
    cpProspectsAPI.get.mockResolvedValue({ data: { data: { ...registered, pushedToLead: null, pushedAt: null } } });
    show();
    expect(await screen.findByRole('button', { name: 'Hand over to a team member' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete this client' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Register with developer' })).toBeInTheDocument();
  });
});
