// File: src/pages/analytics/AnalyticsTabs.js
// Description: Shared frame for the four analytics pages (Sales, Leads & channel partners,
//   Collections & budget, Management summary). One page header, one row of tabs, the open tab
//   kept in the URL as ?tab=. Each tab carries its own permission check (the guard its old
//   route had), so a tab the user's role does not allow is never shown or rendered.

import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Tabs, Tab, Alert } from '@mui/material';
import { PageHeader } from '../../components/common';

/**
 * @param {object} props
 * @param {string} props.title
 * @param {string} [props.subtitle]
 * @param {object} [props.icon]
 * @param {Array<{key:string,label:string,allowed:boolean,render:Function}>} props.tabs
 * @param {string} [props.defaultTab] - tab to open when the URL names none (or one the user cannot open)
 */
const AnalyticsTabs = ({ title, subtitle, icon, tabs, defaultTab }) => {
  const [searchParams, setSearchParams] = useSearchParams();

  const allowed = tabs.filter((t) => t.allowed);
  const requested = searchParams.get('tab');
  const active =
    allowed.find((t) => t.key === requested) ||
    allowed.find((t) => t.key === defaultTab) ||
    allowed[0];

  // Filters in the URL belong to the tab that wrote them, so a tab change starts clean.
  const handleChange = (event, key) => setSearchParams({ tab: key });

  return (
    <Box>
      <PageHeader title={title} subtitle={subtitle} icon={icon} />

      {!active ? (
        <Alert severity="info">
          Your role does not include these reports. Ask your administrator if you need them.
        </Alert>
      ) : (
        <>
          <Tabs
            value={active.key}
            onChange={handleChange}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
            sx={{ borderBottom: '1px solid', borderColor: 'divider', mb: 3 }}
          >
            {allowed.map((t) => (
              <Tab key={t.key} value={t.key} label={t.label} sx={{ textTransform: 'none', fontWeight: 600 }} />
            ))}
          </Tabs>
          <Box key={active.key}>{active.render()}</Box>
        </>
      )}
    </Box>
  );
};

/**
 * Keep ?tab= when a tab writes its own filters to the URL.
 * @param {URLSearchParams} prev - current params
 * @param {Object<string,string>} values - filter values to write (empty ones are left out)
 */
export const withTabParam = (prev, values) => {
  const next = new URLSearchParams();
  const tab = prev.get('tab');
  if (tab) next.set('tab', tab);
  Object.entries(values).forEach(([k, v]) => { if (v) next.set(k, v); });
  return next;
};

export default AnalyticsTabs;
