// src/pages/today/sections/leadershipSections.js
// Today-page sections for people who run things: decisions waiting, site work,
// money spent, the month in numbers, warning signs, and the "ask anything" box.
//
// Every figure and name here comes from a server response. A section (or a single
// row of it) with no truthful source is left out; a section with nothing to show,
// or one the person is not allowed to load, renders nothing.
import React, { useState } from 'react';
import { Box, Button, TextField } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { approvalsAPI, constructionAPI, leadershipAPI } from '../../../services/api';
import {
  useTodayFetch,
  useTodayReport,
  TodaySection,
  TodayCard,
  TodayRow,
  TodayNumbers,
  TodayProgress,
  TodayLoading,
  rupeesShort,
  plural,
  daysSince,
} from '../TodayParts';

// ── Small local helpers ──────────────────────────────────────────────────────
const DAY_MS = 86400000;

// "29 November"
const dayInWords = (date) => {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });
};

const idOf = (ref) => {
  if (!ref) return null;
  if (typeof ref === 'string') return ref;
  return ref._id || ref.id || null;
};

const personName = (person) => {
  if (!person || typeof person !== 'object') return '';
  return [person.firstName, person.lastName].filter(Boolean).join(' ').trim();
};

const positive = (n) => (Number.isFinite(Number(n)) && Number(n) > 0 ? Number(n) : null);

const lateTag = (days) => ({ label: days >= 1 ? plural(days, 'day overdue', 'days overdue') : 'Overdue', tone: 'late' });

// ── 1. Decisions ─────────────────────────────────────────────────────────────
// The unit number is only stored inside the request title for these two types
// ("Discount 5.0% on A-101", "Price override on A-101").
const flatFromTitle = (approval) => {
  if (!['DISCOUNT_APPROVAL', 'PRICE_OVERRIDE'].includes(approval.approvalType)) return null;
  const match = /\son\s+(\S.*)$/.exec(approval.title || '');
  return match ? match[1].trim() : null;
};

const decisionTitle = (approval) => {
  const d = approval.requestData || {};
  const flat = flatFromTitle(approval);
  const withAmount = (words, amount) => (positive(amount) ? `${words}: ${rupeesShort(amount)}` : words);
  switch (approval.approvalType) {
    case 'DISCOUNT_APPROVAL':
      if (positive(d.discountAmount)) return `Discount: ${rupeesShort(d.discountAmount)}`;
      if (positive(d.discountPercentage)) return `Discount: ${Number(Number(d.discountPercentage).toFixed(1))}%`;
      return 'Discount';
    case 'SALE_CANCELLATION':
      return withAmount('Cancel a booking', d.salePriceAtCancellation);
    case 'PRICE_OVERRIDE':
      return flat ? `Price change: unit ${flat}` : 'Price change';
    case 'REFUND_APPROVAL':
      return withAmount('Refund', d.refundAmount);
    case 'INSTALLMENT_MODIFICATION':
      return 'Change to a payment schedule';
    case 'COMMISSION_PAYOUT':
      return withAmount('Channel partner commission', d.commissionAmount);
    case 'INVOICE_APPROVAL':
      return withAmount('Invoice to send', d.invoiceAmount);
    default:
      return approval.title || 'Request';
  }
};

const decisionSub = (approval) => {
  const d = approval.requestData || {};
  const parts = [];
  const flat = flatFromTitle(approval);
  if (flat && approval.approvalType !== 'PRICE_OVERRIDE') parts.push(`Unit ${flat}`);
  if (approval.approvalType === 'PRICE_OVERRIDE' && positive(d.currentPrice) && positive(d.proposedPrice)) {
    parts.push(`${rupeesShort(d.currentPrice)} to ${rupeesShort(d.proposedPrice)}`);
  }
  if (approval.approvalType === 'COMMISSION_PAYOUT' && d.partnerName) parts.push(d.partnerName);
  if (approval.project?.name) parts.push(approval.project.name);
  const asker = personName(approval.requestedBy);
  if (asker) parts.push(`Asked by ${asker}`);
  return parts.length ? parts.join(' · ') : null;
};

// Feeds from GET /api/approvals/pending (approvals:view) — pending requests where
// the logged-in person is a named approver. Body: { approvals, pagination }.
export const Decisions = () => {
  const { user } = useAuth();
  const myId = idOf(user);

  const { loading, data, error } = useTodayFetch(async () => {
    const res = await approvalsAPI.getPending({ limit: 50 });
    const body = res.data || {};
    const list = Array.isArray(body.approvals) ? body.approvals : [];
    // The server lists every pending request that names me as an approver, even
    // when I have already given my answer and it waits on someone else. Keep
    // only the ones still waiting on me.
    const mine = list.filter((a) => {
      if (!myId || !Array.isArray(a.approverActions) || a.approverActions.length === 0) return true;
      const own = a.approverActions.find((x) => String(idOf(x.approver)) === String(myId));
      return !own || own.action === 'pending';
    });
    mine.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const total = Number(body.pagination?.total);
    const beyondPage = Number.isFinite(total) && total > list.length ? total - list.length : 0;
    return { rows: mine, count: mine.length + beyondPage };
  }, [myId]);

  const count = data?.count || 0;
  useTodayReport('decisions', count, 'decision waiting for you', 'decisions waiting for you');

  if (loading) return <TodayLoading title="Waiting for your decision" />;
  if (error || !data || data.rows.length === 0) return null;

  const shown = data.rows.slice(0, 3);
  const more = count - shown.length;
  return (
    <TodaySection title="Waiting for your decision">
      <TodayCard>
        {shown.map((a) => (
          <TodayRow
            key={a._id}
            title={decisionTitle(a)}
            sub={decisionSub(a)}
            action={{ label: 'Decide', to: `/approvals/${a._id}` }}
          />
        ))}
        {more > 0 && (
          <TodayRow title={`${more} more`} action={{ label: 'See all', to: '/approvals' }} primary={false} />
        )}
      </TodayCard>
    </TodaySection>
  );
};

// ── Site work (shared shaping) ───────────────────────────────────────────────
const milestoneTitle = (m) => (m.project?.name ? `${m.project.name}: ${m.name}` : m.name);

const contractorName = (m) => {
  const c = m?.contractor;
  if (!c || typeof c !== 'object') return '';
  return c.companyName || c.name || '';
};

// Late site jobs. GET /api/construction/milestones/overdue (construction:view):
// res.data.data.milestones = [{ _id, name, project: { _id, name }, plannedEndDate, status, ... }]
const loadLateMilestones = async () => {
  const res = await constructionAPI.getOverdueMilestones();
  const list = res.data?.data?.milestones;
  return (Array.isArray(list) ? list : [])
    .filter((m) => m && m.name && m.plannedEndDate && new Date(m.plannedEndDate).getTime() < Date.now())
    .map((m) => ({ ...m, daysLate: daysSince(m.plannedEndDate) || 0 }))
    .sort((a, b) => b.daysLate - a.daysLate);
};

// ── 2. SiteWork ──────────────────────────────────────────────────────────────
// Feeds from GET /api/construction/milestones/overdue (late jobs) and
// GET /api/construction/milestones?status=In Progress sorted by planned end date
// (the next jobs due, plus contractor names). Both need construction:view.
export const SiteWork = () => {
  const { loading, data, error } = useTodayFetch(async () => {
    const [late, runningRes] = await Promise.all([
      loadLateMilestones(),
      constructionAPI
        .getMilestones({ status: 'In Progress', sortBy: 'plannedEndDate', sortOrder: 'asc', limit: 50 })
        .catch(() => null),
    ]);
    const running = runningRes?.data?.data?.milestones;
    const runningList = Array.isArray(running) ? running : [];
    const contractors = {};
    runningList.forEach((m) => { contractors[m._id] = contractorName(m); });
    const lateIds = new Set(late.map((m) => String(m._id)));
    const upcoming = runningList
      .filter((m) => m.name && m.plannedEndDate && !lateIds.has(String(m._id)) && new Date(m.plannedEndDate).getTime() >= Date.now())
      .sort((a, b) => new Date(a.plannedEndDate).getTime() - new Date(b.plannedEndDate).getTime());
    return { late, upcoming, contractors };
  }, []);

  const lateCount = data?.late?.length || 0;
  useTodayReport('site', lateCount, 'construction milestone overdue', 'construction milestones overdue');

  if (loading) return <TodayLoading title="Site work" />;
  if (error || !data) return null;

  const lateRows = data.late.slice(0, 4);
  const upcomingRows = data.upcoming.slice(0, 4 - lateRows.length);
  if (lateRows.length + upcomingRows.length === 0) return null;

  return (
    <TodaySection title="Site work">
      <TodayCard>
        {lateRows.map((m) => {
          const contractor = data.contractors[m._id];
          const projectId = idOf(m.project);
          const sub = [`Was due ${dayInWords(m.plannedEndDate)}.`, contractor ? `Contractor: ${contractor}.` : null]
            .filter(Boolean)
            .join(' ');
          return (
            <TodayRow
              key={m._id}
              title={milestoneTitle(m)}
              tag={lateTag(m.daysLate)}
              sub={sub}
              action={projectId ? { label: 'Open', to: `/projects/${projectId}` } : undefined}
              primary={false}
            />
          );
        })}
        {upcomingRows.map((m) => (
          <TodayRow
            key={m._id}
            title={milestoneTitle(m)}
            tag={{ label: 'On time', tone: 'good' }}
            sub={`Due ${dayInWords(m.plannedEndDate)}.`}
          />
        ))}
      </TodayCard>
    </TodaySection>
  );
};

// ── 3. FinishedThisWeek ──────────────────────────────────────────────────────
// Feeds from GET /api/construction/milestones?status=Completed (construction:view),
// asked twice with a small limit: newest by completionDetails.completedAt and
// newest by actualEndDate, because either field may hold the finish date.
// Milestones are not linked to customers' instalments on the server, so this never
// says anything about billing.
export const FinishedThisWeek = () => {
  const { loading, data, error } = useTodayFetch(async () => {
    const ask = (sortBy) => constructionAPI.getMilestones({ status: 'Completed', sortBy, sortOrder: 'desc', limit: 5 });
    const [byCompleted, byActualEnd] = await Promise.all([
      ask('completionDetails.completedAt'),
      ask('actualEndDate').catch(() => null),
    ]);
    const seen = new Set();
    const weekAgo = Date.now() - 7 * DAY_MS;
    return [byCompleted, byActualEnd]
      .flatMap((res) => (Array.isArray(res?.data?.data?.milestones) ? res.data.data.milestones : []))
      .filter((m) => {
        if (!m || !m.name || seen.has(String(m._id))) return false;
        seen.add(String(m._id));
        return true;
      })
      .map((m) => ({ ...m, finishedOn: m.completionDetails?.completedAt || m.actualEndDate || null }))
      .filter((m) => {
        const t = m.finishedOn ? new Date(m.finishedOn).getTime() : NaN;
        return Number.isFinite(t) && t >= weekAgo && t <= Date.now();
      })
      .sort((a, b) => new Date(b.finishedOn).getTime() - new Date(a.finishedOn).getTime());
  }, []);

  if (loading) return <TodayLoading title="Finished this week" />;
  if (error || !data || data.length === 0) return null;

  return (
    <TodaySection title="Finished this week">
      <TodayCard>
        {data.slice(0, 2).map((m) => (
          <TodayRow key={m._id} title={milestoneTitle(m)} sub={`Finished on ${dayInWords(m.finishedOn)}.`} />
        ))}
      </TodayCard>
    </TodaySection>
  );
};

// ── 4. MoneySpent ────────────────────────────────────────────────────────────
// Feeds from GET /api/leadership/project-comparison (dashboard:leadership):
// res.data.data.projects[].construction = { totalMilestones, overallProgress,
// costVariance: { planned, actual } } — the planned and actual cost of each
// project's site jobs, added up on the server.
export const MoneySpent = () => {
  const { loading, data, error } = useTodayFetch(async () => {
    const res = await leadershipAPI.getProjectComparison({ period: 30 });
    const projects = res.data?.data?.projects;
    return (Array.isArray(projects) ? projects : [])
      .map((p) => {
        const c = p.construction || {};
        const planned = positive(c.costVariance?.planned);
        const spent = positive(c.costVariance?.actual);
        if (!p.name || !planned || !spent) return null;
        const hasProgress = Number(c.totalMilestones) > 0 && Number.isFinite(Number(c.overallProgress));
        return {
          id: String(p.projectId),
          name: p.name,
          planned,
          spent,
          spentPct: (spent / planned) * 100,
          workPct: hasProgress ? Math.round(Number(c.overallProgress)) : null,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.spentPct - a.spentPct)
      .slice(0, 2);
  }, []);

  if (loading) return <TodayLoading title="Budget spent" />;
  if (error || !data || data.length === 0) return null;

  return (
    <TodaySection title="Budget spent">
      <TodayCard>
        {data.map((p) => {
          const over = p.spentPct >= 100;
          const tone = over ? 'late' : p.spentPct >= 80 ? 'slow' : undefined;
          let note = null;
          if (p.workPct != null) {
            note = p.workPct < Math.round(p.spentPct)
              ? `Only ${p.workPct}% of the work is done.`
              : `${p.workPct}% of the work is done.`;
          }
          return (
            <TodayProgress
              key={p.id}
              label={`${p.name}: ${rupeesShort(p.spent)} spent of ${rupeesShort(p.planned)}`}
              value={p.spent}
              total={p.planned}
              tone={tone}
              tag={p.spent > p.planned ? { label: 'Over budget', tone: 'late' } : undefined}
              note={note}
            />
          );
        })}
      </TodayCard>
    </TodaySection>
  );
};

// ── The month so far (shared by MonthThreeNumbers and OwnerMonth) ────────────
// GET /api/leadership/overview?startDate=<1st of this month>&endDate=<now>
// (dashboard:leadership). res.data.data = { revenue, portfolio, ... }:
//   revenue.periodSalesCount / periodSalesValue  bookings dated this month (not cancelled)
//   revenue.periodCollected                      payments received this month
//   revenue.totalOverdue / overdueInstallmentCount  instalments marked late right now
//   portfolio.unitsByStatus / totalInventoryValue / totalSoldValue
// A block that failed on the server comes back zeroed with an `error` field; such
// a block is treated as missing rather than shown as zeros.
let monthCache = null;

const loadMonth = (userKey) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const key = `${userKey}:${monthStart.toISOString()}`;
  if (monthCache && monthCache.key === key && Date.now() - monthCache.at < 60000) return monthCache.promise;
  const promise = leadershipAPI
    .getOverview({ startDate: monthStart.toISOString(), endDate: now.toISOString() })
    .then((res) => {
      const d = res.data?.data || {};
      const revenue = d.revenue && !d.revenue.error ? d.revenue : null;
      const portfolio = d.portfolio && !d.portfolio.error ? d.portfolio : null;
      const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
      const month = {
        soldCount: revenue ? num(revenue.periodSalesCount) : null,
        soldValue: revenue ? num(revenue.periodSalesValue) : null,
        collected: revenue ? num(revenue.periodCollected) : null,
        late: revenue ? num(revenue.totalOverdue) : null,
        latePayments: revenue ? num(revenue.overdueInstallmentCount) : null,
        unsoldCount: null,
        unsoldValue: null,
      };
      if (portfolio && Number(portfolio.totalUnits) > 0 && portfolio.unitsByStatus) {
        const by = portfolio.unitsByStatus;
        month.unsoldCount = (Number(by.available) || 0) + (Number(by.blocked) || 0);
        // The server gives the value of all flats and of sold flats only. Their
        // difference is the unsold value only when no flat is in the "booked" state.
        const inventory = num(portfolio.totalInventoryValue);
        const sold = num(portfolio.totalSoldValue);
        if (!Number(by.booked) && inventory != null && sold != null && inventory - sold > 0) {
          month.unsoldValue = inventory - sold;
        }
      }
      return month;
    });
  monthCache = { key, at: Date.now(), promise };
  promise.catch(() => { if (monthCache && monthCache.promise === promise) monthCache = null; });
  return promise;
};

const useMonth = () => {
  const { user } = useAuth();
  const userKey = idOf(user) || 'me';
  return useTodayFetch(() => loadMonth(userKey), [userKey]);
};

// ── 5. MonthThreeNumbers ─────────────────────────────────────────────────────
// Feeds from GET /api/leadership/overview for the current month (see loadMonth).
export const MonthThreeNumbers = () => {
  const { loading, data, error } = useMonth();

  if (loading) return <TodayLoading title="This month" rows={1} />;
  if (error || !data) return null;

  const items = [];
  if (data.soldCount != null) items.push({ value: String(data.soldCount), label: data.soldCount === 1 ? 'unit sold' : 'units sold' });
  if (data.collected != null) items.push({ value: rupeesShort(data.collected), label: 'collected' });
  if (data.late != null) items.push({ value: rupeesShort(data.late), label: 'overdue', tone: data.late > 0 ? 'late' : undefined });
  if (items.length === 0) return null;

  return (
    <TodaySection title="This month">
      <TodayNumbers items={items} />
    </TodaySection>
  );
};

// ── 6. OwnerMonth ────────────────────────────────────────────────────────────
// Feeds from GET /api/leadership/overview for the current month (see loadMonth).
export const OwnerMonth = () => {
  const { loading, data, error } = useMonth();

  if (loading) return <TodayLoading title="This month" rows={4} />;
  if (error || !data) return null;

  const rows = [];
  if (data.collected != null) {
    rows.push({ key: 'in', title: 'Collections', amount: rupeesShort(data.collected) });
  }
  if (data.soldCount != null) {
    rows.push({
      key: 'sold',
      title: 'Units sold',
      amount: String(data.soldCount),
      sub: data.soldCount > 0 && positive(data.soldValue) ? `Worth ${rupeesShort(data.soldValue)}.` : null,
    });
  }
  if (data.late != null) {
    rows.push({
      key: 'late',
      title: 'Overdue',
      amount: rupeesShort(data.late),
      amountTone: data.late > 0 ? 'late' : undefined,
      sub: data.late > 0 && positive(data.latePayments)
        ? `${plural(data.latePayments, 'instalment is overdue', 'instalments are overdue')}.`
        : null,
    });
  }
  if (data.unsoldCount != null) {
    rows.push({
      key: 'unsold',
      title: 'Unsold units',
      amount: String(data.unsoldCount),
      sub: data.unsoldCount > 0 && data.unsoldValue != null ? `Worth about ${rupeesShort(data.unsoldValue)}.` : null,
    });
  }
  if (rows.length === 0) return null;

  return (
    <TodaySection title="This month">
      <TodayCard>
        {rows.map(({ key, ...row }) => <TodayRow key={key} {...row} />)}
      </TodayCard>
    </TodaySection>
  );
};

// ── 7. KeepAnEyeOn ───────────────────────────────────────────────────────────
// Feeds from GET /api/construction/milestones/overdue (construction:view): one
// row per project, for its most-late site job. There are no per-project booking
// targets on the server, so no "selling slowly" row is shown.
export const KeepAnEyeOn = () => {
  const { loading, data, error } = useTodayFetch(async () => {
    const late = await loadLateMilestones(); // most late first
    const byProject = new Map();
    late.forEach((m) => {
      const projectId = idOf(m.project);
      if (!projectId || !m.project?.name) return;
      const entry = byProject.get(String(projectId));
      if (entry) entry.others += 1;
      else byProject.set(String(projectId), { projectId: String(projectId), projectName: m.project.name, worst: m, others: 0 });
    });
    return Array.from(byProject.values()).slice(0, 3);
  }, []);

  if (loading) return <TodayLoading title="Keep an eye on" />;
  if (error || !data || data.length === 0) return null;

  return (
    <TodaySection title="Keep an eye on">
      <TodayCard>
        {data.map((p) => (
          <TodayRow
            key={p.projectId}
            title={`${p.projectName} site work`}
            tag={lateTag(p.worst.daysLate)}
            sub={p.others > 0
              ? `${p.worst.name}, and ${plural(p.others, 'other overdue milestone', 'other overdue milestones')}.`
              : p.worst.name}
            action={{ label: 'Open', to: `/projects/${p.projectId}` }}
            primary={false}
          />
        ))}
      </TodayCard>
    </TodaySection>
  );
};

// ── 8. AskBox ────────────────────────────────────────────────────────────────
// No endpoint: hands the question to the /ask page, which sends it.
export const AskBox = () => {
  const navigate = useNavigate();
  const [text, setText] = useState('');

  const ask = (event) => {
    event.preventDefault();
    const q = text.trim();
    if (!q) return;
    navigate(`/ask?q=${encodeURIComponent(q)}`);
  };

  return (
    <Box component="form" onSubmit={ask} sx={{ display: 'flex', gap: 1.5, alignItems: 'stretch' }}>
      <TextField
        fullWidth
        label="Ask anything about the business"
        placeholder="How much did Tower A collect this month?"
        value={text}
        onChange={(event) => setText(event.target.value)}
        InputLabelProps={{ shrink: true }}
        inputProps={{ maxLength: 500 }}
        sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2.5, bgcolor: 'background.paper' } }}
      />
      <Button
        type="submit"
        variant="contained"
        disableElevation
        sx={{ flex: 'none', minWidth: 84, minHeight: 44, textTransform: 'none', fontWeight: 700, fontSize: '0.95rem', borderRadius: 2.5 }}
      >
        Ask
      </Button>
    </Box>
  );
};
