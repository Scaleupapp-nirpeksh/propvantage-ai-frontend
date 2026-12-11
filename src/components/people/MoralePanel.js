import React from 'react';
import { Box, Typography, Chip, Divider, LinearProgress } from '@mui/material';
import { Mood, MoodBad, SentimentNeutral } from '@mui/icons-material';
import { weekRange } from './weekDates';

// When the server could not prepare the summary it still stores a middle
// score of 50 with this sentence. That score is not a real reading, so it is
// not shown.
const NOT_PREPARED = 'Morale analysis could not be generated this week.';

const chipSx = { height: 22, fontSize: '0.688rem' };

const personName = (p) =>
  (typeof p.user === 'object' && p.user !== null
    ? `${p.user.firstName || ''} ${p.user.lastName || ''}`.trim()
    : '') || 'A team member';

const Themes = ({ title, color, items }) => (
  <Box sx={{ mb: 1.25 }}>
    <Typography variant="caption" sx={{ fontWeight: 600, color: `${color}.main`, display: 'block' }}>{title}</Typography>
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
      {items.map((t, i) => <Chip key={i} label={t} size="small" color={color} variant="outlined" sx={chipSx} />)}
    </Box>
  </Box>
);

/**
 * How the team (or the company) is feeling, from the weekly notes people sent.
 * `data` is the summary exactly as the server sends it; `who` is "team" or "company".
 */
const MoralePanel = ({ data, who = 'team' }) => {
  if (!data) {
    return (
      <Typography variant="body2" color="text.secondary">
        This will show here after the {who} sends weekly notes.
      </Typography>
    );
  }

  const {
    moraleScore, trendVsLastWeek, narrative, reflectionsAnalyzed,
    topPositiveThemes = [], topNegativeThemes = [], peopleToCheckIn = [], risks = [],
  } = data;
  const week = weekRange(data);
  const forWeek = week ? ` for ${week}` : '';

  if (reflectionsAnalyzed === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No one sent a weekly note{forWeek}, so there is nothing to show yet.
      </Typography>
    );
  }

  if (typeof moraleScore !== 'number' || narrative === NOT_PREPARED) {
    return (
      <Typography variant="body2" color="text.secondary">
        We could not prepare this summary{forWeek}.
      </Typography>
    );
  }

  const Icon = moraleScore >= 70 ? Mood : moraleScore >= 40 ? SentimentNeutral : MoodBad;
  const color = moraleScore >= 70 ? 'success' : moraleScore >= 40 ? 'warning' : 'error';
  const change = typeof trendVsLastWeek === 'number'
    ? (trendVsLastWeek === 0
      ? 'Same as last week'
      : `${trendVsLastWeek > 0 ? 'Up' : 'Down'} ${Math.abs(trendVsLastWeek)} from last week`)
    : null;
  const basedOn = typeof reflectionsAnalyzed === 'number'
    ? `From ${reflectionsAnalyzed} weekly ${reflectionsAnalyzed === 1 ? 'note' : 'notes'}${forWeek}. Prepared automatically from what people wrote.`
    : `Prepared automatically from the weekly notes${forWeek}.`;

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
        <Icon sx={{ fontSize: 32, color: `${color}.main` }} />
        <Box>
          <Typography variant="h5" component="p" sx={{ fontWeight: 700, lineHeight: 1.1 }}>
            {moraleScore}
            <Typography component="span" variant="body2" color="text.secondary"> out of 100</Typography>
          </Typography>
          {change && <Typography variant="caption" color="text.secondary">{change}</Typography>}
        </Box>
      </Box>
      <LinearProgress
        variant="determinate"
        value={Math.max(0, Math.min(moraleScore, 100))}
        color={color}
        sx={{ height: 6, borderRadius: 3, mb: 1 }}
      />
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
        {basedOn}
      </Typography>
      {narrative && (
        <Typography variant="body2" sx={{ mb: 1.5, lineHeight: 1.6 }}>
          {narrative}
        </Typography>
      )}
      {(topPositiveThemes.length > 0 || topNegativeThemes.length > 0 || risks.length > 0 || peopleToCheckIn.length > 0) && (
        <Divider sx={{ mb: 1.5 }} />
      )}
      {topPositiveThemes.length > 0 && <Themes title="Going well" color="success" items={topPositiveThemes} />}
      {topNegativeThemes.length > 0 && <Themes title="Not going well" color="error" items={topNegativeThemes} />}
      {risks.length > 0 && (
        <Box sx={{ mb: 1.25 }}>
          <Typography variant="caption" sx={{ fontWeight: 600, color: 'warning.main', display: 'block' }}>Watch out for</Typography>
          <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
            {risks.map((r, i) => (
              <Typography key={i} component="li" variant="body2" color="text.secondary">{r}</Typography>
            ))}
          </Box>
        </Box>
      )}
      {peopleToCheckIn.length > 0 && (
        <Box sx={{ mt: 1 }}>
          <Typography variant="caption" sx={{ fontWeight: 600, color: 'warning.main', display: 'block' }}>People to talk to</Typography>
          <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
            {peopleToCheckIn.map((p, i) => (
              <Typography key={i} component="li" variant="body2" color="text.secondary">
                {personName(p)}{p.reason ? `: ${p.reason}` : ''}
              </Typography>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  );
};

export default MoralePanel;
