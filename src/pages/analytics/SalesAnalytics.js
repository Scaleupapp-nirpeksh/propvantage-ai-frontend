// File: src/pages/analytics/SalesAnalytics.js
// Description: Kept so the existing route keeps working. /analytics/sales opens Sales on the Bookings tab.

import React from 'react';
import SalesMisPage from './SalesMisPage';

const SalesAnalytics = () => <SalesMisPage defaultTab="bookings" />;

export default SalesAnalytics;
