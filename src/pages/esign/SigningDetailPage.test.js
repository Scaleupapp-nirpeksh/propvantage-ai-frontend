import React from 'react';
import { render, screen, fireEvent, waitFor, within, configure } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import SigningDetailPage from './SigningDetailPage';
import { esignAPI } from '../../services/esignAPI';

jest.mock('../../services/esignAPI', () => ({
  esignAPI: {
    get: jest.fn(), remind: jest.fn(), cancel: jest.fn(), newLink: jest.fn(), finishAgain: jest.fn(), checkNow: jest.fn(), downloadFile: jest.fn(),
  },
}));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ isOwner: true, checkPerm: () => true }) }));
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: jest.fn() }) }));

const signedAsha = {
  id: 'a', name: 'Asha Rao', email: 'asha@example.com', phone: '', role: 'buyer', roleLabel: 'Buyer', order: 1, status: 'signed',
  sentAt: '2026-12-10T05:00:00.000Z', firstOpenedAt: '2026-12-10T06:00:00.000Z', signedAt: '2026-12-10T06:10:00.000Z', locked: false,
  audit: {
    typedName: 'Asha Rao', email: 'asha@example.com', methodLabel: 'One-time code by email', codeVerified: true,
    codeVerifiedAt: '2026-12-10T06:10:00.000Z', signedAtIST: '10 Dec 2026, 11:40:00 am IST', ipAddress: '203.0.113.7', device: 'iPhone, Safari',
    userAgent: 'Mozilla/5.0', documentViewedAt: '2026-12-10T06:05:00.000Z', documentHashBefore: 'a'.repeat(64), documentHashAfter: '',
    inPerson: false, hasDrawnSignature: true, consentText: 'I have read it.',
  },
};
const lockedVikram = {
  id: 'b', name: 'Vikram Rao', email: 'vikram@example.com', role: 'co_applicant', roleLabel: 'Co-applicant', order: 2, status: 'opened',
  sentAt: '2026-12-10T06:10:00.000Z', locked: true, audit: {},
};

const detail = (over = {}) => ({
  id: 'r1', reference: 'SIGN-7F3K2Q', title: 'Cost sheet acceptance - Booking B-101', documentKindLabel: 'Cost sheet acceptance',
  linkedKind: 'sale', linkedId: 's1', linkedLabel: 'Booking B-101', method: 'otp', methodLabel: 'One-time code by email',
  signingOrder: 'sequential', status: 'in_progress', expiresAt: '2026-12-17T05:00:00.000Z', createdAt: '2026-12-10T05:00:00.000Z',
  createdByName: 'Ravi Kumar', progress: { signed: 1, total: 2 }, hasSignedCopy: false, pageCount: 3,
  signers: [signedAsha, lockedVikram],
  original: { fileName: 'cost-sheet.pdf', sha256: 'b'.repeat(64), pageCount: 3, source: 'generated' },
  signedFile: null, stamp: null, providerStatus: '',
  events: [
    { at: '2026-12-10T05:00:00.000Z', type: 'created', signerId: null, note: 'Cost sheet acceptance sent by Ravi Kumar' },
    { at: '2026-12-10T06:10:00.000Z', type: 'signed', signerId: 'a', note: 'Signed as "Asha Rao"' },
  ],
  legalNote: 'Signing with a one-time code creates an electronic record.',
  ...over,
});

const show = () => render(
  <MemoryRouter initialEntries={['/documents/signing/r1']}>
    <Routes><Route path="/documents/signing/:id" element={<SigningDetailPage />} /></Routes>
  </MemoryRouter>,
);

configure({ asyncUtilTimeout: 10000 });
jest.setTimeout(40000);

describe('SigningDetailPage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows each signer, the signing record and the history', async () => {
    esignAPI.get.mockResolvedValue({ data: { data: detail() } });
    show();
    expect(await screen.findByText('Cost sheet acceptance - Booking B-101')).toBeInTheDocument();
    expect(esignAPI.get).toHaveBeenCalledWith('r1');
    expect(screen.getByText('1 of 2 signed')).toBeInTheDocument();
    expect(screen.getByText('Locked: wrong codes')).toBeInTheDocument();
    expect(screen.getByText(/this link is locked\. Make a new link/)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Signing record'));
    expect(screen.getByText('203.0.113.7')).toBeInTheDocument();
    expect(screen.getByText('10 Dec 2026, 11:40:00 am IST')).toBeInTheDocument();
    expect(screen.getByText('iPhone, Safari')).toBeInTheDocument();

    expect(screen.getByText('Signed · Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('Signing with a one-time code creates an electronic record.')).toBeInTheDocument();
  });

  it('makes a new link for one signer after a warning', async () => {
    esignAPI.get.mockResolvedValue({ data: { data: detail() } });
    esignAPI.newLink.mockResolvedValue({ data: { message: 'A new link was emailed to Vikram Rao.', data: detail({ signers: [signedAsha, { ...lockedVikram, locked: false, status: 'sent' }] }) } });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'New link' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/the lock from wrong codes is cleared/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Make a new link' }));
    await waitFor(() => expect(esignAPI.newLink).toHaveBeenCalledWith('r1', 'b'));
    await waitFor(() => expect(screen.queryByText('Locked: wrong codes')).not.toBeInTheDocument());
  });

  it('offers to finish again when everyone signed but the signed copy was not made', async () => {
    const allSigned = detail({ progress: { signed: 2, total: 2 }, signers: [signedAsha, { ...lockedVikram, status: 'signed', locked: false }] });
    esignAPI.get.mockResolvedValue({ data: { data: allSigned } });
    esignAPI.finishAgain.mockResolvedValue({ data: { data: { ...allSigned, status: 'completed', hasSignedCopy: true, completedAt: '2026-12-10T07:00:00.000Z' } } });
    show();
    expect(await screen.findByText('Everyone has signed, but the signed copy was not made yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try finishing again' }));
    await waitFor(() => expect(esignAPI.finishAgain).toHaveBeenCalledWith('r1'));
    expect(await screen.findByRole('button', { name: 'Download signed copy' })).toBeInTheDocument();
  });
});
