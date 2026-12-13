// src/pages/settings/leadsources/LeadSourcesPage.test.js
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { leadSourcesAPI } from '../../../services/api';
import LeadSourcesPage from './LeadSourcesPage';

jest.mock('../../../services/api', () => ({
  leadSourcesAPI: {
    getSources: jest.fn(),
    getChoices: jest.fn(),
    saveSource: jest.fn(),
    newAddress: jest.fn(),
    sendTest: jest.fn(),
    getSnippet: jest.fn(),
    getActivity: jest.fn(),
    getItem: jest.fn(),
    makeLead: jest.fn(),
    dismiss: jest.fn(),
    upload: jest.fn(),
    getAdReporting: jest.fn(),
    getAdEvents: jest.fn(),
  },
}));

let mockPerms = [];
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ checkPerm: (p) => mockPerms.includes(p) }),
}));

const mockSnack = jest.fn();
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mockSnack }) }));

const WEBSITE = {
  kind: 'website', title: 'Website enquiry form', blurb: 'Enquiries from your website.', addressLabel: 'Your private web address',
  steps: ['Paste the form.'], fieldGuide: [], setUp: true, enabled: true,
  address: 'https://api.prop-vantage.com/api/public/lead-sources/abc', shareText: 'Website enquiry form — share', receivedCount: 3,
  lastReceivedAt: '2026-12-12T10:00:00Z', assignment: { mode: 'one', users: ['u1'] },
};
const PORTAL = {
  kind: 'portal_email', title: 'Property portals by email', blurb: 'Forward portal emails here.', addressLabel: 'Your private email address',
  steps: ['Forward them.'], fieldGuide: [], setUp: false, enabled: false,
};

const REVIEW_ITEM = {
  id: 'i1', at: '2026-12-12T09:00:00Z', kind: 'portal_email', kindLabel: 'Portal email', channel: '99acres', status: 'review',
  statusLabel: 'Needs you', reason: 'Part of the phone number was hidden by the sender.', name: 'Rohit Verma', phone: '98XXXXXX10',
  canMakeLead: true, canDismiss: true, project: null, projectText: 'Skyline Heights',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockPerms = ['lead_sources:view', 'lead_sources:manage', 'leads:create'];
  leadSourcesAPI.getSources.mockResolvedValue({
    data: { data: { sources: [WEBSITE, PORTAL], counts: { needsYou: 1 }, forwardingConfirmation: { code: '123456789', provider: 'Gmail' } } },
  });
  leadSourcesAPI.getChoices.mockResolvedValue({
    data: { data: { projects: [{ id: 'p1', name: 'Skyline Heights' }], people: [{ id: 'u1', name: 'Meera Joshi', role: 'Sales Head' }] } },
  });
  leadSourcesAPI.getActivity.mockResolvedValue({ data: { data: { items: [REVIEW_ITEM], counts: { review: 1 }, hasMore: false, page: 1 } } });
  leadSourcesAPI.getAdReporting.mockResolvedValue({
    data: {
      data: {
        google: { title: 'Tell Google Ads what became a booking', blurb: '', steps: [], enabled: false, fileAddress: null, stages: { qualified: { on: true, name: 'Q', status: 'Qualified' }, site_visit: { on: true, name: 'V', status: 'Site Visit Completed' }, booked: { on: true, name: 'B', status: 'Booked' } } },
        meta: { title: 'Tell Meta what became a booking', blurb: '', steps: [], enabled: false, datasetId: '', keySaved: false, testEventCode: '', stages: { qualified: { on: true, eventName: 'Qualified', status: 'Qualified' }, site_visit: { on: true, eventName: 'Site Visit Completed', status: 'Site Visit Completed' }, booked: { on: true, eventName: 'Booked', status: 'Booked' } } },
      },
    },
  });
  leadSourcesAPI.getAdEvents.mockResolvedValue({ data: { data: [] } });
});

const renderPage = () => render(<MemoryRouter><LeadSourcesPage /></MemoryRouter>);

describe('LeadSourcesPage', () => {
  it('shows each source, its private address, and the Gmail confirmation code', async () => {
    renderPage();
    expect(await screen.findByText('Website enquiry form')).toBeInTheDocument();
    expect(screen.getByDisplayValue('https://api.prop-vantage.com/api/public/lead-sources/abc')).toBeInTheDocument();
    expect(screen.getByText('Property portals by email')).toBeInTheDocument();
    expect(screen.getByText('123456789')).toBeInTheDocument();
    expect(screen.getByText(/1 enquiry needs you/)).toBeInTheDocument();
  });

  it('sets a source up for someone who manages lead sources', async () => {
    leadSourcesAPI.saveSource.mockResolvedValue({ data: { data: { ...PORTAL, setUp: true, enabled: true, address: 'leads-x@helpdesk.prop-vantage.com' } } });
    renderPage();
    const card = await screen.findByTestId('source-portal_email');
    fireEvent.click(within(card).getByRole('button', { name: 'Set up' }));
    await waitFor(() => expect(leadSourcesAPI.saveSource).toHaveBeenCalledWith('portal_email', {}));
    expect(await within(card).findByDisplayValue('leads-x@helpdesk.prop-vantage.com')).toBeInTheDocument();
  });

  it('copies the address', async () => {
    const writeText = jest.fn().mockResolvedValue();
    Object.assign(navigator, { clipboard: { writeText } });
    renderPage();
    const card = await screen.findByTestId('source-website');
    fireEvent.click(within(card).getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(WEBSITE.address));
  });

  it('someone who may only look sees addresses but cannot set up or change', async () => {
    mockPerms = ['lead_sources:view'];
    renderPage();
    const card = await screen.findByTestId('source-portal_email');
    expect(within(card).queryByRole('button', { name: 'Set up' })).not.toBeInTheDocument();
    expect(within(card).getByText(/Not set up yet/)).toBeInTheDocument();
    expect(screen.queryByText('Upload a lead file')).not.toBeInTheDocument();
    expect(screen.queryByText('Tell your ads what became a booking')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Make this a lead' })).not.toBeInTheDocument();
  });

  it('a role without lead sources is told so', () => {
    mockPerms = [];
    renderPage();
    expect(screen.getByText(/Your role does not include lead sources/)).toBeInTheDocument();
    expect(leadSourcesAPI.getSources).not.toHaveBeenCalled();
  });

  it('makes a lead from an email that could not be read by itself', async () => {
    leadSourcesAPI.getItem.mockResolvedValue({
      data: { data: { ...REVIEW_ITEM, details: { firstName: 'Rohit', lastName: 'Verma' }, rawText: 'Name: Rohit Verma\nMobile: 98XXXXXX10' } },
    });
    leadSourcesAPI.makeLead.mockResolvedValue({ data: { data: { leadId: 'l1' } } });
    renderPage();
    expect(await screen.findByText('Rohit Verma')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Make this a lead' }));
    expect(await screen.findByText(/Mobile: 98XXXXXX10/)).toBeInTheDocument();

    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Mobile number/), { target: { value: '9820012345' } });
    fireEvent.mouseDown(within(dialog).getByLabelText(/^Project/));
    fireEvent.click(await screen.findByRole('option', { name: 'Skyline Heights' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make this a lead' }));
    await waitFor(() => expect(leadSourcesAPI.makeLead).toHaveBeenCalledWith('i1', expect.objectContaining({
      firstName: 'Rohit', lastName: 'Verma', phone: '9820012345', project: 'p1',
    })));
  });
});
