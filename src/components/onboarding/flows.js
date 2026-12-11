/**
 * Coach mark flow definitions.
 * Each flow is an array of steps with target selectors, titles, and descriptions.
 * Targets use `data-coach` attributes added to key UI elements.
 */

const FLOWS = {
  // Dashboard onboarding flow
  dashboard: {
    id: 'dashboard',
    name: 'Quick tour',
    steps: [
      {
        target: '[data-coach="sidebar-nav"]',
        title: 'Menu',
        description: 'Use this menu to move between pages. You can make it narrow to get more room.',
        placement: 'right',
      },
      {
        target: '[data-coach="search-shortcut"]',
        title: 'Search',
        description: 'Press Ctrl+K (Cmd+K on a Mac) to find any page.',
        placement: 'right',
      },
      {
        target: '[data-coach="kpi-cards"]',
        title: 'Your main numbers',
        description: 'These boxes show your main numbers. Click a box to see more.',
        placement: 'bottom',
      },
      {
        target: '[data-coach="quick-create"]',
        title: 'Add something',
        description: 'Use the + button to add a lead, a booking or a payment from any page.',
        placement: 'bottom',
      },
    ],
  },

  // Leads management flow
  leads: {
    id: 'leads',
    name: 'Leads tour',
    steps: [
      {
        target: '[data-coach="filter-bar"]',
        title: 'Find leads',
        description: 'Show only the leads you want, by stage, priority, source or project. Or type a name to search.',
        placement: 'bottom',
      },
      {
        target: '[data-coach="data-table"]',
        title: 'Lead list',
        description: 'Click a lead to open it. Use the three dots to call, email or change the lead.',
        placement: 'top',
      },
      {
        target: '[data-coach="kpi-cards"]',
        title: 'Lead numbers',
        description: 'See all leads, high-score leads, overdue follow-ups and leads added today.',
        placement: 'bottom',
      },
    ],
  },

  // Sales flow
  sales: {
    id: 'sales',
    name: 'Bookings tour',
    steps: [
      {
        target: '[data-coach="kpi-cards"]',
        title: 'Booking numbers',
        description: 'See how many bookings you have, their value, and this month. Click a box to see more.',
        placement: 'bottom',
      },
      {
        target: '[data-coach="filter-bar"]',
        title: 'Find bookings',
        description: 'Show only the bookings you want, by status, payment, project or salesperson.',
        placement: 'bottom',
      },
      {
        target: '[data-coach="data-table"]',
        title: 'Booking list',
        description: 'Each row shows the customer, project, amount and status. Use the three dots to open, change, or see the payment plan.',
        placement: 'top',
      },
    ],
  },

  // Analytics flow
  analytics: {
    id: 'analytics',
    name: 'Analytics tour',
    steps: [
      {
        target: '[data-coach="period-selector"]',
        title: 'Dates',
        description: 'Pick the dates you want to see: a month, three months, or your own dates.',
        placement: 'bottom',
      },
      {
        target: '[data-coach="chart-card"]',
        title: 'Charts',
        description: 'Point at a chart to see the exact numbers. Click a name under the chart to hide or show it.',
        placement: 'bottom',
      },
    ],
  },
};

export default FLOWS;
