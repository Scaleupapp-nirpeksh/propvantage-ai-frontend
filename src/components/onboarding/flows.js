/**
 * The short tours shown the first time a person opens a page.
 *
 * Each step points at one thing on screen through a `data-coach` attribute:
 *   sidebar-nav      the menu                (components/layout/DashboardLayout.js)
 *   search-shortcut  the search box          (components/layout/DashboardLayout.js)
 *   view-switch      Today / Ask / My dashboard, new look only (pages/today/ViewSwitch.js)
 *   filter-bar       filters above a list    (components/common/FilterBar.js)
 *   data-table       a list                  (components/common/DataTable.js)
 *
 * A step whose target is not on screen (a phone, a narrow menu, a page that
 * has changed) is left out, and a tour with nothing to point at does not
 * start. See CoachMarkProvider. onboarding.test.js checks every target above still
 * exists in the code, and that the text names nothing the pages do not have.
 */

const SEARCH_STEP = {
  target: '[data-coach="search-shortcut"]',
  title: 'Search',
  description:
    'Click here, or press Ctrl+K (Cmd+K on a Mac), to find a lead, a unit, a project, a person or a page.',
  placement: 'right',
};

const FLOWS = {
  // Home, old look: the Ask page and My dashboard.
  dashboard: {
    id: 'dashboard',
    name: 'Quick tour',
    steps: [
      {
        target: '[data-coach="sidebar-nav"]',
        title: 'Menu',
        description:
          'Every page is in this menu. Click a name to open that page. Some names open a short list of pages under them.',
        placement: 'right',
      },
      SEARCH_STEP,
    ],
  },

  // Home, new look: Today, Ask and My dashboard.
  today: {
    id: 'today',
    name: 'Quick tour',
    steps: [
      {
        target: '[data-coach="view-switch"]',
        title: 'Three ways to see your work',
        description:
          'Today shows what needs you now. Ask is where you type a question. My dashboard shows the numbers you picked. The app opens on the one you used last.',
        placement: 'bottom',
      },
      {
        target: '[data-coach="sidebar-nav"]',
        title: 'Menu',
        description: 'The pages you use most are here. Click More to see every page.',
        placement: 'right',
      },
      SEARCH_STEP,
    ],
  },

  // All leads
  leads: {
    id: 'leads',
    name: 'Leads tour',
    steps: [
      {
        target: '[data-coach="filter-bar"]',
        title: 'Find leads',
        description:
          'Type a name to search, or choose a stage or priority. More filters has source, project and channel partner.',
        placement: 'bottom',
      },
      {
        target: '[data-coach="data-table"]',
        title: 'Lead list',
        description:
          'Click a lead to open it. The three dots at the end of a row let you call, send an email, set a follow-up or edit the lead.',
        placement: 'top',
      },
    ],
  },

  // All bookings
  sales: {
    id: 'sales',
    name: 'Bookings tour',
    steps: [
      {
        target: '[data-coach="filter-bar"]',
        title: 'Find bookings',
        description:
          'Type a customer name, booking number or unit to search. Or choose a status, project, salesperson or channel partner.',
        placement: 'bottom',
      },
      {
        target: '[data-coach="data-table"]',
        title: 'Booking list',
        description:
          'Click a booking to open it. The three dots at the end of a row let you edit it, see the payment plan, or call or email the customer.',
        placement: 'top',
      },
    ],
  },
};

/**
 * Which tour belongs to a page, or null. `simple` is the new look
 * (see pages/today/simpleMode.js): its home is Today / Ask / My dashboard,
 * the old look's home is the Ask page and My dashboard.
 */
export const flowForPath = (pathname, simple) => {
  if (pathname === '/leads') return 'leads';
  if (pathname === '/sales') return 'sales';
  if (simple) return ['/today', '/ask', '/workspace'].includes(pathname) ? 'today' : null;
  return ['/', '/workspace'].includes(pathname) ? 'dashboard' : null;
};

export default FLOWS;
