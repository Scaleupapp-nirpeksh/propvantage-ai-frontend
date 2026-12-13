import React from 'react';
import { render, screen, fireEvent, waitFor, configure } from '@testing-library/react';
import VerifyDocumentPage from './VerifyDocumentPage';
import { publicEsignAPI } from '../../services/esignAPI';

jest.mock('../../services/esignAPI', () => ({ publicEsignAPI: { verify: jest.fn() } }));

const pick = (name = 'signed.pdf') => {
  const file = new File(['%PDF-1.4'], name, { type: 'application/pdf' });
  fireEvent.change(screen.getByTestId('verify-file-input'), { target: { files: [file] } });
  return file;
};

configure({ asyncUtilTimeout: 10000 });
jest.setTimeout(40000);

describe('VerifyDocumentPage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('says a genuine copy is genuine, with who signed and when', async () => {
    publicEsignAPI.verify.mockResolvedValue({
      data: {
        data: {
          result: 'genuine', fingerprint: 'f'.repeat(64), message: 'This is a genuine signed copy. It has not been changed since everyone signed.',
          document: {
            reference: 'SIGN-7F3K2Q', title: 'Cost sheet acceptance - Booking B-101', orgName: 'Skyline Homes', completedAtIST: '10 Dec 2026, 1:00 pm IST',
            signers: [{ name: 'Asha Rao', signedAtIST: '10 Dec 2026, 11:40 am IST', method: 'One-time code by email' }],
          },
        },
      },
    });
    render(<VerifyDocumentPage />);
    expect(screen.getByText('Check a signed document')).toBeInTheDocument();
    const file = pick();
    await waitFor(() => expect(publicEsignAPI.verify).toHaveBeenCalledWith(file));
    expect(await screen.findByText('Genuine signed copy')).toBeInTheDocument();
    expect(screen.getByText('Cost sheet acceptance - Booking B-101')).toBeInTheDocument();
    expect(screen.getByText('Skyline Homes')).toBeInTheDocument();
    expect(screen.getByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('10 Dec 2026, 11:40 am IST · One-time code by email')).toBeInTheDocument();
  });

  it('says plainly when nothing matches', async () => {
    publicEsignAPI.verify.mockResolvedValue({ data: { data: { result: 'no_match', fingerprint: 'x', message: 'This file does not match any document signed through PropVantage.', document: null } } });
    render(<VerifyDocumentPage />);
    pick();
    expect(await screen.findByText('No match found')).toBeInTheDocument();
    expect(screen.getByText('This file does not match any document signed through PropVantage.')).toBeInTheDocument();
  });

  it('refuses a file that is not a PDF', async () => {
    render(<VerifyDocumentPage />);
    fireEvent.change(screen.getByTestId('verify-file-input'), { target: { files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })] } });
    expect(await screen.findByText('Please choose a PDF file.')).toBeInTheDocument();
    expect(publicEsignAPI.verify).not.toHaveBeenCalled();
  });
});
