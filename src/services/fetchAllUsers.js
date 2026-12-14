// GET /api/users answers one page at a time (10 people unless asked for more,
// 100 at most). Lists that must show everyone ask page after page until the
// server says there is no next page.

export const USERS_PAGE_SIZE = 100;
const MAX_PAGES = 50; // 5,000 people: a safety stop, never reached in practice

const usersOf = (response) => {
  const d = response?.data;
  if (Array.isArray(d?.data?.users)) return d.data.users;
  if (Array.isArray(d?.users)) return d.users;
  if (Array.isArray(d)) return d;
  return [];
};

/**
 * Ask for every page and answer like one GET /api/users with all the people.
 * @param {(params: object) => Promise<object>} getPage  one GET /api/users call
 * @param {object} params  the usual filters (includeInactive, sortBy, ...)
 */
export async function fetchAllUsers(getPage, params = {}) {
  const all = [];
  const seen = new Set();
  let page = 1;
  let response = null;
  for (let i = 0; i < MAX_PAGES; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    response = await getPage({ ...params, page, limit: USERS_PAGE_SIZE });
    usersOf(response).forEach((u) => {
      const key = u?._id ? String(u._id) : null;
      if (key && seen.has(key)) return;
      if (key) seen.add(key);
      all.push(u);
    });
    const pagination = response?.data?.data?.pagination;
    if (!pagination?.hasNext) break;
    page = pagination.nextPage || page + 1;
  }
  const body = response?.data || {};
  return {
    ...response,
    data: {
      ...body,
      data: {
        ...(body.data || {}),
        users: all,
        pagination: { ...(body.data?.pagination || {}), currentPage: 1, totalPages: 1, hasNext: false, nextPage: null },
      },
    },
  };
}

export default fetchAllUsers;
