// "Sent to Tally on <date>" under a payment: asked only with accounting:tally
// (never by role name), shows nothing for items not sent or when the call fails.
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import TallySentLine, { useTallySent } from './TallySentLine';
import { tallyAPI } from '../../services/api';

jest.mock('../../services/api', () => ({ tallyAPI: { sentStatus: jest.fn() } }));

const mockAuth = { isOwner: false, checkPerm: () => true };
jest.mock('../../context/AuthContext', () => ({ useAuth: () => mockAuth }));

const Rows = ({ ids }) => {
  const sent = useTallySent('receipt', ids);
  return ids.map((id) => (
    <div key={id} data-testid={`row-${id}`}>
      <TallySentLine info={sent[id]} />
    </div>
  ));
};

beforeEach(() => {
  tallyAPI.sentStatus.mockReset();
  mockAuth.isOwner = false;
  mockAuth.checkPerm = (p) => p === 'accounting:tally';
});

describe('Sent to Tally line', () => {
  it('asks once for all the payments and shows the date under the ones that were sent', async () => {
    tallyAPI.sentStatus.mockResolvedValue({
      data: { data: [{ key: 'p1', lastSentAt: '2024-12-08T06:00:00Z', firstSentAt: '2024-12-08T06:00:00Z', timesSent: 1, needsFixInTally: false }] },
    });
    render(<Rows ids={['p2', 'p1']} />);
    expect(await screen.findByText('Sent to Tally on 8 Dec 2024')).toBeInTheDocument();
    expect(tallyAPI.sentStatus).toHaveBeenCalledTimes(1);
    expect(tallyAPI.sentStatus).toHaveBeenCalledWith('receipt', ['p1', 'p2']);
    expect(screen.getByTestId('row-p2')).toBeEmptyDOMElement();
  });

  it('says to fix it in Tally when the payment changed after it was sent', async () => {
    tallyAPI.sentStatus.mockResolvedValue({
      data: { data: [{ key: 'p1', lastSentAt: '2024-12-08T06:00:00Z', needsFixInTally: true }] },
    });
    render(<Rows ids={['p1']} />);
    expect(await screen.findByText('Changed after it was sent to Tally: fix it in Tally')).toBeInTheDocument();
  });

  it('does not ask for people without Tally access, whatever their role is called', () => {
    mockAuth.checkPerm = () => false;
    render(<Rows ids={['p1']} />);
    expect(tallyAPI.sentStatus).not.toHaveBeenCalled();
  });

  it('the owner always sees it', async () => {
    mockAuth.isOwner = true;
    mockAuth.checkPerm = () => false;
    tallyAPI.sentStatus.mockResolvedValue({ data: { data: [] } });
    render(<Rows ids={['p1']} />);
    await waitFor(() => expect(tallyAPI.sentStatus).toHaveBeenCalled());
  });

  it('shows nothing when the call fails', async () => {
    tallyAPI.sentStatus.mockRejectedValue(new Error('offline'));
    render(<Rows ids={['p1']} />);
    await waitFor(() => expect(tallyAPI.sentStatus).toHaveBeenCalled());
    expect(screen.getByTestId('row-p1')).toBeEmptyDOMElement();
  });

  it('does not ask when there are no payments', () => {
    render(<Rows ids={[]} />);
    expect(tallyAPI.sentStatus).not.toHaveBeenCalled();
  });
});
