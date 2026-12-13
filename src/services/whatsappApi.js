// File: src/services/whatsappApi.js
// WhatsApp click-to-chat: message texts, settings, preparing a message for a
// record, share links and the bulk reminder walk. Server: /api/whatsapp.
// Every answer is { success, data }. We never send anything ourselves: the
// person opens WhatsApp with the message ready and presses Send.

import { api } from './api';

export const whatsappAPI = {
  // Message texts (everyone signed in can read; editing needs messages:manage_templates)
  getTemplates: () => api.get('/whatsapp/templates'),
  updateTemplate: (key, body) => api.put(`/whatsapp/templates/${encodeURIComponent(key)}`, body),
  resetTemplate: (key, language) =>
    api.post(`/whatsapp/templates/${encodeURIComponent(key)}/reset`, language ? { language } : {}),
  createTemplate: (body) => api.post('/whatsapp/templates', body),
  deleteTemplate: (key) => api.delete(`/whatsapp/templates/${encodeURIComponent(key)}`),

  // General settings: link validity, default language, site location links
  getSettings: () => api.get('/whatsapp/settings'),
  saveSettings: (body) => api.put('/whatsapp/settings', body),

  // Preparing a message for one record
  getOptions: (type, id) => api.get('/whatsapp/options', { params: { type, id } }),
  compose: (body) => api.post('/whatsapp/compose', body),
  log: (body) => api.post('/whatsapp/log', body),
  getActivity: (type, id) => api.get('/whatsapp/activity', { params: { type, id } }),

  // Share links
  getLinks: (type, id) => api.get('/whatsapp/links', { params: { type, id } }),
  makeLink: (kind, id) => api.post('/whatsapp/links', { kind, id }),
  switchOffLink: (linkId) => api.post(`/whatsapp/links/${encodeURIComponent(linkId)}/off`),
  renewLink: (linkId) => api.post(`/whatsapp/links/${encodeURIComponent(linkId)}/renew`),

  // PDF of a document (cost sheet, payment schedule, receipt, invoice)
  downloadPdf: (kind, id) =>
    api.get(`/whatsapp/documents/${encodeURIComponent(kind)}/${encodeURIComponent(id)}/pdf`, { responseType: 'blob' }),

  // Bulk reminders: kind 'overdue' | 'due', optional project and language
  getReminders: (params) => api.get('/whatsapp/reminders', { params }),
};

export default whatsappAPI;
