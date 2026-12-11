/**
 * File: src/pages/payments/OverduePaymentsPage.js
 * Route /payments/overdue. Shows the Who owes screen on its "Late" tab.
 */

import React from 'react';
import WhoOwesPage from './WhoOwesPage';

const OverduePaymentsPage = () => <WhoOwesPage tab="late" />;

export default OverduePaymentsPage;
