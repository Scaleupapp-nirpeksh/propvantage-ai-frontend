import { getGroupForLevel, groupRolesByLevel } from './roleLevelGroups';

describe('role level groups', () => {
  test('a Sales Executive (level 5) is not under top management', () => {
    expect(getGroupForLevel(5).label).toBe('Executives');
    expect(getGroupForLevel(5).desc).not.toMatch(/top management/i);
    expect(getGroupForLevel(1).label).toBe('Top management');
  });

  test('roles are grouped by their own level, most senior first', () => {
    const roles = [
      { name: 'Sales Executive', level: 5 },
      { name: 'Organization Owner', level: 0 },
      { name: 'Sales Head', level: 3 },
      { name: 'Finance Head', level: 3 },
      { name: 'Site Visit Lead', level: 12 },
    ];
    const groups = groupRolesByLevel(roles);
    expect(groups.map((g) => g.level)).toEqual([0, 3, 5, 12]);
    expect(groups[1].roles.map((r) => r.name)).toEqual(['Sales Head', 'Finance Head']);
    expect(groups[3].label).toBe('Level 12');
  });
});
