import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { SnackbarProvider } from 'notistack';
import ReflectionEditor from '../ReflectionEditor';

// Mock peopleAPI — declare fns outside factory to assign implementations after hoisting
const mockGetReflection = jest.fn();
const mockSaveReflection = jest.fn();
const mockSubmitReflection = jest.fn();

jest.mock('../../../services/api', () => ({
  peopleAPI: {
    getReflection: (...args) => mockGetReflection(...args),
    saveReflection: (...args) => mockSaveReflection(...args),
    submitReflection: (...args) => mockSubmitReflection(...args),
    transcribe: jest.fn(),
  },
}));

const theme = createTheme();
const Wrapper = ({ children }) => (
  <ThemeProvider theme={theme}>
    <SnackbarProvider>{children}</SnackbarProvider>
  </ThemeProvider>
);

// A week that is always still open: the one containing today (UTC), the way
// the server names it.
const currentIsoWeek = () => {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
};

const WEEK = currentIsoWeek();
const ENOUGH = 'a'.repeat(500);
const FIVE = { wins: ENOUGH, areasToImprove: ENOUGH, dislikes: ENOUGH, achievements: ENOUGH, plansNextWeek: ENOUGH };

const notFound = () => {
  const err = new Error('Not found');
  err.response = { status: 404 };
  return err;
};

const answerBox = () => screen.getByRole('textbox');
const sendButton = () => screen.getByRole('button', { name: 'Send weekly note' });

describe('ReflectionEditor (weekly note)', () => {
  beforeEach(() => {
    mockGetReflection.mockReset();
    mockSaveReflection.mockReset();
    mockSubmitReflection.mockReset();
    mockGetReflection.mockRejectedValue(notFound()); // nothing written yet this week
    mockSaveReflection.mockResolvedValue({});
    mockSubmitReflection.mockResolvedValue({});
  });

  it('shows one question at a time, in plain words, with no week code and no error before typing', async () => {
    render(<Wrapper><ReflectionEditor isoWeek={WEEK} /></Wrapper>);
    expect(await screen.findByText('What went well this week?')).toBeInTheDocument();
    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument();
    expect(screen.queryByText('What will you do next week?')).not.toBeInTheDocument();
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(screen.queryByText(new RegExp(WEEK))).not.toBeInTheDocument();
    expect(screen.queryByText(/reflection/i)).not.toBeInTheDocument();
    expect(answerBox()).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Speak your answer')).toBeInTheDocument();
  });

  it('says kindly how much more is needed', async () => {
    render(<Wrapper><ReflectionEditor isoWeek={WEEK} /></Wrapper>);
    await screen.findByText('What went well this week?');
    expect(screen.getByText(/About 10 lines is enough/)).toBeInTheDocument();

    fireEvent.change(answerBox(), { target: { value: 'a'.repeat(400) } });
    expect(screen.getByText('About 2 more lines (100 more letters).')).toBeInTheDocument();
    expect(answerBox()).not.toHaveAttribute('aria-invalid', 'true');

    fireEvent.change(answerBox(), { target: { value: ENOUGH } });
    expect(screen.getByText(/That is enough/)).toBeInTheDocument();
  });

  it('counts letters the way the server does: spaces at the ends do not count', async () => {
    render(<Wrapper><ReflectionEditor isoWeek={WEEK} /></Wrapper>);
    await screen.findByText('What went well this week?');
    fireEvent.change(answerBox(), { target: { value: `${'a'.repeat(499)}     ` } });
    expect(screen.queryByText(/That is enough/)).not.toBeInTheDocument();
  });

  it('saves by itself, sending the answers under the server field names', async () => {
    render(<Wrapper><ReflectionEditor isoWeek={WEEK} /></Wrapper>);
    await screen.findByText('What went well this week?');
    fireEvent.change(answerBox(), { target: { value: 'Two bookings closed' } });
    fireEvent.click(screen.getByText('Next question'));

    await waitFor(() => expect(mockSaveReflection).toHaveBeenCalled());
    expect(mockSaveReflection).toHaveBeenLastCalledWith(WEEK, {
      wins: 'Two bookings closed',
      areasToImprove: '',
      dislikes: '',
      achievements: '',
      plansNextWeek: '',
      other: '',
    });
    expect(await screen.findByText('What could you have done better?')).toBeInTheDocument();
    expect(await screen.findByText(/Saved\. You can stop and finish later/)).toBeInTheDocument();
    expect(mockSubmitReflection).not.toHaveBeenCalled();
  });

  it('carries on from the first unfinished answer of a saved draft', async () => {
    mockGetReflection.mockResolvedValue({
      data: { data: { status: 'draft', answers: { wins: ENOUGH, areasToImprove: ENOUGH, dislikes: 'short' } } },
    });
    render(<Wrapper><ReflectionEditor isoWeek={WEEK} /></Wrapper>);
    expect(await screen.findByText('What got stuck or slowed you down?')).toBeInTheDocument();
    expect(answerBox()).toHaveValue('short');
  });

  it('does not allow sending until all five answers have enough written', async () => {
    mockGetReflection.mockResolvedValue({
      data: { data: { status: 'draft', answers: { ...FIVE, plansNextWeek: 'a'.repeat(499) } } },
    });
    render(<Wrapper><ReflectionEditor isoWeek={WEEK} /></Wrapper>);
    await screen.findByText('What will you do next week?');
    fireEvent.click(screen.getByText('Check and send'));
    expect(sendButton()).toBeDisabled();
    expect(screen.getByText('Needs about 1 more line')).toBeInTheDocument();
    expect(screen.getByText('Write more')).toBeInTheDocument();
  });

  it('sends the note once all five answers are long enough: saves first, then submits', async () => {
    const onSubmitted = jest.fn();
    mockGetReflection.mockResolvedValue({ data: { data: { status: 'draft', answers: FIVE } } });
    render(<Wrapper><ReflectionEditor isoWeek={WEEK} onSubmitted={onSubmitted} /></Wrapper>);

    await waitFor(() => expect(sendButton()).not.toBeDisabled());
    expect(screen.getByText('After you send it, you cannot change it.')).toBeInTheDocument();
    fireEvent.click(sendButton());

    await waitFor(() => expect(mockSubmitReflection).toHaveBeenCalledWith(WEEK));
    expect(mockSaveReflection).toHaveBeenCalledWith(WEEK, { ...FIVE, other: '' });
    expect(mockSaveReflection.mock.invocationCallOrder[0])
      .toBeLessThan(mockSubmitReflection.mock.invocationCallOrder[0]);
    expect(await screen.findByText(/is sent\. Your manager can read it now/)).toBeInTheDocument();
    expect(onSubmitted).toHaveBeenCalled();
  });

  it('does not submit when the save before sending fails', async () => {
    mockGetReflection.mockResolvedValue({ data: { data: { status: 'draft', answers: FIVE } } });
    mockSaveReflection.mockRejectedValue(new Error('network'));
    render(<Wrapper><ReflectionEditor isoWeek={WEEK} /></Wrapper>);
    await waitFor(() => expect(sendButton()).not.toBeDisabled());
    fireEvent.click(sendButton());
    expect(await screen.findByText(/Not saved yet/)).toBeInTheDocument();
    expect(mockSubmitReflection).not.toHaveBeenCalled();
  });

  it('shows a note that is already sent as sent', async () => {
    mockGetReflection.mockResolvedValue({ data: { data: { status: 'submitted', answers: FIVE } } });
    render(<Wrapper><ReflectionEditor isoWeek={WEEK} /></Wrapper>);
    expect(await screen.findByText(/is sent\. Your manager can read it now/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('says the week is closed for a week that has ended, and saves nothing', async () => {
    render(<Wrapper><ReflectionEditor isoWeek="2026-W24" /></Wrapper>);
    expect(await screen.findByText('The weekly note for 8 to 14 Jun is closed. It could be sent until Sunday, 14 Jun.')).toBeInTheDocument();
    expect(mockSaveReflection).not.toHaveBeenCalled();
  });

  it('does not open an empty form over a draft it could not load', async () => {
    mockGetReflection.mockRejectedValue(new Error('network'));
    render(<Wrapper><ReflectionEditor isoWeek={WEEK} /></Wrapper>);
    expect(await screen.findByText(/could not open your weekly note/i)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
