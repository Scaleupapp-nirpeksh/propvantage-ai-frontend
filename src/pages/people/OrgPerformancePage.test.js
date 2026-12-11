// src/pages/people/OrgPerformancePage.test.js
import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { peopleAPI } from '../../services/api';
import OrgPerformancePage from './OrgPerformancePage';

jest.mock('../../services/api', () => ({
  peopleAPI: {
    org:               jest.fn(),
    moraleOrg:         jest.fn(),
    member:            jest.fn(),
    memberReflections: jest.fn(),
  },
}));

// Stub MemberDetailDrawer so it doesn't try to fetch in OrgPerformancePage tests
jest.mock('../../components/people/MemberDetailDrawer', () => () => null);

jest.mock('notistack', () => ({
  useSnackbar: () => ({ enqueueSnackbar: jest.fn() }),
}));

const theme = createTheme();
const Wrapper = ({ children }) => <ThemeProvider theme={theme}>{children}</ThemeProvider>;

const NEW_SHAPE_RESPONSE = {
  data: {
    data: {
      heads: [
        {
          user: {
            _id:          'u1',
            firstName:    'Priya',
            lastName:     'Sharma',
            email:        'priya@example.com',
            role:         'Sales Head',
            lastActiveAt: new Date().toISOString(),
          },
          metrics: {
            leadsWorked:          40,
            leadsConverted:       12,
            conversionRate:       0.3,
            salesCount:           12,
            salesValue:           4500000,
            tasksCompleted:       55,
            tasksOverdue:         3,
            taskSlaRate:          0.85,
            ticketsResolved:      8,
            ticketAvgResolutionHrs: 6,
            interactionsLogged:   22,
          },
          attainment: {
            salesCount:  { actual: 12, target: 5, pct: 2.4 },
            salesValue:  { actual: 4500000, target: 5000000, pct: 0.9 },
            leadsWorked: { actual: 40, target: 50, pct: 0.8 },
            conversions: { actual: 12, target: 5, pct: 2.4 },
            taskSlaRate: { actual: 0.85, target: 0.9, pct: 0.944 },
          },
          teamSize: 8,
          teamRollup: {
            leadsWorked:       120,
            leadsConverted:    36,
            conversionRate:    0.3,
            salesCount:        36,
            salesValue:        13500000,
            tasksCompleted:    165,
            tasksOverdue:      9,
            taskSlaRate:       0.83,
            ticketsResolved:   24,
            ticketAvgResolutionHrs: 7,
            interactionsLogged: 66,
            teamSize:          8,
          },
        },
      ],
      orgRollup: {
        leadsWorked:       120,
        leadsConverted:    36,
        conversionRate:    0.3,
        salesCount:        36,
        salesValue:        13500000,
        tasksCompleted:    165,
        tasksOverdue:      9,
        taskSlaRate:       0.83,
        ticketsResolved:   24,
        ticketAvgResolutionHrs: 7,
        interactionsLogged: 66,
      },
    },
  },
};

describe('OrgPerformancePage', () => {
  beforeEach(() => {
    peopleAPI.org.mockResolvedValue(NEW_SHAPE_RESPONSE);
    peopleAPI.moraleOrg.mockRejectedValue(new Error('no morale'));
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  it('renders head name after data loads', async () => {
    render(<Wrapper><OrgPerformancePage /></Wrapper>);
    expect(await screen.findByText('Priya Sharma')).toBeInTheDocument();
  });

  it('renders teamSize for the head', async () => {
    render(<Wrapper><OrgPerformancePage /></Wrapper>);
    await screen.findByText('Priya Sharma');
    expect(screen.getByTestId('team-size')).toHaveTextContent('8');
  });

  it('renders a team rollup sales value without NaN', async () => {
    render(<Wrapper><OrgPerformancePage /></Wrapper>);
    await screen.findByText('Priya Sharma');
    // 13500000 → ₹1.35 Cr (formatted by MetricTile) — appears in both org rollup and team rollup
    expect(screen.queryByText(/NaN/)).toBeNull();
    const crElements = screen.getAllByText(/₹1\.35 Cr/);
    expect(crElements.length).toBeGreaterThanOrEqual(1);
  });

  it('renders the org rollup section', async () => {
    render(<Wrapper><OrgPerformancePage /></Wrapper>);
    await screen.findByText('Priya Sharma');
    expect(screen.getByText('All teams together')).toBeInTheDocument();
  });

  it('shows target vs achievement for a head exactly as the server worked it out', async () => {
    render(<Wrapper><OrgPerformancePage /></Wrapper>);
    await screen.findByText('Priya Sharma');
    // salesValue pct 0.9 from the server → 90% of the ₹50 lakh monthly target
    expect(screen.getByText('90% of monthly target (₹50.00 lakh)')).toBeInTheDocument();
  });

  it('says so when the numbers could not be loaded', async () => {
    peopleAPI.org.mockRejectedValue(new Error('network'));
    render(<Wrapper><OrgPerformancePage /></Wrapper>);
    expect(await screen.findByText(/could not load the company's numbers/i)).toBeInTheDocument();
  });

  it('shows "No department heads yet" when heads array is empty', async () => {
    peopleAPI.org.mockResolvedValue({
      data: { data: { heads: [], orgRollup: {} } },
    });
    render(<Wrapper><OrgPerformancePage /></Wrapper>);
    expect(await screen.findByText(/No department heads yet/)).toBeInTheDocument();
  });
});
