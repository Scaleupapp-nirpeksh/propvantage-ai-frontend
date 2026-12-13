import React from 'react';
import { render, screen, fireEvent, waitFor, within, configure } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SigningListPage from './SigningListPage';
import { esignAPI } from '../../services/esignAPI';

jest.mock('../../services/esignAPI', () => ({
  esignAPI: { list: jest.fn(), remind: jest.fn(), cancel: jest.fn(), downloadFile: jest.fn(), getOptions: jest.fn(), send: jest.fn() },
  buildSendBody: (fields) => fields,
}));
let mockAuth;
jest.mock('../../context/AuthContext', () => ({ useAuth: () => mockAuth }));
const mockEnqueue = jest.fn();
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mockEnqueue }) }));

const waiting = {
  id: 'r1', reference: 'SIGN-AAA111', title: 'Cost sheet acceptance - Booking B-101', documentKindLabel: 'Cost sheet acceptance',
  linkedLabel: 'Booking B-101', method: 'otp', status: 'in_progress', createdAt: '2026-12-10T05:00:00.000Z', createdByName: 'Ravi Kumar',
  progress: { signed: 1, total: 2 }, hasSignedCopy: false,
  signers: [{ id: 'a', name: 'Asha Rao', status: 'signed' }, { id: 'b', name: 'Vikram Rao', status: 'opened' }],
};
const signed = {
  id: 'r2', reference: 'SIGN-BBB222', title: 'Booking form - Booking B-102', documentKindLabel: 'Booking form',
  method: 'otp', status: 'completed', createdAt: '2026-12-09T05:00:00.000Z', progress: { signed: 1, total: 1 }, hasSignedCopy: true,
  signers: [{ id: 'c', name: 'Meera Shah', status: 'signed' }],
};

const listResult = (items, counts = { in_progress: 1, completed: 1 }) => ({
  data: { data: { items, pagination: { page: 1, limit: 20, total: items.length, pages: 1 }, counts } },
});

const show = () => render(<MemoryRouter><SigningListPage /></MemoryRouter>);

configure({ asyncUtilTimeout: 10000 });
jest.setTimeout(40000);

describe('SigningListPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth = { isOwner: false, checkPerm: (p) => p === 'esign:send' };
  });

  it('lists what was sent with counts per status, progress and the actions that apply', async () => {
    esignAPI.list.mockResolvedValue(listResult([waiting, signed]));
    show();
    expect(await screen.findByText('Cost sheet acceptance - Booking B-101')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'All (2)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Waiting for signatures (1)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Signed (1)' })).toBeInTheDocument();
    expect(screen.getByText('1 of 2 signed')).toBeInTheDocument();
    expect(screen.getByText('Asha Rao, Vikram Rao')).toBeInTheDocument();

    const rowWith = (text) => screen.getAllByRole('row').find((row) => within(row).queryByText(text));
    const firstRow = rowWith('Cost sheet acceptance - Booking B-101');
    expect(within(firstRow).getByRole('button', { name: 'Remind' })).toBeInTheDocument();
    expect(within(firstRow).getByRole('button', { name: 'Withdraw' })).toBeInTheDocument();
    const secondRow = rowWith('Booking form - Booking B-102');
    expect(within(secondRow).getByRole('button', { name: 'Download signed' })).toBeInTheDocument();
    expect(within(secondRow).queryByRole('button', { name: 'Remind' })).not.toBeInTheDocument();
  });

  it('reminds and withdraws with a reason', async () => {
    esignAPI.list.mockResolvedValue(listResult([waiting]));
    esignAPI.remind.mockResolvedValue({ data: { message: 'Reminder sent to Vikram Rao.' } });
    esignAPI.cancel.mockResolvedValue({ data: { message: 'Withdrawn. The signing links no longer work.' } });
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Remind' }));
    await waitFor(() => expect(esignAPI.remind).toHaveBeenCalledWith('r1'));
    await waitFor(() => expect(mockEnqueue).toHaveBeenCalledWith('Reminder sent to Vikram Rao.', { variant: 'success' }));

    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    fireEvent.change(await screen.findByLabelText('Reason (optional)'), { target: { value: 'Wrong unit' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(esignAPI.cancel).toHaveBeenCalledWith('r1', 'Wrong unit'));
  });

  it('filters by status tab and keeps the counts for every status', async () => {
    esignAPI.list.mockResolvedValue(listResult([waiting, signed]));
    show();
    fireEvent.click(await screen.findByRole('tab', { name: 'Signed (1)' }));
    await waitFor(() => expect(esignAPI.list).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed', page: 1 })));
    expect(esignAPI.list).toHaveBeenCalledWith({ page: 1, limit: 1 });
  });

  it('shows nothing to a person without permission', async () => {
    mockAuth = { isOwner: false, checkPerm: () => false };
    show();
    expect(await screen.findByText(/You do not have access to documents sent for signing/)).toBeInTheDocument();
    expect(esignAPI.list).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Send a document' })).not.toBeInTheDocument();
  });

  it('invites a first send when nothing was sent yet', async () => {
    esignAPI.list.mockResolvedValue(listResult([], {}));
    show();
    expect(await screen.findByText('Nothing sent for signing yet')).toBeInTheDocument();
  });
});
