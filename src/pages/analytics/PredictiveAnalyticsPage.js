// File: src/pages/analytics/PredictiveAnalyticsPage.js
// Description: Kept so the existing route keeps working. /analytics/predictions opens Management summary on the Estimates tab.

import React from 'react';
import ManagementSummaryPage from './ManagementSummaryPage';

const PredictiveAnalyticsPage = () => <ManagementSummaryPage defaultTab="estimates" />;

export default PredictiveAnalyticsPage;
