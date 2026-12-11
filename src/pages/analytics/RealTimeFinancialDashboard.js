// File: src/pages/analytics/RealTimeFinancialDashboard.js
// Description: Kept so the existing route keeps working. /analytics/financial opens Collections & budget on the Collections tab.

import React from 'react';
import CollectionsBudgetPage from './CollectionsBudgetPage';

const RealTimeFinancialDashboard = () => <CollectionsBudgetPage defaultTab="collections" />;

export default RealTimeFinancialDashboard;
