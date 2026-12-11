// File: src/pages/channel-partners/CommissionRuleListPage.js
// Description: The commission rules list now lives on the Commission screen
//   (Rules tab). This page keeps the old path working by showing that screen.

import React from 'react';
import CommissionRecordListPage from './CommissionRecordListPage';

const CommissionRuleListPage = () => <CommissionRecordListPage initialTab="rules" />;

export default CommissionRuleListPage;
