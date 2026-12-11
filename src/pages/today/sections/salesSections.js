// src/pages/today/sections/salesSections.js
// Today page sections for the sales side: Sales Executive, Sales Manager,
// Sales Head and Marketing Head.
//
// Every figure and name here is worked out from a server response. When the
// server cannot give a truthful answer for a row or a number, that part is left
// out; a section with nothing to show renders nothing.
import React from 'react';
import { useAuth } from '../../../context/AuthContext';
import {
  leadAPI,
  salesAPI,
  peopleAPI,
  leadershipAPI,
  channelPartnerAPI,
  analyticsAPI,
  workspaceAPI,
} from '../../../services/api';
import {
  useTodayFetch,
  useTodayReport,
  TodaySection,
  TodayCard,
  TodayRow,
  TodayNumbers,
  TodayLoading,
  rupeesShort,
  plural,
} from '../TodayParts';

// ── Small helpers ────────────────────────────────────────────────────────────
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const OPEN_LEAD_STATUSES_EXCLUDED = ['Booked', 'Lost', 'pending'];
// A booking counts unless it was cancelled (same rule the server uses for targets).
const LIVE_BOOKING_STATUSES = ['Pending Approval', 'Booked', 'Agreement Signed', 'Registered', 'Completed'];
// Lead stages that can only be reached after a site visit.
const VISITED_STATUSES = ['Site Visit Completed', 'Negotiating', 'Booked'];
// Roles the server treats as team heads on /people/team.
const HEAD_ROLES = ['Business Head', 'Sales Head', 'Finance Head', 'Legal Head', 'CRM Head', 'Marketing Head', 'Project Director'];

const idOf = (x) => (x && typeof x === 'object' ? String(x._id || x.id || '') : String(x || ''));
const fullName = (p) => [p?.firstName, p?.lastName].filter(Boolean).join(' ').trim();
const time = (d) => {
  const t = d ? new Date(d).getTime() : NaN;
  return Number.isNaN(t) ? null : t;
};

const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
const endOfToday = () => startOfToday() + DAY - 1;
const startOfMonth = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); };

// "just now" / "12 minutes ago" / "3 hours ago" / "yesterday" / "9 days ago"
const ago = (date) => {
  const t = time(date);
  if (t == null) return null;
  const diff = Math.max(0, Date.now() - t);
  if (diff < MINUTE) return 'just now';
  if (diff < HOUR) return `${plural(Math.floor(diff / MINUTE), 'minute')} ago`;
  if (diff < DAY) return `${plural(Math.floor(diff / HOUR), 'hour')} ago`;
  const days = Math.floor(diff / DAY);
  return days === 1 ? 'yesterday' : `${days} days ago`;
};

// "today" / "yesterday" / "3 days ago", by calendar day.
const dayWord = (date) => {
  const d = new Date(date); d.setHours(0, 0, 0, 0);
  const days = Math.round((startOfToday() - d.getTime()) / DAY);
  if (days <= 0) return 'today';
  return days === 1 ? 'yesterday' : `${days} days ago`;
};

// "4:00 pm"
const clock = (date) => new Date(date)
  .toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
  .toLowerCase();

const sentence = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);
const shorten = (text, max = 80) => {
  const s = String(text || '').trim();
  return s.length > max ? `${s.slice(0, max - 1).trim()}…` : s;
};

// "Call" when we have a number (and the buyer has not asked us to stop), otherwise "Open".
const callOrOpen = (lead) => {
  const phone = String(lead?.phone || '').replace(/[^\d+]/g, '');
  if (phone && !lead?.doNotCall) return { label: 'Call', href: `tel:${phone}` };
  return { label: 'Open', to: `/leads/${idOf(lead)}` };
};

// Lead source in plain words.
const SOURCE_WORDS = {
  channel_partner: 'Channel partners',
  broker: 'Channel partners',
  direct: 'Direct',
  walk_in: 'Walk-in',
  referral: 'Referral',
  marketing: 'Marketing',
  cold_calling: 'Cold calling',
  management: 'Management',
  website: 'Website',
  social_media: 'Social media',
  advertisement: 'Advertisements',
  property_portal: 'Property portals',
};
const sourceKey = (source) => String(source || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
const sourceLabel = (source) => SOURCE_WORDS[sourceKey(source)] || String(source || '').trim();
// "from a channel partner" style ending for a sentence; null when we have no good words for it.
const SOURCE_FROM = {
  channel_partner: 'from a channel partner',
  direct: 'directly',
  referral: 'through a referral',
  marketing: 'from marketing',
  cold_calling: 'from a cold call',
  management: 'through management',
};

const wasContacted = (lead) =>
  (lead?.engagementMetrics?.totalInteractions || 0) > 0 || !!lead?.engagementMetrics?.lastInteractionDate;

// Clearly behind the pace needed to hit a monthly target: at least one booking short today.
const isBehind = (actual, target) => {
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return actual <= (target * now.getDate()) / daysInMonth - 1;
};

const soft = (promise) => promise.catch(() => null);

// Run a saved-search style query over leads (POST /workspace/preview). The server
// always limits it to the organisation and projects the person may see.
const leadQuery = (filters, extra = {}, opts = {}) =>
  workspaceAPI.preview({ module: 'leads', filters, ...extra }, opts).then((res) => res.data?.data || {});

// Leads whose next follow-up is due by the end of today and has not been done.
// GET /leads cannot filter by follow-up date, so we ask for leads sorted by that
// date, latest first (leads with no date come last), and read the tail. `complete`
// is false when the page ended before we reached today's dates.
const FOLLOW_UP_PAGE = 200;
const fetchFollowUpsDue = async (extraParams = {}) => {
  const res = await leadAPI.getLeads({
    ...extraParams,
    sortBy: 'followUpSchedule.nextFollowUpDate',
    sortOrder: 'desc',
    limit: FOLLOW_UP_PAGE,
  });
  const leads = res.data?.data?.leads || [];
  const cutoff = endOfToday();
  const lastDate = leads.length ? time(leads[leads.length - 1].followUpSchedule?.nextFollowUpDate) : null;
  const complete = leads.length < FOLLOW_UP_PAGE || lastDate == null || lastDate <= cutoff;
  if (!complete) return { due: [], complete: false };
  const due = leads.filter((lead) => {
    const at = time(lead.followUpSchedule?.nextFollowUpDate);
    if (at == null || at > cutoff) return false;
    if (OPEN_LEAD_STATUSES_EXCLUDED.includes(lead.status)) return false;
    const lastTouch = time(lead.engagementMetrics?.lastInteractionDate);
    return lastTouch == null || lastTouch < at; // spoken to after the due time = done
  });
  return { due, complete: true };
};

const isSiteVisitToday = (lead) => {
  const at = time(lead.followUpSchedule?.nextFollowUpDate);
  return lead.followUpSchedule?.followUpType === 'site_visit' && at != null && at >= startOfToday() && at <= endOfToday();
};

const FOLLOW_UP_WORDS = {
  call: 'You promised to call',
  email: 'You promised to email',
  text: 'You promised to message',
  whatsapp: 'You promised to message',
  meeting: 'You planned a meeting',
  site_visit: 'A site visit was planned',
};

// ═════════════════════════════════════════════════════════════════════════════
// SALES EXECUTIVE
// ═════════════════════════════════════════════════════════════════════════════

// Feeds from: POST /workspace/preview (my leads with status New, newest first; full
// lead so budget and unit type are available) and GET /leads?assignedTo=me sorted by
// follow-up date (follow-ups and site visits due today).
export const CallFirst = () => {
  const { user, checkPerm } = useAuth();
  const userId = idOf(user);
  const allowed = checkPerm('leads:view');

  const { loading, data, error } = useTodayFetch(async () => {
    if (!allowed || !userId) return null;
    const [fresh, followUps] = await Promise.all([
      soft(leadQuery(
        [{ field: 'assignedToMe', op: 'is', value: true }, { field: 'status', op: 'is', value: 'New' }],
        { sort: { field: 'createdAt', dir: 'desc' }, limit: 25 },
      )),
      soft(fetchFollowUpsDue({ assignedTo: userId })),
    ]);
    if (!fresh && !followUps) return null;

    const rows = [];
    const seen = new Set();
    const add = (row) => { if (!seen.has(row.id)) { seen.add(row.id); rows.push(row); } };

    // (a) new leads nobody has contacted yet, newest first
    (fresh?.rows || []).filter((lead) => !wasContacted(lead)).forEach((lead) => {
      const wants = lead.requirements?.unitType ? `looking for ${lead.requirements.unitType}` : null;
      const budgetValue = lead.budget?.max || lead.budget?.min;
      const budget = budgetValue ? `budget ${rupeesShort(budgetValue)}` : null;
      const profile = [wants, budget].filter(Boolean).join(', ');
      const came = ago(lead.createdAt);
      const sub = [
        profile ? `${sentence(profile)}.` : null,
        came ? `Came ${came}.` : null,
        lead.doNotCall ? 'Asked not to be called.' : null,
      ].filter(Boolean).join(' ');
      add({
        id: idOf(lead), call: true, title: fullName(lead) || 'New lead', sub,
        tag: { label: 'New lead', tone: 'new' }, action: callOrOpen(lead), primary: true,
      });
    });

    const due = [...(followUps?.due || [])].sort(
      (a, b) => time(a.followUpSchedule.nextFollowUpDate) - time(b.followUpSchedule.nextFollowUpDate),
    );

    // (b) follow-ups due today or overdue
    due.filter((lead) => !isSiteVisitToday(lead)).forEach((lead) => {
      const schedule = lead.followUpSchedule;
      const when = dayWord(schedule.nextFollowUpDate);
      const words = FOLLOW_UP_WORDS[schedule.followUpType] || 'A follow-up was due';
      const note = schedule.notes ? ` Note: ${shorten(schedule.notes)}` : '';
      add({
        id: idOf(lead), call: true, title: fullName(lead) || 'Lead', sub: `${words} ${when}.${note}`,
        tag: when === 'today' ? null : { label: 'Overdue', tone: 'late' }, action: callOrOpen(lead), primary: true,
      });
    });

    // (c) site visits planned for today
    due.filter(isSiteVisitToday).forEach((lead) => {
      const name = fullName(lead);
      add({
        id: idOf(lead), call: false, title: `Site visit at ${clock(lead.followUpSchedule.nextFollowUpDate)}`,
        sub: name ? `With ${name}.` : null, tag: null,
        action: { label: 'Open', to: `/leads/${idOf(lead)}` }, primary: false,
      });
    });

    return { rows, callCount: rows.filter((r) => r.call).length };
  }, [userId, allowed]);

  useTodayReport('calls', data?.callCount || 0, 'person to call', 'people to call');

  if (loading) return <TodayLoading title="Do these first" />;
  if (error || !data || data.rows.length === 0) return null;

  return (
    <TodaySection title="Do these first" seeAll={{ label: 'See all my leads', to: '/leads' }}>
      <TodayCard>
        {data.rows.slice(0, 5).map((row) => (
          <TodayRow key={row.id} title={row.title} sub={row.sub} tag={row.tag} action={row.action} primary={row.primary} />
        ))}
      </TodayCard>
    </TodaySection>
  );
};

const LAST_CONTACT_WORDS = {
  call: 'call',
  email: 'email',
  sms: 'message',
  text: 'message',
  whatsapp: 'WhatsApp message',
  meeting: 'meeting',
  video_call: 'video call',
  site_visit: 'site visit',
};

// Feeds from: POST /workspace/preview (my open leads with nothing happening for 5+
// days, longest first; the server counts the days).
export const GoingCold = () => {
  const { user, checkPerm } = useAuth();
  const userId = idOf(user);
  const allowed = checkPerm('leads:view');

  const { loading, data, error } = useTodayFetch(async () => {
    if (!allowed) return null;
    const result = await leadQuery(
      [
        { field: 'assignedToMe', op: 'is', value: true },
        { field: 'status', op: 'notIn', value: OPEN_LEAD_STATUSES_EXCLUDED },
        { field: 'daysSinceLastActivity', op: 'gte', value: 5 },
      ],
      { sort: { field: 'daysSinceLastActivity', dir: 'desc' }, limit: 3 },
    );
    return (result.rows || []).filter((lead) => Number.isFinite(Number(lead.daysSinceLastActivity)));
  }, [userId, allowed]);

  if (loading) return <TodayLoading title="Going cold" />;
  if (error || !data || data.length === 0) return null;

  return (
    <TodaySection title="Going cold">
      <TodayCard>
        {data.map((lead) => {
          const days = Number(lead.daysSinceLastActivity);
          const lastAt = lead.engagementMetrics?.lastInteractionDate;
          let sub = null;
          if (lastAt) {
            const kind = LAST_CONTACT_WORDS[sourceKey(lead.engagementMetrics?.lastInteractionType)] || 'contact';
            sub = `Last ${kind} was ${ago(lastAt)}.`;
          } else if (!wasContacted(lead)) {
            sub = 'No one has contacted them yet.';
          }
          return (
            <TodayRow
              key={idOf(lead)}
              title={fullName(lead) || 'Lead'}
              sub={sub}
              tag={{ label: plural(days, 'day'), tone: days >= 7 ? 'late' : 'slow' }}
              action={callOrOpen(lead)}
            />
          );
        })}
      </TodayCard>
    </TodaySection>
  );
};

// Feeds from: GET /people/me (this month's bookings for me and my monthly target).
// Site visits done this month are not counted anywhere on the server, so that tile is left out.
export const MyMonth = () => {
  const { user } = useAuth();
  const userId = idOf(user);

  const { loading, data, error } = useTodayFetch(async () => {
    const res = await peopleAPI.me();
    const mine = res.data?.data;
    const bookings = mine?.attainment?.salesCount?.actual ?? mine?.metrics?.salesCount;
    if (!Number.isFinite(Number(bookings))) return null;
    return { bookings: Number(bookings), target: Number(mine?.attainment?.salesCount?.target) || 0 };
  }, [userId]);

  if (loading) return <TodayLoading title="My month" rows={1} />;
  if (error || !data) return null;

  const item = data.target > 0
    ? { value: `${data.bookings} of ${data.target}`, label: 'bookings against my target' }
    : { value: String(data.bookings), label: 'bookings this month' };

  return (
    <TodaySection title="My month">
      <TodayNumbers items={[item]} />
    </TodaySection>
  );
};

// ═════════════════════════════════════════════════════════════════════════════
// SALES MANAGER
// ═════════════════════════════════════════════════════════════════════════════

const NEW_LEADS_PAGE = 200;

// Feeds from: POST /workspace/preview (new leads with no owner: exact count plus the
// oldest one) and GET /leads?status=New oldest first (assigned, never contacted,
// older than a day).
export const TeamNeedsYou = () => {
  const { user, checkPerm } = useAuth();
  const userId = idOf(user);
  const allowed = checkPerm('leads:view');

  const { loading, data, error } = useTodayFetch(async () => {
    if (!allowed) return null;
    const [noOwner, newLeads] = await Promise.all([
      soft(leadQuery(
        [{ field: 'assignedTo', op: 'isEmpty' }, { field: 'status', op: 'is', value: 'New' }],
        { sort: { field: 'createdAt', dir: 'asc' }, limit: 1 },
      )),
      soft(leadAPI.getLeads({ status: 'New', sortBy: 'createdAt', sortOrder: 'asc', limit: NEW_LEADS_PAGE })),
    ]);
    if (!noOwner && !newLeads) return null;

    const result = { unassigned: null, waiting: null };

    if (noOwner && noOwner.total > 0) {
      result.unassigned = { count: noOwner.total, oldest: noOwner.rows?.[0] || null };
    }

    if (newLeads) {
      const leads = newLeads.data?.data?.leads || [];
      const total = newLeads.data?.data?.pagination?.total ?? leads.length;
      const dayAgo = Date.now() - DAY;
      const stale = leads.filter((lead) => lead.assignedTo && !wasContacted(lead) && time(lead.createdAt) != null && time(lead.createdAt) < dayAgo);
      // Oldest first: if the page is full and even its last lead is over a day old, more may follow.
      const last = leads[leads.length - 1];
      const lastAt = last ? time(last.createdAt) : null;
      const more = total > leads.length && lastAt != null && lastAt < dayAgo;
      if (stale.length > 0) {
        const byPerson = new Map();
        stale.forEach((lead) => {
          const key = idOf(lead.assignedTo);
          const entry = byPerson.get(key) || { name: lead.assignedTo.firstName || fullName(lead.assignedTo), count: 0 };
          entry.count += 1;
          byPerson.set(key, entry);
        });
        const people = [...byPerson.values()].filter((p) => p.name).sort((a, b) => b.count - a.count).slice(0, 3);
        result.waiting = { count: stale.length, more, people };
      }
    }
    return result;
  }, [userId, allowed]);

  const total = (data?.unassigned?.count || 0) + (data?.waiting?.count || 0);
  useTodayReport('team', total, 'lead waiting', 'leads waiting');

  if (loading) return <TodayLoading title="Needs you now" />;
  if (error || !data || total === 0) return null;

  const { unassigned, waiting } = data;
  let unassignedSub = null;
  if (unassigned?.oldest) {
    const came = ago(unassigned.oldest.createdAt);
    const from = SOURCE_FROM[sourceKey(unassigned.oldest.source)];
    if (came) unassignedSub = `The oldest came ${came}${from ? ` ${from}` : ''}.`;
  }

  return (
    <TodaySection title="Needs you now">
      <TodayCard>
        {unassigned && (
          <TodayRow
            title={unassigned.count === 1 ? '1 new lead is not assigned' : `${unassigned.count} new leads are not assigned`}
            sub={unassignedSub}
            action={{ label: 'Assign', to: '/leads?status=New&sortBy=createdAt&sortOrder=asc' }}
          />
        )}
        {waiting && (
          <TodayRow
            title={`${waiting.more ? 'More than ' : ''}${plural(waiting.count, 'lead')} not called in a day`}
            sub={waiting.people.map((p) => `${p.name} has ${p.count}.`).join(' ') || null}
            action={{ label: 'See', to: '/leads?status=New&sortBy=createdAt&sortOrder=asc' }}
            primary={false}
          />
        )}
      </TodayCard>
    </TodaySection>
  );
};

// This month's bookings for the team.
//  - Heads and owners: GET /people/team gives every member with bookings and target.
//  - Everyone else (e.g. a Sales Manager, who is refused by /people/team): GET /sales
//    for this month, grouped by salesperson. No targets are available on this path,
//    and only people with at least one booking can be listed.
const SALES_PAGE = 200;
const loadTeamMonth = async (headLike) => {
  if (headLike) {
    try {
      const res = await peopleAPI.team();
      const members = (res.data?.data?.members || [])
        .map((m) => ({
          id: idOf(m.user),
          name: fullName(m.user),
          bookings: Number(m.attainment?.salesCount?.actual ?? m.metrics?.salesCount) || 0,
          target: Number(m.attainment?.salesCount?.target) || 0,
        }))
        // the owner's "team" is the whole company: keep only people who sell
        .filter((m) => m.id && m.name && (m.target > 0 || m.bookings > 0));
      return {
        path: 'people',
        members,
        bookings: members.reduce((sum, m) => sum + m.bookings, 0),
        target: members.reduce((sum, m) => sum + m.target, 0),
      };
    } catch (err) {
      if (err?.response?.status !== 403) throw err;
    }
  }
  const res = await salesAPI.getSales({
    dateFrom: startOfMonth().toISOString(),
    status: LIVE_BOOKING_STATUSES.join(','),
    sortBy: 'bookingDate',
    sortOrder: 'desc',
    limit: SALES_PAGE,
  });
  const sales = Array.isArray(res.data?.data) ? res.data.data : [];
  const total = res.data?.pagination?.total ?? sales.length;
  const byPerson = new Map();
  sales.forEach((sale) => {
    const key = idOf(sale.salesPerson);
    const name = fullName(sale.salesPerson);
    if (!key || !name) return;
    const entry = byPerson.get(key) || { id: key, name, bookings: 0, target: 0 };
    entry.bookings += 1;
    byPerson.set(key, entry);
  });
  // Per-person counts are only exact when the whole month fitted in one page.
  return { path: 'sales', members: total > sales.length ? null : [...byPerson.values()], bookings: total, target: 0 };
};

const useHeadLike = () => {
  const { user, isOwner } = useAuth();
  return !!isOwner || HEAD_ROLES.includes(user?.role);
};

// Feeds from: loadTeamMonth (GET /people/team, or GET /sales for non-heads) and
// GET /leads sorted by follow-up date (site visits planned for today, per salesperson).
export const TeamToday = () => {
  const { user } = useAuth();
  const userId = idOf(user);
  const headLike = useHeadLike();

  const { loading, data, error } = useTodayFetch(async () => {
    const [team, followUps] = await Promise.all([loadTeamMonth(headLike), soft(fetchFollowUpsDue())]);
    const visits = new Map();
    const names = new Map();
    if (followUps?.complete) {
      followUps.due.filter(isSiteVisitToday).forEach((lead) => {
        const key = idOf(lead.assignedTo);
        if (!key) return;
        visits.set(key, (visits.get(key) || 0) + 1);
        names.set(key, fullName(lead.assignedTo));
      });
    }
    const members = [...(team.members || [])];
    // On the bookings-only path, also list people who have a site visit today.
    if (team.path === 'sales' && team.members) {
      visits.forEach((count, key) => {
        if (key !== userId && names.get(key) && !members.some((m) => m.id === key)) {
          members.push({ id: key, name: names.get(key), bookings: 0, target: 0 });
        }
      });
    }
    return {
      path: team.path,
      members: members
        .filter((m) => m.id !== userId)
        .map((m) => ({ ...m, visits: visits.get(m.id) || 0, behind: m.target > 0 && isBehind(m.bookings, m.target) }))
        .sort((a, b) => (Number(b.behind) - Number(a.behind)) || (b.bookings - a.bookings) || a.name.localeCompare(b.name)),
    };
  }, [userId, headLike]);

  if (loading) return <TodayLoading title="My team today" rows={3} />;
  if (error || !data || data.members.length === 0) return null;

  return (
    <TodaySection title="My team today">
      <TodayCard>
        {data.members.slice(0, 6).map((m) => {
          const bookings = m.target > 0
            ? `${m.bookings} of ${m.target} bookings.`
            : `${plural(m.bookings, 'booking')} this month.`;
          const visits = m.visits > 0 ? ` ${plural(m.visits, 'site visit')} today.` : '';
          let tag = null;
          if (m.target > 0) tag = m.behind ? { label: 'Behind', tone: 'late' } : { label: 'On track', tone: 'good' };
          return (
            <TodayRow
              key={m.id}
              title={m.name}
              sub={`${bookings}${visits}`}
              tag={tag}
              action={{ label: 'Open', to: data.path === 'people' ? '/people/team' : '/sales' }}
              primary={false}
            />
          );
        })}
      </TodayCard>
    </TodaySection>
  );
};

// Feeds from: loadTeamMonth (GET /people/team, or GET /sales for non-heads).
// Site visits done this month are not counted anywhere on the server, so that tile is left out.
export const TeamMonth = () => {
  const { user } = useAuth();
  const userId = idOf(user);
  const headLike = useHeadLike();

  const { loading, data, error } = useTodayFetch(() => loadTeamMonth(headLike), [userId, headLike]);

  if (loading) return <TodayLoading title="Team this month" rows={1} />;
  if (error || !data) return null;
  if (data.path === 'people' && data.members.length === 0) return null;

  const item = data.target > 0
    ? { value: `${data.bookings} of ${data.target}`, label: 'team bookings against target' }
    : { value: String(data.bookings), label: 'team bookings this month' };

  return (
    <TodaySection title="Team this month">
      <TodayNumbers items={[item]} />
    </TodaySection>
  );
};

// ═════════════════════════════════════════════════════════════════════════════
// SALES HEAD
// ═════════════════════════════════════════════════════════════════════════════

const projectRows = (res) => (Array.isArray(res.data?.data?.projects) ? res.data.data.projects : []);

// Feeds from: GET /leadership/project-comparison for the 1st of this month until now
// (bookings per project, cancelled ones left out). Projects have no monthly booking
// target on the server, so this shows counts, not progress bars.
export const BookingsByProject = () => {
  const { user } = useAuth();
  const userId = idOf(user);

  const { loading, data, error } = useTodayFetch(async () => {
    const res = await leadershipAPI.getProjectComparison({
      startDate: startOfMonth().toISOString(),
      endDate: new Date().toISOString(),
    });
    const projects = projectRows(res)
      .map((p) => ({ id: idOf(p.projectId), name: p.name, bookings: Number(p.revenue?.periodSalesCount) }))
      .filter((p) => p.id && p.name && Number.isFinite(p.bookings))
      .sort((a, b) => b.bookings - a.bookings || a.name.localeCompare(b.name));
    return { projects, total: projects.reduce((sum, p) => sum + p.bookings, 0) };
  }, [userId]);

  if (loading) return <TodayLoading title="Bookings this month" rows={3} />;
  if (error || !data || data.projects.length === 0) return null;

  return (
    <TodaySection title={`Bookings this month: ${data.total}`}>
      <TodayCard>
        {data.projects.slice(0, 5).map((p) => (
          <TodayRow key={p.id} title={p.name} amount={String(p.bookings)} />
        ))}
      </TodayCard>
    </TodaySection>
  );
};

// Feeds from: GET /leadership/project-comparison?period=30 (units by status and
// bookings in the last 30 days, per project). The server has no cheap per-unit-type
// breakdown, so this is per project. A project is listed when, at the last 30 days'
// pace, its unsold units would take more than a year to sell.
export const NotSelling = () => {
  const { user } = useAuth();
  const userId = idOf(user);

  const { loading, data, error } = useTodayFetch(async () => {
    const res = await leadershipAPI.getProjectComparison({ period: 30 });
    return projectRows(res)
      .map((p) => {
        const inv = p.inventory || {};
        const totalUnits = Number(inv.totalUnits);
        const taken = (Number(inv.booked) || 0) + (Number(inv.sold) || 0);
        return {
          id: idOf(p.projectId),
          name: p.name,
          unsold: Number.isFinite(totalUnits) ? totalUnits - taken : NaN,
          sold: Number(p.revenue?.periodSalesCount),
        };
      })
      .filter((p) => p.id && p.name && p.unsold > 0 && Number.isFinite(p.sold) && p.sold * 12 < p.unsold)
      .sort((a, b) => a.sold - b.sold || b.unsold - a.unsold)
      .slice(0, 2);
  }, [userId]);

  if (loading) return <TodayLoading title="Slow-moving inventory" rows={1} />;
  if (error || !data || data.length === 0) return null;

  return (
    <TodaySection title="Slow-moving inventory">
      <TodayCard>
        {data.map((p) => (
          <TodayRow
            key={p.id}
            title={p.name}
            sub={`${plural(p.unsold, 'unit')} unsold. ${p.sold === 0 ? 'None' : `Only ${p.sold}`} sold in 30 days.`}
            action={{ label: 'See units', to: `/projects/${p.id}` }}
            primary={false}
          />
        ))}
      </TodayCard>
    </TodaySection>
  );
};

// ═════════════════════════════════════════════════════════════════════════════
// MARKETING HEAD
// ═════════════════════════════════════════════════════════════════════════════

const WEEK_PAGE = 300;

// Feeds from: GET /leads newest first (one page). Shown only when that page covers
// the whole last 7 days, so the counts are exact. "Came for a site visit" counts
// leads now at Site Visit Completed, Negotiating or Booked.
export const LeadSources = () => {
  const { user } = useAuth();
  const userId = idOf(user);

  const { loading, data, error } = useTodayFetch(async () => {
    const res = await leadAPI.getLeads({ sortBy: 'createdAt', sortOrder: 'desc', limit: WEEK_PAGE });
    const leads = res.data?.data?.leads || [];
    const total = res.data?.data?.pagination?.total ?? leads.length;
    const weekAgo = Date.now() - 7 * DAY;
    const last = leads[leads.length - 1];
    const covered = total <= leads.length || (!!last && time(last.createdAt) != null && time(last.createdAt) < weekAgo);
    if (!covered) return null;

    const bySource = new Map();
    leads.forEach((lead) => {
      const at = time(lead.createdAt);
      const label = sourceLabel(lead.source);
      if (at == null || at < weekAgo || !label) return;
      const entry = bySource.get(label) || { label, count: 0, visited: 0 };
      entry.count += 1;
      if (VISITED_STATUSES.includes(lead.status)) entry.visited += 1;
      bySource.set(label, entry);
    });
    return [...bySource.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  }, [userId]);

  if (loading) return <TodayLoading title="Lead sources this week" rows={3} />;
  if (error || !data || data.length === 0) return null;

  return (
    <TodaySection title="Lead sources this week">
      <TodayCard>
        {data.map((s) => {
          const weak = s.count >= 20 && s.visited / s.count < 0.1;
          let sub = null;
          if (s.visited > 0) sub = `${s.visited} of them came for a site visit.`;
          else if (weak) sub = 'None of them came for a site visit yet.';
          return (
            <TodayRow
              key={s.label}
              title={s.label}
              sub={sub}
              tag={weak ? { label: 'Weak', tone: 'late' } : null}
              amount={String(s.count)}
            />
          );
        })}
      </TodayCard>
    </TodaySection>
  );
};

// Feeds from: GET /channel-partners?status=active (the channel partner firms) and
// GET /analytics/channel-partners/volume for the last 30 days (firms that sent leads).
export const MarketingAttention = () => {
  const { user } = useAuth();
  const userId = idOf(user);

  const { loading, data, error } = useTodayFetch(async () => {
    const now = Date.now();
    const monthAgo = now - 30 * DAY;
    const [firmsRes, volumeRes] = await Promise.all([
      channelPartnerAPI.getChannelPartners({ status: 'active' }),
      analyticsAPI.getChannelPartnerVolume({
        dateFrom: new Date(monthAgo).toISOString(),
        dateTo: new Date(now).toISOString(),
      }),
    ]);
    const firms = firmsRes.data?.data;
    const byFirm = volumeRes.data?.data?.byFirm;
    if (!Array.isArray(firms) || !Array.isArray(byFirm)) return null;
    const sentLeads = new Set(byFirm.filter((f) => Number(f.leads) > 0).map((f) => idOf(f.channelPartnerId)));
    // Firms added in the last 30 days have not had a fair chance yet.
    const quiet = firms.filter((f) => {
      const added = time(f.createdAt);
      return added != null && added < monthAgo && !sentLeads.has(idOf(f));
    });
    return { quiet: quiet.length };
  }, [userId]);

  if (loading) return <TodayLoading title="Needs attention" rows={1} />;
  if (error || !data || data.quiet === 0) return null;

  return (
    <TodaySection title="Needs attention">
      <TodayCard>
        <TodayRow
          title={`${plural(data.quiet, 'channel partner')} sent no leads`}
          sub="No lead from them in the last 30 days."
          action={{ label: 'See', to: '/channel-partners' }}
          primary={false}
        />
      </TodayCard>
    </TodaySection>
  );
};

// Feeds from: POST /workspace/preview twice (count of leads created in the last 7
// days, and in the last 14 days to work out the week before).
// Site visits this week are not counted anywhere on the server, so that tile is left out.
export const MarketingWeek = () => {
  const { user, checkPerm } = useAuth();
  const userId = idOf(user);
  const allowed = checkPerm('leads:view');

  const { loading, data, error } = useTodayFetch(async () => {
    if (!allowed) return null;
    const countSince = (days) => leadQuery(
      [{ field: 'createdAt', op: 'lastNDays', value: days }, { field: 'status', op: 'notIn', value: ['pending'] }],
      {},
      { renderMode: 'metric', metricConfig: { agg: 'count' } },
    ).then((result) => (Number.isFinite(Number(result.value)) ? Number(result.value) : null));
    const [week, fortnight] = await Promise.all([countSince(7), soft(countSince(14))]);
    if (week == null) return null;
    return { week, before: fortnight != null && fortnight >= week ? fortnight - week : null };
  }, [userId, allowed]);

  if (loading) return <TodayLoading title="This week" rows={1} />;
  if (error || !data) return null;

  const label = data.before != null
    ? `new leads in the last 7 days (${data.before} the week before)`
    : 'new leads in the last 7 days';

  return (
    <TodaySection title="This week">
      <TodayNumbers items={[{ value: String(data.week), label }]} />
    </TodaySection>
  );
};
