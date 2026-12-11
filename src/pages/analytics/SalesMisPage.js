// File: src/pages/analytics/SalesMisPage.js
// Description: Sales — one page for bookings, target vs achievement and the sales MIS.
//   Replaces the separate Sales Analytics, Revenue Analytics, Budget Variance and Sales
//   Intelligence pages. Each tab keeps the permission its old route had in App.js.

import React from 'react';
import { TrendingUp } from '@mui/icons-material';
import { useAuth } from '../../context/AuthContext';
import AnalyticsTabs from './AnalyticsTabs';
import SalesBookingsTab from './SalesBookingsTab';
import TargetVsAchievementTab from './TargetVsAchievementTab';
import ImportedRegisterTab from './ImportedRegisterTab';

/**
 * @param {object} props
 * @param {'bookings'|'targets'|'mis'} [props.defaultTab]
 */
const SalesMisPage = ({ defaultTab = 'bookings' }) => {
  const { canAccess } = useAuth();

  return (
    <AnalyticsTabs
      title="Sales"
      subtitle="Bookings, booking value, target vs achievement and inventory"
      icon={TrendingUp}
      defaultTab={defaultTab}
      tabs={[
        // was /analytics/sales — guard: salesReports
        { key: 'bookings', label: 'Bookings', allowed: Boolean(canAccess?.salesReports?.()), render: () => <SalesBookingsTab /> },
        // was /analytics/revenue and /analytics/budget-variance — guard: viewFinancials
        { key: 'targets', label: 'Target vs achievement', allowed: Boolean(canAccess?.viewFinancials?.()), render: () => <TargetVsAchievementTab /> },
        // was /analytics/intelligence — open to any signed-in user; the server checks the role
        { key: 'mis', label: 'Sales MIS', allowed: true, render: () => <ImportedRegisterTab /> },
      ]}
    />
  );
};

export default SalesMisPage;
