// src/pages/settings/leadsources/AdReportingCard.test.js
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { leadSourcesAPI } from '../../../services/api';
import AdReportingCard from './AdReportingCard';

jest.mock('../../../services/api', () => ({
  leadSourcesAPI: {
    getAdReporting: jest.fn(),
    saveGoogle: jest.fn(),
    newGoogleLink: jest.fn(),
    saveMeta: jest.fn(),
    forgetMetaKey: jest.fn(),
    sendMetaTest: jest.fn(),
    getAdEvents: jest.fn(),
    retryAdEvent: jest.fn(),
  },
}));
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: jest.fn() }) }));

const stages = (key) => ({
  qualified: { on: true, [key]: 'Qualified', status: 'Qualified' },
  site_visit: { on: true, [key]: 'Site Visit Completed', status: 'Site Visit Completed' },
  booked: { on: true, [key]: 'Booked', status: 'Booked', useBookingValue: false },
});
const view = (over = {}) => ({
  google: { title: 'Tell Google Ads what became a booking', blurb: 'g', steps: ['Make the conversion actions.'], enabled: false, fileAddress: null, stages: stages('name'), ...over.google },
  meta: { title: 'Tell Meta what became a booking', blurb: 'm', steps: [], enabled: false, datasetId: '123456789012345', keySaved: true, keyHint: 'WXYZ', testEventCode: 'TEST1', stages: stages('eventName'), ...over.meta },
});

beforeEach(() => {
  jest.clearAllMocks();
  leadSourcesAPI.getAdReporting.mockResolvedValue({ data: { data: view() } });
  leadSourcesAPI.getAdEvents.mockResolvedValue({
    data: { data: [{ id: 'e1', leadName: 'Amit Shah', eventName: 'Booked', statusLabel: 'Will try again', reachedAt: '2026-12-12T10:00:00Z', problem: 'We could not reach Meta. We will try again.', canRetry: true }] },
  });
});

describe('AdReportingCard', () => {
  it('shows only the last four characters of the saved Meta key, never the key', async () => {
    render(<AdReportingCard />);
    expect(await screen.findByLabelText(/Access key \(saved, ends in WXYZ\)/)).toHaveValue('');
    expect(await screen.findByText(/Amit Shah · Booked · Will try again/)).toBeInTheDocument();
  });

  it('switching Google on asks the server and then shows the private link', async () => {
    leadSourcesAPI.saveGoogle.mockResolvedValue({
      data: { data: view({ google: { enabled: true, fileAddress: 'https://api.prop-vantage.com/api/public/lead-sources/abc/google-conversions.csv' } }) },
    });
    render(<AdReportingCard />);
    fireEvent.click(await screen.findByLabelText('Tell Google Ads on or off'));
    await waitFor(() => expect(leadSourcesAPI.saveGoogle).toHaveBeenCalledWith(expect.objectContaining({ enabled: true })));
    expect(await screen.findByDisplayValue(/google-conversions\.csv$/)).toBeInTheDocument();
  });

  it('a new key is sent only when typed; saving keeps the stage names', async () => {
    leadSourcesAPI.saveMeta.mockResolvedValue({ data: { data: view(), message: 'Saved.' } });
    render(<AdReportingCard />);
    fireEvent.change(await screen.findByLabelText(/Access key/), { target: { value: 'EAAB-new-key-0000000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(leadSourcesAPI.saveMeta).toHaveBeenCalledWith(expect.objectContaining({
      datasetId: '123456789012345', accessToken: 'EAAB-new-key-0000000000', testEventCode: 'TEST1',
      stages: expect.objectContaining({ booked: { on: true, eventName: 'Booked' } }),
    })));
  });
});
