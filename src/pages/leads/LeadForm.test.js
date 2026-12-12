import React from 'react';
import { render, screen, fireEvent, waitFor, configure } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LeadForm from './LeadForm';
import { leadAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  leadAPI: {
    getLeads: jest.fn(),
    createLead: jest.fn(),
    updateLead: jest.fn(),
  },
  projectAPI: { getProjects: jest.fn() },
  amenityAPI: { getAmenities: jest.fn(), createAmenity: jest.fn() },
  userAPI: { getUsers: jest.fn() },
}));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { _id: 'u1', id: 'u1', firstName: 'Ravi', lastName: 'K', role: 'Sales Executive' } }),
}));
jest.mock('../../context/ProjectContext', () => ({
  useProjectContext: () => ({ activeProjectId: null }),
}));
const mockEnqueueSnackbar = jest.fn();
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mockEnqueueSnackbar }) }));
jest.mock('../../components/channel-partners/ChannelPartnerAttributionFields', () => () => null);

const { projectAPI, amenityAPI, userAPI } = jest.requireMock('../../services/api');

// The first render is slow when every test file runs at once; one second is not always enough.
configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(20000);

const renderForm = (props) =>
  render(
    <MemoryRouter>
      <LeadForm onSaved={jest.fn()} {...props} />
    </MemoryRouter>
  );

beforeEach(() => {
  jest.clearAllMocks();
  projectAPI.getProjects.mockResolvedValue({ data: { success: true, data: [{ _id: 'p1', name: 'Green Park' }] } });
  amenityAPI.getAmenities.mockResolvedValue({ data: { data: [] } });
  userAPI.getUsers.mockRejectedValue(new Error('not allowed'));
  leadAPI.getLeads.mockResolvedValue({ data: { data: { leads: [] } } });
});

describe('LeadForm (shared by Add lead and Edit lead)', () => {
  it('Add lead: name, phone and source are enough when there is one project', async () => {
    leadAPI.createLead.mockResolvedValue({ data: { data: { _id: 'new1' } } });
    const onSaved = jest.fn();
    renderForm({ onSaved });

    // The only project is filled in for the person.
    await waitFor(() => expect(screen.getByLabelText('Project')).toHaveValue('Green Park'));

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Asha Kumari Rao' } });
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '9876543210' } });
    fireEvent.mouseDown(screen.getByLabelText('Source'));
    fireEvent.click(await screen.findByRole('option', { name: 'Referral' }));

    fireEvent.click(screen.getByRole('button', { name: 'Save lead' }));

    await waitFor(() => expect(leadAPI.createLead).toHaveBeenCalledTimes(1));
    const payload = leadAPI.createLead.mock.calls[0][0];
    expect(payload).toMatchObject({
      project: 'p1',
      firstName: 'Asha',
      lastName: 'Kumari Rao',
      phone: '9876543210',
      source: 'Referral',
      assignedTo: 'u1',
      qualificationStatus: 'Not Qualified',
    });
    expect(payload.status).toBeUndefined();
    expect(payload.budget.min).toBeUndefined();
    expect(payload.email).toBeUndefined();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith('new1'));
  });

  it('Add lead: shows the server warning about a channel partner not approved for the project', async () => {
    const message = 'Shree Realty is not approved for Green Park. The lead is saved; check before paying commission.';
    leadAPI.createLead.mockResolvedValue({
      data: { data: { _id: 'new2' }, warnings: [{ code: 'CP_PROJECT_NOT_APPROVED', message }] },
    });
    const onSaved = jest.fn();
    renderForm({ onSaved });
    await waitFor(() => expect(screen.getByLabelText('Project')).toHaveValue('Green Park'));

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Asha Rao' } });
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '9876543210' } });
    fireEvent.mouseDown(screen.getByLabelText('Source'));
    fireEvent.click(await screen.findByRole('option', { name: 'Referral' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save lead' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith('new2'));
    expect(mockEnqueueSnackbar).toHaveBeenCalledWith('Lead added', expect.objectContaining({ variant: 'success' }));
    expect(mockEnqueueSnackbar).toHaveBeenCalledWith(
      message,
      expect.objectContaining({ variant: 'warning', autoHideDuration: 12000 })
    );
  });

  it('Add lead: when the server finds the same phone number, asks before adding anyway', async () => {
    leadAPI.createLead
      .mockRejectedValueOnce({ response: { status: 409, data: { code: 'DUPLICATE_PHONE', existingLead: { _id: 'old1', firstName: 'Asha', lastName: 'Rao' } } } })
      .mockResolvedValueOnce({ data: { data: { _id: 'new2' } } });
    const onSaved = jest.fn();
    renderForm({ onSaved });
    await waitFor(() => expect(screen.getByLabelText('Project')).toHaveValue('Green Park'));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Asha Rao' } });
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '9876543210' } });
    fireEvent.mouseDown(screen.getByLabelText(/Source|How they came/));
    fireEvent.click(await screen.findByRole('option', { name: 'Referral' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save lead' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Add anyway' }));
    await waitFor(() => expect(leadAPI.createLead).toHaveBeenCalledTimes(2));
    expect(leadAPI.createLead.mock.calls[0][0].allowDuplicate).toBeUndefined();
    expect(leadAPI.createLead.mock.calls[1][0].allowDuplicate).toBe(true);
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith('new2'));
  });

  it('Add lead: says what is missing and does not call the server', async () => {
    renderForm();
    await waitFor(() => expect(screen.getByLabelText('Project')).toHaveValue('Green Park'));
    fireEvent.click(screen.getByRole('button', { name: 'Save lead' }));
    expect(await screen.findByText('Enter the name')).toBeInTheDocument();
    expect(screen.getByText('Enter the phone number')).toBeInTheDocument();
    expect(screen.getByText('Choose the lead source')).toBeInTheDocument();
    expect(leadAPI.createLead).not.toHaveBeenCalled();
  });

  it('Add lead: warns when the phone number is already on another lead', async () => {
    leadAPI.getLeads.mockResolvedValue({
      data: { data: { leads: [{ _id: 'old1', firstName: 'Asha', lastName: 'Rao', phone: '+91 98765 43210' }] } },
    });
    renderForm();
    await waitFor(() => expect(screen.getByLabelText('Project')).toHaveValue('Green Park'));
    const phone = screen.getByLabelText('Phone number');
    fireEvent.change(phone, { target: { value: '98765 43210' } });
    fireEvent.blur(phone);
    expect(await screen.findByText(/already on another lead: Asha Rao/)).toBeInTheDocument();
    expect(leadAPI.getLeads).toHaveBeenCalledWith({ search: '9876543210', limit: 5 });
  });

  it('Edit lead: never sends a stage, keeps the saved name split and a budget that is not on the list', async () => {
    leadAPI.updateLead.mockResolvedValue({ data: { data: {} } });
    const lead = {
      _id: 'l1',
      firstName: 'Mary Ann',
      lastName: 'Dsouza',
      phone: '9876543210',
      project: { _id: 'p1', name: 'Green Park' },
      source: 'Direct',
      status: 'Negotiating',
      assignedTo: { _id: 'u1', firstName: 'Ravi', lastName: 'K' },
      budget: { min: 23000000, max: 31000000, budgetSource: 'self_funded', currency: 'INR' },
      requirements: { unitType: '2BHK', floor: { preference: 'any' }, facing: 'Any', amenities: [], specialRequirements: 'Near the lift' },
      followUpSchedule: { nextFollowUpDate: '2026-12-20T10:00:00.000Z', followUpType: 'call', notes: '' },
    };
    renderForm({ lead });
    await waitFor(() => expect(screen.getByLabelText('Project')).toHaveValue('Green Park'));

    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '9876500000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save lead' }));

    await waitFor(() => expect(leadAPI.updateLead).toHaveBeenCalledTimes(1));
    const [id, payload] = leadAPI.updateLead.mock.calls[0];
    expect(id).toBe('l1');
    expect(payload.status).toBeUndefined();
    expect(payload.firstName).toBe('Mary Ann');
    expect(payload.lastName).toBe('Dsouza');
    expect(payload.phone).toBe('9876500000');
    expect(payload.budget.min).toBe(23000000);
    expect(payload.budget.max).toBe(31000000);
    expect(payload.requirements.unitType).toBe('2BHK');
    expect(payload.requirements.specialRequirements).toBe('Near the lift');
    // The follow-up was not touched here, so it is not written over.
    expect(payload.followUpSchedule).toBeUndefined();
    expect(payload.channelPartnerAttribution).toBeUndefined();
    expect(payload.enrichment).toBeUndefined();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save lead' })).toBeEnabled());
  });
});
