// src/components/whatsapp/__tests__/WhatsAppActivityCard.test.js
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import WhatsAppActivityCard from '../WhatsAppActivityCard';
import { whatsappAPI } from '../../../services/whatsappApi';

jest.setTimeout(30000);

jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ isOwner: false, permissions: ['sales:view'], checkPerm: (p) => p === 'sales:view' }),
}));

jest.mock('../../../services/whatsappApi', () => ({
  whatsappAPI: {
    getActivity: jest.fn(), getLinks: jest.fn(), switchOffLink: jest.fn(), renewLink: jest.fn(),
  },
}));

const link = {
  id: 'link1', url: 'https://x.test/doc/old', kind: 'cost_sheet', label: 'Cost sheet',
  expiresAt: '2027-01-12T10:00:00.000Z', active: true, openCount: 2,
};

describe('WhatsAppActivityCard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    whatsappAPI.getActivity.mockResolvedValue({
      data: {
        success: true,
        data: [
          { kind: 'prepared', at: '2026-12-12T10:10:00.000Z', by: 'Priya Sharma', summary: 'WhatsApp message prepared by Priya Sharma', templateTitle: 'Share the cost sheet', language: 'en', method: 'link' },
          { kind: 'opened', at: '2026-12-12T12:00:00.000Z', summary: 'Opened the cost sheet link, 2 times', linkId: 'link1', openCount: 2, active: true },
        ],
      },
    });
    whatsappAPI.getLinks.mockResolvedValue({ data: { success: true, data: [link] } });
  });

  it('lists what was prepared and lets the person switch a link off or make a new one', async () => {
    render(<WhatsAppActivityCard type="sale" id="s1" showLinks showSendButton={false} />);

    expect(await screen.findByText('WhatsApp message prepared by Priya Sharma')).toBeInTheDocument();
    expect(screen.getByText('Opened the cost sheet link, 2 times')).toBeInTheDocument();
    expect(whatsappAPI.getLinks).toHaveBeenCalledWith('sale', 's1');
    expect(screen.getByText('Works until 12 Jan 2027')).toBeInTheDocument();
    expect(screen.getByText('https://x.test/doc/old')).toBeInTheDocument();

    whatsappAPI.renewLink.mockResolvedValue({ data: { success: true, data: { ...link, id: 'link2', url: 'https://x.test/doc/new', openCount: 0 } } });
    fireEvent.click(screen.getByText('Make a new link').closest('button'));
    await waitFor(() => expect(whatsappAPI.renewLink).toHaveBeenCalledWith('link1'));
    expect(await screen.findByText('https://x.test/doc/new')).toBeInTheDocument();
    expect(screen.queryByText('https://x.test/doc/old')).not.toBeInTheDocument();
    expect(screen.getByText('Not opened yet')).toBeInTheDocument();

    whatsappAPI.switchOffLink.mockResolvedValue({ data: { success: true, data: { ...link, id: 'link2', url: undefined, active: false, expiresAt: '2027-02-01T00:00:00.000Z' } } });
    fireEvent.click(screen.getByText('Switch off').closest('button'));
    await waitFor(() => expect(whatsappAPI.switchOffLink).toHaveBeenCalledWith('link2'));
    expect(await screen.findByText('Switched off')).toBeInTheDocument();
    expect(screen.queryByText('https://x.test/doc/new')).not.toBeInTheDocument();
  });

  it('shows nothing to people who cannot see bookings', () => {
    const { container } = render(<WhatsAppActivityCard type="channel_partner" id="cp1" />);
    expect(container).toBeEmptyDOMElement();
    expect(whatsappAPI.getActivity).not.toHaveBeenCalled();
  });
});
