// src/components/whatsapp/__tests__/WhatsAppSendDialog.test.js
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import WhatsAppButton from '../WhatsAppButton';
import { whatsappAPI } from '../../../services/whatsappApi';

jest.setTimeout(30000);

const mockEnqueue = jest.fn();
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mockEnqueue }) }));

let mockPermissions = ['sales:view'];
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({
    isOwner: false,
    permissions: mockPermissions,
    checkPerm: (p) => mockPermissions.includes(p),
  }),
}));

jest.mock('../../../services/whatsappApi', () => ({
  whatsappAPI: {
    getOptions: jest.fn(),
    compose: jest.fn(),
    log: jest.fn(),
    downloadPdf: jest.fn(),
  },
}));

const options = {
  recipient: { name: 'Rahul Sharma', kind: 'buyer', phone: '919876543210', phoneDisplay: '+91 98765 43210', hasPhone: true },
  defaultLanguage: 'en',
  suggested: 'booking_congrats',
  templates: [
    { key: 'document_request', title: 'Ask for documents', available: false, reason: 'All documents are already in.', hasHindi: true, linkDocument: null, asks: [] },
    { key: 'booking_congrats', title: 'Booking congratulations', available: true, reason: null, hasHindi: true, linkDocument: null, asks: [] },
    {
      key: 'cost_sheet_share', title: 'Share the cost sheet', available: true, reason: null, hasHindi: true, linkDocument: 'cost_sheet',
      asks: [{ key: 'reason', label: 'Reason', type: 'text', value: '' }],
    },
  ],
  documents: [{ kind: 'cost_sheet', label: 'Cost sheet', available: true, pdf: true, pdfPath: '/api/whatsapp/documents/cost_sheet/s1/pdf', fileName: 'Cost-Sheet.pdf' }],
};

const composed = {
  templateKey: 'cost_sheet_share',
  templateTitle: 'Share the cost sheet',
  language: 'hi',
  text: 'Namaste Rahul, aapki cost sheet: https://x.test/doc/abc',
  recipientName: 'Rahul Sharma',
  phone: '919876543210',
  phoneDisplay: '+91 98765 43210',
  waUrl: 'https://wa.me/919876543210?text=ignored',
  link: { id: 'link1', url: 'https://x.test/doc/abc', kind: 'cost_sheet', label: 'Cost sheet', expiresAt: '2027-01-12T10:00:00.000Z', openCount: 2, active: true },
  missing: ['visit_time'],
};

describe('WhatsAppSendDialog', () => {
  const realOpen = window.open;
  beforeEach(() => {
    jest.clearAllMocks();
    mockPermissions = ['sales:view'];
    window.open = jest.fn();
  });
  afterAll(() => { window.open = realOpen; });

  it('picks a message, prepares it, lets the person edit it, then logs and opens wa.me with the edited text', async () => {
    whatsappAPI.getOptions.mockResolvedValue({ data: { success: true, data: options } });
    whatsappAPI.compose.mockResolvedValue({ data: { success: true, data: composed } });
    whatsappAPI.log.mockResolvedValue({ data: { success: true, data: { logId: 'log1', summary: 'WhatsApp message prepared by Priya Sharma' } } });
    const onPrepared = jest.fn();

    render(<WhatsAppButton type="sale" id="s1" onPrepared={onPrepared} />);
    fireEvent.click(screen.getByRole('button', { name: 'Message on WhatsApp' }));

    await waitFor(() => expect(whatsappAPI.getOptions).toHaveBeenCalledWith('sale', 's1'));
    expect(await screen.findByText('Rahul Sharma')).toBeInTheDocument();

    // The suggested message is picked; unavailable ones are greyed with the reason.
    expect(screen.getByRole('radio', { name: /Booking congratulations/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Ask for documents/ })).toBeDisabled();
    expect(screen.getByText('All documents are already in.')).toBeInTheDocument();

    // Choose the cost sheet, switch to Hindi, fill the small detail.
    fireEvent.click(screen.getByRole('radio', { name: /Share the cost sheet/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Hindi' }));
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Revised price' } });
    fireEvent.click(screen.getByRole('button', { name: 'Prepare message' }));

    await waitFor(() => expect(whatsappAPI.compose).toHaveBeenCalledWith({
      type: 'sale', id: 's1', templateKey: 'cost_sheet_share', language: 'hi', extra: { reason: 'Revised price' },
    }));

    // Review: the message, the blanks note, the share link and the PDF option.
    const box = await screen.findByLabelText('Message');
    expect(box).toHaveValue(composed.text);
    expect(screen.getByText(/Fill in the blanks before sending/)).toBeInTheDocument();
    expect(screen.getByText('Works until 12 Jan 2027')).toBeInTheDocument();
    expect(screen.getByText('Opened 2 times')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download PDF/ })).toBeInTheDocument();

    const edited = 'Namaste Rahul ji & family, aapki cost sheet: https://x.test/doc/abc';
    fireEvent.change(box, { target: { value: edited } });
    fireEvent.click(screen.getByRole('button', { name: /Open WhatsApp/ }));

    expect(window.open).toHaveBeenCalledWith(
      `https://wa.me/919876543210?text=${encodeURIComponent(edited)}`,
      '_blank',
      'noopener,noreferrer'
    );
    await waitFor(() => expect(whatsappAPI.log).toHaveBeenCalledWith({
      type: 'sale', id: 's1', templateKey: 'cost_sheet_share', language: 'hi', text: edited,
      linkId: 'link1', method: 'link', bulk: false,
    }));
    await waitFor(() => expect(mockEnqueue).toHaveBeenCalledWith(
      'WhatsApp message prepared — it is on the timeline.', { variant: 'success' }
    ));
    expect(onPrepared).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByLabelText('Message')).not.toBeInTheDocument());
  });

  it('warns when there is no phone number and opens WhatsApp without a number', async () => {
    whatsappAPI.getOptions.mockResolvedValue({
      data: { success: true, data: { ...options, recipient: { name: 'Asha Rao', kind: 'buyer', phone: null, phoneDisplay: null, hasPhone: false } } },
    });
    whatsappAPI.compose.mockResolvedValue({
      data: { success: true, data: { ...composed, templateKey: 'booking_congrats', language: 'en', recipientName: 'Asha Rao', phone: null, phoneDisplay: null, link: null, missing: [], text: 'Congratulations Asha!' } },
    });
    whatsappAPI.log.mockResolvedValue({ data: { success: true, data: {} } });

    render(<WhatsAppButton type="sale" id="s2" />);
    fireEvent.click(screen.getByRole('button', { name: 'Message on WhatsApp' }));
    expect(await screen.findByText(/No phone number is saved for Asha Rao/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Prepare message' }));
    await screen.findByLabelText('Message');
    expect(screen.queryByText(/Fill in the blanks/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Open WhatsApp/ }));

    expect(window.open).toHaveBeenCalledWith(`https://wa.me/?text=${encodeURIComponent('Congratulations Asha!')}`, '_blank', 'noopener,noreferrer');
    await waitFor(() => expect(whatsappAPI.log).toHaveBeenCalledWith(expect.objectContaining({
      templateKey: 'booking_congrats', method: 'text', text: 'Congratulations Asha!',
    })));
    expect(whatsappAPI.log.mock.calls[0][0]).not.toHaveProperty('linkId');
    await waitFor(() => expect(screen.queryByLabelText('Message')).not.toBeInTheDocument());
  });

  it('shows no button to people who cannot see that kind of record', () => {
    mockPermissions = ['leads:view'];
    render(<WhatsAppButton type="sale" id="s1" />);
    expect(screen.queryByRole('button', { name: 'Message on WhatsApp' })).not.toBeInTheDocument();
  });

  it('shows the server reason when the message cannot be prepared', async () => {
    whatsappAPI.getOptions.mockResolvedValue({ data: { success: true, data: options } });
    whatsappAPI.compose.mockRejectedValue({ response: { status: 403, data: { message: 'You cannot share the cost sheet.' } } });
    render(<WhatsAppButton type="sale" id="s1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Message on WhatsApp' }));
    await screen.findByRole('radio', { name: /Share the cost sheet/ });
    fireEvent.click(screen.getByRole('radio', { name: /Share the cost sheet/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Prepare message' }));
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText('You cannot share the cost sheet.')).toBeInTheDocument();
    expect(window.open).not.toHaveBeenCalled();
  });
});
