// src/pages/today/TodayParts.js
// Shared building blocks for the Today page. Every section on that page is made
// from these, so each role's page looks and behaves the same way.
//
// Rules the sections follow:
//  - a section that has nothing to show, or that the person is not allowed to
//    load, renders nothing at all (no empty boxes, no error banners);
//  - every figure comes from the server. Nothing is hard-coded.
import React, { createContext, useContext, useEffect, useState } from 'react';
import { Box, Paper, Typography, Button, Chip, Skeleton, LinearProgress, Link } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { Link as RouterLink } from 'react-router-dom';

// ── Money ────────────────────────────────────────────────────────────────────
// Full amount, Indian grouping: ₹12,40,000
export const rupees = (amount) => {
  const n = Number(amount);
  if (!Number.isFinite(n)) return '₹0';
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
};

// Short amount in words people use: ₹6.2 Cr, ₹4.2 lakh, ₹85,000
export const rupeesShort = (amount) => {
  const n = Number(amount);
  if (!Number.isFinite(n)) return '₹0';
  const abs = Math.abs(n);
  const trim = (x) => String(Number(x.toFixed(1)));
  if (abs >= 10000000) return `₹${trim(n / 10000000)} Cr`;
  if (abs >= 100000) return `₹${trim(n / 100000)} lakh`;
  return rupees(n);
};

// "1 customer" / "3 customers"
export const plural = (count, one, many) => `${count} ${count === 1 ? one : (many || `${one}s`)}`;

// Whole days between a past date and now (0 = today).
export const daysSince = (date) => {
  if (!date) return null;
  const then = new Date(date).getTime();
  if (Number.isNaN(then)) return null;
  return Math.max(0, Math.floor((Date.now() - then) / 86400000));
};

// ── Loading data ─────────────────────────────────────────────────────────────
// Runs `load` once. `forbidden` is true when the server refused (401/403), so a
// section can quietly hide itself for people who are not allowed to see it.
export const useTodayFetch = (load, deps = []) => {
  const [state, setState] = useState({ loading: true, data: null, error: null, forbidden: false });
  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true }));
    Promise.resolve()
      .then(load)
      .then((data) => { if (!cancelled) setState({ loading: false, data, error: null, forbidden: false }); })
      .catch((error) => {
        if (cancelled) return;
        const status = error?.response?.status;
        setState({ loading: false, data: null, error, forbidden: status === 401 || status === 403 });
      });
    return () => { cancelled = true; };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
};

// ── "You have 4 people to call" line at the top of the page ──────────────────
// A section tells the page how many things it holds: useTodayReport('calls', 4, 'person to call', 'people to call')
const SummaryContext = createContext(() => {});
export const TodaySummaryProvider = SummaryContext.Provider;
export const useTodayReport = (id, count, one, many) => {
  const report = useContext(SummaryContext);
  useEffect(() => {
    report(id, { count: Number(count) || 0, one, many: many || `${one}s` });
  }, [report, id, count, one, many]);
};

// ── Layout pieces ────────────────────────────────────────────────────────────
// A titled block. `seeAll` = { label, to } adds a link under the card.
export const TodaySection = ({ title, children, seeAll }) => (
  <Box component="section" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
    <Typography component="h2" sx={{ fontSize: '0.95rem', fontWeight: 700, color: 'text.secondary' }}>
      {title}
    </Typography>
    {children}
    {seeAll && (
      <Link component={RouterLink} to={seeAll.to} underline="hover" sx={{ fontWeight: 600, fontSize: '0.95rem', py: 0.5 }}>
        {seeAll.label}
      </Link>
    )}
  </Box>
);

export const TodayCard = ({ children, sx }) => (
  <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', ...sx }}>
    {children}
  </Paper>
);

const TONE_COLOR = { late: 'error', slow: 'warning', good: 'success', new: 'primary' };

// A small coloured label. tone: 'late' (red) | 'slow' (orange) | 'good' (green) | 'new' (blue)
export const TodayTag = ({ label, tone = 'new' }) => (
  <Chip
    label={label}
    size="small"
    sx={{ height: 22, fontWeight: 700, fontSize: '0.75rem', borderRadius: 1.5, ml: 1, verticalAlign: 'middle', bgcolor: (t) => alpha(t.palette[TONE_COLOR[tone] || 'primary'].main, 0.12), color: `${TONE_COLOR[tone] || 'primary'}.dark` }}
  />
);

// One line: who / what / how much, with at most one button.
//   title, sub        text
//   tag               { label, tone }
//   amount            right-aligned figure (already formatted), amountTone 'late' turns it red
//   action            { label, to } (opens a page) | { label, href } (tel: link) | { label, onClick }
//   primary           true = filled button (the main thing to do), false = outlined
export const TodayRow = ({ title, sub, tag, amount, amountTone, action, primary = true }) => {
  let button = null;
  if (action) {
    const common = {
      variant: primary ? 'contained' : 'outlined',
      disableElevation: true,
      sx: { flex: 'none', minWidth: 84, minHeight: 44, textTransform: 'none', fontWeight: 700, fontSize: '0.95rem', borderRadius: 2.5 },
    };
    if (action.to) button = <Button {...common} component={RouterLink} to={action.to}>{action.label}</Button>;
    else if (action.href) button = <Button {...common} component="a" href={action.href}>{action.label}</Button>;
    else button = <Button {...common} onClick={action.onClick}>{action.label}</Button>;
  }
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 1.5, borderTop: '1px solid', borderColor: 'divider', '&:first-of-type': { borderTop: 0 } }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700, fontSize: '1.05rem', lineHeight: 1.3, overflowWrap: 'anywhere' }}>
          {title}
          {tag && <TodayTag {...tag} />}
        </Typography>
        {sub && (
          <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem', lineHeight: 1.35, overflowWrap: 'anywhere' }}>
            {sub}
          </Typography>
        )}
      </Box>
      {amount != null && (
        <Typography sx={{ flex: 'none', fontWeight: 800, fontSize: '1.1rem', fontVariantNumeric: 'tabular-nums', color: amountTone === 'late' ? 'error.dark' : 'text.primary' }}>
          {amount}
        </Typography>
      )}
      {button}
    </Box>
  );
};

// Up to three big figures side by side. items: [{ value, label, tone }]
export const TodayNumbers = ({ items }) => (
  <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(items.length, 3)}, minmax(0, 1fr))`, gap: 1.5 }}>
    {items.map((it) => (
      <Paper key={it.label} variant="outlined" sx={{ borderRadius: 3, px: 2, py: 1.5 }}>
        <Typography sx={{ fontWeight: 800, fontSize: items.length > 2 ? '1.25rem' : '1.75rem', lineHeight: 1.15, color: it.tone === 'late' ? 'error.dark' : 'text.primary', overflowWrap: 'anywhere' }}>
          {it.value}
        </Typography>
        <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem', lineHeight: 1.3 }}>{it.label}</Typography>
      </Paper>
    ))}
  </Box>
);

// "9 of 12" with a bar. tone 'late' turns the bar red, 'slow' orange.
export const TodayProgress = ({ label, value, total, tag, tone, note }) => {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  const color = tone === 'late' ? 'error' : tone === 'slow' ? 'warning' : 'primary';
  return (
    <Box sx={{ px: 2, py: 1.5, borderTop: '1px solid', borderColor: 'divider', '&:first-of-type': { borderTop: 0 } }}>
      <Typography sx={{ fontWeight: 700, fontSize: '1.05rem', lineHeight: 1.3, mb: 0.75 }}>
        {label}
        {tag && <TodayTag {...tag} />}
      </Typography>
      <LinearProgress variant="determinate" value={pct} color={color} sx={{ height: 10, borderRadius: 5, bgcolor: 'grey.200' }} />
      {note && <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem', mt: 0.75 }}>{note}</Typography>}
    </Box>
  );
};

// Shown while a section is loading.
export const TodayLoading = ({ title, rows = 2 }) => (
  <TodaySection title={title}>
    <TodayCard>
      {Array.from({ length: rows }).map((_, i) => (
        <Box key={i} sx={{ px: 2, py: 1.5, borderTop: i ? '1px solid' : 0, borderColor: 'divider' }}>
          <Skeleton width="55%" height={26} />
          <Skeleton width="80%" height={20} />
        </Box>
      ))}
    </TodayCard>
  </TodaySection>
);
