// File: src/pages/analytics/CollectionsBudgetPage.js
// Description: Collections & budget — one page for collections, budget vs actual and commission.
//   Replaces the separate Budget vs Actual, Real-Time Financial and Commission Payouts pages.
//   Each tab keeps the permission its old route had in App.js.

import React from 'react';
import { AccountBalance } from '@mui/icons-material';
import { useAuth } from '../../context/AuthContext';
import AnalyticsTabs from './AnalyticsTabs';
import CollectionsTab from './CollectionsTab';
import BudgetVsActualTab from './BudgetVsActualTab';
import CommissionTab from './CommissionTab';

/**
 * @param {object} props
 * @param {'collections'|'budget'|'commission'} [props.defaultTab]
 */
const CollectionsBudgetPage = ({ defaultTab = 'collections' }) => {
  const { canAccess } = useAuth();
  const canViewFinancials = Boolean(canAccess?.viewFinancials?.());

  return (
    <AnalyticsTabs
      title="Collections & budget"
      subtitle="Collected, outstanding, overdue ageing, budget vs actual and commission"
      icon={AccountBalance}
      defaultTab={defaultTab}
      tabs={[
        // was /analytics/financial — guard: viewFinancials (same guard as /payments/collections)
        { key: 'collections', label: 'Collections', allowed: canViewFinancials, render: () => <CollectionsTab /> },
        // was /analytics/budget, /analytics/budget/variance, /analytics/budget/projects — guard: viewFinancials
        { key: 'budget', label: 'Budget vs actual', allowed: canViewFinancials, render: () => <BudgetVsActualTab /> },
        // was /analytics/commission-payouts — open to any signed-in user; the server checks the role
        { key: 'commission', label: 'Commission', allowed: true, render: () => <CommissionTab /> },
      ]}
    />
  );
};

export default CollectionsBudgetPage;
