// File: src/services/kycAPI.js
// "Check PAN, Aadhaar and GST" — calls to /api/kyc (server: routes/kycRoutes.js).
// Kept in its own file so the shared api.js stays untouched.
import { api } from './api';

const subjectPath = (subject) => {
  if (subject.type === 'lead') return `/kyc/leads/${subject.id}`;
  if (subject.type === 'channel_partner') return `/kyc/channel-partners/${subject.id}`;
  return '/kyc/my-firm';
};

export const kycAPI = {
  /** subject: { type: 'lead' | 'channel_partner' | 'my_firm', id? } */
  getChecks: (subject) => api.get(subjectPath(subject)),
  checkPan: (subject, person, pan) =>
    api.post(`${subjectPath(subject)}/pan`, subject.type === 'my_firm' ? { pan } : { person }),
  checkGstin: (subject, person, gstin) =>
    api.post(`${subjectPath(subject)}/gstin`, subject.type === 'channel_partner' ? {} : { person, gstin }),
  checkPanAadhaarLink: (subject, person) => api.post(`${subjectPath(subject)}/pan-aadhaar-link`, { person }),
  /** The Aadhaar offline file (ZIP) with its 4-digit share code. Only for leads. */
  checkAadhaarOffline: (subject, person, file, shareCode) => {
    const form = new FormData();
    form.append('person', person);
    form.append('shareCode', shareCode);
    form.append('file', file);
    return api.post(`${subjectPath(subject)}/aadhaar/offline`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
  },

  // Settings → Identity checks
  getProvider: () => api.get('/kyc/provider'),
  saveProvider: ({ provider, environment, key }) => api.put('/kyc/provider', { provider, environment, key }),
  testProvider: () => api.post('/kyc/provider/test'),
  disconnectProvider: () => api.delete('/kyc/provider'),
  getLog: (params = {}) => api.get('/kyc/provider/log', { params }),
};

export default kycAPI;
