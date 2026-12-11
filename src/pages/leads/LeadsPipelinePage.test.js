import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LeadsPipelinePage from './LeadsPipelinePage';
import { leadAPI } from '../../services/api';

const mockSnackbar = jest.fn();

jest.mock('../../services/api', () => ({
  leadAPI: { getLeads: jest.fn(), changeStatus: jest.fn(), assignLead: jest.fn() },
  projectAPI: { getProjects: jest.fn() },
  userAPI: { getUsers: jest.fn() },
}));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { _id: 'u1' } }) }));
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mockSnackbar }) }));

const { projectAPI } = jest.requireMock('../../services/api');

// Drop on a column's own text: the event travels up to the column, as in the browser.
const drop = (columnText, leadId, currentStatus) => {
  fireEvent.drop(screen.getByText(columnText), {
    dataTransfer: { getData: (key) => ({ leadId, currentStatus }[key]) },
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.setItem('kanbanOrientation', 'horizontal');
  // jsdom has no matchMedia: MUI then treats the screen as wide (columns view).
  projectAPI.getProjects.mockResolvedValue({ data: { success: true, data: [] } });
  leadAPI.getLeads.mockImplementation(({ status }) =>
    Promise.resolve({
      data: {
        success: true,
        data: {
          leads: status === 'New' ? [{ _id: 'l1', firstName: 'Asha', lastName: 'Rao', status: 'New', score: 40, priority: 'High' }] : [],
          pagination: { total: status === 'New' ? 45 : 0 },
        },
      },
    })
  );
  leadAPI.changeStatus.mockResolvedValue({ data: { success: true } });
});

describe('Lead stages board', () => {
  it('loads each stage on its own, a few leads at a time', async () => {
    render(<MemoryRouter><LeadsPipelinePage /></MemoryRouter>);
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(leadAPI.getLeads).toHaveBeenCalledTimes(7);
    expect(leadAPI.getLeads).toHaveBeenCalledWith({ status: 'New', limit: 30, page: 1 });
    expect(screen.getByText('Showing 1 of 45')).toBeInTheDocument();
  });

  it('refuses a move the server does not allow and says why', async () => {
    render(<MemoryRouter><LeadsPipelinePage /></MemoryRouter>);
    await screen.findByText('Asha Rao');

    drop('Has booked a flat', 'l1', 'New');

    expect(leadAPI.changeStatus).not.toHaveBeenCalled();
    expect(mockSnackbar).toHaveBeenCalledWith(
      'A lead in "New" can only move to Interested or Lost.',
      { variant: 'warning' }
    );
  });

  it('saves an allowed move through the stage-change call', async () => {
    render(<MemoryRouter><LeadsPipelinePage /></MemoryRouter>);
    await screen.findByText('Asha Rao');

    drop('Wants to buy', 'l1', 'New');

    await waitFor(() => expect(leadAPI.changeStatus).toHaveBeenCalledWith('l1', 'Qualified'));
    await waitFor(() => expect(mockSnackbar).toHaveBeenCalledWith('Lead moved to "Interested".', expect.any(Object)));
  });
});
