// The "Sign documents" entry points are wired into the existing screens and
// every edited screen still loads.
import fs from 'fs';
import path from 'path';

const read = (p) => fs.readFileSync(path.join(__dirname, '..', '..', p), 'utf8');

jest.mock('../../services/esignAPI', () => ({
  esignAPI: { list: jest.fn(() => Promise.resolve({ data: { data: { items: [], pagination: { total: 0 } } } })) },
  publicEsignAPI: {},
  buildSendBody: (f) => f,
  documentUrl: () => '',
  signedCopyUrl: () => '',
}));

describe('Sign documents wiring', () => {
  it('every edited screen still loads', () => {
    expect(require('../sales/SaleDetailPage').default).toBeTruthy();
    expect(require('../leads/LeadDetailPage').default).toBeTruthy();
    expect(require('../channel-partners/ChannelPartnerFormPage').default).toBeTruthy();
    expect(require('../channel-partners/CommissionBillsPanel').default).toBeTruthy();
    expect(require('../../components/cp-portal/CommissionInvoicePanel').default).toBeTruthy();
    expect(require('../settings/SettingsPage').default).toBeTruthy();
    expect(require('../../components/layout/DashboardLayout').default).toBeTruthy();
  });

  it('routes: public signing and checking pages, the list, the detail and the settings page', () => {
    const app = read('App.js');
    for (const route of ['/sign/:token', '/verify-document', '/documents/signing', '/documents/signing/:id', '/partner/signing', '/partner/signing/:id', '/settings/esign']) {
      expect(app).toContain(`path="${route}"`);
    }
    // The signing page is public: no sign-in wrapper around it.
    const signRoute = app.slice(app.indexOf('path="/sign/:token"'), app.indexOf('path="/verify-document"'));
    expect(signRoute).not.toMatch(/ProtectedRoute/);
  });

  it('entry points: booking, lead, channel partner, brokerage invoices, menu and settings', () => {
    expect(read('pages/sales/SaleDetailPage.js')).toMatch(/<SigningPanel linkedKind="sale"/);
    expect(read('pages/leads/LeadDetailPage.js')).toMatch(/<SigningPanel linkedKind="lead"/);
    expect(read('pages/channel-partners/ChannelPartnerFormPage.js')).toMatch(/<SigningPanel linkedKind="channel_partner"/);
    expect(read('pages/channel-partners/CommissionBillsPanel.js')).toMatch(/<SendForSigningButton linkedKind="commission_invoice"/);
    expect(read('components/cp-portal/CommissionInvoicePanel.jsx')).toMatch(/<SendForSigningButton linkedKind="commission_invoice"/);
    const nav = read('components/layout/DashboardLayout.js');
    expect(nav).toMatch(/path: '\/documents\/signing', requiredAccess: \(\) => isOwner \|\| checkPerm\('esign:send'\)/);
    expect(nav).toMatch(/path: '\/settings\/esign', requiredAccess: \(\) => isOwner \|\| checkPerm\('esign:manage_provider'\)/);
    expect(read('pages/settings/SettingsPage.js')).toMatch(/path: '\/settings\/esign'/);
  });
});
