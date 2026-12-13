// File: src/components/cp-portal/cpAccess.js
// What the signed-in channel partner user may do. The menu and every button in
// the portal ask here, so a person never sees something the server is certain
// to refuse.
//
// The permission names are the server's (config/permissions.js CP_PERMISSIONS)
// and the routes that check them are named next to each one.

export const CP_PERMS = {
  TEAM_VIEW: 'cp_team:view',                         // GET /cp/team
  TEAM_MANAGE: 'cp_team:manage',                     // invite, deactivate
  ORG_VIEW: 'cp_org:view',                           // GET /cp/org
  ORG_MANAGE: 'cp_org:manage',                       // PUT /cp/org
  DASHBOARD_VIEW: 'cp_dashboard:view',
  PARTNERSHIPS_VIEW: 'cp_partnerships:view',         // marketplace, partnerships list
  PARTNERSHIPS_MANAGE: 'cp_partnerships:manage',     // apply, accept, decline, terminate
  PROSPECTS_VIEW: 'cp_prospects:view',
  PROSPECTS_MANAGE: 'cp_prospects:manage',
  EXTERNAL_DEVELOPERS: 'cp_external_developers:manage', // every /cp/external-developers call
  ANALYTICS_VIEW: 'cp_analytics:view',
  ANALYTICS_TEAM: 'cp_analytics:view_team',
  INVOICES_VIEW: 'cp_commission_invoices:view',
  INVOICES_MANAGE: 'cp_commission_invoices:manage',
  ESIGN_SEND: 'esign:send',                          // /esign/requests (send, list, remind, cancel)
};

/**
 * A "may this person do X" check from what AuthContext holds.
 * The owner may do everything (the server lets the owner role through every
 * check). When the sign-in gave us no permission list at all we cannot know,
 * so nothing is hidden — the server still decides.
 *
 * @param {{ permissions?: string[], isOwner?: boolean }} auth
 * @returns {(permission?: string) => boolean}
 */
export const cpCan = (auth) => {
  const list = Array.isArray(auth?.permissions) ? auth.permissions : [];
  const known = list.length > 0;
  return (permission) => {
    if (!permission) return true;
    if (auth?.isOwner) return true;
    if (!known) return true;
    return list.includes(permission);
  };
};

// The server lets a CP Agent work only on their own clients and never hand a
// client to someone else (services/prospectService.js).
export const isCpAgentRole = (roleRef) =>
  roleRef?.name === 'CP Agent' || roleRef?.slug === 'cp-agent';

// The portal menu. `needs` is the permission the page's first call requires.
export const CP_NAV_SECTIONS = [
  {
    section: 'Workspace',
    items: [
      { label: 'Dashboard', icon: 'dashboard', path: '/partner/dashboard' },
      { label: 'Clients', icon: 'prospects', path: '/partner/prospects', needs: CP_PERMS.PROSPECTS_VIEW },
    ],
  },
  {
    section: 'Insights',
    items: [
      { label: 'Summaries', icon: 'summaries', path: '/partner/insights', needs: CP_PERMS.ANALYTICS_VIEW },
      { label: 'Developer performance', icon: 'performance', path: '/partner/developers/performance', needs: CP_PERMS.ANALYTICS_VIEW },
    ],
  },
  {
    section: 'Commission',
    items: [
      { label: 'Overview', icon: 'commission', path: '/partner/commission', needs: CP_PERMS.ANALYTICS_VIEW },
      { label: 'Reconciliation', icon: 'reconciliation', path: '/partner/commission/reconciliation', needs: CP_PERMS.ANALYTICS_VIEW },
      { label: 'Signing', icon: 'signing', path: '/partner/signing', needs: CP_PERMS.ESIGN_SEND },
    ],
  },
  {
    section: 'Network',
    items: [
      { label: 'Marketplace', icon: 'marketplace', path: '/partner/marketplace', needs: CP_PERMS.PARTNERSHIPS_VIEW },
      { label: 'Partnerships', icon: 'partnerships', path: '/partner/partnerships', needs: CP_PERMS.PARTNERSHIPS_VIEW },
      { label: 'Other developers', icon: 'external', path: '/partner/external-developers', needs: CP_PERMS.EXTERNAL_DEVELOPERS },
    ],
  },
  {
    section: 'Settings',
    items: [
      { label: 'My team', icon: 'team', path: '/partner/team', needs: CP_PERMS.TEAM_VIEW },
      { label: 'Firm profile', icon: 'profile', path: '/partner/profile', needs: CP_PERMS.ORG_VIEW },
    ],
  },
];

/** The menu this person should see: items they may open; empty groups dropped. */
export const cpNavFor = (can, sections = CP_NAV_SECTIONS) => sections
  .map((s) => ({ ...s, items: s.items.filter((i) => can(i.needs)) }))
  .filter((s) => s.items.length > 0);
