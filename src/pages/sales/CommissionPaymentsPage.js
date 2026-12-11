// File: src/pages/sales/CommissionPaymentsPage.js
// Description: Old commission page. Its server side (/api/commissions) was
//   switched off when broker commission moved to the Brokers area, so this
//   page had no data. It now shows the one Commission screen instead.
//   Not routed in App.js; kept so any old import keeps working.

import React from 'react';
import CommissionRecordListPage from '../channel-partners/CommissionRecordListPage';

const CommissionPaymentsPage = () => <CommissionRecordListPage initialTab="paid" />;

export default CommissionPaymentsPage;
