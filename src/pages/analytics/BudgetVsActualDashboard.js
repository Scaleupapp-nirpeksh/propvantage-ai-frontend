// File: src/pages/analytics/BudgetVsActualDashboard.js
// Description: Kept so the existing route keeps working. /analytics/budget (and /budget/variance, /budget/projects) opens Collections & budget on the Budget vs actual tab.

import React from 'react';
import CollectionsBudgetPage from './CollectionsBudgetPage';

const BudgetVsActualDashboard = () => <CollectionsBudgetPage defaultTab="budget" />;

export default BudgetVsActualDashboard;
