import React from 'react';
import { Box, Typography, Chip, Divider, Avatar, useTheme } from '@mui/material';
import { Warning } from '@mui/icons-material';
import MetricTile, { METRIC_LABELS } from './MetricTile';

// The six numbers shown for one person. `target` names the server's
// target-vs-achievement entry for that number, where there is one.
const TILES = [
  { key: 'salesValue',         unit: 'currency', target: 'salesValue' },
  { key: 'salesCount',         unit: 'number',   target: 'salesCount' },
  { key: 'leadsWorked',        unit: 'number',   target: 'leadsWorked' },
  { key: 'conversionRate',     unit: 'percent' },
  { key: 'taskSlaRate',        unit: 'percent',  target: 'taskSlaRate' },
  { key: 'interactionsLogged', unit: 'number' },
];

const countFlags = (flags) =>
  Object.values(flags || {}).reduce((s, v) => s + (Array.isArray(v) ? v.length : (v?.count || 0)), 0);

/**
 * One person's numbers: achievement against target, with what needs attention.
 *
 * Props:
 *   user, metrics, attainment, trend, vsTeamMedian — as the server sends them
 *   flags          the "needs attention" lists, when the server sent them
 *   flagCount      or just their total, when that is all the server sent
 *   weeklyNoteSent true / false when the server said so; left out otherwise
 *   onClick        opens the person's details
 */
const Scorecard = ({
  user, metrics = {}, attainment = {}, trend = {}, vsTeamMedian = {},
  flags, flagCount, weeklyNoteSent, onClick,
}) => {
  const theme = useTheme();
  const attention = typeof flagCount === 'number' ? flagCount : countFlags(flags);
  const userName = (user ? `${user.firstName || ''} ${user.lastName || ''}`.trim() : '') || 'No name';
  const role = user?.role || user?.roleRef?.name;

  const clickable = onClick ? {
    role: 'button',
    tabIndex: 0,
    'aria-label': `Open ${userName}`,
    onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } },
  } : {};

  return (
    <Box
      onClick={onClick}
      {...clickable}
      sx={{
        p: 2,
        borderRadius: 2,
        border: `1px solid ${theme.palette.divider}`,
        bgcolor: 'background.paper',
        cursor: onClick ? 'pointer' : 'default',
        '&:hover': onClick ? { boxShadow: 2 } : {},
      }}
    >
      {/* Who */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
          <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.main', fontSize: '0.75rem' }}>
            {user?.firstName?.charAt(0)}{user?.lastName?.charAt(0)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, lineHeight: 1.2 }}>{userName}</Typography>
            {role && <Typography variant="caption" color="text.secondary">{role}</Typography>}
          </Box>
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 0.5, flexShrink: 0 }}>
          {attention > 0 && (
            <Chip
              size="small"
              icon={<Warning sx={{ fontSize: '0.875rem !important' }} />}
              label={`${attention} ${attention === 1 ? 'needs' : 'need'} attention`}
              color="error"
              variant="outlined"
              sx={{ height: 22, fontSize: '0.688rem' }}
            />
          )}
          {typeof weeklyNoteSent === 'boolean' && (
            <Typography variant="caption" sx={{ color: weeklyNoteSent ? 'success.main' : 'text.secondary' }}>
              {weeklyNoteSent ? 'Weekly note sent' : 'Weekly note not sent yet'}
            </Typography>
          )}
        </Box>
      </Box>
      <Divider sx={{ mb: 1.5 }} />
      {/* Numbers, with target vs achievement where a target is set */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)' }, gap: 1 }}>
        {TILES.map(({ key, unit, target }) => (
          <MetricTile
            key={key}
            label={METRIC_LABELS[key]}
            value={metrics[key]}
            unit={unit}
            trend={trend[key]}
            vsMedian={vsTeamMedian[key]}
            achievement={target ? attainment[target] : undefined}
          />
        ))}
      </Box>
    </Box>
  );
};

export default Scorecard;
