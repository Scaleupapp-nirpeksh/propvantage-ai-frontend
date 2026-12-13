// File: src/services/esignAPI.js
// "Sign documents": calls for people inside the company (signed in, through
// the shared `api` instance) and for the public signing / checking pages
// (an interceptor-free instance, so a signer never sends a sign-in header or
// triggers the sign-in refresh flow).
import axios from 'axios';
import { api } from './api';

export const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:3000/api';
const publicApi = axios.create({ baseURL: API_BASE, timeout: 60000 });

const LONG = 120000; // sending and downloading PDFs can take a while on a slow line

/**
 * The send form body: multipart (field "file" + every other field, objects as
 * JSON text) when a PDF is attached, otherwise the plain object as JSON.
 */
export const buildSendBody = (fields, file) => {
  if (!file) return fields;
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    form.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
  });
  form.append('file', file);
  return form;
};

const isForm = (body) => typeof FormData !== 'undefined' && body instanceof FormData;

export const esignAPI = {
  getOptions: (linkedKind = 'none', linkedId) =>
    api.get('/esign/options', { params: { linkedKind, ...(linkedId ? { linkedId } : {}) } }),
  list: (params = {}) => api.get('/esign/requests', { params }),
  get: (id) => api.get(`/esign/requests/${id}`),
  send: (body) =>
    api.post('/esign/requests', body, isForm(body)
      ? { headers: { 'Content-Type': 'multipart/form-data' }, timeout: LONG }
      : { timeout: LONG }),
  remind: (id, signerId) => api.post(`/esign/requests/${id}/remind`, signerId ? { signerId } : {}),
  cancel: (id, reason) => api.post(`/esign/requests/${id}/cancel`, { reason }),
  newLink: (id, signerId) => api.post(`/esign/requests/${id}/signers/${signerId}/new-link`),
  finishAgain: (id) => api.post(`/esign/requests/${id}/finish`),
  checkNow: (id) => api.post(`/esign/requests/${id}/refresh`),
  downloadFile: (id, which = 'original') =>
    api.get(`/esign/requests/${id}/file`, { params: { which }, responseType: 'blob', timeout: LONG }),
  verify: (file) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/esign/verify', form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: LONG });
  },

  // The company's own Leegality / Digio account (owner only)
  getProvider: () => api.get('/esign/provider'),
  connectProvider: (provider, mode, credentials) => api.post('/esign/provider/connect', { provider, mode, credentials }, { timeout: 60000 }),
  testProvider: () => api.post('/esign/provider/test', {}, { timeout: 60000 }),
  saveProviderSettings: (body) => api.put('/esign/provider/settings', body),
  newProviderAddress: () => api.post('/esign/provider/new-address'),
  disconnectProvider: () => api.delete('/esign/provider'),
  getProviderUpdates: () => api.get('/esign/provider/updates'),
};

export const documentUrl = (token) => `${API_BASE}/public/esign/sign/${encodeURIComponent(token)}/document`;
export const signedCopyUrl = (token) => `${API_BASE}/public/esign/sign/${encodeURIComponent(token)}/signed`;

export const publicEsignAPI = {
  open: (token) => publicApi.get(`/public/esign/sign/${encodeURIComponent(token)}`),
  getDocument: (token) => publicApi.get(`/public/esign/sign/${encodeURIComponent(token)}/document`, { responseType: 'blob', timeout: LONG }),
  sendCode: (token, channel = 'email') => publicApi.post(`/public/esign/sign/${encodeURIComponent(token)}/code`, { channel }),
  sign: (token, body) => publicApi.post(`/public/esign/sign/${encodeURIComponent(token)}/sign`, body),
  decline: (token, reason) => publicApi.post(`/public/esign/sign/${encodeURIComponent(token)}/decline`, { reason }),
  verify: (file) => {
    const form = new FormData();
    form.append('file', file);
    return publicApi.post('/public/esign/verify', form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: LONG });
  },
};

export default esignAPI;
