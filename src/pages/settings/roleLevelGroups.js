// Role levels on the Organisation page. The built-in roles use levels 0 to 5
// (backend data/defaultRoles.js): 0 owner, 1 Business Head, 2 Project Director,
// 3 department heads, 4 managers, 5 Sales Executive. Roles are grouped by the
// company's own levels: one group per level that has roles, named after the
// built-in roles at that level, and "Level N" for levels the company added.

const BUILT_IN_LEVELS = {
  0: { label: 'Owner', desc: 'Can do everything', color: '#D32F2F' },
  1: { label: 'Top management', desc: 'Runs the company, like the Business Head', color: '#E64A19' },
  2: { label: 'Directors', desc: 'Runs projects, like the Project Director', color: '#F57C00' },
  3: { label: 'Heads', desc: 'Leads a department, like the Sales Head', color: '#EF6C00' },
  4: { label: 'Managers', desc: 'Manages daily work, like the Sales Manager', color: '#388E3C' },
  5: { label: 'Executives', desc: 'Does the daily work, like the Sales Executive', color: '#1976D2' },
};

const OTHER_COLORS = ['#5C6BC0', '#00897B', '#8D6E63', '#78909C'];

/** Label, description and colour for one role level. */
export const getGroupForLevel = (level) => {
  const n = Number.isFinite(Number(level)) ? Number(level) : 100;
  if (BUILT_IN_LEVELS[n]) return { key: `level-${n}`, level: n, ...BUILT_IN_LEVELS[n] };
  return {
    key: `level-${n}`,
    level: n,
    label: `Level ${n}`,
    desc: 'A level your company added',
    color: OTHER_COLORS[Math.abs(n) % OTHER_COLORS.length],
  };
};

/** Roles grouped by their level, most senior first. */
export const groupRolesByLevel = (roles = []) => {
  const byLevel = new Map();
  roles.forEach((r) => {
    const n = Number.isFinite(Number(r?.level)) ? Number(r.level) : 100;
    if (!byLevel.has(n)) byLevel.set(n, []);
    byLevel.get(n).push(r);
  });
  return [...byLevel.keys()]
    .sort((a, b) => a - b)
    .map((n) => ({ ...getGroupForLevel(n), roles: byLevel.get(n) }));
};
