// File: src/pages/sales/CommissionDashboardPage.js
// Description: Old commission page. Its server side (/api/commissions) was
//   switched off when channel partner commission moved to the Channel partners area, so this
//   page had no data. It now shows the one Commission screen instead.
//   Not routed in App.js; kept so any old import keeps working.

import React from 'react';
import CommissionRecordListPage from '../channel-partners/CommissionRecordListPage';

const CommissionDashboardPage = () => <CommissionRecordListPage initialTab="topay" />;

export default CommissionDashboardPage;
