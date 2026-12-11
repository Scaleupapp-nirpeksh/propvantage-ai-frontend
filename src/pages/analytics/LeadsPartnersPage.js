// File: src/pages/analytics/LeadsPartnersPage.js
// Description: Leads & channel partners — one page for leads, channel partner performance and
//   lead quality. Replaces the separate Lead Analytics, Channel Partner Scorecard and Lead
//   Quality pages. Each tab keeps the permission its old route had in App.js.

import React from 'react';
import { People } from '@mui/icons-material';
import { useAuth } from '../../context/AuthContext';
import AnalyticsTabs from './AnalyticsTabs';
import LeadsTab from './LeadsTab';
import ChannelPartnerPerformanceTab from './ChannelPartnerPerformanceTab';
import LeadQualityTab from './LeadQualityTab';

/**
 * @param {object} props
 * @param {'leads'|'partners'|'quality'} [props.defaultTab]
 */
const LeadsPartnersPage = ({ defaultTab = 'leads' }) => {
  const { canAccess } = useAuth();

  return (
    <AnalyticsTabs
      title="Leads & channel partners"
      subtitle="Leads by source, pipeline, conversion and channel partner performance"
      icon={People}
      defaultTab={defaultTab}
      tabs={[
        // was /analytics/leads — guard: leadManagement
        { key: 'leads', label: 'Leads', allowed: Boolean(canAccess?.leadManagement?.()), render: () => <LeadsTab /> },
        // was /analytics/channel-partners — open to any signed-in user; the server checks the role
        { key: 'partners', label: 'Channel partner performance', allowed: true, render: () => <ChannelPartnerPerformanceTab /> },
        // was /analytics/lead-quality — open to any signed-in user; the server checks the role
        { key: 'quality', label: 'Lead quality', allowed: true, render: () => <LeadQualityTab /> },
      ]}
    />
  );
};

export default LeadsPartnersPage;
