import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { peopleAPI } from '../../../services/api';
import TargetEditorDialog from '../TargetEditorDialog';

jest.mock('../../../services/api', () => ({
  peopleAPI: { getTargets: jest.fn(), setTargets: jest.fn() },
}));

jest.mock('notistack', () => ({
  useSnackbar: () => ({ enqueueSnackbar: jest.fn() }),
}));

const theme = createTheme();
const Wrapper = ({ children }) => <ThemeProvider theme={theme}>{children}</ThemeProvider>;

// The target document as the server sends it: taskSlaRate is a fraction.
const TARGET_DOC = {
  data: {
    data: {
      source: 'template',
      targets: { salesCount: 5, salesValue: 5000000, leadsWorked: 20, conversions: 5, taskSlaRate: 0.9 },
    },
  },
};

describe('TargetEditorDialog', () => {
  beforeEach(() => {
    peopleAPI.getTargets.mockResolvedValue(TARGET_DOC);
    peopleAPI.setTargets.mockResolvedValue({});
  });

  afterEach(() => jest.resetAllMocks());

  it('shows the on-time target as a percentage and says when targets are only the starting ones', async () => {
    render(<Wrapper><TargetEditorDialog open userId="u1" onClose={jest.fn()} /></Wrapper>);
    expect(await screen.findByLabelText('Tasks done on time (%)')).toHaveValue(90);
    expect(screen.getByText(/Nobody has set targets for this person yet/)).toBeInTheDocument();
  });

  it('sends the targets back in the form the server keeps them', async () => {
    render(<Wrapper><TargetEditorDialog open userId="u1" onClose={jest.fn()} /></Wrapper>);
    const onTime = await screen.findByLabelText('Tasks done on time (%)');
    fireEvent.change(onTime, { target: { value: '85' } });
    fireEvent.change(screen.getByLabelText('Bookings (number)'), { target: { value: '8' } });
    fireEvent.click(screen.getByText('Save targets'));

    await waitFor(() => expect(peopleAPI.setTargets).toHaveBeenCalledWith('u1', {
      salesCount: 8, salesValue: 5000000, leadsWorked: 20, conversions: 5, taskSlaRate: 0.85,
    }));
  });

  it('does not save an on-time target above 100%', async () => {
    render(<Wrapper><TargetEditorDialog open userId="u1" onClose={jest.fn()} /></Wrapper>);
    const onTime = await screen.findByLabelText('Tasks done on time (%)');
    fireEvent.change(onTime, { target: { value: '120' } });
    expect(screen.getByText('Tasks done on time cannot be more than 100%.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save targets' })).toBeDisabled();
  });
});
