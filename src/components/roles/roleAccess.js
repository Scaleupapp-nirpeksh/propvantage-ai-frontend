// File: src/components/roles/roleAccess.js
// Pure helpers that turn a long list of permission strings into a short list
// of work areas, each with one simple access level.
//
// Nothing here invents or renames a permission. The strings ('leads:view') come
// from the server catalog and go back to the server unchanged. A string this
// file does not recognise is never added or removed by any helper here.

/** Access levels, lowest to highest. 'custom' means the ticks match no level. */
export const LEVELS = {
  NONE: 'none',
  VIEW: 'view',
  CHANGE: 'change',
  FULL: 'full',
  CUSTOM: 'custom',
};

export const LEVEL_LABELS = {
  none: 'No access',
  view: 'Can view',
  change: 'Can view and change',
  full: 'Full control',
  custom: 'Custom',
};

/**
 * Areas of work, in the order they are shown. Each area gathers one or more
 * server modules (the part of a permission before the colon).
 * `phrase` is how the area reads inside a sentence.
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
    id: 'inventory',
    label: 'Projects and units',
    phrase: 'projects and units',
    modules: ['projects', 'towers', 'units', 'project_access'],
  },
  {
    id: 'channel_partners',
    label: 'Channel partners and commission',
    phrase: 'channel partners',
    modules: ['channel_partners', 'commissions', 'commission_invoices'],
  },
  { id: 'construction', label: 'Construction', phrase: 'construction', modules: ['construction', 'contractors'] },
  { id: 'documents', label: 'Documents', phrase: 'documents', modules: ['documents', 'files'] },
  {
    id: 'reports',
    label: 'Reports and analytics',
    phrase: 'reports',
    modules: ['analytics', 'dashboard', 'reports', 'budgets', 'competitive_analysis'],
  },
  { id: 'tasks', label: 'Tasks and approvals', phrase: 'tasks and approvals', modules: ['tasks', 'approvals'] },
  { id: 'chat', label: 'Chat and assistant', phrase: 'chat', modules: ['chat', 'ai'] },
  {
    id: 'settings',
    label: 'Team and settings',
    phrase: 'team and settings',
    modules: ['users', 'roles', 'portfolio', 'data', 'voice', 'integrations', 'support'],
  },
];

const OTHER_AREA = { id: 'other', label: 'Other', phrase: 'other areas', modules: [] };

// ---------------------------------------------------------------------------
// Which level a permission belongs to, read from the action after the colon.
//   view   — looking only
//   change — everyday adding and updating
//   full   — deleting, cancelling, approving, money decisions, set-up
// An action that is not listed counts as 'full', so a permission this file has
// never seen is only handed out with "Full control".
// ---------------------------------------------------------------------------

const VIEW_ACTIONS = new Set([
  'view', 'view_team', 'view_all', 'view_config', 'view_templates',
  'scoring_view', 'variance_view',
  'analytics', 'statistics', 'reports', 'dashboard', 'timeline', 'pipeline',
  'basic', 'advanced', 'predictive', 'budget_vs_actual', 'marketing_roi',
  'leadership', 'insights', 'export', 'calculate', 'dynamic_pricing',
  'ai_recommendations', 'copilot', 'conversation',
]);

const CHANGE_ACTIONS = new Set([
  'create', 'update', 'upload', 'record', 'record_payment', 'send', 'assign',
  'progress', 'quality_control', 'issues', 'upload_photos', 'attribute',
  'cost_sheet', 'create_plan', 'update_plan', 'create_group', 'reviews',
  'share', 'version_control', 'hold', 'ai_research', 'invite', 'documents',
]);

// Cases where the action word alone gives the wrong answer.
const TIER_OVERRIDES = {
  'sales:documents': LEVELS.VIEW, // downloading booking documents
  'roles:assign': LEVELS.FULL, // deciding who gets which role
};

/** The lowest level that includes this permission: 'view', 'change' or 'full'. */
export const tierOf = (permission) => {
  if (TIER_OVERRIDES[permission]) return TIER_OVERRIDES[permission];
  const action = String(permission || '').split(':')[1] || '';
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

/**
 * Read the level of one area from the role's permissions.
 * @returns {{ level: string, count: number, total: number }}
 */
export const areaLevel = (area, selectedPermissions = []) => {
  const selected = selectedPermissions instanceof Set ? selectedPermissions : new Set(selectedPermissions);
  const total = area.permissions.length;
  const count = area.permissions.filter((p) => selected.has(p)).length;
  if (count === 0) return { level: LEVELS.NONE, count, total };
  if (count === total) return { level: LEVELS.FULL, count, total };

  const match = levelsForArea(area).find((level) => {
    if (level === LEVELS.NONE || level === LEVELS.FULL) return false;
    const wanted = permissionsForLevel(area, level);
    return wanted.length === count && wanted.every((p) => selected.has(p));
  });
  return { level: match || LEVELS.CUSTOM, count, total };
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
 * "Full control of leads. Can view and change bookings. Can view payments.
 *  Can view and change parts of documents. No access to construction."
 *
 * An area whose ticks match no level is described by the most it can do,
 * with "parts of" so the sentence never claims more than the role has.
 *
 * @param {object} [options]
 * @param {boolean} [options.includeNone=true] - also list the areas with no access
 */
export const summarizeAccess = (areas = [], selectedPermissions = [], { includeNone = true } = {}) => {
  const selected = new Set(selectedPermissions);
  const rows = describeAreas(areas, selectedPermissions);
  if (rows.length === 0) return '';
  if (rows.every((r) => r.level === LEVELS.NONE)) return 'No access to anything yet.';
  if (rows.every((r) => r.level === LEVELS.FULL)) return 'Full control of everything.';

  const changesSomething = (row) =>
    row.area.permissions.some((p) => selected.has(p) && tierOf(p) !== LEVELS.VIEW);
  const phrases = (test) => rows.filter(test).map((r) => r.area.phrase);

  const full = phrases((r) => r.level === LEVELS.FULL);
  const change = phrases((r) => r.level === LEVELS.CHANGE);
  const view = phrases((r) => r.level === LEVELS.VIEW);
  const changeParts = phrases((r) => r.level === LEVELS.CUSTOM && changesSomething(r));
  const viewParts = phrases((r) => r.level === LEVELS.CUSTOM && !changesSomething(r));
  const none = phrases((r) => r.level === LEVELS.NONE);

  const parts = [];
  if (full.length) parts.push(`Full control of ${joinWords(full)}.`);
  if (change.length) parts.push(`Can view and change ${joinWords(change)}.`);
  if (view.length) parts.push(`Can view ${joinWords(view)}.`);
  if (changeParts.length) parts.push(`Can view and change parts of ${joinWords(changeParts)}.`);
  if (viewParts.length) parts.push(`Can view parts of ${joinWords(viewParts)}.`);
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
