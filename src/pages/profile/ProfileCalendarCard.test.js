// My profile shows the Calendar card only to people with calendar:feed.
import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProfilePage from './ProfilePage';

let mockPerms = [];
jest.mock('../../services/api', () => ({
  authAPI: { changePassword: jest.fn() },
  userAPI: {
    getCurrentUserProfile: jest.fn(() => Promise.resolve({ data: { data: { user: { firstName: 'Asha', lastName: 'Rao', email: 'a@x.test' } } } })),
    updateCurrentUserProfile: jest.fn(),
  },
}));
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { firstName: 'Asha' },
    organization: { name: 'Org' },
    updateUser: jest.fn(),
    logout: jest.fn(),
    checkPerm: (p) => mockPerms.includes(p),
  }),
}));
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: jest.fn() }) }));

describe('My profile → Calendar', () => {
  it('shows the Calendar card with calendar:feed', async () => {
    mockPerms = ['calendar:feed'];
    render(<MemoryRouter><ProfilePage /></MemoryRouter>);
    expect(await screen.findByRole('button', { name: /set up my calendar/i })).toBeInTheDocument();
  });

  it('hides it without', async () => {
    mockPerms = [];
    render(<MemoryRouter><ProfilePage /></MemoryRouter>);
    await screen.findByText('Your details');
    expect(screen.queryByRole('button', { name: /set up my calendar/i })).not.toBeInTheDocument();
  });
});
