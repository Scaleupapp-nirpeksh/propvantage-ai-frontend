// File: src/services/calendarApi.js
// "Your PropVantage diary in your own calendar" — the private calendar link,
// its settings, and adding one item to a calendar.
import { api } from './api';

export const calendarAPI = {
  getSettings: () => api.get('/calendar/settings'),
  // body: { include?: { siteVisits, followUps, tasks, milestones, payments }, paymentScope?, reminderMinutes? }
  updateSettings: (body) => api.put('/calendar/settings', body),
  makeLink: () => api.post('/calendar/link'),
  stopLink: () => api.delete('/calendar/link'),
  // params: { days, pastDays, kinds: 'siteVisits,followUps' }
  getItems: (params) => api.get('/calendar/items', { params }),
  // type: lead | task | milestone | payment
  getEvent: (type, id) => api.get(`/calendar/event/${type}/${id}`),
  downloadEvent: (type, id) => api.get(`/calendar/event/${type}/${id}/ics`, { responseType: 'blob' }),
};

export default calendarAPI;
