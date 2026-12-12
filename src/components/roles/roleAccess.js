// File: src/components/roles/roleAccess.js
// Pure helpers that turn a long list of permission strings into a short list
// of work areas, each with one simple access level.
//
// Nothing here invents or renames a permission. The strings ('leads:view') come
// from the server catalog and go back to the server unchanged. A string this
// file does not recognise is never added or removed by any helper here.

/**
 * Access levels, lowest to highest.
 * 'almost' means everything in the area except one to three permissions.
 * 'custom' means the ticks match no level.
 */
export const LEVELS = {
  NONE: 'none',
  VIEW: 'view',
  CHANGE: 'change',
  FULL: 'full',
  ALMOST: 'almost',
  CUSTOM: 'custom',
};

export const LEVEL_LABELS = {
  none: 'No access',
  view: 'Can view',
  change: 'Can view and change',
  full: 'Full control',
  almost: 'Almost full control',
  custom: 'Custom',
};

/**
 * Areas of work, in the order they are shown. Each area gathers one or more
 * server modules (the part of a permission before the colon).
 * `phrase` is how the area reads inside a sentence.
 *
 * The grouping follows how the built-in roles are really cut: units are given
 * out separately from projects and towers, commission separately from the
 * channel partner list, the assistant separately from chat, and company
 * set-up separately from the team. Kept together, those areas matched no level
 * for most built-in roles.
 */
export const AREA_DEFINITIONS = [
  { id: 'leads', label: 'Leads', phrase: 'leads', modules: ['leads'] },
  { id: 'bookings', label: 'Bookings and cost sheets', phrase: 'bookings', modules: ['sales', 'pricing'] },
  {
    id: 'payments',
    label: 'Payments and collections',
    phrase: 'payments',
    modules: ['payments', 'invoices', 'project_payments'],
  },
  {
    id: 'projects',
    label: 'Projects and towers',
    phrase: 'projects and towers',
    modules: ['projects', 'towers', 'project_access'],
  },
  { id: 'units', label: 'Units', phrase: 'units', modules: ['units'] },
  {
    id: 'channel_partners',
    label: 'Channel partners',
    phrase: 'channel partners',
    modules: ['channel_partners', 'commission_invoices'],
  },
  { id: 'commission', label: 'Commission', phrase: 'commission', modules: ['commissions'] },
  { id: 'construction', label: 'Construction', phrase: 'construction', modules: ['construction', 'contractors'] },
  { id: 'documents', label: 'Documents', phrase: 'documents', modules: ['documents', 'files'] },
  {
    id: 'reports',
    label: 'Reports and analytics',
    phrase: 'reports',
    modules: ['analytics', 'dashboard', 'reports', 'budgets', 'competitive_analysis'],
  },
  { id: 'tasks', label: 'Tasks and approvals', phrase: 'tasks and approvals', modules: ['tasks', 'approvals'] },
  { id: 'chat', label: 'Chat', phrase: 'chat', modules: ['chat'] },
  { id: 'assistant', label: 'Assistant', phrase: 'the assistant', modules: ['ai'] },
  { id: 'team', label: 'Team and roles', phrase: 'team and roles', modules: ['users', 'roles'] },
  {
    id: 'setup',
    label: 'Company set-up',
    phrase: 'company set-up',
    modules: ['portfolio', 'data', 'voice', 'integrations', 'support'],
  },
];

const OTHER_AREA = { id: 'other', label: 'Other', phrase: 'other areas', modules: [] };

// ---------------------------------------------------------------------------
// Which level a permission belongs to.
//   view   — the basic looking every person with access to the area has
//   change — the everyday work in the area
//   full   — everything else: deleting, cancelling, money decisions, set-up,
//            and the area's own reports and analytics
//
// The table below is written against the permission sets the built-in roles
// really have (Sales Executive, Sales Manager, Finance Manager and so on), so
// those roles read as a level instead of "Custom". Two rules keep it honest:
//   - a permission only ever moves UP a level compared with what its name
//     says, never down, so a level never gives more than its label claims;
//   - reading a role never rounds up: a role is shown at the highest level it
//     holds completely, and whatever it has beyond that is listed.
//
// A permission that is not in the table is placed by its action word, and an
// action this file has never seen counts as 'full'.
// ---------------------------------------------------------------------------

const tiers = (view, change) => {
  const table = {};
  view.forEach((p) => { table[p] = LEVELS.VIEW; });
  change.forEach((p) => { table[p] = LEVELS.CHANGE; });
  return table;
};

// Only 'view' and 'change' are listed. Every other permission of these
// modules is 'full'.
const PERMISSION_TIERS = tiers(
  [
    'leads:view',
    'sales:view',
    'payments:view', 'project_payments:view_templates', 'project_payments:calculate',
    'projects:view', 'towers:view', 'project_access:view',
    'units:view', 'units:statistics',
    'channel_partners:view',
    'commissions:view',
    'construction:view', 'construction:timeline',
    'documents:view', 'files:view',
    'analytics:basic', 'analytics:advanced', 'analytics:budget_vs_actual',
    'budgets:view', 'budgets:variance_view', 'budgets:dashboard',
    'competitive_analysis:view',
    'tasks:view', 'approvals:view',
    'chat:view',
    'users:view',
  ],
  [
    'leads:create', 'leads:update', 'leads:scoring_view',
    'sales:create', 'sales:update', 'sales:documents', 'pricing:cost_sheet',
    'payments:create_plan', 'payments:update_plan', 'payments:record', 'payments:reports',
    'project_payments:view_config',
    'invoices:view', 'invoices:create', 'invoices:statistics', 'invoices:export',
    'projects:update', 'towers:create', 'towers:update',
    'units:create', 'units:update',
    'channel_partners:attribute', 'channel_partners:create', 'channel_partners:update',
    'commission_invoices:view',
    'commissions:create',
    'construction:create', 'construction:update', 'construction:progress',
    'construction:quality_control', 'construction:issues', 'construction:upload_photos',
    'contractors:view', 'contractors:create', 'contractors:update',
    'contractors:documents', 'contractors:reviews',
    'documents:upload', 'documents:update', 'documents:version_control', 'documents:share',
    'files:upload',
    'analytics:reports', 'dashboard:leadership', 'reports:view', 'reports:manage',
    'competitive_analysis:ai_research', 'competitive_analysis:ai_recommendations',
    'tasks:create', 'tasks:update', 'tasks:view_team', 'tasks:assign',
    'approvals:approve', 'approvals:reject',
    'chat:send', 'chat:create_group',
    'users:update', 'users:invite', 'roles:view',
  ],
);

// Modules the table above covers completely: anything else in them is 'full'.
const TABLED_MODULES = new Set([
  ...Object.keys(PERMISSION_TIERS).map((p) => p.split(':')[0]),
  'ai', 'portfolio', 'data', 'voice', 'integrations', 'support',
]);

// For permissions of modules this file has never seen.
const VIEW_ACTIONS = new Set([
  'view', 'view_team', 'view_all', 'view_config', 'view_templates',
  'analytics', 'statistics', 'reports', 'dashboard', 'timeline', 'export',
]);

const CHANGE_ACTIONS = new Set(['create', 'update', 'upload', 'record', 'send', 'share']);

/** The lowest level that includes this permission: 'view', 'change' or 'full'. */
export const tierOf = (permission) => {
  if (PERMISSION_TIERS[permission]) return PERMISSION_TIERS[permission];
  const [module, action = ''] = String(permission || '').split(':');
  if (TABLED_MODULES.has(module)) return LEVELS.FULL;
  if (VIEW_ACTIONS.has(action)) return LEVELS.VIEW;
  if (CHANGE_ACTIONS.has(action)) return LEVELS.CHANGE;
  return LEVELS.FULL;
};

const TIER_RANK = { view: 1, change: 2, full: 3 };
const LEVEL_RANK = { none: 0, view: 1, change: 2, full: 3 };

/**
 * Build the list of areas from the server catalog.
 * Only permissions the server lists are included; a server module this file
 * does not place lands in "Other" so it is never hidden.
 *
 * @param {{ module: string, permissions: { key: string }[] }[]} catalog
 * @returns {{ id, label, phrase, groups: { module, permissions: string[] }[], permissions: string[] }[]}
 */
export const buildAreas = (catalog = []) => {
  const byModule = new Map();
  (Array.isArray(catalog) ? catalog : []).forEach((group) => {
    const module = String(group?.module || '').toLowerCase().replace(/\s+/g, '_');
    const keys = (group?.permissions || []).map((p) => (typeof p === 'string' ? p : p?.key)).filter(Boolean);
    if (!module || keys.length === 0) return;
    byModule.set(module, [...(byModule.get(module) || []), ...keys]);
  });

  const placed = new Set();
  const areas = AREA_DEFINITIONS.map((def) => {
    const groups = def.modules
      .filter((m) => byModule.has(m))
      .map((m) => {
        placed.add(m);
        return { module: m, permissions: byModule.get(m) };
      });
    return { id: def.id, label: def.label, phrase: def.phrase, groups };
  });

  const leftover = [...byModule.keys()].filter((m) => !placed.has(m));
  if (leftover.length > 0) {
    areas.push({
      id: OTHER_AREA.id,
      label: OTHER_AREA.label,
      phrase: OTHER_AREA.phrase,
      groups: leftover.map((m) => ({ module: m, permissions: byModule.get(m) })),
    });
  }

  return areas
    .filter((a) => a.groups.length > 0)
    .map((a) => ({ ...a, permissions: a.groups.flatMap((g) => g.permissions) }));
};

/** The permissions an area gives at a level (each level includes the ones below). */
export const permissionsForLevel = (area, level) => {
  const rank = LEVEL_RANK[level];
  if (!area || !rank) return [];
  return area.permissions.filter((p) => TIER_RANK[tierOf(p)] <= rank);
};

/**
 * The levels that mean something different for this area.
 * An area with nothing between "view" and "everything" simply has fewer choices.
 */
export const levelsForArea = (area) => {
  const total = area.permissions.length;
  const levels = [LEVELS.NONE];
  const viewCount = permissionsForLevel(area, LEVELS.VIEW).length;
  const changeCount = permissionsForLevel(area, LEVELS.CHANGE).length;
  if (viewCount > 0 && viewCount < total) levels.push(LEVELS.VIEW);
  if (changeCount > viewCount && changeCount < total) levels.push(LEVELS.CHANGE);
  levels.push(LEVELS.FULL);
  return levels;
};

// "Almost full control" is for a role missing at most this many permissions,
// and never more than a quarter of the area.
const ALMOST_FULL_MAX = 3;

/**
 * Read the level of one area from the role's permissions.
 *
 * The level is never rounded up. A role is shown at the highest level it holds
 * completely; what it holds beyond that level is returned in `extras`.
 * When only a few permissions are missing, and naming them is shorter than
 * naming the extras, the area reads 'almost' and `missing` lists them.
 * For 'custom', `extras` is everything the role holds in the area.
 * 'custom' is left for a role that does not even hold the whole view level.
 *
 * @returns {{ level: string, count: number, total: number, extras: string[], missing: string[] }}
 */
export const areaLevel = (area, selectedPermissions = []) => {
  const selected = selectedPermissions instanceof Set ? selectedPermissions : new Set(selectedPermissions);
  const total = area.permissions.length;
  const held = area.permissions.filter((p) => selected.has(p));
  const count = held.length;
  const result = (level, extras = [], missing = []) => ({ level, count, total, extras, missing });
  if (count === 0) return result(LEVELS.NONE);
  if (count === total) return result(LEVELS.FULL);

  // Highest view/change level the role holds completely.
  let floor = null;
  let floorSet = new Set();
  levelsForArea(area).forEach((level) => {
    if (level === LEVELS.NONE || level === LEVELS.FULL) return;
    const wanted = permissionsForLevel(area, level);
    if (wanted.every((p) => selected.has(p))) {
      floor = level;
      floorSet = new Set(wanted);
    }
  });

  const extras = held.filter((p) => !floorSet.has(p));
  if (floor && extras.length === 0) return result(floor);

  const missing = area.permissions.filter((p) => !selected.has(p));
  const fewMissing = missing.length <= ALMOST_FULL_MAX && missing.length * 4 <= total;
  if (fewMissing && (!floor || missing.length < extras.length)) {
    return result(LEVELS.ALMOST, [], missing);
  }
  return result(floor || LEVELS.CUSTOM, extras);
};

/**
 * Set one area to a level. Everything outside the area is left exactly as it
 * was, including permissions this screen does not know about.
 * @returns {string[]} the new permissions array
 */
export const applyLevel = (area, level, selectedPermissions = []) => {
  if (!area || !(level in LEVEL_RANK)) return [...selectedPermissions];
  const inArea = new Set(area.permissions);
  const wanted = new Set(permissionsForLevel(area, level));
  const kept = selectedPermissions.filter((p) => !inArea.has(p) || wanted.has(p));
  const keptSet = new Set(kept);
  const added = area.permissions.filter((p) => wanted.has(p) && !keptSet.has(p));
  return [...kept, ...added];
};

/** Tick or untick one permission. Order of the rest is kept. */
export const togglePermission = (permission, selectedPermissions = []) =>
  selectedPermissions.includes(permission)
    ? selectedPermissions.filter((p) => p !== permission)
    : [...selectedPermissions, permission];

/** Permissions on the role that the server catalog does not list. */
export const unknownPermissions = (areas = [], selectedPermissions = []) => {
  const known = new Set(areas.flatMap((a) => a.permissions));
  return selectedPermissions.filter((p) => !known.has(p));
};

/** The level label for a row, e.g. "Can view" or "Custom (5 of 8)". */
export const levelText = ({ level, count, total }) =>
  level === LEVELS.CUSTOM ? `${LEVEL_LABELS.custom} (${count} of ${total})` : LEVEL_LABELS[level];

const lowerFirst = (text) => {
  const t = String(text || '');
  return t.charAt(0).toLowerCase() + t.slice(1);
};

const nameSome = (permissions, labelFor, max) => {
  const names = permissions.map((p) => lowerFirst(labelFor(p)));
  if (names.length <= max) return names.join(', ');
  const shown = names.slice(0, max - 1);
  return `${shown.join(', ')} and ${names.length - shown.length} more`;
};

/**
 * The short line that goes with a level when the level alone is not the whole
 * story. '' when the level says it all.
 *   "Plus: assign leads to people, change many leads at once"
 *   "Everything except: delete roles"
 *   "Only: view budgets"
 *
 * @param {object} state - what areaLevel returned
 * @param {(permission: string) => string} [labelFor] - plain words for a permission
 * @param {number} [max=3] - name at most this many, then "and n more"
 */
export const levelNote = (state, labelFor = (p) => p, max = 3) => {
  const { level, extras = [], missing = [] } = state || {};
  if (level === LEVELS.ALMOST && missing.length > 0) {
    return `Everything except: ${nameSome(missing, labelFor, max)}`;
  }
  if (level === LEVELS.CUSTOM) {
    return extras.length > 0 && extras.length <= max ? `Only: ${nameSome(extras, labelFor, max)}` : '';
  }
  if ((level === LEVELS.VIEW || level === LEVELS.CHANGE) && extras.length > 0) {
    return `Plus: ${nameSome(extras, labelFor, max)}`;
  }
  return '';
};

/** One entry per area with its level, for read-only screens. */
export const describeAreas = (areas = [], selectedPermissions = []) => {
  const selected = new Set(selectedPermissions);
  return areas.map((area) => ({ area, ...areaLevel(area, selected) }));
};

const joinWords = (words, last = 'and') => {
  if (words.length <= 1) return words.join('');
  if (words.length === 2) return `${words[0]} ${last} ${words[1]}`;
  return `${words.slice(0, -1).join(', ')} ${last} ${words[words.length - 1]}`;
};

/**
 * What the role can do, in words.
 * "Full control of leads. Almost full control of team and roles. Can view and
 *  change bookings. Can view payments. A little more in bookings. Some access
 *  to reports. No access to construction."
 *
 * Every area is named at the level it holds completely, so the sentence never
 * claims more than the role has. "A little more in ..." names the areas where
 * the role has something beyond that level. An area that matches no level
 * reads "Some access to ...".
 *
 * @param {object} [options]
 * @param {boolean} [options.includeNone=true] - also list the areas with no access
 */
export const summarizeAccess = (areas = [], selectedPermissions = [], { includeNone = true } = {}) => {
  const rows = describeAreas(areas, selectedPermissions);
  if (rows.length === 0) return '';
  if (rows.every((r) => r.level === LEVELS.NONE)) return 'No access to anything yet.';
  if (rows.every((r) => r.level === LEVELS.FULL)) return 'Full control of everything.';

  const phrases = (test) => rows.filter(test).map((r) => r.area.phrase);

  const full = phrases((r) => r.level === LEVELS.FULL);
  const almost = phrases((r) => r.level === LEVELS.ALMOST);
  const change = phrases((r) => r.level === LEVELS.CHANGE);
  const view = phrases((r) => r.level === LEVELS.VIEW);
  const some = phrases((r) => r.level === LEVELS.CUSTOM);
  const more = phrases(
    (r) => (r.level === LEVELS.VIEW || r.level === LEVELS.CHANGE) && r.extras.length > 0,
  );
  const none = phrases((r) => r.level === LEVELS.NONE);

  const parts = [];
  if (full.length) parts.push(`Full control of ${joinWords(full)}.`);
  if (almost.length) parts.push(`Almost full control of ${joinWords(almost)}.`);
  if (change.length) parts.push(`Can view and change ${joinWords(change)}.`);
  if (view.length) parts.push(`Can view ${joinWords(view)}.`);
  if (more.length) parts.push(`A little more in ${joinWords(more)}.`);
  if (some.length) parts.push(`Some access to ${joinWords(some)}.`);
  if (includeNone && none.length) parts.push(`No access to ${joinWords(none, 'or')}.`);
  return parts.join(' ');
};

// ---------------------------------------------------------------------------
// Seniority. The server stores a number from 0 to 100 where a smaller number
// is more senior, and only lets a person give out numbers bigger than their
// own. Instead of asking for the number, offer the positions the
// organisation's own roles already sit at.
// ---------------------------------------------------------------------------

export const MAX_ROLE_LEVEL = 100;

/** Can the signed-in person save a role at this level? Mirrors the server rule. */
export const canUseLevel = (level, { userRoleLevel = MAX_ROLE_LEVEL, isOwner = false } = {}) => {
  const n = Number(level);
  if (!Number.isInteger(n) || n < 1 || n > MAX_ROLE_LEVEL) return false;
  return isOwner || n > Number(userRoleLevel);
};

/**
 * Choices for "How senior is this role?", most senior first.
 *
 * @param {object[]} roles - the organisation's roles from the server
 * @param {object} options
 * @param {number} options.userRoleLevel
 * @param {boolean} options.isOwner
 * @param {string} [options.excludeRoleId] - the role being edited
 * @param {number|string} [options.currentLevel] - always offered, so editing never changes it silently
 * @returns {{ value: number, label: string }[]}
 */
export const seniorityOptions = (roles = [], { userRoleLevel, isOwner, excludeRoleId, currentLevel } = {}) => {
  const namesByLevel = new Map();
  (Array.isArray(roles) ? roles : []).forEach((role) => {
    if (!role || role.level == null) return;
    if (excludeRoleId && String(role._id || role.id) === String(excludeRoleId)) return;
    const level = Number(role.level);
    namesByLevel.set(level, [...(namesByLevel.get(level) || []), role.name]);
  });

  const allowed = (level) => canUseLevel(level, { userRoleLevel, isOwner });
  const options = [...namesByLevel.keys()]
    .filter(allowed)
    .sort((a, b) => a - b)
    .map((level) => ({ value: level, label: `Same as ${joinWords(namesByLevel.get(level))}` }));

  // One step below the most junior role there is.
  const lowest = namesByLevel.size > 0 ? Math.max(...namesByLevel.keys()) : Number(userRoleLevel) || 0;
  const junior = Math.min(lowest + 1, MAX_ROLE_LEVEL);
  if (allowed(junior) && !options.some((o) => o.value === junior)) {
    options.push({ value: junior, label: 'Junior to every other role' });
  }

  const current = currentLevel === '' || currentLevel == null ? null : Number(currentLevel);
  if (current != null && !Number.isNaN(current) && !options.some((o) => o.value === current)) {
    options.push({ value: current, label: 'Keep it where it is now' });
    options.sort((a, b) => a.value - b.value);
  }
  return options;
};

/**
 * Where a role sits compared with the organisation's other roles, in words.
 * "Same as Sales Manager" / "Below Sales Head, above Sales Executive".
 * Returns '' when there is nothing to compare with.
 */
export const seniorityText = (role, roles = []) => {
  if (!role || role.level == null) return '';
  if (role.isOwnerRole) return 'Most senior';
  const id = String(role._id || role.id || '');
  const level = Number(role.level);
  const others = (Array.isArray(roles) ? roles : []).filter(
    (r) => r && r.level != null && String(r._id || r.id || '') !== id,
  );
  const namesAt = (target) => others.filter((r) => Number(r.level) === target).map((r) => r.name);

  const same = namesAt(level);
  if (same.length > 0) return `Same as ${joinWords(same)}`;

  const levels = others.map((r) => Number(r.level));
  const above = levels.filter((l) => l < level);
  const below = levels.filter((l) => l > level);
  const parts = [];
  if (above.length > 0) parts.push(`below ${joinWords(namesAt(Math.max(...above)))}`);
  if (below.length > 0) parts.push(`above ${joinWords(namesAt(Math.min(...below)))}`);
  if (parts.length === 0) return '';
  const text = parts.join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};
