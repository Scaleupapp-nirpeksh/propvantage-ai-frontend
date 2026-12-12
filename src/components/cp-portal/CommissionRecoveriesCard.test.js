import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CommissionRecoveriesCard, { recoveriesIntro, recoveryCauseLine } from './CommissionRecoveriesCard';
import { cpCommissionRecoveriesAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  cpCommissionRecoveriesAPI: { list: jest.fn() },
}));

const cancelled = {
  _id: 'r1', cause: 'booking_cancelled', bookingCancelledAt: '2026-12-05T00:00:00.000Z',
  developer: { name: 'Skyline Homes' }, sale: { bookingDate: '2026-11-01T00:00:00.000Z', project: { name: 'Skyline One' } },
  prospect: { firstName: 'Asha', lastName: 'Rao' },
  amount: 50000, amountRecovered: 0, outstandingAmount: 50000, currency: 'INR', status: 'to_recover', recoveries: [],
};
const removed = {
  ...cancelled, _id: 'r2', cause: 'attribution_removed', bookingCancelledAt: null,
  createdAt: '2026-12-09T00:00:00.000Z', prospect: { firstName: 'Meera', lastName: 'Iyer' },
};

describe('commission to return: wording follows what happened to the booking', () => {
  test('the opening sentence', () => {
    expect(recoveriesIntro([cancelled])).toBe('Commission was paid to you on a booking that was later cancelled.');
    expect(recoveriesIntro([cancelled, cancelled])).toBe('Commission was paid to you on these bookings that were later cancelled.');
    expect(recoveriesIntro([removed])).toBe('Commission was paid to you on a booking that you were later removed from.');
    expect(recoveriesIntro([cancelled, removed])).toMatch(/each was cancelled, or you were removed from it/);
    // An entry saved before the cause was kept is a cancelled booking.
    expect(recoveriesIntro([{ ...cancelled, cause: undefined }])).toMatch(/later cancelled/);
  });

  test('the line under each booking', () => {
    expect(recoveryCauseLine(cancelled)).toBe('cancelled on 5 Dec 2026');
    expect(recoveryCauseLine(removed)).toBe('you were removed from this booking on 9 Dec 2026');
    expect(recoveryCauseLine({ cause: 'attribution_removed' })).toBe('you were removed from this booking');
  });

  test('a booking the firm was removed from is never called cancelled', async () => {
    cpCommissionRecoveriesAPI.list.mockResolvedValue({
      data: { data: [removed], summary: { toRecoverCount: 1, toRecoverAmount: 50000 } },
    });
    render(<MemoryRouter><CommissionRecoveriesCard /></MemoryRouter>);
    expect(await screen.findByText('Commission to return')).toBeInTheDocument();
    expect(screen.getByText('Meera Iyer')).toBeInTheDocument();
    expect(screen.getByText(/you were removed from this booking on 9 Dec 2026/)).toBeInTheDocument();
    expect(screen.queryByText(/cancelled/i)).not.toBeInTheDocument();
  });

  test('shows nothing when there is nothing to return', async () => {
    cpCommissionRecoveriesAPI.list.mockResolvedValue({ data: { data: [] } });
    const { container } = render(<MemoryRouter><CommissionRecoveriesCard /></MemoryRouter>);
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });
});
