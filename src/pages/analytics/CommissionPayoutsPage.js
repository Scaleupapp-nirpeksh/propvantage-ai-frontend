// File: src/pages/analytics/CommissionPayoutsPage.js
// Description: Kept so the existing route keeps working. /analytics/commission-payouts opens Collections & budget on the Commission tab.

import React from 'react';
import CollectionsBudgetPage from './CollectionsBudgetPage';

const CommissionPayoutsPage = () => <CollectionsBudgetPage defaultTab="commission" />;

export default CommissionPayoutsPage;
