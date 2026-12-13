import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import IdentityChecksCard from './IdentityChecksCard';
import kycAPI from '../../services/kycAPI';

jest.mock('../../services/kycAPI', () => ({
  __esModule: true,
  default: {
    getChecks: jest.fn(),
    checkPan: jest.fn(),
    checkGstin: jest.fn(),
    checkPanAadhaarLink: jest.fn(),
    checkAadhaarOffline: jest.fn(),
  },
}));

const result = (over = {}) => ({
  status: 'verified', tone: 'success', label: 'Checked ✓ name matches', summary: 'The name on Aadhaar matches the name here.',
  details: [{ label: 'Aadhaar', value: 'XXXX XXXX 4821' }], warnings: [], method: 'secure_qr', methodLabel: 'Aadhaar QR code',
  checkedAt: '2026-12-13T10:00:00.000Z', checkedBy: 'Asha Rao', ...over,
});

const view = (over = {}) => ({
  subject: { type: 'lead', id: 'L1', name: 'Rajesh Kumar Sharma' },
  canCheck: true,
  aadhaarReady: true,
  liveChecks: { connected: false },
  people: [
    {
      person: 'buyer', label: 'Buyer', name: 'Rajesh Kumar Sharma',
      checks: {
        pan: { kind: 'pan', onFile: 'XXXXXX234K', canRun: true, needs: null, result: result({ status: 'looks_right', tone: 'info', label: 'Looks right', method: 'free', methodLabel: 'Free check' }) },
        gstin: { kind: 'gstin', onFile: null, canRun: true, typed: true, optional: true, needs: null, result: null },
        aadhaar: { kind: 'aadhaar', onFile: 'XXXX XXXX 4821', canRun: true, needs: null, result: result() },
      },
    },
    {
      person: 'co:0', label: 'Co-applicant 1', name: 'Sunita Sharma',
      checks: {
        pan: { kind: 'pan', onFile: 'XXXXXX678L', canRun: true, needs: null, result: result({ status: 'not_valid', tone: 'error', label: 'Not valid', summary: 'A PAN has 10 characters; this one has 9.', method: 'free', methodLabel: 'Free check' }) },
        aadhaar: { kind: 'aadhaar', onFile: null, canRun: true, needs: null, result: result({ status: 'name_differs', tone: 'warning', label: 'Name differs' }) },
      },
    },
  ],
  ...over,
});

describe('IdentityChecksCard', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows every person with masked numbers and a result chip per check', async () => {
    kycAPI.getChecks.mockResolvedValue({ data: { data: view() } });
    render(<IdentityChecksCard subject={{ type: 'lead', id: 'L1' }} />);
    expect(await screen.findByText('Buyer — Rajesh Kumar Sharma')).toBeInTheDocument();
    expect(screen.getByText('Co-applicant 1 — Sunita Sharma')).toBeInTheDocument();
    expect(screen.getByText('XXXXXX234K')).toBeInTheDocument();
    expect(screen.getByText('Checked ✓ name matches')).toBeInTheDocument();
    expect(screen.getByText('Name differs')).toBeInTheDocument();
    expect(screen.getByText('Not valid')).toBeInTheDocument();
    expect(screen.getByText('Not checked')).toBeInTheDocument();
    expect(kycAPI.getChecks).toHaveBeenCalledWith({ type: 'lead', id: 'L1' });
  });

  it('renders nothing for someone who may not see the checks', async () => {
    kycAPI.getChecks.mockRejectedValue({ response: { status: 403 } });
    const { container } = render(<IdentityChecksCard subject={{ type: 'lead', id: 'L1' }} />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('runs a PAN check and shows the new result', async () => {
    kycAPI.getChecks.mockResolvedValue({ data: { data: view() } });
    const after = view();
    after.people[0].checks.pan.result = result({ label: 'Checked ✓ name matches', summary: 'The name with the Income Tax Department matches the name here.', method: 'provider', methodLabel: 'Checked with Surepass' });
    kycAPI.checkPan.mockResolvedValue({ data: { data: after } });
    render(<IdentityChecksCard subject={{ type: 'lead', id: 'L1' }} />);
    const checkButtons = await screen.findAllByRole('button', { name: 'Check PAN' });
    fireEvent.click(checkButtons[0]);
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Check PAN' }));
    await waitFor(() => expect(kycAPI.checkPan).toHaveBeenCalledWith({ type: 'lead', id: 'L1' }, 'buyer', undefined));
    expect(await within(dialog).findByText('The name with the Income Tax Department matches the name here.')).toBeInTheDocument();
  });

  it('Aadhaar on the website: the offline ZIP and a 4-digit share code are both needed', async () => {
    kycAPI.getChecks.mockResolvedValue({ data: { data: view() } });
    kycAPI.checkAadhaarOffline.mockResolvedValue({ data: { data: view() } });
    render(<IdentityChecksCard subject={{ type: 'lead', id: 'L1' }} />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Check Aadhaar' }))[1]);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/use the PropVantage iPhone app/)).toBeInTheDocument();
    const go = within(dialog).getByRole('button', { name: 'Check Aadhaar' });
    expect(go).toBeDisabled();
    const file = new File(['zip'], 'offline.zip', { type: 'application/zip' });
    fireEvent.change(within(dialog).getByTestId('kyc-aadhaar-file'), { target: { files: [file] } });
    fireEvent.change(within(dialog).getByLabelText('Share code'), { target: { value: '12a34' } });
    expect(within(dialog).getByLabelText('Share code')).toHaveValue('1234');
    expect(go).not.toBeDisabled();
    fireEvent.click(go);
    await waitFor(() => expect(kycAPI.checkAadhaarOffline).toHaveBeenCalledWith({ type: 'lead', id: 'L1' }, 'co:0', file, '1234'));
    // the share code is cleared afterwards
    await waitFor(() => expect(within(dialog).getByLabelText('Share code')).toHaveValue(''));
  });

  it('a GST number for the buyer is typed in the check', async () => {
    kycAPI.getChecks.mockResolvedValue({ data: { data: view() } });
    kycAPI.checkGstin.mockResolvedValue({ data: { data: view() } });
    render(<IdentityChecksCard subject={{ type: 'lead', id: 'L1' }} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Check GST number' }));
    const dialog = await screen.findByRole('dialog');
    const go = within(dialog).getByRole('button', { name: 'Check GST number' });
    expect(go).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('GST number'), { target: { value: '27aapfu0939f1zv' } });
    fireEvent.click(go);
    await waitFor(() => expect(kycAPI.checkGstin).toHaveBeenCalledWith({ type: 'lead', id: 'L1' }, 'buyer', '27AAPFU0939F1ZV'));
  });

  it('without the right to check, results can be seen but not run', async () => {
    const v = view({ canCheck: false });
    v.people.forEach((p) => Object.values(p.checks).forEach((c) => { c.canRun = false; }));
    kycAPI.getChecks.mockResolvedValue({ data: { data: v } });
    render(<IdentityChecksCard subject={{ type: 'lead', id: 'L1' }} />);
    expect(await screen.findAllByRole('button', { name: /^See / })).not.toHaveLength(0);
    expect(screen.queryByRole('button', { name: /^Check / })).toBeNull();
  });
});
