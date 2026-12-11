// File: src/pages/channel-partners/ChannelPartnerDashboardPage.js
// Description: "Top brokers" is now the Brokers list ordered by bookings (same
//   numbers, from GET /api/channel-partners/dashboard). This page keeps the old
//   path /channel-partners/dashboard working.

import React from 'react';
import ChannelPartnerListPage from './ChannelPartnerListPage';

const ChannelPartnerDashboardPage = () => <ChannelPartnerListPage initialSort="bookings" />;

export default ChannelPartnerDashboardPage;
