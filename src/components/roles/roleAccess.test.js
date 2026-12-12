import {
  LEVELS,
  buildAreas,
  tierOf,
  levelsForArea,
  permissionsForLevel,
  areaLevel,
  applyLevel,
  togglePermission,
  unknownPermissions,
  levelText,
  levelNote,
  summarizeAccess,
  canUseLevel,
  seniorityOptions,
  seniorityText,
} from './roleAccess';
import { SERVER_CATALOG, ALL_SERVER_PERMISSIONS, BUILT_IN_ROLES } from './__fixtures__/builtInRoles';

// Same shape the server sends from GET /roles/permissions/catalog.
const group = (module, actions) => ({
  module,
  label: module,
  permissions: actions.map((action) => ({ key: `${module}:${action}`, action, label: action })),
});

const catalog = [
  group('leads', ['view', 'create', 'update', 'delete', 'assign', 'scoring_view', 'scoring_config', 'bulk_operations']),
  group('sales', ['view', 'create', 'update', 'cancel', 'analytics', 'pipeline', 'documents']),
  group('pricing', ['cost_sheet', 'dynamic_pricing']),
  group('payments', ['view', 'record', 'verify', 'waive', 'reports']),
  group('users', ['view', 'update', 'delete', 'invite']),
  group('roles', ['view', 'create', 'update', 'delete', 'assign']),
  group('dashboard', ['leadership']),
  group('brand_new_module', ['view', 'launch']),
];

const areas = buildAreas(catalog);
const area = (id) => areas.find((a) => a.id === id);

describe('buildAreas', () => {
  it('gathers server modules into areas of work, in a fixed order', () => {
    expect(areas.map((a) => a.id)).toEqual(['leads', 'bookings', 'payments', 'reports', 'team', 'other']);
    expect(area('bookings').groups.map((g) => g.module)).toEqual(['sales', 'pricing']);
  });

  it('uses only permission strings the server sent', () => {
    const sent = catalog.flatMap((g) => g.permissions.map((p) => p.key)).sort();
    expect(areas.flatMap((a) => a.permissions).sort()).toEqual(sent);
  });

  it('puts a module it has never seen under Other instead of hiding it', () => {
    expect(area('other').permissions).toEqual(['brand_new_module:view', 'brand_new_module:launch']);
  });

  it('copes with an empty or missing catalog', () => {
    expect(buildAreas()).toEqual([]);
    expect(buildAreas(null)).toEqual([]);
  });
});

describe('tierOf', () => {
  it('places the permissions it knows', () => {
    expect(tierOf('leads:view')).toBe(LEVELS.VIEW);
    expect(tierOf('units:statistics')).toBe(LEVELS.VIEW);
    expect(tierOf('leads:update')).toBe(LEVELS.CHANGE);
    expect(tierOf('payments:record')).toBe(LEVELS.CHANGE);
    expect(tierOf('leads:delete')).toBe(LEVELS.FULL);
    expect(tierOf('payments:waive')).toBe(LEVELS.FULL);
    expect(tierOf('project_payments:manage_bank')).toBe(LEVELS.FULL);
  });

  it('only ever moves a permission up from what its name says, never down', () => {
    // Looking-only permissions that sit above "Can view" because not every
    // built-in role with view access has them.
    expect(tierOf('leads:scoring_view')).toBe(LEVELS.CHANGE);
    expect(tierOf('sales:analytics')).toBe(LEVELS.FULL);
    expect(tierOf('documents:analytics')).toBe(LEVELS.FULL);
    // Deciding who does what is not everyday work.
    expect(tierOf('leads:assign')).toBe(LEVELS.FULL);
    expect(tierOf('roles:assign')).toBe(LEVELS.FULL);
    // Nothing that adds, changes or removes is ever in "Can view".
    ALL_SERVER_PERMISSIONS.filter((p) => tierOf(p) === LEVELS.VIEW).forEach((p) => {
      expect(p).toMatch(/:(view|view_templates|calculate|statistics|timeline|basic|advanced|budget_vs_actual|variance_view|dashboard)$/);
    });
    // Nothing that deletes, cancels or waives is below "Full control".
    ALL_SERVER_PERMISSIONS.filter((p) => /:(delete|delete_any|cancel|waive)$/.test(p)).forEach((p) => {
      expect(tierOf(p)).toBe(LEVELS.FULL);
    });
  });

  it('treats a permission it has never seen in a known module as full control only', () => {
    expect(tierOf('leads:export_everything')).toBe(LEVELS.FULL);
    expect(tierOf('ai:something_new')).toBe(LEVELS.FULL);
  });

  it('places a module it has never seen by the action word, and an unknown action as full control', () => {
    expect(tierOf('brand_new_module:view')).toBe(LEVELS.VIEW);
    expect(tierOf('brand_new_module:update')).toBe(LEVELS.CHANGE);
    expect(tierOf('brand_new_module:launch')).toBe(LEVELS.FULL);
  });
});

describe('levels and permission sets round-trip', () => {
  it('each level includes the one below it', () => {
    areas.forEach((a) => {
      const view = permissionsForLevel(a, LEVELS.VIEW);
      const change = permissionsForLevel(a, LEVELS.CHANGE);
      const full = permissionsForLevel(a, LEVELS.FULL);
      view.forEach((p) => expect(change).toContain(p));
      change.forEach((p) => expect(full).toContain(p));
      expect(full).toEqual(a.permissions);
      expect(permissionsForLevel(a, LEVELS.NONE)).toEqual([]);
    });
  });

  it('setting a level and reading it back gives the same level, for every area and every start', () => {
    const starts = [
      [],
      areas.flatMap((a) => a.permissions),
      ['leads:view', 'sales:cancel', 'users:invite', 'legacy:thing'],
    ];
    areas.forEach((a) => {
      levelsForArea(a).forEach((level) => {
        starts.forEach((start) => {
          const next = applyLevel(a, level, start);
          expect(areaLevel(a, next).level).toBe(level);
        });
      });
    });
  });

  it('gives exactly the expected strings for leads', () => {
    expect(applyLevel(area('leads'), LEVELS.VIEW, [])).toEqual(['leads:view']);
    expect(applyLevel(area('leads'), LEVELS.CHANGE, []).sort()).toEqual(
      ['leads:create', 'leads:scoring_view', 'leads:update', 'leads:view'],
    );
    expect(applyLevel(area('leads'), LEVELS.FULL, []).sort()).toEqual([...area('leads').permissions].sort());
    expect(applyLevel(area('leads'), LEVELS.NONE, area('leads').permissions)).toEqual([]);
  });

  it('changing one area leaves every other area alone', () => {
    const start = ['sales:view', 'sales:create', 'payments:view', 'leads:view', 'leads:delete'];
    const next = applyLevel(area('leads'), LEVELS.NONE, start);
    expect(next).toEqual(['sales:view', 'sales:create', 'payments:view']);
  });

  it('never repeats a permission', () => {
    const next = applyLevel(area('leads'), LEVELS.FULL, ['leads:view', 'leads:create']);
    expect(new Set(next).size).toBe(next.length);
  });

  it('does not change the array it was given', () => {
    const start = ['leads:view'];
    applyLevel(area('leads'), LEVELS.FULL, start);
    togglePermission('leads:create', start);
    expect(start).toEqual(['leads:view']);
  });

  it('ignores a level that does not exist', () => {
    expect(applyLevel(area('leads'), 'nonsense', ['leads:view', 'x:y'])).toEqual(['leads:view', 'x:y']);
  });

  it('offers fewer choices when an area has nothing between view and everything', () => {
    // dashboard:leadership is the only permission here, so it is all or nothing.
    expect(levelsForArea(area('reports'))).toEqual([LEVELS.NONE, LEVELS.FULL]);
    expect(levelsForArea(area('other'))).toEqual([LEVELS.NONE, LEVELS.VIEW, LEVELS.FULL]);
    expect(levelsForArea(area('leads'))).toEqual([LEVELS.NONE, LEVELS.VIEW, LEVELS.CHANGE, LEVELS.FULL]);
  });
});

describe('areaLevel', () => {
  const leads = area('leads');

  it('names the clean levels', () => {
    expect(levelText(areaLevel(leads, []))).toBe('No access');
    expect(levelText(areaLevel(leads, ['leads:view']))).toBe('Can view');
    expect(levelText(areaLevel(leads, ['leads:view', 'leads:create', 'leads:update', 'leads:scoring_view']))).toBe(
      'Can view and change',
    );
    expect(levelText(areaLevel(leads, leads.permissions))).toBe('Full control');
    expect(levelNote(areaLevel(leads, ['leads:view']))).toBe('');
  });

  it('shows the level held completely and lists what the role has on top of it', () => {
    const result = areaLevel(leads, ['leads:view', 'leads:delete']);
    expect(result).toEqual({ level: LEVELS.VIEW, count: 2, total: 8, extras: ['leads:delete'], missing: [] });
    expect(levelText(result)).toBe('Can view');
    expect(levelNote(result, () => 'Delete leads')).toBe('Plus: delete leads');
  });

  it('never rounds up: a level that is only partly held is not claimed', () => {
    // Has view and one of the three "change" permissions.
    const result = areaLevel(leads, ['leads:view', 'leads:create']);
    expect(result.level).toBe(LEVELS.VIEW);
    expect(result.extras).toEqual(['leads:create']);
  });

  it('says "Almost full control" only when a few are missing, and names them', () => {
    const result = areaLevel(leads, leads.permissions.filter((p) => p !== 'leads:scoring_config'));
    expect(result.level).toBe(LEVELS.ALMOST);
    expect(result.missing).toEqual(['leads:scoring_config']);
    expect(levelText(result)).toBe('Almost full control');
    expect(levelNote(result)).toBe('Everything except: leads:scoring_config');

    // Three of eight missing is too many to call "almost".
    const fewer = areaLevel(leads, ['leads:view', 'leads:create', 'leads:update', 'leads:scoring_view', 'leads:delete']);
    expect(fewer.level).toBe(LEVELS.CHANGE);
    expect(fewer.extras).toEqual(['leads:delete']);
  });

  it('is custom, with a count, when the role does not hold even the view level', () => {
    const result = areaLevel(leads, ['leads:create', 'leads:delete']);
    expect(result.level).toBe(LEVELS.CUSTOM);
    expect(levelText(result)).toBe('Custom (2 of 8)');
    expect(levelNote(result)).toBe('Only: leads:create, leads:delete');
  });

  it('keeps a long note short', () => {
    const result = areaLevel(leads, ['leads:view', 'leads:create', 'leads:delete', 'leads:assign', 'leads:bulk_operations']);
    expect(result.level).toBe(LEVELS.VIEW);
    expect(levelNote(result)).toBe('Plus: leads:create, leads:delete and 2 more');
  });

  it('cannot be chosen as a level: "almost" and "custom" only describe', () => {
    const start = ['leads:view', 'x:y'];
    expect(applyLevel(leads, LEVELS.ALMOST, start)).toEqual(start);
    expect(applyLevel(leads, LEVELS.CUSTOM, start)).toEqual(start);
  });

  it('ignores permissions from outside the area', () => {
    expect(areaLevel(leads, ['sales:view', 'legacy:thing']).level).toBe(LEVELS.NONE);
  });
});

describe('permissions this screen does not know about', () => {
  const start = ['legacy:old_thing', 'leads:view', 'cp_team:view', 'sales:view'];

  it('are found', () => {
    expect(unknownPermissions(areas, start)).toEqual(['legacy:old_thing', 'cp_team:view']);
  });

  it('survive every level change in every area', () => {
    let current = start;
    areas.forEach((a) => {
      levelsForArea(a).forEach((level) => {
        current = applyLevel(a, level, current);
        expect(current).toEqual(expect.arrayContaining(['legacy:old_thing', 'cp_team:view']));
      });
    });
    areas.forEach((a) => { current = applyLevel(a, LEVELS.NONE, current); });
    expect(current).toEqual(['legacy:old_thing', 'cp_team:view']);
  });

  it('survive ticking and unticking single boxes', () => {
    let current = togglePermission('leads:create', start);
    current = togglePermission('leads:view', current);
    expect(current).toEqual(['legacy:old_thing', 'cp_team:view', 'sales:view', 'leads:create']);
  });

  it('are all kept when the catalog did not arrive', () => {
    const none = buildAreas([]);
    expect(unknownPermissions(none, start)).toEqual(start);
  });
});

describe('summarizeAccess', () => {
  it('says what the role can do in words', () => {
    const permissions = [
      ...permissionsForLevel(area('leads'), LEVELS.FULL),
      ...permissionsForLevel(area('bookings'), LEVELS.CHANGE),
      ...permissionsForLevel(area('payments'), LEVELS.VIEW),
    ];
    expect(summarizeAccess(areas, permissions)).toBe(
      'Full control of leads. Can view and change bookings. Can view payments. No access to reports, team and roles or other areas.',
    );
    expect(summarizeAccess(areas, permissions, { includeNone: false })).toBe(
      'Full control of leads. Can view and change bookings. Can view payments.',
    );
  });

  it('names the level held completely and says where there is a little more', () => {
    expect(summarizeAccess(areas, ['leads:view', 'leads:create'], { includeNone: false })).toBe(
      'Can view leads. A little more in leads.',
    );
  });

  it('says "Some access" for an area that matches no level, and "Almost" when a few are missing', () => {
    expect(summarizeAccess(areas, ['leads:create'], { includeNone: false })).toBe('Some access to leads.');
    const almostAll = area('leads').permissions.filter((p) => p !== 'leads:delete');
    expect(summarizeAccess(areas, almostAll, { includeNone: false })).toBe('Almost full control of leads.');
  });

  it('handles nothing and everything', () => {
    expect(summarizeAccess(areas, [])).toBe('No access to anything yet.');
    expect(summarizeAccess(areas, ['legacy:thing'])).toBe('No access to anything yet.');
    expect(summarizeAccess(areas, areas.flatMap((a) => a.permissions))).toBe('Full control of everything.');
    expect(summarizeAccess([], ['leads:view'])).toBe('');
  });
});

// ---------------------------------------------------------------------------
// The built-in roles every new organisation starts with. Their permission
// lists are copied from the server (see __fixtures__/builtInRoles.js).
// Each one is fed through the same code the role screens use. If a level
// definition, an area or a built-in role changes, the table below shows
// exactly which rows read differently.
// ---------------------------------------------------------------------------
describe('built-in roles', () => {
  const serverAreas = buildAreas(SERVER_CATALOG);
  const read = (roleName) =>
    Object.fromEntries(
      serverAreas.map((a) => {
        const state = areaLevel(a, BUILT_IN_ROLES[roleName]);
        const note = levelNote(state, (p) => p, 99);
        return [a.id, note ? `${levelText(state)} | ${note}` : levelText(state)];
      }),
    );

  const EXPECTED = {
    'Business Head': {
      leads: 'Full control',
      bookings: 'Full control',
      payments: 'Full control',
      projects: 'Full control',
      units: 'Full control',
      channel_partners: 'Full control',
      commission: 'Full control',
      construction: 'Full control',
      documents: 'Full control',
      reports: 'Full control',
      tasks: 'Full control',
      chat: 'Full control',
      assistant: 'Full control',
      team: 'Almost full control | Everything except: roles:delete',
      setup: 'Full control',
    },
    'Project Director': {
      leads: 'Full control',
      bookings: 'Full control',
      payments: 'Full control',
      projects: 'Full control',
      units: 'Full control',
      channel_partners: 'Almost full control | Everything except: channel_partners:write_off_commission_recovery',
      commission: 'Full control',
      construction: 'Full control',
      documents: 'Full control',
      reports: 'Full control',
      tasks: 'Almost full control | Everything except: tasks:delete, tasks:bulk_operations',
      chat: 'Full control',
      assistant: 'Full control',
      team: 'Almost full control | Everything except: roles:delete',
      setup: 'Custom (1 of 5) | Only: portfolio:manage',
    },
    'Sales Head': {
      leads: 'Almost full control | Everything except: leads:scoring_config',
      bookings: 'Almost full control | Everything except: pricing:dynamic_pricing',
      payments: 'Can view and change',
      projects: 'Can view | Plus: project_access:manage',
      units: 'Full control',
      channel_partners: 'Almost full control | Everything except: channel_partners:write_off_commission_recovery',
      commission: 'Almost full control | Everything except: commissions:record_payment',
      construction: 'Almost full control | Everything except: contractors:analytics',
      documents: 'Almost full control | Everything except: documents:analytics',
      reports: 'Can view and change | Plus: analytics:marketing_roi, reports:approve, competitive_analysis:manage_data',
      tasks: 'Can view and change | Plus: tasks:analytics, approvals:view_all',
      chat: 'Can view and change',
      assistant: 'Full control',
      team: 'Can view and change',
      setup: 'No access',
    },
    'Marketing Head': {
      leads: 'Can view and change',
      bookings: 'Can view | Plus: sales:analytics, sales:pipeline',
      payments: 'No access',
      projects: 'Can view | Plus: projects:update, project_access:manage',
      units: 'Full control',
      channel_partners: 'No access',
      commission: 'No access',
      construction: 'Can view',
      documents: 'Full control',
      reports: 'Can view and change | Plus: analytics:marketing_roi, reports:approve, competitive_analysis:manage_data',
      tasks: 'Can view and change | Plus: tasks:analytics, approvals:view_all',
      chat: 'Can view and change',
      assistant: 'Full control',
      team: 'Can view and change',
      setup: 'Custom (1 of 5) | Only: portfolio:manage',
    },
    'Finance Head': {
      leads: 'Can view',
      bookings: 'Can view | Plus: sales:analytics, pricing:dynamic_pricing',
      payments: 'Full control',
      projects: 'Can view | Plus: project_access:manage',
      units: 'Full control',
      channel_partners: 'No access',
      commission: 'Almost full control | Everything except: commissions:create',
      construction: 'No access',
      documents: 'Full control',
      reports: 'Can view and change | Plus: reports:approve, budgets:update_target',
      tasks: 'Can view and change | Plus: tasks:analytics, approvals:view_all',
      chat: 'Can view and change',
      assistant: 'Custom (1 of 3) | Only: ai:copilot',
      team: 'Can view and change',
      setup: 'No access',
    },
    'Sales Manager': {
      leads: 'Can view and change | Plus: leads:assign, leads:bulk_operations',
      bookings: 'Can view and change | Plus: sales:analytics, sales:pipeline',
      payments: 'Can view and change | Plus: project_payments:update_config, project_payments:manage_templates',
      projects: 'Can view | Plus: towers:create, towers:update, towers:analytics, project_access:manage',
      units: 'Can view and change',
      channel_partners: 'Can view | Plus: channel_partners:attribute',
      commission: 'Almost full control | Everything except: commissions:record_payment',
      construction: 'Almost full control | Everything except: contractors:analytics',
      documents: 'Can view and change | Plus: documents:manage_categories, documents:approve',
      reports: 'Can view | Plus: competitive_analysis:manage_data',
      tasks: 'Can view and change',
      chat: 'Can view and change',
      assistant: 'Full control',
      team: 'Can view and change',
      setup: 'No access',
    },
    'Finance Manager': {
      leads: 'Can view',
      bookings: 'Can view | Plus: sales:analytics, pricing:dynamic_pricing',
      payments: 'Almost full control | Everything except: payments:waive, invoices:cancel',
      projects: 'Can view | Plus: towers:create, towers:update',
      units: 'Can view and change',
      channel_partners: 'No access',
      commission: 'Can view | Plus: commissions:record_payment, commissions:reports',
      construction: 'No access',
      documents: 'Can view and change | Plus: documents:manage_categories, documents:approve',
      reports: 'Can view',
      tasks: 'Can view and change',
      chat: 'Can view and change',
      assistant: 'Custom (1 of 3) | Only: ai:copilot',
      team: 'Can view and change',
      setup: 'No access',
    },
    'Sales Executive': {
      leads: 'Can view and change',
      bookings: 'Can view and change',
      payments: 'Can view | Plus: payments:create_plan, payments:record, invoices:create',
      projects: 'Can view',
      units: 'Can view',
      channel_partners: 'Can view | Plus: channel_partners:attribute',
      commission: 'Can view and change',
      construction: 'Can view | Plus: construction:progress, construction:issues, construction:upload_photos, contractors:view, contractors:reviews',
      documents: 'Can view and change',
      reports: 'Custom (1 of 19) | Only: budgets:view',
      tasks: 'Can view | Plus: tasks:create, tasks:update',
      chat: 'Can view | Plus: chat:send',
      assistant: 'Full control',
      team: 'Can view',
      setup: 'No access',
    },
  };

  it('places every server module in a named area (nothing falls into "Other")', () => {
    expect(serverAreas.map((a) => a.id)).toEqual([
      'leads', 'bookings', 'payments', 'projects', 'units', 'channel_partners', 'commission',
      'construction', 'documents', 'reports', 'tasks', 'chat', 'assistant', 'team', 'setup',
    ]);
    expect(serverAreas.flatMap((a) => a.permissions).sort()).toEqual([...ALL_SERVER_PERMISSIONS].sort());
  });

  it('Organization Owner is full control everywhere', () => {
    expect(new Set(Object.values(read('Organization Owner')))).toEqual(new Set(['Full control']));
    expect(summarizeAccess(serverAreas, BUILT_IN_ROLES['Organization Owner'])).toBe('Full control of everything.');
  });

  it.each(Object.keys(EXPECTED))('%s reads as expected, area by area', (roleName) => {
    expect(read(roleName)).toEqual(EXPECTED[roleName]);
  });

  it('reads "Custom" in only five places across all built-in roles', () => {
    const custom = [];
    Object.keys(BUILT_IN_ROLES).forEach((roleName) => {
      serverAreas.forEach((a) => {
        if (areaLevel(a, BUILT_IN_ROLES[roleName]).level === LEVELS.CUSTOM) custom.push(`${roleName}: ${a.id}`);
      });
    });
    expect(custom).toEqual([
      'Project Director: setup',
      'Marketing Head: setup',
      'Finance Head: assistant',
      'Finance Manager: assistant',
      'Sales Executive: reports',
    ]);
  });

  it('never claims more than a role has', () => {
    const same = (x, y) => JSON.stringify([...x].sort()) === JSON.stringify([...y].sort());
    const problems = [];
    Object.entries(BUILT_IN_ROLES).forEach(([roleName, permissions]) => {
      const held = new Set(permissions);
      serverAreas.forEach((a) => {
        const state = areaLevel(a, permissions);
        const heldInArea = a.permissions.filter((p) => held.has(p));
        const notHeld = a.permissions.filter((p) => !held.has(p));
        const checks = {
          // Nothing held.
          none: () => heldInArea.length === 0,
          // Everything the level gives is held; the rest of what is held is listed.
          view: () => same([...permissionsForLevel(a, state.level), ...state.extras], heldInArea),
          change: () => same([...permissionsForLevel(a, state.level), ...state.extras], heldInArea),
          // Every missing permission is named, and there are few of them.
          almost: () => same(state.missing, notHeld) && notHeld.length >= 1 && notHeld.length <= 3,
          full: () => notHeld.length === 0,
          // Everything held is listed.
          custom: () => same(state.extras, heldInArea),
        };
        if (!checks[state.level]()) problems.push(`${roleName} / ${a.id} reads ${state.level}`);
      });
    });
    expect(problems).toEqual([]);
  });

  it('setting a level and reading it back gives that level, for every real area', () => {
    serverAreas.forEach((a) => {
      levelsForArea(a).forEach((level) => {
        Object.values(BUILT_IN_ROLES).forEach((start) => {
          const state = areaLevel(a, applyLevel(a, level, start));
          expect(state.level).toBe(level);
          expect(state.extras).toEqual([]);
        });
      });
    });
  });

  it('describes each role in a sentence', () => {
    const SUMMARIES = {
    'Business Head':
      'Full control of leads, bookings, payments, projects and towers, units, channel partners, commission, construction, documents, reports, tasks and approvals, chat, the assistant and company set-up. Almost full control of team and roles.',
    'Project Director':
      'Full control of leads, bookings, payments, projects and towers, units, commission, construction, documents, reports, chat and the assistant. Almost full control of channel partners, tasks and approvals and team and roles. Some access to company set-up.',
    'Sales Head':
      'Full control of units and the assistant. Almost full control of leads, bookings, channel partners, commission, construction and documents. Can view and change payments, reports, tasks and approvals, chat and team and roles. Can view projects and towers. A little more in projects and towers, reports and tasks and approvals. No access to company set-up.',
    'Marketing Head':
      'Full control of units, documents and the assistant. Can view and change leads, reports, tasks and approvals, chat and team and roles. Can view bookings, projects and towers and construction. A little more in bookings, projects and towers, reports and tasks and approvals. Some access to company set-up. No access to payments, channel partners or commission.',
    'Finance Head':
      'Full control of payments, units and documents. Almost full control of commission. Can view and change reports, tasks and approvals, chat and team and roles. Can view leads, bookings and projects and towers. A little more in bookings, projects and towers, reports and tasks and approvals. Some access to the assistant. No access to channel partners, construction or company set-up.',
    'Sales Manager':
      'Full control of the assistant. Almost full control of commission and construction. Can view and change leads, bookings, payments, units, documents, tasks and approvals, chat and team and roles. Can view projects and towers, channel partners and reports. A little more in leads, bookings, payments, projects and towers, channel partners, documents and reports. No access to company set-up.',
    'Finance Manager':
      'Almost full control of payments. Can view and change units, documents, tasks and approvals, chat and team and roles. Can view leads, bookings, projects and towers, commission and reports. A little more in bookings, projects and towers, commission and documents. Some access to the assistant. No access to channel partners, construction or company set-up.',
    'Sales Executive':
      'Full control of the assistant. Can view and change leads, bookings, commission and documents. Can view payments, projects and towers, units, channel partners, construction, tasks and approvals, chat and team and roles. A little more in payments, channel partners, construction, tasks and approvals and chat. Some access to reports. No access to company set-up.',
    };
    Object.entries(SUMMARIES).forEach(([roleName, sentence]) => {
      expect(summarizeAccess(serverAreas, BUILT_IN_ROLES[roleName])).toBe(sentence);
    });
  });
});

describe('seniority', () => {
  const roles = [
    { _id: 'o', name: 'Organization Owner', level: 0, isOwnerRole: true },
    { _id: 'b', name: 'Business Head', level: 1 },
    { _id: 'sm', name: 'Sales Manager', level: 4 },
    { _id: 'fm', name: 'Finance Manager', level: 4 },
    { _id: 'se', name: 'Sales Executive', level: 5 },
  ];

  it('mirrors the server rule for which levels a person may give out', () => {
    expect(canUseLevel(0, { isOwner: true, userRoleLevel: 0 })).toBe(false);
    expect(canUseLevel(1, { isOwner: true, userRoleLevel: 0 })).toBe(true);
    expect(canUseLevel(4, { userRoleLevel: 4 })).toBe(false);
    expect(canUseLevel(5, { userRoleLevel: 4 })).toBe(true);
    expect(canUseLevel(101, { isOwner: true })).toBe(false);
    expect(canUseLevel('', { isOwner: true })).toBe(false);
  });

  it('offers the positions of existing roles, never the owner level', () => {
    expect(seniorityOptions(roles, { isOwner: true, userRoleLevel: 0 })).toEqual([
      { value: 1, label: 'Same as Business Head' },
      { value: 4, label: 'Same as Sales Manager and Finance Manager' },
      { value: 5, label: 'Same as Sales Executive' },
      { value: 6, label: 'Junior to every other role' },
    ]);
  });

  it('only offers levels junior to the person choosing', () => {
    expect(seniorityOptions(roles, { isOwner: false, userRoleLevel: 4 }).map((o) => o.value)).toEqual([5, 6]);
  });

  it('keeps the current level of the role being edited, and does not name the role itself', () => {
    const options = seniorityOptions([...roles, { _id: 'x', name: 'Site Engineer', level: 9 }], {
      isOwner: true,
      userRoleLevel: 0,
      excludeRoleId: 'x',
      currentLevel: 9,
    });
    expect(options.find((o) => o.value === 9)).toEqual({ value: 9, label: 'Keep it where it is now' });
    expect(options.some((o) => o.label.includes('Site Engineer'))).toBe(false);
  });

  it('still gives a choice when there are no other roles', () => {
    expect(seniorityOptions([], { isOwner: false, userRoleLevel: 3 })).toEqual([
      { value: 4, label: 'Junior to every other role' },
    ]);
  });

  it('says where a role sits in words', () => {
    expect(seniorityText(roles[0], roles)).toBe('Most senior');
    expect(seniorityText(roles[2], roles)).toBe('Same as Finance Manager');
    expect(seniorityText({ _id: 'x', name: 'Site Engineer', level: 3 }, roles)).toBe(
      'Below Business Head, above Sales Manager and Finance Manager',
    );
    expect(seniorityText({ _id: 'x', name: 'Trainee', level: 9 }, roles)).toBe('Below Sales Executive');
    expect(seniorityText({ _id: 'x', name: 'Only', level: 9 }, [])).toBe('');
  });
});
