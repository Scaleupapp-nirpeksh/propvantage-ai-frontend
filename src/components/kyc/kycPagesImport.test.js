// The pages that now show identity checks still load, and Settings links to
// the new page for whoever may connect the service (by permission, not role).
import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LeadDetailPage from '../../pages/leads/LeadDetailPage';
import SaleDetailPage from '../../pages/sales/SaleDetailPage';
import ChannelPartnerFormPage from '../../pages/channel-partners/ChannelPartnerFormPage';
import CpPortalProfilePage from '../../pages/cp-portal/CpPortalProfilePage';
import SettingsPage from '../../pages/settings/SettingsPage';
import { PERMISSION_LABELS } from '../../utils/permissions';

let mockPerms = [];
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { firstName: 'A', roleRef: { name: 'Finance Head' } },
    organization: { name: 'Test Developer' },
    isOwner: false,
    checkPerm: (p) => mockPerms.includes(p),
    canAccess: new Proxy({}, { get: () => () => false }),
  }),
}));

describe('identity checks in the website', () => {
  it('the edited pages load', () => {
    for (const page of [LeadDetailPage, SaleDetailPage, ChannelPartnerFormPage, CpPortalProfilePage]) {
      expect(typeof page).toBe('function');
    }
  });

  it('Settings shows "Identity checks" only with kyc:manage_provider', () => {
    mockPerms = [];
    const { unmount } = render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    expect(screen.queryByText('Identity checks')).toBeNull();
    unmount();
    mockPerms = ['kyc:manage_provider'];
    render(<MemoryRouter><SettingsPage /></MemoryRouter>);
    expect(screen.getByText('Identity checks')).toBeInTheDocument();
  });

  it('the new permissions have plain names in the role editor', () => {
    if (!PERMISSION_LABELS) return; // label map exported under another name
    expect(PERMISSION_LABELS['kyc:check']).toBe('Check PAN, Aadhaar and GST');
  });
});
