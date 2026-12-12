import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, screen, fireEvent, act } from '@testing-library/react';
import FLOWS, { flowForPath } from './flows';
import CoachMarkProvider, { useCoachMark } from './CoachMarkProvider';

const SRC = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(SRC, file), 'utf8');

// Where each tour target is put on the page.
const TARGET_FILES = {
  'sidebar-nav': 'components/layout/DashboardLayout.js',
  'search-shortcut': 'components/layout/DashboardLayout.js',
  'view-switch': 'pages/today/ViewSwitch.js',
  'filter-bar': 'components/common/FilterBar.js',
  'data-table': 'components/common/DataTable.js',
};

describe('tour steps point at things that exist', () => {
  const steps = Object.values(FLOWS).flatMap((flow) => flow.steps.map((step) => ({ flow: flow.id, ...step })));

  it.each(steps.map((s) => [s.flow, s.title, s.target]))('%s / %s', (_flow, _title, target) => {
    const name = (/^\[data-coach="([a-z-]+)"\]$/.exec(target) || [])[1];
    expect(name).toBeTruthy();
    expect(Object.keys(TARGET_FILES)).toContain(name);
    expect(read(TARGET_FILES[name])).toContain(`data-coach="${name}"`);
  });

  it('the leads and bookings lists still use the filter bar and the list the tours point at', () => {
    ['pages/leads/LeadsListPage.js', 'pages/sales/SalesListPage.js'].forEach((file) => {
      const text = read(file);
      expect(text).toContain('<FilterBar');
      expect(text).toContain('<DataTable');
    });
  });

  it('names only things the pages have', () => {
    const leads = read('pages/leads/LeadsListPage.js');
    ['More filters', 'Call', 'Send email', 'Set follow-up', 'Edit lead'].forEach((word) => expect(leads).toContain(word));
    const bookings = read('pages/sales/SalesListPage.js');
    ['Edit booking', 'Payment plan', 'Call customer', 'Email customer'].forEach((word) => expect(bookings).toContain(word));
    const layout = read('components/layout/DashboardLayout.js');
    expect(layout).toContain("'More'");
    const all = JSON.stringify(FLOWS);
    ['kpi-cards', 'quick-create', 'period-selector', 'chart-card', '+ button'].forEach((gone) => {
      expect(all).not.toContain(gone);
    });
  });

  it('every page a tour starts on is a real route', () => {
    const app = read('App.js');
    ['/', '/workspace', '/today', '/ask', '/leads', '/sales'].forEach((route) => {
      expect(app).toContain(`path="${route}"`);
    });
  });
});

describe('flowForPath', () => {
  it('picks the home tour for the look the person is in', () => {
    expect(flowForPath('/', false)).toBe('dashboard');
    expect(flowForPath('/workspace', false)).toBe('dashboard');
    expect(flowForPath('/today', false)).toBe(null);
    expect(flowForPath('/today', true)).toBe('today');
    expect(flowForPath('/ask', true)).toBe('today');
    expect(flowForPath('/workspace', true)).toBe('today');
  });

  it('only the new look tour talks about Today, Ask and More', () => {
    expect(JSON.stringify(FLOWS.dashboard)).not.toMatch(/Today|More|view-switch/);
    expect(FLOWS.today.steps[0].target).toBe('[data-coach="view-switch"]');
  });

  it('gives the list tours in both looks and nothing elsewhere', () => {
    [true, false].forEach((simple) => {
      expect(flowForPath('/leads', simple)).toBe('leads');
      expect(flowForPath('/sales', simple)).toBe('sales');
      expect(flowForPath('/leads/create', simple)).toBe(null);
      expect(flowForPath('/dashboard', simple)).toBe(null);
      expect(flowForPath('/payments/overdue', simple)).toBe(null);
    });
  });
});

describe('a tour can never hold the screen', () => {
  const flows = {
    demo: {
      id: 'demo',
      steps: [
        { target: '[data-coach="one"]', title: 'Step one', description: 'First.' },
        { target: '[data-coach="gone"]', title: 'Step gone', description: 'Not on the page.' },
        { target: '[data-coach="three"]', title: 'Step three', description: 'Third.' },
      ],
    },
    nothing: { id: 'nothing', steps: [{ target: '[data-coach="gone"]', title: 'Nowhere', description: 'x' }] },
  };

  let api;
  const Probe = () => {
    api = useCoachMark();
    return null;
  };
  const Page = ({ withThree = true }) => (
    <CoachMarkProvider flows={flows}>
      <Probe />
      <div data-coach="one">one</div>
      {withThree && <div data-coach="three">three</div>}
    </CoachMarkProvider>
  );

  const realRect = Element.prototype.getBoundingClientRect;
  beforeEach(() => {
    jest.useFakeTimers();
    localStorage.clear();
    // jsdom gives every element a size of zero; pretend things on the page have a size.
    Element.prototype.getBoundingClientRect = function rect() {
      return { top: 10, left: 10, right: 110, bottom: 50, width: 100, height: 40 };
    };
  });
  afterEach(() => {
    jest.useRealTimers();
    Element.prototype.getBoundingClientRect = realRect;
  });

  const start = (id) => {
    act(() => { api.startFlow(id); });
    act(() => { jest.advanceTimersByTime(6000); });
  };

  it('leaves out a step whose target is not on the page, and counts only the rest', () => {
    render(<Page />);
    start('demo');
    expect(screen.getByText('Step one')).toBeInTheDocument();
    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Step three')).toBeInTheDocument();
    expect(screen.queryByText('Step gone')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByText('Step three')).not.toBeInTheDocument();
    expect(api.isActive).toBe(false);
    expect(api.isFlowComplete('demo')).toBe(true);
  });

  it('does not start, and is not marked as seen, when nothing it points at is on the page', () => {
    render(<Page />);
    start('nothing');
    expect(screen.queryByText('Nowhere')).not.toBeInTheDocument();
    expect(api.isActive).toBe(false);
    expect(api.isFlowComplete('nothing')).toBe(false);
  });

  it('moves on when a target goes away in the middle of the tour, and ends when none is left', () => {
    const { rerender } = render(<Page />);
    start('demo');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Step three')).toBeInTheDocument();
    // The thing step three points at leaves the page.
    rerender(<Page withThree={false} />);
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(screen.queryByText('Step three')).not.toBeInTheDocument();
    expect(screen.getByText('Step one')).toBeInTheDocument();
    expect(screen.getByText('1 of 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(api.isActive).toBe(false);
  });

  it('closes with Skip, the close button and the Esc key', () => {
    render(<Page />);
    start('demo');
    fireEvent.click(screen.getByRole('button', { name: 'Skip tour' }));
    expect(api.isActive).toBe(false);

    act(() => { api.startFlow('demo', true); });
    act(() => { jest.advanceTimersByTime(6000); });
    fireEvent.click(screen.getByRole('button', { name: 'Close tour' }));
    expect(api.isActive).toBe(false);

    act(() => { api.startFlow('demo', true); });
    act(() => { jest.advanceTimersByTime(6000); });
    expect(api.isActive).toBe(true);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(api.isActive).toBe(false);
  });

  it('stopFlow ends it without marking it as seen, and cancels a tour that has not opened yet', () => {
    render(<Page />);
    start('demo');
    act(() => { api.stopFlow(); });
    expect(api.isActive).toBe(false);
    expect(api.isFlowComplete('demo')).toBe(false);

    act(() => { api.startFlow('demo'); });
    act(() => { api.stopFlow(); });
    act(() => { jest.advanceTimersByTime(6000); });
    expect(api.isActive).toBe(false);
  });

  it('does not start again once it has been seen', () => {
    render(<Page />);
    start('demo');
    fireEvent.click(screen.getByRole('button', { name: 'Skip tour' }));
    start('demo');
    expect(api.isActive).toBe(false);
  });
});
