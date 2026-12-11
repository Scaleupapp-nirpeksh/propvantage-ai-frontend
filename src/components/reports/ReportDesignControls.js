// File: src/components/reports/ReportDesignControls.js
import React from 'react';
import { Box, Typography, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { REPORT_THEME_PRESETS } from '../../utils/reportThemes';

// Shown names for the three looks. The value sent to the server (theme.preset) does not change.
const LOOK_LABELS = { clean: 'Light', midnight: 'Dark', warm: 'Warm' };

/** @param {{ theme, onChange }} props  theme={preset, accentColor?}; onChange(partialTheme) */
const ReportDesignControls = ({ theme = {}, onChange }) => (
  <Box sx={{ p: 2, minWidth: 240 }}>
    <Typography variant="overline" color="text.secondary">Colours</Typography>
    <Box sx={{ mt: 0.5, mb: 2 }}>
      <ToggleButtonGroup exclusive size="small" value={theme.preset || 'clean'}
        onChange={(_e, val) => { if (val) onChange({ preset: val }); }}>
        {REPORT_THEME_PRESETS.map((p) => <ToggleButton key={p} value={p}>{LOOK_LABELS[p] || p}</ToggleButton>)}
      </ToggleButtonGroup>
    </Box>
    <Typography variant="overline" color="text.secondary">Main colour</Typography>
    <Box sx={{ mt: 0.5, display: 'flex', alignItems: 'center', gap: 1 }}>
      <input type="color" value={theme.accentColor || '#1e88e5'} onChange={(e) => onChange({ accentColor: e.target.value })}
        style={{ width: 36, height: 32, border: 'none', background: 'none', cursor: 'pointer' }} aria-label="Main colour" />
      <Typography variant="body2" color="text.secondary">Click the box to pick a colour</Typography>
    </Box>
  </Box>
);

export default ReportDesignControls;
