// The integration pages are reachable from the side menu and, in the new
// look, from the short menu of the people who use them daily — always behind
// a permission string, never a role name.
import fs from 'fs';
import path from 'path';
import { TODAY_PAGES } from '../../pages/today/todayConfig';
import { PERMISSION_LABELS, permissionAreaLabel } from '../../utils/permissions';

const read = (p) => fs.readFileSync(path.join(__dirname, '..', '..', p), 'utf8');

const INTEGRATION_PATHS = [
  '/settings/lead-sources', '/payments/bank-statements', '/settings/accounting/tally', '/documents/signing',
];

describe('side menu', () => {
  const nav = read('components/layout/DashboardLayout.js');

  it('has WhatsApp messages next to the other settings, shown with messages:manage_templates', () => {
    expect(nav).toMatch(/title: 'WhatsApp messages', icon: WhatsApp, path: '\/settings\/whatsapp', requiredAccess: \(\) => isOwner \|\| checkPerm\('messages:manage_templates'\)/);
    const admin = nav.slice(nav.indexOf("id: 'settings'"), nav.indexOf("id: 'org-hierarchy'"));
    expect(admin).toContain("path: '/settings/whatsapp'");
  });

  it('every integration page in a short menu is also in the full menu behind its permission', () => {
    expect(nav).toMatch(/path: '\/settings\/lead-sources', requiredAccess: \(\) => checkPerm\('lead_sources:view'\)/);
    expect(nav).toMatch(/path: '\/payments\/bank-statements', requiredAccess: \(\) => checkPerm\('payments:bank_statement'\)/);
    expect(nav).toMatch(/path: '\/settings\/accounting\/tally', requiredAccess: \(\) => isOwner \|\| checkPerm\('accounting:tally'\)/);
    expect(nav).toMatch(/path: '\/documents\/signing', requiredAccess: \(\) => isOwner \|\| checkPerm\('esign:send'\)/);
  });

  it('every short-menu icon name has an icon', () => {
    const icons = nav.slice(nav.indexOf('const SIMPLE_MENU_ICONS'), nav.indexOf('};', nav.indexOf('const SIMPLE_MENU_ICONS')));
    Object.values(TODAY_PAGES).flatMap((p) => p.menu).forEach((m) => expect(icons).toContain(`${m.icon}:`));
  });
});

describe('short menus in the new look', () => {
  const integrationItems = (page) => TODAY_PAGES[page].menu.filter((m) => INTEGRATION_PATHS.includes(m.path));

  it('add at most one integration page per kind of person, and stay short', () => {
    Object.entries(TODAY_PAGES).forEach(([page, cfg]) => {
      expect([page, integrationItems(page).length <= 1]).toEqual([page, true]);
      expect([page, cfg.menu.length <= 5]).toEqual([page, true]);
    });
  });

  it('give each kind of person the integration they use daily', () => {
    const pick = (page) => integrationItems(page).map((m) => m.label);
    expect(pick('marketing')).toEqual(['Lead sources']);
    expect(pick('salesHead')).toEqual(['Lead sources']);
    expect(pick('salesManager')).toEqual(['Signing']);
    expect(pick('financeManager')).toEqual(['Bank statements']);
    expect(pick('financeHead')).toEqual(['Tally']);
    expect(pick('executive')).toEqual([]);
  });
});

describe('role editor words', () => {
  it('every integration permission has its own plain label', () => {
    [
      'calendar:feed', 'payments:bank_statement', 'lead_sources:view', 'lead_sources:manage', 'accounting:tally',
      'esign:send', 'esign:manage_provider', 'messages:manage_templates', 'kyc:check', 'kyc:manage_provider', 'cp_kyc:check',
    ].forEach((p) => expect([p, typeof PERMISSION_LABELS[p]]).toEqual([p, 'string']));
    expect(PERMISSION_LABELS['payments:bank_statement']).toBe('Match bank statements');
    expect(permissionAreaLabel('esign')).toBe('Signing documents');
  });
});
