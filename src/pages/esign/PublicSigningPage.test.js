import React from 'react';
import { render, screen, fireEvent, waitFor, configure } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import PublicSigningPage from './PublicSigningPage';
import { publicEsignAPI } from '../../services/esignAPI';

jest.mock('../../services/esignAPI', () => ({
  publicEsignAPI: {
    open: jest.fn(), getDocument: jest.fn(), sendCode: jest.fn(), sign: jest.fn(), decline: jest.fn(),
  },
  documentUrl: (t) => `http://api.test/api/public/esign/sign/${t}/document`,
  signedCopyUrl: (t) => `http://api.test/api/public/esign/sign/${t}/signed`,
}));

const page = (over = {}) => ({
  reference: 'SIGN-7F3K2Q',
  title: 'Cost sheet acceptance - Booking B-101',
  message: 'Please sign by Friday.',
  documentKindLabel: 'Cost sheet acceptance',
  orgName: 'Skyline Homes',
  senderName: 'Ravi Kumar',
  signer: {
    name: 'Asha Rao', email: 'as***@gmail.com', phone: '', roleLabel: 'Buyer', status: 'opened', signedAt: null,
    viewedDocument: false, codeSentTo: '', codeActive: false, attemptsLeft: 5,
  },
  status: 'in_progress',
  canSign: true,
  blocked: null,
  waitingOn: [],
  expiresAt: '2026-12-20T10:00:00.000Z',
  pageCount: 3,
  documentFingerprint: 'abc',
  consentText: 'I have read "Cost sheet acceptance" sent by Skyline Homes. I agree to sign it electronically.',
  signedCopyAvailable: false,
  progress: { signed: 0, total: 2 },
  smsAvailable: false,
  ...over,
});

const show = () => render(
  <MemoryRouter initialEntries={['/sign/tok123']}>
    <Routes><Route path="/sign/:token" element={<PublicSigningPage />} /></Routes>
  </MemoryRouter>,
);

const readNameAgree = async () => {
  fireEvent.click(await screen.findByRole('button', { name: /Read the document \(3 pages\)/ }));
  expect(await screen.findByTitle('The document to sign')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Your full name'), { target: { value: 'Asha Rao' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree/ }));
};

// CRA resets mock implementations before every test, so set these each time.
beforeEach(() => {
  window.URL.createObjectURL = jest.fn(() => 'blob:the-document');
  window.URL.revokeObjectURL = jest.fn();
});

configure({ asyncUtilTimeout: 10000 });
jest.setTimeout(40000);

describe('PublicSigningPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    publicEsignAPI.getDocument.mockResolvedValue({ data: new Blob(['%PDF'], { type: 'application/pdf' }) });
  });

  it('shows who sent what and asks to read the document first', async () => {
    publicEsignAPI.open.mockResolvedValue({ data: { data: page() } });
    show();
    expect(await screen.findByText('Cost sheet acceptance - Booking B-101')).toBeInTheDocument();
    expect(screen.getByText('Ravi Kumar')).toBeInTheDocument();
    expect(screen.getByText('Skyline Homes')).toBeInTheDocument();
    expect(screen.getByText('Please sign by Friday.')).toBeInTheDocument();
    expect(publicEsignAPI.open).toHaveBeenCalledWith('tok123');
    // Nothing can be done before the document is read.
    expect(screen.getByLabelText('Your full name')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Email me a code' })).toBeDisabled();
  });

  it('reads the document, then emails a code and asks for it', async () => {
    publicEsignAPI.open.mockResolvedValue({ data: { data: page() } });
    publicEsignAPI.sendCode.mockResolvedValue({ data: { data: { sentTo: 'as***@gmail.com', channel: 'email', expiresInMinutes: 10 } } });
    show();
    await readNameAgree();
    expect(publicEsignAPI.getDocument).toHaveBeenCalledWith('tok123');

    fireEvent.click(screen.getByRole('button', { name: 'Email me a code' }));
    expect(await screen.findByText(/We sent a 6-digit code to/)).toBeInTheDocument();
    expect(screen.getByText('as***@gmail.com')).toBeInTheDocument();
    expect(screen.getByLabelText('6-digit code')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign' })).toBeDisabled();
  });

  it('shows the tries left after a wrong code', async () => {
    publicEsignAPI.open.mockResolvedValue({ data: { data: page() } });
    publicEsignAPI.sendCode.mockResolvedValue({ data: { data: { sentTo: 'as***@gmail.com' } } });
    publicEsignAPI.sign.mockRejectedValue({ response: { status: 400, data: { message: 'That code is not right. 3 tries left.', code: 'code_wrong' } } });
    show();
    await readNameAgree();
    fireEvent.click(screen.getByRole('button', { name: 'Email me a code' }));
    fireEvent.change(await screen.findByLabelText('6-digit code'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign' }));

    expect(await screen.findByText('That code is not right. 3 tries left.')).toBeInTheDocument();
    expect(publicEsignAPI.sign).toHaveBeenCalledWith('tok123', { typedName: 'Asha Rao', agree: true, code: '123456' });
  });

  it('shows the locked message once the link is locked', async () => {
    publicEsignAPI.open
      .mockResolvedValueOnce({ data: { data: page({ signer: { ...page().signer, codeActive: true, codeSentTo: 'as***@gmail.com', viewedDocument: true, attemptsLeft: 1 } }) } })
      .mockResolvedValue({
        data: {
          data: page({
            canSign: false,
            blocked: { code: 'locked', message: 'The code was entered wrongly 5 times, so this link is locked. Please ask the sender for a fresh link.' },
          }),
        },
      });
    publicEsignAPI.sign.mockRejectedValue({ response: { status: 423, data: { message: 'Locked.', code: 'locked' } } });
    show();
    expect(await screen.findByText('1 try left before this link locks.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Your full name'), { target: { value: 'Asha Rao' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /I agree/ }));
    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign' }));

    expect(await screen.findByText(/so this link is locked\. Please ask the sender for a fresh link\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign' })).not.toBeInTheDocument();
  });

  it('thanks the signer and offers the signed copy when it is ready', async () => {
    publicEsignAPI.open.mockResolvedValue({
      data: { data: page({ canSign: false, blocked: { code: 'signed', message: 'You have signed.' }, signer: { ...page().signer, status: 'signed' }, signedCopyAvailable: true, progress: { signed: 2, total: 2 } }) },
    });
    show();
    expect(await screen.findByText('Signed. Thank you.')).toBeInTheDocument();
    expect(screen.getByText('2 of 2 people have signed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Download the signed copy/ })).toHaveAttribute('href', 'http://api.test/api/public/esign/sign/tok123/signed');
  });

  it('lets the signer decline with a reason', async () => {
    publicEsignAPI.open.mockResolvedValue({ data: { data: page() } });
    publicEsignAPI.decline.mockResolvedValue({
      data: { data: page({ canSign: false, blocked: { code: 'declined', message: 'You declined to sign this document.' }, signer: { ...page().signer, status: 'declined' } }) },
    });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'I will not sign' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send my answer' }));
    expect(await screen.findByText('Please tell the sender why, in a few words.')).toBeInTheDocument();
    expect(publicEsignAPI.decline).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Your reason'), { target: { value: 'The price is wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send my answer' }));
    await waitFor(() => expect(publicEsignAPI.decline).toHaveBeenCalledWith('tok123', 'The price is wrong'));
    expect(await screen.findByText('You declined to sign this document. The sender has been told.')).toBeInTheDocument();
  });

  it('says plainly when a link is not valid', async () => {
    publicEsignAPI.open.mockRejectedValue({ response: { status: 404, data: { code: 'not_found', message: 'This link is not valid. Please check the link, or ask the sender for a new one.' } } });
    show();
    expect(await screen.findByText('This link is not valid. Please check the link, or ask the sender for a new one.')).toBeInTheDocument();
  });
});
