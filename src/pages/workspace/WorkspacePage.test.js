// src/pages/workspace/WorkspacePage.test.js
import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import WorkspacePage from './WorkspacePage';

// Mock the API module so no network calls fire.
jest.mock('../../services/api', () => ({
  workspaceAPI: {
    getCards: jest.fn(() => Promise.resolve({ data: { data: [] } })),
    getLayout: jest.fn(() => Promise.resolve({ data: { data: { items: [] } } })),
    createCard: jest.fn(),
    saveLayout: jest.fn(),
  },
}));

// Mock contexts to a deterministic, signed-in Sales Manager with an empty board.
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { _id: 'u1', role: 'Sales Manager' } }),
}));
jest.mock('../../context/WorkspaceContext', () => ({
  useWorkspace: () => ({
    cards: [],
    ownedCards: [],
    sharedWithMe: [],
    layout: { items: [] },
    loading: false,
    refresh: jest.fn(),
    createCard: jest.fn(),
    addToBoard: jest.fn(),
    removeFromBoard: jest.fn(),
    deleteCard: jest.fn(),
    updateCard: jest.fn(),
  }),
}));

// Stub heavy children so the smoke test stays focused on the page shell.
jest.mock('./WorkspaceBoard', () => () => <div data-testid="board" />);
jest.mock('./CardBuilderDialog', () => () => null);
jest.mock('./SharedWithMeTray', () => () => null);
jest.mock('./SuggestedCardsDialog', () => () => null);
jest.mock('./RoleDashboard', () => () => <div data-testid="role-dashboard" />);

describe('WorkspacePage', () => {
  it('renders the My View header and the empty state', () => {
    render(
      <MemoryRouter>
        <WorkspacePage />
      </MemoryRouter>,
    );

    // Subtitle is unique (the title "My view" also appears in the view toggle).
    expect(screen.getByText('The lists and numbers you picked, in one place')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add card/i })).toBeInTheDocument();
    // Empty-state heading + suggested-cards CTA.
    expect(screen.getByText('Build your view')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /add suggested cards/i })).toBeInTheDocument();
  });

  // The old role dashboard ("Standard") belongs to the old look only.
  describe('old role dashboard', () => {
    const open = (url) =>
      render(
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/workspace" element={<WorkspacePage />} />
            <Route path="/today" element={<div data-testid="today-page" />} />
          </Routes>
        </MemoryRouter>,
      );

    afterEach(() => localStorage.clear());

    it('old look: Standard shows the role dashboard, and the switch to it is there', () => {
      open('/workspace?view=standard');
      expect(screen.getByTestId('role-dashboard')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Standard' })).toBeInTheDocument();
    });

    it('new look: a link to Standard opens Today instead', () => {
      localStorage.setItem('pv.simpleMode', '1');
      open('/workspace?view=standard');
      expect(screen.getByTestId('today-page')).toBeInTheDocument();
      expect(screen.queryByTestId('role-dashboard')).not.toBeInTheDocument();
    });

    it('new look: a remembered choice of Standard is ignored, and there is no switch to it', () => {
      localStorage.setItem('pv.simpleMode', '1');
      localStorage.setItem('pv.viewMode', 'standard');
      open('/workspace');
      expect(screen.queryByTestId('role-dashboard')).not.toBeInTheDocument();
      expect(screen.getByText('Build your view')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Standard' })).not.toBeInTheDocument();
    });
  });
});
