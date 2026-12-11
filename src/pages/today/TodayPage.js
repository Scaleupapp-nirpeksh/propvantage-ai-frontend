// src/pages/today/TodayPage.js
// The Today page: opens on what this person needs to do now. Which sections
// appear depends on their role (see todayConfig.js). Every section loads its
// own data and hides itself when it has nothing to show.
import React, { useCallback, useMemo, useState } from 'react';
import { Box, Container, Typography, Button } from '@mui/material';
import { Link as RouterLink, Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import ViewSwitch from './ViewSwitch';
import { TODAY_PAGES, pickTodayPage } from './todayConfig';
import { TodaySummaryProvider } from './TodayParts';
import * as salesSections from './sections/salesSections';
import * as moneySections from './sections/moneySections';
import * as leadershipSections from './sections/leadershipSections';

const SECTIONS = { ...salesSections, ...moneySections, ...leadershipSections };

const greetingFor = (hour) => {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

// "You have 4 people to call and 1 decision waiting for you."
const summaryLine = (reports) => {
  const parts = Object.values(reports)
    .filter((r) => r.count > 0)
    .slice(0, 2)
    .map((r) => `${r.count} ${r.count === 1 ? r.one : r.many}`);
  if (parts.length === 0) return 'Here is your day.';
  return `You have ${parts.join(' and ')}.`;
};

const renderSections = (names) =>
  names.map((name) => {
    const Section = SECTIONS[name];
    return typeof Section === 'function' ? <Section key={name} /> : null;
  });

const TodayPage = () => {
  const { user, roleRef, roleLevel, isOwner, permissions, checkPerm, isChannelPartnerOrg } = useAuth();
  const [reports, setReports] = useState({});

  const report = useCallback((id, entry) => {
    setReports((prev) => {
      const old = prev[id];
      if (old && old.count === entry.count && old.one === entry.one && old.many === entry.many) return prev;
      return { ...prev, [id]: entry };
    });
  }, []);

  const pageKey = pickTodayPage({
    roleName: roleRef?.name || user?.role,
    isOwner,
    roleLevel: roleLevel ?? 100,
    permissions,
    checkPerm,
  });
  const page = TODAY_PAGES[pageKey] || TODAY_PAGES.executive;

  const hasPermList = (permissions || []).length > 0;
  const actions = (page.actions || []).filter((a) => isOwner || !hasPermList || checkPerm(a.perm));
  const hasSide = page.side.length > 0 || actions.length > 0;

  const today = useMemo(
    () => new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }),
    []
  );
  const firstName = user?.firstName || 'there';

  // Channel partner companies have their own home.
  if (isChannelPartnerOrg) return <Navigate to="/partner/dashboard" replace />;

  return (
    <TodaySummaryProvider value={report}>
      <Container maxWidth="lg" sx={{ py: { xs: 2, md: 3 } }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Box>
            <Typography sx={{ color: 'text.secondary', fontSize: '0.9rem' }}>{today}</Typography>
            <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: '1.6rem', md: '2rem' }, lineHeight: 1.2 }}>
              {greetingFor(new Date().getHours())}, {firstName}
            </Typography>
            <Typography sx={{ fontSize: { xs: '1rem', md: '1.1rem' } }}>{summaryLine(reports)}</Typography>
          </Box>

          <ViewSwitch current="today" />

          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'flex-start' }}>
            <Box sx={{ flex: '2 1 480px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              {renderSections(page.main)}
            </Box>
            {hasSide && (
              <Box sx={{ flex: '1 1 280px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                {renderSections(page.side)}
                {actions.length > 0 && (
                  <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${actions.length}, minmax(0, 1fr))`, gap: 1.5 }}>
                    {actions.map((a) => (
                      <Button
                        key={a.to}
                        component={RouterLink}
                        to={a.to}
                        variant={a.primary ? 'contained' : 'outlined'}
                        disableElevation
                        sx={{ minHeight: 52, textTransform: 'none', fontWeight: 700, fontSize: '1rem', borderRadius: 2.5 }}
                      >
                        {a.label}
                      </Button>
                    ))}
                  </Box>
                )}
              </Box>
            )}
          </Box>
        </Box>
      </Container>
    </TodaySummaryProvider>
  );
};

export default TodayPage;
