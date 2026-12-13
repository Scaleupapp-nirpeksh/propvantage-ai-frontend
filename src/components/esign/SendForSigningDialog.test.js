import React from 'react';
import { render, screen, fireEvent, waitFor, configure } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SendForSigningDialog from './SendForSigningDialog';
import { esignAPI } from '../../services/esignAPI';

jest.mock('../../services/esignAPI', () => {
  const actual = jest.requireActual('../../services/esignAPI');
  return { ...actual, esignAPI: { getOptions: jest.fn(), send: jest.fn() } };
});
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ isOwner: false, checkPerm: (p) => p === 'esign:send' }),
}));

const options = (over = {}) => ({
  legalNote: 'Legal note',
  legalPoints: ['Good for acknowledgements, cost sheet acceptance, booking forms and letters.'],
  documentKinds: [
    { id: 'cost_sheet', label: 'Cost sheet acceptance', canMake: true, needsUpload: false, sourceOptions: null },
    { id: 'demand_letter', label: 'Demand letter acknowledgement', canMake: true, needsUpload: false, sourceOptions: [{ id: 'inv1', label: 'INV-1 · ₹5,00,000' }, { id: 'inv2', label: 'INV-2 · ₹2,00,000' }] },
    { id: 'other', label: 'Document', canMake: false, needsUpload: true, sourceOptions: null },
  ],
  roles: [{ id: 'buyer', label: 'Buyer' }, { id: 'co_applicant', label: 'Co-applicant' }, { id: 'other', label: 'Signer' }],
  linked: { kind: 'sale', id: 's1', label: 'Booking B-101 · Unit 1203 · Asha Rao' },
  suggestedSigners: [
    { name: 'Asha Rao', email: 'asha@example.com', phone: '9876543210', role: 'buyer', hasEmail: true },
    { name: 'Vikram Rao', email: '', phone: '', role: 'co_applicant', hasEmail: false },
  ],
  provider: { connected: false },
  expiry: { defaultDays: 7, minDays: 1, maxDays: 90 },
  maxSigners: 10,
  smsAvailable: false,
  ...over,
});

const sentRequest = { id: 'r1', reference: 'SIGN-7F3K2Q', method: 'otp', signingOrder: 'sequential', signers: [{ name: 'Asha Rao' }] };

const show = (props = {}) => render(
  <MemoryRouter>
    <SendForSigningDialog open onClose={jest.fn()} linkedKind="sale" linkedId="s1" {...props} />
  </MemoryRouter>,
);

configure({ asyncUtilTimeout: 10000 });
jest.setTimeout(40000);

describe('SendForSigningDialog', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fills in the people who would normally sign, and warns about a missing email', async () => {
    esignAPI.getOptions.mockResolvedValue({ data: { data: options() } });
    show();
    expect(await screen.findByDisplayValue('Asha Rao')).toBeInTheDocument();
    expect(esignAPI.getOptions).toHaveBeenCalledWith('sale', 's1');
    expect(screen.getByDisplayValue('asha@example.com')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Vikram Rao')).toBeInTheDocument();
    expect(screen.getByText(/No email is saved for Vikram Rao/)).toBeInTheDocument();
    expect(screen.getByText('Booking B-101 · Unit 1203 · Asha Rao')).toBeInTheDocument();
    expect(screen.getByText("We'll make this from the record.")).toBeInTheDocument();
    expect(screen.getByText(/cost sheet acceptance, booking forms and letters/)).toBeInTheDocument();
  });

  it('does not send while a signer has no email', async () => {
    esignAPI.getOptions.mockResolvedValue({ data: { data: options() } });
    show();
    await screen.findByDisplayValue('Asha Rao');
    fireEvent.click(screen.getByRole('button', { name: 'Send for signing' }));
    expect(await screen.findByText('Enter an email for Vikram Rao. The signing code is sent there.')).toBeInTheDocument();
    expect(esignAPI.send).not.toHaveBeenCalled();
  });

  it('sends the attached PDF as a file upload', async () => {
    esignAPI.getOptions.mockResolvedValue({ data: { data: options() } });
    esignAPI.send.mockResolvedValue({ data: { data: sentRequest } });
    const onSent = jest.fn();
    show({ onSent });
    await screen.findByDisplayValue('Asha Rao');

    fireEvent.change(screen.getAllByLabelText('Email')[1], { target: { value: 'vikram@example.com' } });
    const pdf = new File(['%PDF-1.4'], 'letterhead.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByTestId('esign-file-input'), { target: { files: [pdf] } });
    expect(await screen.findByText('letterhead.pdf')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send for signing' }));

    await waitFor(() => expect(esignAPI.send).toHaveBeenCalled());
    const body = esignAPI.send.mock.calls[0][0];
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('file')).toBe(pdf);
    expect(body.get('documentKind')).toBe('cost_sheet');
    expect(body.get('linkedKind')).toBe('sale');
    expect(body.get('linkedId')).toBe('s1');
    expect(body.get('method')).toBe('otp');
    expect(body.get('expiresInDays')).toBe('7');
    expect(JSON.parse(body.get('signers'))).toEqual([
      { name: 'Asha Rao', email: 'asha@example.com', phone: '9876543210', role: 'buyer' },
      { name: 'Vikram Rao', email: 'vikram@example.com', phone: '', role: 'co_applicant' },
    ]);
    expect(await screen.findByText('Reference SIGN-7F3K2Q')).toBeInTheDocument();
    expect(onSent).toHaveBeenCalledWith(sentRequest);
    expect(screen.getByRole('button', { name: 'See the progress' })).toBeInTheDocument();
  });

  it('sends plain details, with the chosen demand letter, when nothing is attached', async () => {
    esignAPI.getOptions.mockResolvedValue({ data: { data: options({ suggestedSigners: [options().suggestedSigners[0]] }) } });
    esignAPI.send.mockResolvedValue({ data: { data: sentRequest } });
    show();
    await screen.findByDisplayValue('Asha Rao');
    fireEvent.change(screen.getByLabelText('Document'), { target: { value: 'demand_letter' } });
    fireEvent.change(screen.getByLabelText('Which demand letter?'), { target: { value: 'inv2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send for signing' }));

    await waitFor(() => expect(esignAPI.send).toHaveBeenCalled());
    const body = esignAPI.send.mock.calls[0][0];
    expect(body).not.toBeInstanceOf(FormData);
    expect(body).toEqual(expect.objectContaining({
      documentKind: 'demand_letter', sourceId: 'inv2', linkedKind: 'sale', linkedId: 's1', method: 'otp', signingOrder: 'sequential', expiresInDays: 7,
    }));
  });

  it('asks for the PDF when the document cannot be made from the record', async () => {
    esignAPI.getOptions.mockResolvedValue({ data: { data: options({ suggestedSigners: [options().suggestedSigners[0]] }) } });
    show();
    await screen.findByDisplayValue('Asha Rao');
    fireEvent.change(screen.getByLabelText('Document'), { target: { value: 'other' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send for signing' }));
    expect(await screen.findByText('Attach the PDF you want signed.')).toBeInTheDocument();
    expect(esignAPI.send).not.toHaveBeenCalled();
  });

  it('offers Aadhaar e-sign and an e-stamp only when the company has connected its provider', async () => {
    esignAPI.getOptions.mockResolvedValue({
      data: {
        data: options({
          suggestedSigners: [options().suggestedSigners[0]],
          provider: { connected: true, providerName: 'Leegality', verified: false, signMethods: ['aadhaar', 'dsc', 'virtual'], supportsStamp: true, defaults: { signMethod: 'aadhaar', stampState: 'Maharashtra' } },
        }),
      },
    });
    esignAPI.send.mockResolvedValue({ data: { data: { ...sentRequest, method: 'provider' } } });
    show();
    fireEvent.click(await screen.findByRole('radio', { name: /Aadhaar e-sign through Leegality/ }));
    expect(screen.getByText('Not yet tried with a real account')).toBeInTheDocument();
    expect(screen.getByLabelText('How they sign')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Add an e-stamp' }));
    expect(screen.getByText('Enter the value your team has decided; PropVantage does not work out stamp duty.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send for signing' }));
    expect(await screen.findByText('Enter the stamp value your team has decided, in rupees.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Stamp value (₹)'), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send for signing' }));
    await waitFor(() => expect(esignAPI.send).toHaveBeenCalled());
    const body = esignAPI.send.mock.calls[0][0];
    expect(body.method).toBe('provider');
    expect(body.signers[0].signMethod).toBe('aadhaar');
    expect(body.stamp).toEqual(expect.objectContaining({ wanted: true, state: 'Maharashtra', value: 500 }));
  });
});
