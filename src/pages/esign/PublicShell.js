// File: src/pages/esign/PublicShell.js
// The frame of the public signing pages (no sign-in): wordmark, one card,
// a calm footer. Single column, readable on a 360px-wide phone.
import React from 'react';
import { Box, Typography } from '@mui/material';

export const C = {
  ink: '#0F172A',
  gold: '#B08D57',
  goldSoft: 'rgba(176, 141, 87, 0.10)',
  paper: '#F4F2EE',
  white: '#FFFFFF',
  hairline: '#E7E3DC',
  muted: '#5B6472',
  green: '#2F7A52',
  greenSoft: 'rgba(47, 122, 82, 0.10)',
  red: '#B42318',
  redSoft: 'rgba(180, 35, 24, 0.08)',
  amber: '#9A6B00',
  amberSoft: 'rgba(214, 160, 30, 0.12)',
};

export const SERIF = "Georgia, 'Times New Roman', serif";

const BRAND = process.env.REACT_APP_SUPPORT_BRAND || 'PropVantage';

export const Eyebrow = ({ children, sx }) => (
  <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: C.gold, ...sx }}>
    {children}
  </Typography>
);

export const Hairline = ({ my = 3 }) => <Box sx={{ height: '1px', bgcolor: C.hairline, my }} />;

const PublicShell = ({ children, label = 'Document signing', footer }) => (
  <Box
    sx={{
      bgcolor: C.paper,
      minHeight: '100vh',
      width: '100%',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      px: { xs: 1.5, sm: 3 },
      py: { xs: 3, md: 6 },
    }}
  >
    <Box sx={{ width: '100%', maxWidth: 680 }}>
      <Box sx={{ textAlign: 'center', mb: { xs: 2.5, md: 3.5 } }}>
        <Typography sx={{ fontFamily: SERIF, fontSize: { xs: 24, md: 27 }, fontWeight: 500, color: C.ink, lineHeight: 1 }}>
          {BRAND}
        </Typography>
        <Eyebrow sx={{ mt: 0.75, fontSize: 10.5, letterSpacing: '0.3em' }}>{label}</Eyebrow>
      </Box>

      <Box
        component="main"
        sx={{
          bgcolor: C.white,
          borderRadius: '16px',
          border: `1px solid ${C.hairline}`,
          boxShadow: '0 24px 60px -28px rgba(15, 23, 42, 0.18)',
          overflow: 'hidden',
        }}
      >
        <Box sx={{ height: '3px', background: `linear-gradient(90deg, ${C.gold} 0%, ${C.ink} 100%)` }} />
        <Box sx={{ p: { xs: 2.25, sm: 4, md: 5 } }}>{children}</Box>
      </Box>

      <Typography sx={{ mt: 3, textAlign: 'center', fontSize: 12.5, color: C.muted, lineHeight: 1.7, px: 1 }}>
        {footer || 'Your link is private. Do not share it.'}
        <Box component="span" sx={{ display: 'block', mt: 0.25 }}>{BRAND} · Document signing</Box>
      </Typography>
    </Box>
  </Box>
);

export default PublicShell;
