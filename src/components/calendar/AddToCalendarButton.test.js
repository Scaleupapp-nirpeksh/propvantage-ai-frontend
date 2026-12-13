import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AddToCalendarButton from './AddToCalendarButton';
import { calendarAPI } from '../../services/calendarApi';
import { downloadFromApi } from '../../utils/downloadFile';

const mockSnackbar = jest.fn();

jest.mock('../../services/calendarApi', () => ({
  calendarAPI: { getEvent: jest.fn(), downloadEvent: jest.fn() },
}));
jest.mock('../../utils/downloadFile', () => ({
  downloadFromApi: jest.fn(),
  blobErrorMessage: jest.fn(async () => 'Could not'),
}));
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mockSnackbar }) }));

const links = {
  google: 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=Site+visit',
  outlook: 'https://outlook.live.com/calendar/0/deeplink/compose?rru=addevent',
  office365: 'https://outlook.office.com/calendar/0/deeplink/compose?rru=addevent',
};

beforeEach(() => jest.clearAllMocks());

describe('Add to calendar', () => {
  it('asks the server for this one item only when opened, then offers Google, Outlook and a file', async () => {
    calendarAPI.getEvent.mockResolvedValue({ data: { data: { event: {}, links } } });
    render(<AddToCalendarButton type="lead" id="L1" />);
    expect(calendarAPI.getEvent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /add to calendar/i }));
    await waitFor(() => expect(calendarAPI.getEvent).toHaveBeenCalledWith('lead', 'L1'));
    const google = await screen.findByRole('menuitem', { name: /add to google calendar/i });
    expect(google).toHaveAttribute('href', links.google);
    expect(google).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('menuitem', { name: /add to outlook outlook\.com/i })).toHaveAttribute('href', links.outlook);
    expect(screen.getByRole('menuitem', { name: /work account/i })).toHaveAttribute('href', links.office365);
    expect(screen.getByRole('menuitem', { name: /download for any calendar/i })).toBeInTheDocument();
  });

  it('downloads a calendar file', async () => {
    calendarAPI.getEvent.mockResolvedValue({ data: { data: { event: {}, links } } });
    downloadFromApi.mockResolvedValue('propvantage-tasks.ics');
    render(<AddToCalendarButton type="task" id="T1" />);
    fireEvent.click(screen.getByRole('button', { name: /add to calendar/i }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /download for any calendar/i }));
    await waitFor(() => expect(downloadFromApi).toHaveBeenCalled());
    expect(calendarAPI.downloadEvent).toHaveBeenCalledWith('task', 'T1');
    expect(downloadFromApi.mock.calls[0][2]).toBe('text/calendar');
  });

  it('says plainly why an item cannot be added', async () => {
    calendarAPI.getEvent.mockRejectedValue({ response: { status: 409, data: { message: 'This task has no due date yet. Give it a due date first.' } } });
    render(<AddToCalendarButton type="task" id="T2" />);
    fireEvent.click(screen.getByRole('button', { name: /add to calendar/i }));
    expect(await screen.findByText('This task has no due date yet. Give it a due date first.')).toBeInTheDocument();
  });

  it('has a small icon form for table rows', async () => {
    calendarAPI.getEvent.mockResolvedValue({ data: { data: { event: {}, links } } });
    render(<AddToCalendarButton type="payment" id="I1" compact label="Add this due date to my calendar" />);
    fireEvent.click(screen.getByRole('button', { name: /add this due date to my calendar/i }));
    await waitFor(() => expect(calendarAPI.getEvent).toHaveBeenCalledWith('payment', 'I1'));
  });
});
