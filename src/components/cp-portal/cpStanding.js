// File: src/components/cp-portal/cpStanding.js
// Where a client stands with the developer, worked out from what the server
// sends. Pure functions — no screen code — so each rule is tested directly.
//
// Two sources:
//   prospect  the channel partner's own prospect (GET /cp/prospects/:id). Every
//             CP role can read it. It carries pushedAt and the developer's
//             current status (pushedToLead.status).
//   lead      the channel partner's view of the developer's lead
//             (server utils/cpLeadView.js): registrationStatus,
//             registrationDecision { status, at, reason }, statusHistory,
//             siteVisits, booking, proposedStatusChange. It comes with the
//             client as `leadView`. May be missing — the steps then show what
//             is known, without dates.

// The statuses a channel partner can propose to the developer: the developer's
// own lead statuses (server models/leadModel.js), the same list the server
// accepts (services/prospectService.js VALID_PROPOSED_STATUSES).
export const PROPOSABLE_STATUSES = [
  'New', 'Qualified', 'Site Visit Completed', 'Negotiating', 'Booked', 'Lost', 'Revived',
];

/**
 * What to offer in "Propose status change": every allowed status except the
 * current one. "Revived" means a lost client is interested again, so it is
 * offered only for a client the developer has marked Lost.
 */
export const proposeOptions = (currentStatus) =>
  PROPOSABLE_STATUSES.filter((s) => s !== currentStatus && (s !== 'Revived' || currentStatus === 'Lost'));

const time = (d) => {
  const t = d ? new Date(d).getTime() : NaN;
  return Number.isFinite(t) ? t : null;
};

const sortedHistory = (lead) => (Array.isArray(lead?.statusHistory) ? lead.statusHistory : [])
  .filter((h) => h && h.status)
  .slice()
  .sort((a, b) => (time(a.changedAt) || 0) - (time(b.changedAt) || 0));

const firstDateOf = (history, test) => history.find((h) => test(h.status))?.changedAt || null;
const lastDateOf = (history, test) => [...history].reverse().find((h) => test(h.status))?.changedAt || null;

/** The developer's current status for this client, from whichever source has it. */
export const developerStatusOf = (prospect, lead) => {
  if (lead?.status) return lead.status;
  const pushed = prospect?.pushedToLead;
  return pushed && typeof pushed === 'object' ? pushed.status || null : null;
};

/**
 * Has the developer accepted the registration?
 * @returns {'not_registered' | 'pending' | 'approved' | 'rejected' | 'unknown'}
 */
export const registrationStateOf = (prospect, lead) => {
  if (!prospect?.pushedToLead && !lead) return 'not_registered';
  const sent = lead?.registrationStatus;
  if (sent === 'pending' || sent === 'approved' || sent === 'rejected') return sent;
  // 'tagged' = the developer's own team tagged the lead to this firm.
  if (sent === 'tagged') return 'approved';
  const status = developerStatusOf(prospect, lead);
  if (status === 'pending') return 'pending';
  // A lead that was not accepted and a lead lost later both show as Lost, so
  // without the server's answer we do not guess.
  if (!status || status === 'Lost') return 'unknown';
  return 'approved';
};

/**
 * The four steps and the "what is waiting on whom" line.
 *
 * @returns {{
 *   registration: string,
 *   steps: Array<{ key: string, label: string, state: 'done'|'waiting'|'upcoming'|'stopped', date: *, note: string }>,
 *   waiting: { on: 'you'|'developer'|'nobody', text: string },
 *   rejectionReason: string,  the developer's reason when it did not accept ('' if none)
 * }}
 */
export const buildStanding = ({ prospect, lead = null, developerName = 'the developer' } = {}) => {
  const dev = developerName || 'the developer';
  const history = sortedHistory(lead);
  const status = developerStatusOf(prospect, lead);
  const registration = registrationStateOf(prospect, lead);
  const registered = registration !== 'not_registered';

  // 1. Registered with developer
  const registeredStep = {
    key: 'registered',
    label: `Registered with ${dev}`,
    state: registered ? 'done' : 'upcoming',
    date: registered ? (prospect?.pushedAt || lead?.createdAt || null) : null,
    note: '',
  };

  // The developer's decision on the registration, with the reason it wrote
  // for the channel partner when it did not accept.
  const decision = lead?.registrationDecision && lead.registrationDecision.status === registration
    ? lead.registrationDecision
    : null;
  const rejectionReason = registration === 'rejected' ? String(decision?.reason || '').trim() : '';

  // 2. Accepted / Not accepted
  const acceptedStep = { key: 'accepted', label: 'Accepted', state: 'upcoming', date: null, note: '' };
  if (registration === 'approved') {
    acceptedStep.state = 'done';
    acceptedStep.date = decision?.at || firstDateOf(history, (s) => s !== 'pending');
  } else if (registration === 'pending') {
    acceptedStep.state = 'waiting';
  } else if (registration === 'rejected') {
    acceptedStep.label = 'Not accepted';
    acceptedStep.state = 'stopped';
    acceptedStep.date = decision?.at || lastDateOf(history, (s) => s === 'Lost') || lead?.statusChangedAt || null;
  }

  // 3. Site visit — the developer's own record of visits, newest shown.
  const visits = (Array.isArray(lead?.siteVisits) ? lead.siteVisits : [])
    .map((v) => v?.date)
    .filter((d) => time(d) !== null)
    .sort((a, b) => time(a) - time(b));
  const visitFromStatus = lastDateOf(history, (s) => s === 'Site Visit Completed');
  const visited = visits.length > 0 || Boolean(visitFromStatus) || status === 'Site Visit Completed';
  const visitStep = {
    key: 'site_visit',
    label: 'Site visit',
    state: visited ? 'done' : 'upcoming',
    date: visits.length > 0 ? visits[visits.length - 1] : visitFromStatus,
    note: visits.length > 1 ? `${visits.length} site visits so far` : '',
  };

  // 4. Booked
  const booking = lead?.booking || null;
  const cancelled = booking?.status === 'Cancelled';
  const booked = !cancelled && (Boolean(booking) || status === 'Booked');
  const bookedStep = {
    key: 'booked',
    label: cancelled ? 'Booking cancelled' : 'Booked',
    state: cancelled ? 'stopped' : booked ? 'done' : 'upcoming',
    date: booking?.bookedOn || (booked ? lastDateOf(history, (s) => s === 'Booked') : null),
    note: booked && booking?.status && booking.status !== 'Booked' ? `Booking status: ${booking.status}` : '',
  };

  const proposal = lead?.proposedStatusChange?.status ? lead.proposedStatusChange : null;
  const lost = status === 'Lost';

  let waiting;
  if (!registered) {
    waiting = { on: 'you', text: `Waiting on you: register this client with ${dev}, so the client is recorded as yours.` };
  } else if (registration === 'pending') {
    waiting = { on: 'developer', text: `Waiting on ${dev} to accept this client. Until they accept, the client is not yet recorded as yours.` };
  } else if (registration === 'rejected') {
    waiting = { on: 'you', text: `${dev} did not accept this client. If the client is still interested, you can register again.` };
  } else if (cancelled) {
    waiting = { on: 'nobody', text: 'This booking was cancelled. Nothing is waiting on you.' };
  } else if (booked) {
    waiting = { on: 'nobody', text: 'Booked. Open the Commission tab to see your commission and your invoice.' };
  } else if (lost) {
    waiting = {
      on: 'you',
      text: registration === 'unknown'
        ? `${dev} has marked this client as Lost. A client the developer does not accept also shows as Lost. If the client is still interested, you can register again.`
        : `${dev} has marked this client as Lost. If the client is still interested, you can register again.`,
    };
  } else if (proposal) {
    waiting = { on: 'developer', text: `Waiting on ${dev} to approve the status change you proposed (${proposal.status}).` };
  } else if (visited) {
    waiting = { on: 'nobody', text: `Site visit done. The next step is the booking. Nothing is waiting on ${dev} right now.` };
  } else if (registration === 'approved') {
    waiting = { on: 'nobody', text: `${dev} has accepted this client as yours. The next step is a site visit.` };
  } else {
    waiting = { on: 'nobody', text: `Registered with ${dev}.` };
  }

  // A step that comes after a stop is not shown as "to come".
  const steps = [registeredStep, acceptedStep, visitStep, bookedStep];
  return { registration, steps, waiting, rejectionReason };
};
