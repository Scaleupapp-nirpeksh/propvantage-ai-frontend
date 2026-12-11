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
  summarizeAccess,
  canUseLevel,
  seniorityOptions,
  seniorityText,
} from './roleAccess';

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
    expect(areas.map((a) => a.id)).toEqual(['leads', 'bookings', 'payments', 'reports', 'settings', 'other']);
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
  it('reads the level from the action', () => {
    expect(tierOf('leads:view')).toBe(LEVELS.VIEW);
    expect(tierOf('sales:analytics')).toBe(LEVELS.VIEW);
    expect(tierOf('leads:update')).toBe(LEVELS.CHANGE);
    expect(tierOf('payments:record')).toBe(LEVELS.CHANGE);
    expect(tierOf('leads:delete')).toBe(LEVELS.FULL);
    expect(tierOf('payments:waive')).toBe(LEVELS.FULL);
    expect(tierOf('project_payments:manage_bank')).toBe(LEVELS.FULL);
  });

  it('treats an action it has never seen as full control only', () => {
    expect(tierOf('brand_new_module:launch')).toBe(LEVELS.FULL);
  });

  it('applies the two exceptions', () => {
    expect(tierOf('sales:documents')).toBe(LEVELS.VIEW);
    expect(tierOf('roles:assign')).toBe(LEVELS.FULL);
    expect(tierOf('leads:assign')).toBe(LEVELS.CHANGE);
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
    expect(applyLevel(area('leads'), LEVELS.VIEW, [])).toEqual(['leads:view', 'leads:scoring_view']);
    expect(applyLevel(area('leads'), LEVELS.CHANGE, []).sort()).toEqual(
      ['leads:assign', 'leads:create', 'leads:scoring_view', 'leads:update', 'leads:view'],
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
  it('reports custom with a count when the ticks match no level', () => {
    const result = areaLevel(area('leads'), ['leads:view', 'leads:delete']);
    expect(result).toEqual({ level: LEVELS.CUSTOM, count: 2, total: 8 });
    expect(levelText(result)).toBe('Custom (2 of 8)');
  });

  it('is custom when a level is only partly ticked', () => {
    expect(areaLevel(area('leads'), ['leads:view']).level).toBe(LEVELS.CUSTOM);
  });

  it('names the clean levels', () => {
    expect(levelText(areaLevel(area('leads'), []))).toBe('No access');
    expect(levelText(areaLevel(area('leads'), ['leads:view', 'leads:scoring_view']))).toBe('Can view');
    expect(levelText(areaLevel(area('leads'), area('leads').permissions))).toBe('Full control');
  });

  it('ignores permissions from outside the area', () => {
    expect(areaLevel(area('leads'), ['sales:view', 'legacy:thing']).level).toBe(LEVELS.NONE);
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
      'Full control of leads. Can view and change bookings. Can view payments. No access to reports, team and settings or other areas.',
    );
    expect(summarizeAccess(areas, permissions, { includeNone: false })).toBe(
      'Full control of leads. Can view and change bookings. Can view payments.',
    );
  });

  it('says "parts of" for an area that matches no level, without overstating', () => {
    expect(summarizeAccess(areas, ['leads:view'], { includeNone: false })).toBe('Can view parts of leads.');
    expect(summarizeAccess(areas, ['leads:view', 'leads:create'], { includeNone: false })).toBe(
      'Can view and change parts of leads.',
    );
  });

  it('handles nothing and everything', () => {
    expect(summarizeAccess(areas, [])).toBe('No access to anything yet.');
    expect(summarizeAccess(areas, ['legacy:thing'])).toBe('No access to anything yet.');
    expect(summarizeAccess(areas, areas.flatMap((a) => a.permissions))).toBe('Full control of everything.');
    expect(summarizeAccess([], ['leads:view'])).toBe('');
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
