// Regression test for the reports templates table columns.
// Guards the blank-page crash: DataTable calls render(value, row), so columns must
// read off `row` (2nd arg). A template with no `schedule`/`delivery` must not throw.
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import theme from '../../theme';
import DataTable from '../../components/common/DataTable';
import { buildColumns } from './ReportTemplateListPage';

const rows = [
  {
    _id: '1', name: 'Weekly board report', blocks: [{}, {}, {}], status: 'active',
    schedule: { enabled: true, frequency: 'weekly', dayOfWeek: 1, time: '09:00', timezone: 'Asia/Kolkata', nextRunAt: '2026-06-15T03:30:00.000Z' },
    delivery: { recipients: [{ email: 'a@b.com', name: 'Asha' }, { email: 'c@d.com' }] },
    updatedAt: '2026-06-14T00:00:00.000Z',
  },
  // The crash case: a manual template with NO schedule and NO delivery.
  { _id: '2', name: 'Manual template', blocks: [], status: 'active' },
  {
    _id: '3', name: 'Monthly', status: 'paused',
    schedule: { enabled: true, frequency: 'monthly', dayOfMonth: 1, time: '08:00' },
    delivery: { recipients: [] },
  },
];

const renderTable = (opts) =>
  render(
    <ThemeProvider theme={theme}>
      <DataTable columns={buildColumns(opts)} rows={rows} rowKey="_id" />
    </ThemeProvider>
  );

describe('ReportTemplateListPage columns', () => {
  it('renders scheduled + manual templates without crashing', () => {
    expect(() => renderTable()).not.toThrow();
    expect(screen.getByText('Weekly board report')).toBeInTheDocument();
    expect(screen.getByText('Manual template')).toBeInTheDocument();
  });

  it('says the schedule in words, and "Only when asked" when there is none', () => {
    renderTable();
    expect(screen.getByText('Every Monday at 9:00 am')).toBeInTheDocument();
    expect(screen.getByText('Every month on the 1st at 8:00 am')).toBeInTheDocument();
    expect(screen.getByText('Only when asked')).toBeInTheDocument(); // template #2 (no schedule)
    expect(screen.getByText('Paused')).toBeInTheDocument();          // template #3 will not run while paused
  });

  it('says what each report covers', () => {
    renderTable();
    expect(screen.getAllByText('Last 30 days · All projects')).toHaveLength(3);
    expect(screen.getByText('3 sections')).toBeInTheDocument();
  });

  it('summarises recipients', () => {
    renderTable();
    expect(screen.getByText('Emailed to 2 people')).toBeInTheDocument();
    expect(screen.getByText('Nobody on the email list')).toBeInTheDocument();
  });

  it('shows when each report was last created, from real past reports only', () => {
    renderTable({ lastCreated: { 1: '2026-12-07T12:00:00.000Z' }, lastCreatedComplete: true });
    expect(screen.getByText('7 Dec 2026')).toBeInTheDocument();
    expect(screen.getAllByText('Not created yet')).toHaveLength(2);
  });

  it('offers "Create report now" only to people who may create reports', () => {
    const onCreateNow = jest.fn();
    const { unmount } = renderTable({ canManage: false, onCreateNow });
    expect(screen.queryByText('Create report now')).not.toBeInTheDocument();
    unmount();

    renderTable({ canManage: true, onCreateNow });
    const buttons = screen.getAllByText('Create report now');
    expect(buttons).toHaveLength(3);
    fireEvent.click(buttons[1]);
    expect(onCreateNow).toHaveBeenCalledWith(rows[1]);
  });
});
