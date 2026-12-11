// File: src/pages/sales/CommissionDetailPage.js
// Description: Old commission page. Its server side (/api/commissions) was
//   switched off when channel partner commission moved to the Channel partners area, so this
//   page had no data. It now shows the one Commission screen instead.
//   Not routed in App.js; kept so any old import keeps working.

import React from 'react';
import CommissionRecordListPage from '../channel-partners/CommissionRecordListPage';

const CommissionDetailPage = () => <CommissionRecordListPage initialTab="topay" />;

export default CommissionDetailPage;
