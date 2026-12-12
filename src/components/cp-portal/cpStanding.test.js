import {
  PROPOSABLE_STATUSES, proposeOptions, buildStanding, registrationStateOf, developerStatusOf,
} from './cpStanding';

const step = (standing, key) => standing.steps.find((s) => s.key === key);

describe('statuses a channel partner can propose', () => {
  test('never offers a status the developer side refuses', () => {
    ['Contacted', 'Site Visit Scheduled', 'Unqualified', 'pending'].forEach((s) => {
      expect(PROPOSABLE_STATUSES).not.toContain(s);
    });
  });

  test('offers the developer\'s own lead statuses, the same list the server accepts', () => {
    expect(PROPOSABLE_STATUSES).toEqual(['New', 'Qualified', 'Site Visit Completed', 'Negotiating', 'Booked', 'Lost', 'Revived']);
  });

  test('leaves out the current status', () => {
    expect(proposeOptions('Qualified')).toEqual(['New', 'Site Visit Completed', 'Negotiating', 'Booked', 'Lost']);
    expect(proposeOptions(undefined)).toHaveLength(6);
  });

  test('offers "Revived" only for a client the developer has marked Lost', () => {
    expect(proposeOptions('Lost')).toEqual(['New', 'Qualified', 'Site Visit Completed', 'Negotiating', 'Booked', 'Revived']);
    expect(proposeOptions('New')).not.toContain('Revived');
  });
});

describe('where a client stands with the developer', () => {
  const dev = 'Skyline Homes';

  test('not registered yet: waiting on the channel partner', () => {
    const s = buildStanding({ prospect: { pushedToLead: null }, developerName: dev });
    expect(s.registration).toBe('not_registered');
    expect(s.steps.map((x) => x.state)).toEqual(['upcoming', 'upcoming', 'upcoming', 'upcoming']);
    expect(s.waiting.on).toBe('you');
    expect(s.waiting.text).toMatch(/register this client with Skyline Homes/);
  });

  test('registered, developer has not accepted yet', () => {
    const s = buildStanding({
      prospect: { pushedToLead: { _id: 'l1', status: 'pending' }, pushedAt: '2026-12-01T10:00:00Z' },
      lead: { status: 'pending', registrationStatus: 'pending', statusHistory: [], siteVisits: [], booking: null },
      developerName: dev,
    });
    expect(step(s, 'registered')).toMatchObject({ state: 'done', date: '2026-12-01T10:00:00Z' });
    expect(step(s, 'accepted')).toMatchObject({ state: 'waiting', label: 'Accepted' });
    expect(s.waiting.on).toBe('developer');
    expect(s.waiting.text).toMatch(/Waiting on Skyline Homes to accept/);
  });

  test('accepted, with the date the developer accepted', () => {
    const s = buildStanding({
      prospect: { pushedToLead: { _id: 'l1', status: 'New' }, pushedAt: '2026-12-01T10:00:00Z' },
      lead: {
        status: 'New',
        registrationStatus: 'approved',
        statusHistory: [
          { status: 'pending', changedAt: '2026-12-01T10:00:00Z' },
          { status: 'New', changedAt: '2026-12-03T09:00:00Z' },
        ],
        siteVisits: [],
        booking: null,
      },
      developerName: dev,
    });
    expect(step(s, 'accepted')).toMatchObject({ state: 'done', date: '2026-12-03T09:00:00Z' });
    expect(step(s, 'site_visit').state).toBe('upcoming');
    expect(s.waiting.text).toMatch(/accepted this client as yours/);
  });

  test('not accepted: shown as a stop, never as Lost-by-choice', () => {
    const s = buildStanding({
      prospect: { pushedToLead: { _id: 'l1', status: 'Lost' }, pushedAt: '2026-12-01T10:00:00Z' },
      lead: {
        status: 'Lost',
        registrationStatus: 'rejected',
        statusHistory: [{ status: 'Lost', changedAt: '2026-12-04T09:00:00Z' }],
      },
      developerName: dev,
    });
    expect(step(s, 'accepted')).toMatchObject({ label: 'Not accepted', state: 'stopped', date: '2026-12-04T09:00:00Z' });
    expect(s.waiting.on).toBe('you');
    expect(s.waiting.text).toMatch(/did not accept this client/);
  });

  test('not accepted: the developer\'s reason and the date it decided are used', () => {
    const s = buildStanding({
      prospect: { pushedToLead: { _id: 'l1', status: 'Lost' }, pushedAt: '2026-12-01T10:00:00Z' },
      lead: {
        status: 'Lost',
        registrationStatus: 'rejected',
        registrationDecision: { status: 'rejected', at: '2026-12-03T09:00:00Z', reason: ' Already our walk-in ' },
        statusHistory: [{ status: 'Lost', changedAt: '2026-12-04T09:00:00Z' }],
      },
      developerName: dev,
    });
    expect(s.rejectionReason).toBe('Already our walk-in');
    expect(step(s, 'accepted')).toMatchObject({ label: 'Not accepted', date: '2026-12-03T09:00:00Z' });
  });

  test('no reason is shown unless the registration was not accepted', () => {
    const accepted = buildStanding({
      prospect: { pushedToLead: { _id: 'l1', status: 'New' } },
      lead: { status: 'New', registrationStatus: 'approved', registrationDecision: { status: 'approved', at: '2026-12-02T09:00:00Z', reason: 'x' } },
    });
    expect(accepted.rejectionReason).toBe('');
    expect(step(accepted, 'accepted').date).toBe('2026-12-02T09:00:00Z');
    expect(buildStanding({ prospect: { pushedToLead: null } }).rejectionReason).toBe('');
  });

  test('site visit and booking dates come from the developer', () => {
    const s = buildStanding({
      prospect: { pushedToLead: { _id: 'l1', status: 'Booked' }, pushedAt: '2026-11-01T10:00:00Z' },
      lead: {
        status: 'Booked',
        registrationStatus: 'approved',
        statusHistory: [{ status: 'New', changedAt: '2026-11-02T10:00:00Z' }],
        siteVisits: [{ date: '2026-11-20T10:00:00Z' }, { date: '2026-11-10T10:00:00Z' }],
        booking: { status: 'Booked', bookedOn: '2026-12-05T00:00:00Z' },
      },
      developerName: dev,
    });
    expect(step(s, 'site_visit')).toMatchObject({ state: 'done', date: '2026-11-20T10:00:00Z', note: '2 site visits so far' });
    expect(step(s, 'booked')).toMatchObject({ state: 'done', label: 'Booked', date: '2026-12-05T00:00:00Z' });
    expect(s.waiting.on).toBe('nobody');
    expect(s.waiting.text).toMatch(/Commission tab/);
  });

  test('a cancelled booking is said plainly', () => {
    const s = buildStanding({
      prospect: { pushedToLead: { _id: 'l1', status: 'Lost' } },
      lead: { status: 'Lost', registrationStatus: 'approved', booking: { status: 'Cancelled', bookedOn: '2026-12-05T00:00:00Z' } },
      developerName: dev,
    });
    expect(step(s, 'booked')).toMatchObject({ state: 'stopped', label: 'Booking cancelled' });
    expect(s.waiting.text).toMatch(/booking was cancelled/);
  });

  test('a proposed status change is waiting on the developer', () => {
    const s = buildStanding({
      prospect: { pushedToLead: { _id: 'l1', status: 'New' } },
      lead: {
        status: 'New',
        registrationStatus: 'approved',
        proposedStatusChange: { status: 'Qualified', proposedAt: '2026-12-06T00:00:00Z', note: '' },
      },
      developerName: dev,
    });
    expect(s.waiting.on).toBe('developer');
    expect(s.waiting.text).toMatch(/status change you proposed \(Qualified\)/);
  });

  test('without the developer side (managers and agents today) nothing is invented', () => {
    // Only the prospect is known: registered date and the current status.
    const accepted = buildStanding({
      prospect: { pushedToLead: { _id: 'l1', status: 'Negotiating' }, pushedAt: '2026-12-01T10:00:00Z' },
      developerName: dev,
    });
    expect(accepted.registration).toBe('approved');
    expect(step(accepted, 'accepted')).toMatchObject({ state: 'done', date: null });
    expect(step(accepted, 'site_visit').state).toBe('upcoming');
    expect(step(accepted, 'booked').state).toBe('upcoming');

    const lost = buildStanding({ prospect: { pushedToLead: { _id: 'l1', status: 'Lost' } }, developerName: dev });
    expect(lost.registration).toBe('unknown');
    expect(step(lost, 'accepted').state).toBe('upcoming');
    expect(lost.waiting.text).toMatch(/does not accept also shows as Lost/);

    const booked = buildStanding({ prospect: { pushedToLead: { _id: 'l1', status: 'Booked' } }, developerName: dev });
    expect(step(booked, 'booked')).toMatchObject({ state: 'done', date: null });
  });

  test('a lead the developer tagged itself counts as accepted', () => {
    expect(registrationStateOf({ pushedToLead: 'l1' }, { status: 'New', registrationStatus: 'tagged' })).toBe('approved');
  });

  test('the developer status prefers the lead view, then the prospect', () => {
    expect(developerStatusOf({ pushedToLead: { status: 'New' } }, { status: 'Qualified' })).toBe('Qualified');
    expect(developerStatusOf({ pushedToLead: { status: 'New' } }, null)).toBe('New');
    expect(developerStatusOf({ pushedToLead: 'abc' }, null)).toBeNull();
  });
});
