// src/pages/cp-portal/CpMarketplacePage.test.js
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import CpMarketplacePage from './CpMarketplacePage';
import { marketplaceAPI, portfolioAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  marketplaceAPI: { browseDevelopers: jest.fn() },
  partnershipAPI: { create: jest.fn() },
  portfolioAPI: { getPortfolio: jest.fn() },
}));
let mockAuth;
jest.mock('../../context/AuthContext', () => ({ useAuth: () => mockAuth }));

const developer = (partnershipStatus) => ({
  organizationId: 'd1', name: 'Skyline Homes', city: 'Mumbai', publishedProjectCount: 1,
  projectTypes: ['apartment'], partnershipStatus,
});

describe('CpMarketplacePage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth = { isOwner: true, permissions: [] };
  });

  it('for a developer you are not partnered with: configurations and price range, no availability', async () => {
    marketplaceAPI.browseDevelopers.mockResolvedValue({ data: { data: { developers: [developer('none')], total: 1 } } });
    portfolioAPI.getPortfolio.mockResolvedValue({ data: { data: {
      access: 'summary',
      profile: { name: 'Skyline Homes', city: 'Mumbai' },
      projects: [{ id: 'p1', name: 'Skyline One', type: 'apartment', location: { city: 'Mumbai', area: 'Worli' },
        configurations: ['3BHK', '4BHK'], priceRange: { min: 120000000, max: 250000000 } }],
    } } });
    render(<CpMarketplacePage />);
    fireEvent.click(await screen.findByText('Skyline Homes'));

    expect(await screen.findByText(/Partner with this developer to see availability/)).toBeInTheDocument();
    expect(screen.getByText('3BHK')).toBeInTheDocument();
    expect(screen.getByText('4BHK')).toBeInTheDocument();
    expect(screen.getByText('₹12.00 Cr – ₹25.00 Cr')).toBeInTheDocument();
    expect(screen.queryByText(/available/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply for partnership' })).toBeInTheDocument();
  });

  it('for a partner developer: available units per configuration, RERA number and amenities', async () => {
    marketplaceAPI.browseDevelopers.mockResolvedValue({ data: { data: { developers: [developer('active')], total: 1 } } });
    portfolioAPI.getPortfolio.mockResolvedValue({ data: { data: {
      access: 'partner',
      profile: { name: 'Skyline Homes', city: 'Mumbai' },
      projects: [{ id: 'p1', name: 'Skyline One', type: 'apartment', status: 'under-construction',
        location: { city: 'Mumbai', area: 'Worli' }, amenities: ['Clubhouse', 'Pool'], reraNumber: 'P51900012345',
        expectedCompletionDate: '2028-03-31T00:00:00.000Z', totalUnits: 120,
        configurationSummary: [{ type: '3BHK', availableCount: 4, sizeRange: { min: 1800, max: 2100 }, priceRange: { min: 120000000, max: 150000000 } }] }],
    } } });
    render(<CpMarketplacePage />);
    fireEvent.click(await screen.findByText('Skyline Homes'));

    expect(await screen.findByText('4 available')).toBeInTheDocument();
    expect(screen.getByText('1,800 – 2,100 sq ft · ₹12.00 Cr – ₹15.00 Cr')).toBeInTheDocument();
    expect(screen.getByText('RERA number: P51900012345')).toBeInTheDocument();
    expect(screen.getByText('Clubhouse, Pool')).toBeInTheDocument();
    expect(screen.queryByText(/Partner with this developer/)).not.toBeInTheDocument();
  });

  it('does not offer an agent a button the server refuses', async () => {
    mockAuth = { isOwner: false, permissions: ['cp_partnerships:view', 'cp_prospects:view'] };
    marketplaceAPI.browseDevelopers.mockResolvedValue({ data: { data: { developers: [developer('none')], total: 1 } } });
    portfolioAPI.getPortfolio.mockResolvedValue({ data: { data: { access: 'summary', profile: { name: 'Skyline Homes' }, projects: [] } } });
    render(<CpMarketplacePage />);
    fireEvent.click(await screen.findByText('Skyline Homes'));
    expect(await screen.findByText(/Ask your firm’s owner or manager to apply/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply for partnership' })).not.toBeInTheDocument();
  });
});
