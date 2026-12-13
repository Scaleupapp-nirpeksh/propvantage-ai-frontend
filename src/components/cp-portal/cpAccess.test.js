import { cpCan, cpNavFor, CP_NAV_SECTIONS, isCpAgentRole } from './cpAccess';

// What each built-in role holds on the server (data/defaultChannelPartnerRoles.js).
const MANAGER = [
  'cp_team:view', 'cp_team:manage', 'cp_org:view', 'cp_org:manage', 'cp_dashboard:view',
  'cp_partnerships:view', 'cp_partnerships:manage', 'cp_prospects:view', 'cp_prospects:manage',
  'cp_external_developers:manage', 'cp_analytics:view', 'cp_analytics:view_team',
  'cp_commission_invoices:view', 'cp_commission_invoices:manage',
];
const AGENT = [
  'cp_org:view', 'cp_dashboard:view', 'cp_partnerships:view', 'cp_prospects:view',
  'cp_prospects:manage', 'cp_analytics:view', 'cp_commission_invoices:view',
  'cp_commission_invoices:manage',
];

const labels = (sections) => sections.flatMap((s) => s.items.map((i) => i.label));
const allLabels = labels(CP_NAV_SECTIONS);

describe('channel partner menu by role', () => {
  test('the owner sees every item', () => {
    const can = cpCan({ isOwner: true, permissions: [] });
    expect(labels(cpNavFor(can))).toEqual(allLabels);
  });

  test('the owner sees Signing', () => {
    const can = cpCan({ isOwner: true, permissions: ['cp_dashboard:view'] });
    expect(labels(cpNavFor(can))).toContain('Signing');
  });

  test('a manager sees every item except Signing, which needs esign:send', () => {
    const can = cpCan({ isOwner: false, permissions: MANAGER });
    const shown = labels(cpNavFor(can));
    expect(shown).not.toContain('Signing');
    expect(shown).toEqual(allLabels.filter((l) => l !== 'Signing'));
  });

  test('a manager given esign:send sees Signing under Commission', () => {
    const can = cpCan({ isOwner: false, permissions: [...MANAGER, 'esign:send'] });
    const commission = cpNavFor(can).find((s) => s.section === 'Commission');
    expect(commission.items.map((i) => i.label)).toEqual(['Overview', 'Reconciliation', 'Signing']);
    expect(commission.items[2].path).toBe('/partner/signing');
  });

  test('an agent does not see what the server refuses to agents', () => {
    const can = cpCan({ isOwner: false, permissions: AGENT });
    const shown = labels(cpNavFor(can));
    expect(shown).not.toContain('Other developers');
    expect(shown).not.toContain('My team');
    expect(shown).not.toContain('Signing');
    expect(shown).toEqual([
      'Dashboard', 'Clients', 'Summaries', 'Developer performance', 'Overview',
      'Reconciliation', 'Marketplace', 'Partnerships', 'Firm profile',
    ]);
  });

  test('a group with nothing left in it is dropped', () => {
    const can = cpCan({ isOwner: false, permissions: ['cp_prospects:view'] });
    expect(cpNavFor(can).map((s) => s.section)).toEqual(['Workspace']);
  });

  test('when the sign-in gave no permission list, nothing is hidden', () => {
    const can = cpCan({ isOwner: false, permissions: [] });
    expect(labels(cpNavFor(can))).toEqual(allLabels);
  });
});

describe('buttons by role', () => {
  const agent = cpCan({ isOwner: false, permissions: AGENT });
  const manager = cpCan({ isOwner: false, permissions: MANAGER });

  test('an agent cannot invite team members, save the firm profile or apply for a partnership', () => {
    expect(agent('cp_team:manage')).toBe(false);
    expect(agent('cp_org:manage')).toBe(false);
    expect(agent('cp_partnerships:manage')).toBe(false);
    expect(agent('cp_external_developers:manage')).toBe(false);
  });

  test('an agent can work on clients and raise invoices', () => {
    expect(agent('cp_prospects:manage')).toBe(true);
    expect(agent('cp_commission_invoices:manage')).toBe(true);
  });

  test('a manager can do all of those', () => {
    ['cp_team:manage', 'cp_org:manage', 'cp_partnerships:manage', 'cp_external_developers:manage']
      .forEach((p) => expect(manager(p)).toBe(true));
  });

  test('agent role is recognised by name or slug', () => {
    expect(isCpAgentRole({ name: 'CP Agent' })).toBe(true);
    expect(isCpAgentRole({ slug: 'cp-agent' })).toBe(true);
    expect(isCpAgentRole({ name: 'CP Manager' })).toBe(false);
    expect(isCpAgentRole(null)).toBe(false);
  });
});
