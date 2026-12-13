// src/pages/settings/tally/TallyLinks.test.js
// The Tally door on the Settings home appears by permission, never by role name.
import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SettingsPage from '../SettingsPage';

const mockAuth = {
  user: { roleRef: { name: 'Finance Manager' } },
  organization: { name: 'Skyline Developers' },
  isOwner: false,
  canAccess: { userManagement: () => false, systemSettings: () => false, projectManagement: () => false },
  checkPerm: (p) => p === 'accounting:tally',
};
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => mockAuth }));

describe('Tally on the Settings home', () => {
  it('shows Tally to a role that has accounting:tally', () => {
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    expect(screen.getByText('Tally')).toBeInTheDocument();
    expect(screen.queryByText('Accounts software')).not.toBeInTheDocument();
  });

  it('hides Tally from a role without it, whatever the role is called', () => {
    mockAuth.checkPerm = () => false;
    mockAuth.user = { roleRef: { name: 'Finance Head' } };
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    expect(screen.queryByText('Tally')).not.toBeInTheDocument();
  });
});
