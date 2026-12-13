import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CalendarLinkPage, { itemWhen, fetchResultText, pathOf } from './CalendarLinkPage';
import { calendarAPI } from '../../services/calendarApi';

const mockSnackbar = jest.fn();
const mockNavigate = jest.fn();

jest.mock('../../services/calendarApi', () => ({
  calendarAPI: {
    getSettings: jest.fn(),
    updateSettings: jest.fn(),
    makeLink: jest.fn(),
    stopLink: jest.fn(),
    getItems: jest.fn(),
  },
}));
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mockSnackbar }) }));
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));

const kinds = (overrides = {}) => [
  { key: 'siteVisits', label: 'Site visits', available: true, on: true },
  { key: 'followUps', label: 'Follow-ups due', available: true, on: true },
  { key: 'tasks', label: 'My tasks', available: true, on: true },
  { key: 'milestones', label: 'Construction milestones I look after', available: false, on: false },
  { key: 'payments', label: 'Payment dues', available: true, on: true },
].map((k) => ({ ...k, ...(overrides[k.key] || {}) }));

const base = {
  hasLink: false,
  link: null,
  kinds: kinds(),
  paymentScope: 'mine',
  canChoosePaymentScope: false,
  reminderMinutes: 30,
  reminderChoices: [0, 10, 15, 30, 60, 120, 1440],
  lastFetchedAt: null,
  lastClient: '',
  fetchCount: 0,
  recentFetches: [],
  retiredLinks: [],
};

const withLink = {
  ...base,
  hasLink: true,
  link: {
    https: 'https://api.example.test/api/calendar/feed/abcDEF.ics',
    webcal: 'webcal://api.example.test/api/calendar/feed/abcDEF.ics',
    google: 'https://calendar.google.com/calendar/r?cid=webcal%3A%2F%2Fapi',
    outlook: 'https://outlook.live.com/owa?path=x&rru=addsubscription',
    office365: 'https://outlook.office.com/owa?path=x&rru=addsubscription',
    name: 'PropVantage diary',
    hint: 'bDEF',
  },
  lastFetchedAt: '2026-12-13T05:30:00.000Z',
  lastClient: 'Google Calendar',
  recentFetches: [
    { at: '2026-12-13T05:30:00.000Z', result: 'served', client: 'Google Calendar', events: 4 },
    { at: '2026-12-12T05:30:00.000Z', result: 'old_link', client: 'Outlook', events: 0 },
  ],
};

const renderPage = () => render(<MemoryRouter><CalendarLinkPage /></MemoryRouter>);

beforeEach(() => {
  jest.clearAllMocks();
  calendarAPI.getItems.mockResolvedValue({
    data: {
      data: {
        items: [{
          key: 'lead:1', kind: 'siteVisits', kindLabel: 'Site visit', title: 'Site visit: Asha Rao (Skyline)',
          url: 'https://app.example.test/leads/1', allDay: false,
          start: '2026-12-14T05:30:00.000Z', end: '2026-12-14T06:30:00.000Z',
        }],
      },
    },
  });
});

describe('Calendar page', () => {
  it('offers to make a link when there is none, and shows it once made', async () => {
    calendarAPI.getSettings.mockResolvedValue({ data: { data: base } });
    calendarAPI.makeLink.mockResolvedValue({ data: { data: withLink, message: 'Your calendar link is ready.' } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /make my calendar link/i }));
    await waitFor(() => expect(calendarAPI.makeLink).toHaveBeenCalled());
    expect(await screen.findByDisplayValue(withLink.link.https)).toBeInTheDocument();
    expect(screen.getByText(/keep this link private/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /add to google calendar/i })).toHaveAttribute('href', withLink.link.google);
    expect(screen.getByRole('link', { name: /iphone or mac/i })).toHaveAttribute('href', withLink.link.webcal);
  });

  it('shows only the kinds the person may have, and saves a switch at once', async () => {
    calendarAPI.getSettings.mockResolvedValue({ data: { data: withLink } });
    calendarAPI.updateSettings.mockResolvedValue({ data: { data: { ...withLink, kinds: kinds({ tasks: { on: false } }) } } });
    renderPage();
    expect(await screen.findByLabelText('Site visits')).toBeInTheDocument();
    expect(screen.queryByLabelText('Construction milestones I look after')).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('My tasks'));
    await waitFor(() => expect(calendarAPI.updateSettings).toHaveBeenCalledWith({ include: { tasks: false } }));
  });

  it('asks before making a new link, because the old one stops', async () => {
    calendarAPI.getSettings.mockResolvedValue({ data: { data: withLink } });
    calendarAPI.makeLink.mockResolvedValue({ data: { data: withLink } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /make a new link/i }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/old link stops working at once/i)).toBeInTheDocument();
    expect(calendarAPI.makeLink).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: /make a new link/i }));
    await waitFor(() => expect(calendarAPI.makeLink).toHaveBeenCalledTimes(1));
  });

  it('can stop the link', async () => {
    calendarAPI.getSettings.mockResolvedValue({ data: { data: withLink } });
    calendarAPI.stopLink.mockResolvedValue({ data: { data: { ...base, retiredLinks: [{ hint: 'bDEF', reason: 'stopped' }] } } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /stop my link/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /stop my link/i }));
    await waitFor(() => expect(calendarAPI.stopLink).toHaveBeenCalled());
    expect(await screen.findByRole('button', { name: /make my calendar link/i })).toBeInTheDocument();
  });

  it('offers "every booking in my projects" only to people who may choose it', async () => {
    calendarAPI.getSettings.mockResolvedValue({ data: { data: withLink } });
    const { unmount } = renderPage();
    await screen.findByLabelText('Site visits');
    expect(screen.queryByText(/every booking in my projects/i)).not.toBeInTheDocument();
    unmount();

    calendarAPI.getSettings.mockResolvedValue({ data: { data: { ...withLink, canChoosePaymentScope: true } } });
    renderPage();
    expect(await screen.findByLabelText(/every booking in my projects/i)).toBeInTheDocument();
  });

  it('lists what is coming up and when the link was read, in plain words', async () => {
    calendarAPI.getSettings.mockResolvedValue({ data: { data: withLink } });
    renderPage();
    expect(await screen.findByText('Site visit: Asha Rao (Skyline)')).toBeInTheDocument();
    expect(screen.getByText(/Google Calendar · Sent 4 items/)).toBeInTheDocument();
    expect(screen.getByText(/Your old link was used/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /open site visit/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/leads/1');
  });

  it('shows the server reason when loading fails', async () => {
    calendarAPI.getSettings.mockRejectedValue({ response: { status: 403, data: { message: 'You do not have permission to do this. Ask your administrator if you need it.' } } });
    renderPage();
    expect(await screen.findByText(/ask your administrator/i)).toBeInTheDocument();
  });
});

describe('helpers', () => {
  it('shows times in India time', () => {
    expect(itemWhen({ allDay: false, start: '2026-12-14T05:30:00.000Z' })).toMatch(/14 Dec · 11:00\s?am/i);
    expect(itemWhen({ allDay: true, startDay: '2026-12-20' })).toMatch(/20 Dec · all day/);
  });

  it('describes link reads', () => {
    expect(fetchResultText({ result: 'served', events: 1 })).toBe('Sent 1 item');
    expect(fetchResultText({ result: 'not_allowed' })).toMatch(/access has changed/);
  });

  it('turns a website link into a path', () => {
    expect(pathOf('https://app.example.test/tasks/9?x=1')).toBe('/tasks/9?x=1');
    expect(pathOf('nonsense')).toBe('/');
  });
});
