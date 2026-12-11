// src/pages/today/sections/moneySections.js
// Money sections of the Today page (Finance Manager, Finance Head, leadership).
// Every figure below is worked out from a server response. A section with
// nothing to show, or one the person is not allowed to load, renders nothing.
import React from 'react';
import { Box, Button, LinearProgress, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { paymentAPI, accountingAPI } from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';
import {
  useTodayFetch,
  useTodayReport,
  TodaySection,
  TodayCard,
  TodayRow,
  TodayLoading,
  rupees,
  rupeesShort,
  plural,
  daysSince,
} from '../TodayParts';

const MAX_ROWS = 4;
// The collection report works on rolling windows (7/30/60/90/180/365 days),
// not calendar months, so the wording says "last 30 days".
const PERIOD_DAYS = 30;

// ── Small helpers ────────────────────────────────────────────────────────────
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

const idOf = (ref) => {
  if (!ref) return null;
  if (typeof ref === 'string') return ref;
  return ref._id ? String(ref._id) : null;
};

const nameOf = (person) =>
  [person?.firstName, person?.lastName].filter(Boolean).join(' ').trim();

// "Skyline Towers. 5th slab." from whichever parts exist.
const sentences = (...parts) =>
  parts
    .map((p) => (p == null ? '' : String(p).trim().replace(/\.+$/, '')))
    .filter(Boolean)
    .map((p) => `${p}.`)
    .join(' ') || undefined;

const amountLeft = (inst) =>
  Number.isFinite(Number(inst?.pendingAmount))
    ? Number(inst.pendingAmount)
    : Math.max(0, num(inst?.currentAmount) - num(inst?.paidAmount));

// "Call" when we have a phone number, otherwise "Open" the buyer's payment plan.
const contactAction = (phone, saleId) => {
  const digits = phone ? String(phone).replace(/[^\d+]/g, '') : '';
  if (digits) return { label: 'Call', href: `tel:${digits}` };
  if (saleId) return { label: 'Open', to: `/payments/plans/${saleId}` };
  return undefined;
};

// Sections on the same page share one request: the answer is kept for a minute,
// per signed-in session. Failed requests are not kept.
const SHARE_MS = 60000;
const shared = (request) => {
  let held = null;
  return () => {
    const key = localStorage.getItem('token') || '';
    if (held && held.key === key && Date.now() - held.at < SHARE_MS) return held.promise;
    const promise = request();
    const mine = { key, at: Date.now(), promise };
    held = mine;
    promise.catch(() => { if (held === mine) held = null; });
    return promise;
  };
};

// GET /payments/reports/overdue (payments:reports). Not paginated: returns every
// overdue instalment, grouped by customer, as
// data: { totalOverdueAmount, totalOverdueCustomers, customerGroups: [{ customer, project, installments, totalOverdue, oldestOverdueDate }] }
const loadLate = shared(() => paymentAPI.getOverduePayments().then((res) => res.data?.data || null));

// GET /payments/reports/collection-performance?period=30 (payments:reports).
// data.totals: { dueAmount, collectedAmount } for instalments that fell due in the window.
const loadCollection = shared(() =>
  paymentAPI.getCollectionPerformance({ period: PERIOD_DAYS }).then((res) => res.data?.data || null));

// GET /accounting/summary (integrations:manage). data is null when no accounts
// software is connected, otherwise { connection, inbound, drifted, balanceDifferences, ... }.
const loadAccounting = shared(() => accountingAPI.getSummary().then((res) => res.data?.data || null));

const lateTotals = (report) => {
  if (!report) return { lateTotal: null, lateBuyers: null };
  return {
    lateTotal: Number.isFinite(Number(report.totalOverdueAmount)) ? Number(report.totalOverdueAmount) : null,
    lateBuyers: Number.isFinite(Number(report.totalOverdueCustomers)) ? Number(report.totalOverdueCustomers) : null,
  };
};

const collectionTotals = (report) => {
  const totals = report?.totals;
  if (!totals) return { collected: null, due: null };
  return {
    collected: Number.isFinite(Number(totals.collectedAmount)) ? Number(totals.collectedAmount) : null,
    due: Number.isFinite(Number(totals.dueAmount)) ? Number(totals.dueAmount) : null,
  };
};

// ── 1. Due today ─────────────────────────────────────────────────────────────
// Fed by GET /payments/reports/due-today (payments:view): data = instalments due
// today with customer { firstName, lastName, phone } and project { name }.
export const DueToday = () => {
  const { loading, data } = useTodayFetch(async () => {
    const res = await paymentAPI.getPaymentsDueToday();
    const list = Array.isArray(res.data?.data) ? res.data.data : [];
    return list
      .map((inst) => ({
        id: idOf(inst),
        name: nameOf(inst.customer),
        phone: inst.customer?.phone,
        saleId: idOf(inst.sale),
        project: inst.project?.name,
        description: inst.description,
        amount: amountLeft(inst),
      }))
      .filter((row) => row.name && row.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  });

  const count = data ? data.length : 0;
  useTodayReport('due', count, 'payment due today', 'payments due today');

  if (loading) return <TodayLoading title="Due today" />;
  if (!count) return null;

  return (
    <TodaySection
      title="Due today"
      seeAll={count > MAX_ROWS ? { label: `See all ${count} due today`, to: '/payments/due-today' } : undefined}
    >
      <TodayCard>
        {data.slice(0, MAX_ROWS).map((row) => (
          <TodayRow
            key={row.id}
            title={row.name}
            sub={sentences(row.project, row.description)}
            amount={rupees(row.amount)}
            action={contactAction(row.phone, row.saleId)}
          />
        ))}
      </TodayCard>
    </TodaySection>
  );
};

// ── 2. Overdue ──────────────────────────────────────────────────────────────────
// Fed by GET /payments/reports/overdue (payments:reports). One row per customer,
// longest overdue first.
export const LatePayments = () => {
  const { loading, data } = useTodayFetch(async () => {
    const report = await loadLate();
    const groups = Array.isArray(report?.customerGroups) ? report.customerGroups : [];
    return groups
      .map((group) => {
        const installments = Array.isArray(group.installments) ? group.installments : [];
        return {
          id: idOf(group.customer),
          name: nameOf(group.customer),
          phone: group.customer?.phone,
          saleId: idOf(installments[0]?.sale),
          project: group.project?.name,
          instalments: installments.length,
          amount: num(group.totalOverdue),
          daysLate: daysSince(group.oldestOverdueDate),
        };
      })
      .filter((row) => row.name && row.amount > 0)
      .sort((a, b) => (b.daysLate ?? -1) - (a.daysLate ?? -1) || b.amount - a.amount);
  });

  const count = data ? data.length : 0;
  useTodayReport('late', count, 'overdue payment', 'overdue payments');

  if (loading) return <TodayLoading title="Overdue" />;
  if (!count) return null;

  return (
    <TodaySection
      title="Overdue"
      seeAll={count > MAX_ROWS ? { label: `See all ${count} overdue`, to: '/payments/overdue' } : undefined}
    >
      <TodayCard>
        {data.slice(0, MAX_ROWS).map((row) => (
          <TodayRow
            key={row.id}
            title={row.name}
            tag={row.daysLate != null && row.daysLate > 0
              ? { label: `${plural(row.daysLate, 'day')} overdue`, tone: 'late' }
              : undefined}
            sub={sentences(row.project, row.instalments > 1 ? `${row.instalments} instalments overdue` : null)}
            amount={rupees(row.amount)}
            action={contactAction(row.phone, row.saleId)}
          />
        ))}
      </TodayCard>
    </TodaySection>
  );
};

// ── 3. To enter ──────────────────────────────────────────────────────────────
// Fed by GET /accounting/summary (integrations:manage): data.inbound.waiting and
// data.inbound.waitingAmount are payments the accounts software has that are not
// yet added against a customer here.
export const PaymentsToEnter = () => {
  const { loading, data } = useTodayFetch(loadAccounting);

  const waiting = num(data?.inbound?.waiting);
  useTodayReport('to-enter', waiting, 'payment to enter', 'payments to enter');

  if (loading) return <TodayLoading title="To enter" rows={1} />;
  if (!data || waiting <= 0) return null;

  const provider = data.connection?.providerName;
  const total = num(data.inbound.waitingAmount);

  return (
    <TodaySection title="To enter">
      <TodayCard>
        <TodayRow
          title={`${plural(waiting, 'payment')} came in${provider ? ` from ${provider}` : ''}`}
          sub={sentences(total > 0 ? `${rupees(total)} in total` : null, 'Not entered against a customer yet')}
          action={{ label: 'Enter', to: '/settings/accounting' }}
        />
      </TodayCard>
    </TodaySection>
  );
};

// ── 4. Enter a payment ───────────────────────────────────────────────────────
// No request. Opens /payments/record (pick a customer, then enter the payment).
// Shown to people who may record payments (payments:record) and can open that
// page (the route asks for sales:view).
export const EnterPaymentButton = () => {
  const { checkPerm, canAccess } = useAuth();
  if (!checkPerm('payments:record') || !canAccess.salesPipeline()) return null;
  return (
    <Button
      component={RouterLink}
      to="/payments/record"
      variant="contained"
      size="large"
      fullWidth
      disableElevation
      sx={{ minHeight: 52, textTransform: 'none', fontWeight: 700, fontSize: '1.05rem', borderRadius: 3 }}
    >
      + Enter a payment
    </Button>
  );
};

// ── 5. Collected ─────────────────────────────────────────────────────────────
// Fed by GET /payments/reports/collection-performance?period=30 (payments:reports):
// data.totals.collectedAmount of data.totals.dueAmount, for instalments that
// fell due in the last 30 days. The server has no calendar-month figure.
export const CollectedThisMonth = () => {
  const title = `Collected in the last ${PERIOD_DAYS} days`;
  const { loading, data } = useTodayFetch(async () => collectionTotals(await loadCollection()));

  if (loading) return <TodayLoading title={title} rows={1} />;
  if (!data || data.collected == null || data.due == null || data.due <= 0) return null;

  const pct = Math.min(100, Math.round((data.collected / data.due) * 100));

  return (
    <TodaySection title={title}>
      <TodayCard>
        <Box sx={{ px: 2, py: 2 }}>
          <Typography sx={{ fontWeight: 800, fontSize: '1.75rem', lineHeight: 1.15 }}>
            {rupeesShort(data.collected)}
          </Typography>
          <Typography sx={{ color: 'text.secondary', fontSize: '0.95rem', mb: 1.25 }}>
            of {rupeesShort(data.due)} that fell due in the last {PERIOD_DAYS} days
          </Typography>
          <LinearProgress
            variant="determinate"
            value={pct}
            aria-label={`${pct}% collected`}
            sx={{ height: 10, borderRadius: 5, bgcolor: 'grey.200' }}
          />
        </Box>
      </TodayCard>
    </TodaySection>
  );
};

// ── 6. Overdue by age ────────────────────────────────────────────────────────
// Fed by GET /payments/reports/overdue (payments:reports). There is no ageing
// report on the server; that endpoint returns every overdue instalment in one go,
// so the three age groups are added up here from each instalment's due date.
export const LateByAge = () => {
  const { loading, data } = useTodayFetch(async () => {
    const report = await loadLate();
    const { lateTotal, lateBuyers } = lateTotals(report);
    const buckets = [0, 0, 0];
    let dated = true;
    (report?.customerGroups || []).forEach((group) => {
      (group.installments || []).forEach((inst) => {
        const days = daysSince(inst.currentDueDate);
        if (days == null) { dated = false; return; }
        buckets[days <= 30 ? 0 : days <= 90 ? 1 : 2] += amountLeft(inst);
      });
    });
    return { lateTotal, lateBuyers, buckets: dated ? buckets : null };
  });

  if (loading) return <TodayLoading title="Overdue" rows={3} />;
  if (!data || !data.lateTotal || data.lateTotal <= 0) return null;

  const title = `Overdue: ${rupeesShort(data.lateTotal)}${
    data.lateBuyers ? ` from ${plural(data.lateBuyers, 'customer')}` : ''}`;

  return (
    <TodaySection title={title} seeAll={{ label: 'See all overdue', to: '/payments/overdue' }}>
      <TodayCard>
        {data.buckets ? (
          <>
            <TodayRow title="Up to 30 days overdue" amount={rupeesShort(data.buckets[0])} />
            <TodayRow title="31 to 90 days overdue" amount={rupeesShort(data.buckets[1])} />
            <TodayRow title="More than 90 days overdue" amount={rupeesShort(data.buckets[2])} amountTone="late" />
          </>
        ) : (
          <TodayRow title="Total overdue" amount={rupeesShort(data.lateTotal)} amountTone="late" />
        )}
      </TodayCard>
    </TodaySection>
  );
};

// ── 7. Accounts software ─────────────────────────────────────────────────────
// Fed by GET /accounting/summary (integrations:manage): data.drifted (invoices and
// receipts changed here after they were sent) + data.inbound.changed (payments
// changed in the accounts software after they were added here), and
// data.balanceDifferences (customers whose balance differs between the two).
export const AccountsMismatch = () => {
  const { loading, data } = useTodayFetch(loadAccounting);

  if (loading) return <TodayLoading title="Accounts software" rows={1} />;
  if (!data) return null;

  const entries = num(data.drifted) + num(data.inbound?.changed);
  const balances = num(data.balanceDifferences);
  if (entries <= 0 && balances <= 0) return null;

  const provider = data.connection?.providerName || 'the accounts software';
  const check = { label: 'Check', to: '/settings/accounting' };

  return (
    <TodaySection title="Accounts software">
      <TodayCard>
        {entries > 0 && (
          <TodayRow
            title={entries === 1 ? '1 entry does not match' : `${entries} entries do not match`}
            sub={`The app and ${provider} show different amounts.`}
            action={check}
            primary={false}
          />
        )}
        {balances > 0 && (
          <TodayRow
            title={balances === 1 ? '1 customer has a different balance' : `${balances} customers have a different balance`}
            sub={`What they owe in the app and in ${provider} is not the same.`}
            action={entries > 0 ? undefined : check}
            primary={false}
          />
        )}
      </TodayCard>
    </TodaySection>
  );
};

// ── 8. Money figures for leadership tiles ────────────────────────────────────
// Same two requests as sections 5 and 6. Any figure that cannot be loaded is null.
//   collected, due   instalments that fell due in the last `periodDays` days:
//                    how much of them is paid, and how much they add up to
//   lateTotal        all overdue money today; lateBuyers = how many customers owe it
export const loadMoneyThisMonth = async () => {
  const [collection, late] = await Promise.all([
    loadCollection().catch(() => null),
    loadLate().catch(() => null),
  ]);
  return { ...collectionTotals(collection), ...lateTotals(late), periodDays: PERIOD_DAYS };
};
