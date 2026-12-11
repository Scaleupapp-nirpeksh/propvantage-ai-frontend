// File: src/pages/analytics/AnalyticsDashboard.js
// Description: Kept so the existing route keeps working. /analytics now opens Management summary.

import React from 'react';
import ManagementSummaryPage from './ManagementSummaryPage';

const AnalyticsDashboard = () => <ManagementSummaryPage defaultTab="overview" />;

export default AnalyticsDashboard;
