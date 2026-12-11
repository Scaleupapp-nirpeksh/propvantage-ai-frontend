/**
 * File: src/pages/payments/DueTodayPage.js
 * Route /payments/due-today. Shows the Who owes screen on its "Due today" tab.
 */

import React from 'react';
import WhoOwesPage from './WhoOwesPage';

const DueTodayPage = () => <WhoOwesPage tab="today" />;

export default DueTodayPage;
