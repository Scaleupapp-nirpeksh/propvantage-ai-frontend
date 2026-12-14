import { fetchAllUsers, USERS_PAGE_SIZE } from './fetchAllUsers';

// A fake GET /api/users that serves `total` people, `limit` at a time.
const serverWith = (total) => {
  const people = Array.from({ length: total }, (_, i) => ({ _id: `u${i}`, firstName: `P${i}` }));
  const calls = [];
  const getPage = async ({ page = 1, limit = 10, ...rest }) => {
    calls.push({ page, limit, ...rest });
    const size = Math.min(limit, 100);
    const totalPages = Math.max(1, Math.ceil(total / size));
    return {
      data: {
        success: true,
        data: {
          users: people.slice((page - 1) * size, page * size),
          pagination: { currentPage: page, totalPages, hasNext: page < totalPages, nextPage: page < totalPages ? page + 1 : null },
          summary: { total },
        },
      },
    };
  };
  return { getPage, calls };
};

describe('fetchAllUsers', () => {
  test('returns every person, not only the first 10', async () => {
    const { getPage, calls } = serverWith(237);
    const res = await fetchAllUsers(getPage, { includeInactive: 'true' });
    expect(res.data.data.users).toHaveLength(237);
    expect(calls).toHaveLength(3);
    expect(calls[0]).toEqual({ page: 1, limit: USERS_PAGE_SIZE, includeInactive: 'true' });
    expect(res.data.data.summary.total).toBe(237);
    expect(res.data.data.pagination.hasNext).toBe(false);
  });

  test('one page when everyone fits', async () => {
    const { getPage, calls } = serverWith(12);
    const res = await fetchAllUsers(getPage);
    expect(res.data.data.users).toHaveLength(12);
    expect(calls).toHaveLength(1);
  });
});
