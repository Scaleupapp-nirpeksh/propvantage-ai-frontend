// src/pages/today/ViewSwitch.js
// One switch, shown at the top of all three home views: Today, Ask, My dashboard.
// Picking one opens it and is remembered, so the app opens there next time.
import React, { useEffect } from 'react';
import { ToggleButton, ToggleButtonGroup, Box } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { VIEWS, isSimpleMode, setLastView } from './simpleMode';

const ViewSwitch = ({ current }) => {
  const navigate = useNavigate();
  const on = isSimpleMode();

  useEffect(() => { if (on) setLastView(current); }, [on, current]);

  if (!on) return null;
  return (
    <ToggleButtonGroup
      exclusive
      fullWidth
      value={current}
      aria-label="Choose how to see the app"
      data-coach="view-switch"
      onChange={(_, id) => {
        const view = VIEWS.find((v) => v.id === id);
        if (view && id !== current) navigate(view.path);
      }}
      sx={{
        maxWidth: 420,
        bgcolor: 'grey.200',
        p: 0.5,
        borderRadius: 3,
        gap: 0.5,
        '& .MuiToggleButton-root': {
          border: 0,
          borderRadius: '9px !important',
          minHeight: 44,
          textTransform: 'none',
          fontWeight: 600,
          fontSize: '0.95rem',
          color: 'text.primary',
        },
        '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': {
          bgcolor: 'background.paper',
          color: 'primary.dark',
          boxShadow: 1,
        },
      }}
    >
      {VIEWS.map((v) => <ToggleButton key={v.id} value={v.id}>{v.label}</ToggleButton>)}
    </ToggleButtonGroup>
  );
};

// Puts the switch above an existing page (the Ask home and My dashboard).
export const WithViewSwitch = ({ current, children }) => (
  <>
    {isSimpleMode() && (
      <Box sx={{ px: { xs: 2, sm: 3 }, pt: 2, display: 'flex', justifyContent: 'center' }}>
        <ViewSwitch current={current} />
      </Box>
    )}
    {children}
  </>
);

export default ViewSwitch;
