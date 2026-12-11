// File: src/components/reports/ScheduleDeliveryDialog.test.js
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import theme from '../../theme';
import ScheduleDeliveryDialog from './ScheduleDeliveryDialog';

const setup = (props = {}) => {
  const onSave = jest.fn();
  const onClose = jest.fn();
  render(
    <ThemeProvider theme={theme}>
      <ScheduleDeliveryDialog
        open
        schedule={{ enabled: true, frequency: 'weekly', dayOfWeek: 1, dayOfMonth: 1, time: '09:00', timezone: 'Asia/Kolkata', nextRunAt: '2026-12-14T03:30:00.000Z' }}
        delivery={{ mode: 'review_then_send', recipients: [{ email: 'asha@company.com', name: 'Asha' }], reviewers: [] }}
        access={{ gate: 'email', expiresAfterDays: 90 }}
        onSave={onSave}
        onClose={onClose}
        {...props}
      />
    </ThemeProvider>
  );
  return { onSave, onClose };
};

describe('ScheduleDeliveryDialog', () => {
  it('says the schedule in words and never asks for a typed time zone', () => {
    setup();
    expect(screen.getByText('Every Monday at 9:00 am, India time (IST)')).toBeInTheDocument();
    expect(screen.getByText('India time (IST)')).toBeInTheDocument(); // a pick list, showing the saved zone in words
    expect(screen.queryByRole('textbox', { name: /time zone/i })).not.toBeInTheDocument(); // nothing to type
    expect(screen.getAllByRole('textbox')).toHaveLength(1); // only the email box
  });

  it('refuses an incomplete email with a plain message and saves nothing', () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'rahul@' } });
    fireEvent.click(screen.getByText('Save schedule'));
    expect(screen.getByText(/"rahul@" is not a full email address/)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves exactly the fields the server stores', () => {
    const { onSave } = setup({ myEmail: 'owner@company.com' });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'rahul@company.com' } });
    fireEvent.click(screen.getByText('Add'));
    fireEvent.click(screen.getByText('Add me (owner@company.com)'));
    fireEvent.click(screen.getByText('Save schedule'));
    expect(onSave).toHaveBeenCalledWith({
      schedule: { enabled: true, frequency: 'weekly', dayOfWeek: 1, dayOfMonth: 1, time: '09:00', timezone: 'Asia/Kolkata' },
      delivery: {
        mode: 'review_then_send',
        recipients: [{ email: 'asha@company.com', name: 'Asha' }, { email: 'rahul@company.com' }, { email: 'owner@company.com' }],
        reviewers: [],
      },
      access: { gate: 'email', expiresAfterDays: 90 },
    });
  });

  it('warns when a scheduled report has nobody to email', () => {
    setup({ delivery: { mode: 'review_then_send', recipients: [] } });
    expect(screen.getByText(/Nobody is on the list yet/)).toBeInTheDocument();
  });
});
