import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import ReflectionHistory from '../ReflectionHistory';
import { weekRange } from '../weekDates';

// ReflectionHistory can show the "mark as read" box, which talks to the server.
jest.mock('../../../services/api', () => ({
  peopleAPI: { ackReflection: jest.fn() },
}));

jest.mock('notistack', () => ({
  useSnackbar: () => ({ enqueueSnackbar: jest.fn() }),
}));

const theme = createTheme();
const Wrapper = ({ children }) => (
  <ThemeProvider theme={theme}>{children}</ThemeProvider>
);

const SAMPLE_REFLECTIONS = [
  {
    _id: 'r1',
    isoWeek: '2026-W24',
    weekStart: '2026-06-08',
    weekEnd: '2026-06-14',
    status: 'submitted',
    submittedAt: '2026-06-14T10:00:00Z',
    answers: { wins: 'Closed 2 deals', areasToImprove: 'Follow-up speed' },
    managerAck: {},
  },
  {
    _id: 'r2',
    isoWeek: '2026-W23',
    weekStart: '2026-06-01',
    weekEnd: '2026-06-07',
    status: 'submitted',
    submittedAt: '2026-06-07T09:00:00Z',
    answers: { wins: 'Hit quota', plansNextWeek: 'Push pipeline' },
    managerAck: { by: 'mgr1', note: 'Great work!' },
  },
];

describe('ReflectionHistory', () => {
  it('renders empty-state when no reflections are passed', () => {
    render(<Wrapper><ReflectionHistory reflections={[]} /></Wrapper>);
    expect(screen.getByText('No weekly notes yet.')).toBeInTheDocument();
  });

  it('renders a non-empty list of reflections with week labels and status chips', () => {
    render(<Wrapper><ReflectionHistory reflections={SAMPLE_REFLECTIONS} /></Wrapper>);

    // Empty-state should NOT appear
    expect(screen.queryByText('No weekly notes yet.')).not.toBeInTheDocument();

    // Both week labels are present
    expect(screen.getByText('8 to 14 Jun 2026')).toBeInTheDocument();
    expect(screen.getByText('1 to 7 Jun 2026')).toBeInTheDocument();

    // Status chips
    const statusChips = screen.getAllByText('Sent');
    expect(statusChips).toHaveLength(2);
  });

  it('renders manager ack chip when managerAck.by is set', () => {
    render(<Wrapper><ReflectionHistory reflections={SAMPLE_REFLECTIONS} /></Wrapper>);
    expect(screen.getByText('Read by manager')).toBeInTheDocument();
  });

  it('uses isoWeek as key fallback when _id is absent', () => {
    const withoutId = [{ isoWeek: '2026-W22', status: 'draft', answers: {}, managerAck: {} }];
    render(<Wrapper><ReflectionHistory reflections={withoutId} /></Wrapper>);
    expect(screen.getByText('25 to 31 May 2026')).toBeInTheDocument();
  });

  it('shows a week that crosses two months with both month names', () => {
    expect(weekRange({ isoWeek: '2026-W49' })).toBe('30 Nov to 6 Dec');
    expect(weekRange({ isoWeek: '2026-W50' })).toBe('7 to 13 Dec');
  });

  it('never shows the week code', () => {
    render(<Wrapper><ReflectionHistory reflections={SAMPLE_REFLECTIONS} /></Wrapper>);
    expect(screen.queryByText(/W2[34]/)).not.toBeInTheDocument();
  });

  it('lets a manager mark a sent note as read when allowed', () => {
    render(<Wrapper><ReflectionHistory reflections={[SAMPLE_REFLECTIONS[0]]} ownNotes={false} allowAck /></Wrapper>);
    expect(screen.getByText('Mark as read')).toBeInTheDocument();
  });

  it("hides the words of someone else's unsent note", () => {
    const draft = [{ _id: 'r9', isoWeek: '2026-W22', status: 'draft', answers: { wins: 'Not ready to share' } }];
    render(<Wrapper><ReflectionHistory reflections={draft} ownNotes={false} /></Wrapper>);
    expect(screen.getByText('25 to 31 May 2026')).toBeInTheDocument();
    expect(screen.getByText('Not sent')).toBeInTheDocument();
    expect(screen.queryByText('Not ready to share')).not.toBeInTheDocument();
  });
});
