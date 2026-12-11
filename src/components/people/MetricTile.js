import React from 'react';
import { Box, Typography, LinearProgress, alpha, useTheme } from '@mui/material';
import { TrendingUp, TrendingDown, TrendingFlat } from '@mui/icons-material';
import attainmentPct from './attainmentPct';

// One name for each number, used on every performance screen.
// The keys are the server's field names.
const METRIC_LABELS = {
  salesValue:         'Booking value',
  salesCount:         'Bookings',
  leadsWorked:        'Leads worked',
  conversionRate:     'Conversion',
  taskSlaRate:        'Tasks done on time',
  tasksCompleted:     'Tasks done',
  interactionsLogged: 'Calls, visits and notes',
};

const coerceNumber = (v) => {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return Number(v.replace(/[,\s₹]/g, ''));
  return NaN;
};

const isPreformattedCurrency = (v) =>
  typeof v === 'string' && /(cr\b|crore|lakh|\bl\b|\bk\b|₹)/i.test(v);

const formatValue = (value, unit) => {
  if (value == null || value === '') return '—';
  if (unit === 'currency') {
    if (isPreformattedCurrency(value)) {
      const t = String(value).trim();
      return t.startsWith('₹') ? t : `₹${t}`;
    }
    const num = coerceNumber(value);
    if (!Number.isFinite(num)) return String(value);
    if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
    if (num >= 100000) return `₹${(num / 100000).toFixed(2)} lakh`;
    if (num >= 1000) return `₹${(num / 1000).toFixed(1)} K`;
    return `₹${num.toLocaleString('en-IN')}`;
  }
  if (unit === 'percent') {
    const num = coerceNumber(value);
    return Number.isFinite(num) ? `${Math.round(num * 100)}%` : String(value);
  }
  return String(value);
};

// The server sends the change from the period before as a fraction
// (0.25 = 25% more), or nothing when there is no earlier number to compare.
const readTrend = (trend) => {
  if (typeof trend !== 'number' || !Number.isFinite(trend)) return null;
  const pct = Math.round(Math.abs(trend) * 100);
  if (pct === 0) return { Icon: TrendingFlat, color: 'text.secondary', text: 'Same as the period before' };
  return trend > 0
    ? { Icon: TrendingUp, color: 'success.main', text: `${pct}% more than the period before` }
    : { Icon: TrendingDown, color: 'error.main', text: `${pct}% less than the period before` };
};

// Also a fraction: how far this person is from the middle of their team.
const readVsTeam = (vsMedian) => {
  if (typeof vsMedian !== 'number' || !Number.isFinite(vsMedian)) return null;
  const pct = Math.round(Math.abs(vsMedian) * 100);
  if (pct === 0) return 'Same as the middle of the team';
  return `${pct}% ${vsMedian > 0 ? 'above' : 'below'} the middle of the team`;
};

/**
 * One number with its name.
 *
 * Props:
 *   label, value, unit ('currency' | 'percent' | 'number')
 *   trend        change from the period before, as the server sends it
 *   vsMedian     difference from the team's middle value, as the server sends it
 *   achievement  target vs achievement for this number, as the server sends it:
 *                { actual, target, pct }. Shown only when a target is set.
 *
 * Nothing is made up: a part with no data from the server is left out, and a
 * missing value reads "No data".
 */
const MetricTile = ({ label, value, unit, trend, vsMedian, achievement }) => {
  const theme = useTheme();
  const trendInfo = readTrend(trend);
  const vsTeam = readVsTeam(vsMedian);
  const fraction = attainmentPct(achievement);
  const achieved = typeof fraction === 'number' && Number.isFinite(fraction) ? Math.round(fraction * 100) : null;
  const target = achievement && typeof achievement === 'object' ? achievement.target : null;
  const hasValue = !(value == null || value === '');

  return (
    <Box
      sx={{
        p: 1.5,
        borderRadius: 2,
        border: `1px solid ${theme.palette.divider}`,
        bgcolor: alpha(theme.palette.primary.main, 0.03),
        height: '100%',
      }}
    >
      {label && (
        <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.75rem', display: 'block' }}>
          {label}
        </Typography>
      )}
      {hasValue ? (
        <Typography sx={{ fontWeight: 700, fontSize: '1rem', color: 'text.primary', lineHeight: 1.3, mt: 0.25 }}>
          {formatValue(value, unit)}
        </Typography>
      ) : (
        <Typography sx={{ fontSize: '0.875rem', color: 'text.secondary', lineHeight: 1.3, mt: 0.25 }}>
          No data
        </Typography>
      )}
      {achieved != null && (
        <Box sx={{ mt: 0.75 }}>
          <LinearProgress
            variant="determinate"
            value={Math.max(0, Math.min(achieved, 100))}
            sx={{ height: 4, borderRadius: 2 }}
            color={achieved >= 100 ? 'success' : achieved >= 75 ? 'primary' : 'warning'}
          />
          <Typography variant="caption" sx={{ fontSize: '0.688rem', color: 'text.secondary', display: 'block', mt: 0.25 }}>
            {achieved}% of monthly target{target != null ? ` (${formatValue(target, unit)})` : ''}
          </Typography>
        </Box>
      )}
      {trendInfo && (
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5, mt: 0.5 }}>
          <trendInfo.Icon sx={{ fontSize: 14, color: trendInfo.color, mt: '1px' }} />
          <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.688rem', lineHeight: 1.3 }}>
            {trendInfo.text}
          </Typography>
        </Box>
      )}
      {vsTeam && (
        <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.688rem', display: 'block', mt: 0.25, lineHeight: 1.3 }}>
          {vsTeam}
        </Typography>
      )}
    </Box>
  );
};

export default MetricTile;
export { formatValue, coerceNumber, METRIC_LABELS };
