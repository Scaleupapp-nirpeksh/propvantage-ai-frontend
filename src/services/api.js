// File: src/services/api.js
// Description: Complete API service configuration for PropVantage AI - Enhanced for Phase 1 Analytics + Invitation System
// Version: 2.2 - ENHANCED for Invitation System (ADDITIVE ONLY - No existing functionality removed)
// Location: src/services/api.js

import axios from 'axios';
import { fetchAllUsers } from './fetchAllUsers';

// Base API configuration
const BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:3000/api';

// Create axios instance with default configuration
export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  withCredentials: true, // Send httpOnly cookies (refresh token) with every request
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// ─── Token refresh queue ────────────────────────────────────────────────────
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error);
    else resolve(token);
  });
  failedQueue = [];
};

// URLs where a 401 means "bad credentials", not "expired token"
const SKIP_REFRESH_URLS = ['/auth/login', '/auth/register', '/auth/refresh'];

// Response interceptor — auto-refresh on 401, keep 403 handling
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // ── Handle 401: auto-refresh ──
    if (error.response?.status === 401 && !originalRequest._retry) {
      // Don't try to refresh for login/register/refresh endpoints
      if (SKIP_REFRESH_URLS.some((url) => originalRequest.url?.includes(url))) {
        return Promise.reject(error);
      }

      if (isRefreshing) {
        // Another refresh is in-flight — queue this request
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await api.post('/auth/refresh');
        const newToken = data.token;

        localStorage.setItem('token', newToken);
        api.defaults.headers.common.Authorization = `Bearer ${newToken}`;
        originalRequest.headers.Authorization = `Bearer ${newToken}`;

        // Notify AuthContext + Socket of the new token
        window.dispatchEvent(new CustomEvent('auth:token-refreshed', { detail: { token: newToken } }));

        // Update live socket connection if present
        if (window.__socket?.connected) {
          window.__socket.emit('auth:update-token', { token: newToken });
        }

        processQueue(null, newToken);
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        // Refresh failed — session is truly expired
        window.dispatchEvent(new CustomEvent('auth:session-expired'));
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    // ── Handle 403: permission errors ──
    if (error.response?.status === 403) {
      const msg = error.response?.data?.message || '';
      if (msg.includes('do not have access to this project')) {
        error.projectAccessDenied = true;
      } else if (msg.includes('permission') || msg.includes('Permission')) {
        error.permissionDenied = true;
      } else if (msg.includes('hierarchy') || msg.includes('level')) {
        error.hierarchyViolation = true;
      }
    }

    // ── Handle network errors ──
    if (!error.response) {
      error.message = 'Network error. Please check your connection.';
    }

    return Promise.reject(error);
  }
);

// =============================================================================
// 1. AUTHENTICATION SERVICES (/api/auth) - UNCHANGED
// =============================================================================
export const authAPI = {
  // Register new organization and admin user
  register: (organizationData) => api.post('/auth/register', organizationData),
  
  // Login user
  login: (credentials) => api.post('/auth/login', credentials),
  
  refresh: () => api.post('/auth/refresh'),
  logout: () => api.post('/auth/logout'),
  logoutAll: () => api.post('/auth/logout-all'),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token, password) => api.post('/auth/reset-password', { token, password }),
  changePassword: (currentPassword, newPassword) => api.post('/auth/change-password', { currentPassword, newPassword }),
  verifyEmail: (token) => api.post('/auth/verify-email', { token }),
};

// =============================================================================
// 2. USER MANAGEMENT SERVICES (/api/users) - ENHANCED WITH NEW ENDPOINTS
// =============================================================================
export const userAPI = {
  // EXISTING: Get all users in organization (UNCHANGED)
  getUsers: (params = {}) => api.get('/users', { params }),

  // Every person, page after page (the server sends at most 100 at a time).
  getAllUsers: (params = {}) => fetchAllUsers((p) => api.get('/users', { params: p }), params),
  
  // EXISTING: Update user by ID (UNCHANGED)
  updateUser: (id, userData) => api.put(`/users/${id}`, userData),
  
  // DEPRECATED: Invite user functionality moved to invitationAPI
  // KEEPING FOR BACKWARDS COMPATIBILITY - will return error from backend
  inviteUser: (inviteData) => api.post('/users/invite', inviteData),
  
  // NEW: Enhanced user management endpoints
  /**
   * Get single user by ID with full details
   * @param {string} id - User ID
   * @returns {Promise} User details
   */
  getUserById: (id) => api.get(`/users/${id}`),
  
  /**
   * Get current user's profile
   * @returns {Promise} Current user profile
   */
  getCurrentUserProfile: () => api.get('/users/me'),
  
  /**
   * Update current user's profile
   * @param {Object} profileData - Profile data to update
   * @returns {Promise} Updated profile
   */
  updateCurrentUserProfile: (profileData) => api.put('/users/me', profileData),
  
  /**
   * Delete/deactivate a user (soft delete)
   * @param {string} id - User ID to delete
   * @returns {Promise} Deletion confirmation
   */
  deleteUser: (id) => api.delete(`/users/${id}`),
  
  /**
   * Health check for user management system
   * @returns {Promise} System health status
   */
  getUserSystemHealth: () => api.get('/users/health'),
};

// =============================================================================
// 3. INVITATION MANAGEMENT SERVICES (/api/invitations) - NEW SECTION
// =============================================================================
export const invitationAPI = {
  // =============================================================================
  // PUBLIC INVITATION ENDPOINTS (No authentication required)
  // =============================================================================
  
  /**
   * Verify invitation token and get invitation details
   * @param {string} userId - User ID from invitation link
   * @param {Object} params - Query parameters { token, email }
   * @returns {Promise} Invitation verification result
   */
  verifyInvitation: (userId, params) => api.get(`/invitations/verify/${userId}`, { params }),
  
  /**
   * Accept invitation and set password (final step)
   * @param {string} userId - User ID from invitation link
   * @param {Object} acceptanceData - { token, email, password, confirmPassword }
   * @returns {Promise} User data and authentication token
   */
  acceptInvitation: (userId, acceptanceData) => api.post(`/invitations/accept/${userId}`, acceptanceData),
  
  /**
   * Get invitation status (for checking validity, expiry, etc.)
   * @param {string} userId - User ID from invitation link
   * @param {Object} params - Optional query parameters { token }
   * @returns {Promise} Invitation status information
   */
  getInvitationStatus: (userId, params = {}) => api.get(`/invitations/status/${userId}`, { params }),
  
  // =============================================================================
  // PROTECTED INVITATION MANAGEMENT ENDPOINTS (Authentication required)
  // =============================================================================
  
  /**
   * Generate invitation link from UI (main invitation creation endpoint)
   * @param {Object} invitationData - { firstName, lastName, email, role }
   * @returns {Promise} Generated invitation link and token
   */
  generateInvitationLink: (invitationData) => api.post('/invitations/generate', invitationData),
  
  /**
   * Resend invitation with new token
   * @param {string} userId - User ID to resend invitation to
   * @returns {Promise} New invitation link and token
   */
  resendInvitation: (userId) => api.post(`/invitations/resend/${userId}`),
  
  /**
   * Revoke/cancel pending invitation
   * @param {string} userId - User ID to revoke invitation for
   * @returns {Promise} Revocation confirmation
   */
  revokeInvitation: (userId) => api.delete(`/invitations/revoke/${userId}`),
  
  /**
   * Get detailed invitation information for management
   * @param {string} userId - User ID to get invitation details for
   * @returns {Promise} Comprehensive invitation details
   */
  getInvitationDetails: (userId) => api.get(`/invitations/details/${userId}`),
  
  /**
   * Refresh invitation token (extend expiry)
   * @param {string} userId - User ID to refresh invitation for
   * @returns {Promise} New invitation link and extended expiry
   */
  refreshInvitationToken: (userId) => api.put(`/invitations/refresh/${userId}`),
  
  // =============================================================================
  // ADMIN-ONLY INVITATION ENDPOINTS (Business Head + Project Director only)
  // =============================================================================
  
  /**
   * Get invitation analytics and statistics
   * @param {Object} params - Query parameters { startDate, endDate, organizationId }
   * @returns {Promise} Invitation analytics data
   */
  getInvitationAnalytics: (params = {}) => api.get('/invitations/analytics', { params }),
  
  /**
   * Generate multiple invitations at once
   * @param {Object} bulkData - { invitations: [{ firstName, lastName, email, role }] }
   * @returns {Promise} Bulk invitation results
   */
  bulkGenerateInvitations: (bulkData) => api.post('/invitations/bulk-generate', bulkData),
  
  /**
   * Revoke multiple pending invitations
   * @param {Object} bulkData - { userIds: [userId1, userId2, ...] }
   * @returns {Promise} Bulk revocation results
   */
  bulkRevokeInvitations: (bulkData) => api.delete('/invitations/bulk-revoke', { data: bulkData }),
  
  /**
   * Health check for invitation system
   * @returns {Promise} System health status
   */
  getInvitationSystemHealth: () => api.get('/invitations/health'),
  
  // =============================================================================
  // INVITATION UTILITY FUNCTIONS
  // =============================================================================
  
  /**
   * Parse invitation link to extract user ID and token
   * @param {string} invitationLink - Full invitation URL
   * @returns {Object} Parsed invitation data { userId, token, email }
   */
  parseInvitationLink: (invitationLink) => {
    try {
      const url = new URL(invitationLink);
      const pathParts = url.pathname.split('/');
      const userId = pathParts[pathParts.length - 1];
      const token = url.searchParams.get('token');
      const email = url.searchParams.get('email');
      
      return { userId, token, email };
    } catch (error) {
      console.error('Error parsing invitation link:', error);
      return { userId: null, token: null, email: null };
    }
  },
  
  /**
   * Validate invitation link format
   * @param {string} invitationLink - Invitation URL to validate
   * @returns {boolean} True if link format is valid
   */
  validateInvitationLink: (invitationLink) => {
    if (!invitationLink || typeof invitationLink !== 'string') return false;
    
    try {
      const url = new URL(invitationLink);
      const { userId, token, email } = invitationAPI.parseInvitationLink(invitationLink);
      
      return !!(userId && token && email && url.pathname.includes('/invite/'));
    } catch {
      return false;
    }
  },
  
  /**
   * Get invitation status color for UI display
   * @param {string} status - Invitation status
   * @returns {string} Color code for status display
   */
  getStatusColor: (status) => {
    const statusColors = {
      pending: 'warning',
      accepted: 'success',
      expired: 'error',
      revoked: 'default',
    };
    return statusColors[status] || 'default';
  },
  
  /**
   * Get invitation status display text
   * @param {string} status - Invitation status
   * @returns {string} Human-readable status text
   */
  getStatusText: (status) => {
    const statusTexts = {
      pending: 'Pending',
      accepted: 'Accepted',
      expired: 'Expired',
      revoked: 'Revoked',
    };
    return statusTexts[status] || 'Unknown';
  },
  
  /**
   * Calculate days remaining for invitation
   * @param {string} expiresAt - ISO date string of expiry
   * @returns {number} Days remaining (negative if expired)
   */
  calculateDaysRemaining: (expiresAt) => {
    if (!expiresAt) return 0;
    
    const expiry = new Date(expiresAt);
    const now = new Date();
    const diffTime = expiry - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    return diffDays;
  },
  
  /**
   * Format invitation expiry for display
   * @param {string} expiresAt - ISO date string of expiry
   * @returns {string} Formatted expiry text
   */
  formatExpiry: (expiresAt) => {
    const daysRemaining = invitationAPI.calculateDaysRemaining(expiresAt);
    
    if (daysRemaining < 0) {
      return `Expired ${Math.abs(daysRemaining)} day${Math.abs(daysRemaining) !== 1 ? 's' : ''} ago`;
    } else if (daysRemaining === 0) {
      return 'Expires today';
    } else if (daysRemaining === 1) {
      return 'Expires tomorrow';
    } else {
      return `Expires in ${daysRemaining} days`;
    }
  },
};

// =============================================================================
// 3a. CHANNEL PARTNER PORTAL SERVICES (/api/cp)
// =============================================================================
export const cpPortalAPI = {
  getOrgProfile: () => api.get('/cp/org'),
  updateOrgProfile: (data) => api.put('/cp/org', data),
  getTeam: () => api.get('/cp/team'),
  inviteMember: (data) => api.post('/cp/team/invite', data),
  changeMemberRole: (userId, roleId) => api.put(`/cp/team/${userId}/role`, { roleId }),
  deactivateMember: (userId) => api.put(`/cp/team/${userId}/deactivate`),
};

// =============================================================================
// 3b. ROLE MANAGEMENT SERVICES (/api/roles)
// =============================================================================
export const rolesAPI = {
  getRoles: (params = {}) => api.get('/roles', { params }),
  getRole: (id) => api.get(`/roles/${id}`),
  createRole: (roleData) => api.post('/roles', roleData),
  updateRole: (id, roleData) => api.put(`/roles/${id}`, roleData),
  deleteRole: (id) => api.delete(`/roles/${id}`),
  duplicateRole: (id, data = {}) => api.post(`/roles/${id}/duplicate`, data),
  getPermissionCatalog: () => api.get('/roles/permissions/catalog'),
  transferOwnership: (data) => api.post('/roles/transfer-ownership', data),
};

// =============================================================================
// 4. PROJECT MANAGEMENT SERVICES (/api/projects) - UNCHANGED
// =============================================================================
export const projectAPI = {
  // Basic CRUD operations (confirmed in backend)
  getProjects: (params = {}) => api.get('/projects', { params }),
  getProject: (id) => api.get(`/projects/${id}`),
  createProject: (projectData) => api.post('/projects', projectData),
  updateProject: (id, projectData) => api.put(`/projects/${id}`, projectData),
  deleteProject: (id) => api.delete(`/projects/${id}`),
};

// =============================================================================
// 4b. PROJECT ACCESS CONTROL SERVICES (/api/project-access)
// =============================================================================
export const projectAccessAPI = {
  getMyProjects: () =>
    api.get('/project-access/me'),
  getProjectUsers: (projectId) =>
    api.get(`/project-access/projects/${projectId}/users`),
  getUserProjects: (userId) =>
    api.get(`/project-access/users/${userId}/projects`),
  assignUser: (userId, projectId, notes = '') =>
    api.post('/project-access/assign', { userId, projectId, notes }),
  bulkAssign: (userIds, projectIds, notes = '') =>
    api.post('/project-access/bulk-assign', { userIds, projectIds, notes }),
  revokeUser: (userId, projectId) =>
    api.delete('/project-access/revoke', { data: { userId, projectId } }),
  bulkRevoke: (userIds, projectIds) =>
    api.post('/project-access/bulk-revoke', { userIds, projectIds }),
  syncUserProjects: (userId, projectIds) =>
    api.put(`/project-access/users/${userId}/sync`, { projectIds }),
};

// =============================================================================
// 5. PROJECT PAYMENT CONFIGURATION SERVICES (/api/projects) - UNCHANGED
// =============================================================================
export const projectPaymentAPI = {
  // Payment configuration for projects
  getPaymentConfig: (projectId) => api.get(`/projects/${projectId}/payment-config`),
  updatePaymentConfig: (projectId, configData) => api.put(`/projects/${projectId}/payment-config`, configData),
  
  // Payment plan templates
  getPaymentPlanTemplates: (projectId) => api.get(`/projects/${projectId}/payment-templates`),
  createPaymentPlanTemplate: (projectId, templateData) => api.post(`/projects/${projectId}/payment-templates`, templateData),
  updatePaymentPlanTemplate: (projectId, templateId, templateData) => api.put(`/projects/${projectId}/payment-templates/${templateId}`, templateData),
  deletePaymentPlanTemplate: (projectId, templateId) => api.delete(`/projects/${projectId}/payment-templates/${templateId}`),
};

// =============================================================================
// 6. TOWER MANAGEMENT SERVICES (/api/towers) - UNCHANGED
// =============================================================================
export const towerAPI = {
  // Get all towers
  getTowers: (params = {}) => api.get('/towers', { params }),
  
  // Get tower by ID
  getTower: (id) => api.get(`/towers/${id}`),
  
  // Create new tower
  createTower: (towerData) => api.post('/towers', towerData),
  
  // Update tower
  updateTower: (id, towerData) => api.put(`/towers/${id}`, towerData),
  
  // Delete tower
  deleteTower: (id) => api.delete(`/towers/${id}`),
  
  // Get tower analytics
  getTowerAnalytics: (id) => api.get(`/towers/${id}/analytics`),
  
  // Bulk create units for tower
  bulkCreateUnits: (id, unitsData) => api.post(`/towers/${id}/units/bulk-create`, unitsData),
};

// =============================================================================
// 7. UNIT MANAGEMENT SERVICES (/api/units) - UNCHANGED
// =============================================================================
export const unitAPI = {
  // Get all units
  getUnits: (params = {}) => api.get('/units', { params }),
  
  // Get unit statistics (confirmed in backend)
  getUnitStatistics: (params = {}) => api.get('/units/statistics', { params }),
  
  // Get unit by ID
  getUnit: (id) => api.get(`/units/${id}`),
  
  // Create new unit
  createUnit: (unitData) => api.post('/units', unitData),
  
  // Update unit
  updateUnit: (id, unitData) => api.put(`/units/${id}`, unitData),
  
  // Delete unit
  deleteUnit: (id) => api.delete(`/units/${id}`),
};

// =============================================================================
// 8. LEAD MANAGEMENT SERVICES (/api/leads) - UNCHANGED
// =============================================================================
export const leadAPI = {
  // Basic CRUD operations
  getLeads: (params = {}) => api.get('/leads', { params }),
  getLead: (id) => api.get(`/leads/${id}`),
  createLead: (leadData) => api.post('/leads', leadData),
  updateLead: (id, leadData) => api.put(`/leads/${id}`, leadData),
  deleteLead: (id) => api.delete(`/leads/${id}`),

  // Re-run AI enrichment for a lead. `sources` is { linkedinUrl, companyWebsite, articleUrls[] }
  enrichLead: (id, sources) => api.post(`/leads/${id}/enrich`, { sources }),

  // Status transitions (backend enforces the state machine) + assignment
  changeStatus: (id, status, note) => api.patch(`/leads/${id}/status`, { status, note }),
  assignLead: (id, assignedTo) => api.put(`/leads/${id}/assign`, { assignedTo }),

  // Lead interactions (confirmed in backend)
  addInteraction: (leadId, interactionData) => api.post(`/leads/${leadId}/interactions`, interactionData),
  getInteractions: (leadId) => api.get(`/leads/${leadId}/interactions`),
  
  // Lead scoring endpoints (confirmed in backend)
  getLeadScore: (id) => api.get(`/leads/${id}/score`),
  recalculateLeadScore: (id) => api.put(`/leads/${id}/recalculate-score`),
  getHighPriorityLeads: (params = {}) => api.get('/leads/high-priority', { params }),
  getLeadsNeedingAttention: (params = {}) => api.get('/leads/needs-attention', { params }),
  getScoreAnalytics: (params = {}) => api.get('/leads/score-analytics', { params }),
  bulkRecalculateScores: (leadIds) => api.post('/leads/bulk-recalculate-scores', { leadIds }),
  getLeadScoreHistory: (id) => api.get(`/leads/${id}/score-history`),
  
  // Scoring configuration (confirmed in backend)
  getScoringConfig: () => api.get('/leads/scoring-config'),
  updateScoringConfig: (configData) => api.put('/leads/scoring-config', configData),
};

// Global entity search (2026-06 refactor) — backs the Cmd+K search bar.
// GET /api/search?q= → { success, query, results:{leads,projects,units,people:[{type,id,label,sublabel,url}]}, total }
export const searchAPI = {
  search: (q, params = {}) => api.get('/search', { params: { ...params, q } }),
};

// Org-scoped amenity catalog (2026-06 refactor) — powers the wizard autocomplete + "+ add".
export const amenityAPI = {
  getAmenities: () => api.get('/amenities'),
  createAmenity: (name) => api.post('/amenities', { name }),
  getAmenityDemand: () => api.get('/amenities/demand'),
};

// =============================================================================
// PERSONALIZED WORKSPACE SERVICES (/api/workspace)
// Cards = saved, filtered queries over one module, rendered as list or metric.
// All responses are wrapped { success, data, message } — unwrap res.data.data.
// =============================================================================
// Home screen: classify a free-text request into one intent.
// → { kind:'action', entity, mode, label }
//   | { kind:'data', card:{ title, module, renderMode, queryPlan, metricConfig } }
//   | { kind:'question', text } | { kind:'clarify', clarification }
export const homeAPI = {
  intent: (text) => api.post('/home/intent', { text }),
};

export const workspaceAPI = {
  // Field catalog that drives the FilterBuilder UI (fields, operators, enumValues).
  getCatalog: (module) => api.get(`/workspace/catalog/${module}`),

  // Compile a natural-language sentence into a validated Query Plan.
  // → { plan, clarification }
  nlToQueryPlan: (text, module) =>
    api.post('/workspace/nl-to-queryplan', { text, module }),

  // Run a Query Plan WITHOUT saving (builder live preview).
  // opts: { renderMode:'list'|'metric', metricConfig:{ agg, field } }
  // → { rows, total } (list) or { value, breakdown } (metric)
  preview: (plan, opts = {}) =>
    api.post('/workspace/preview', { queryPlan: plan, ...opts }),

  // Insight cards (D3): registry of available insight sources for the builder.
  // → [{ key, label, kind, params:{ period|timeframe:[...] } }]
  getInsightSources: () => api.get('/workspace/insight-sources'),

  // Run an insight source WITHOUT saving (builder live preview).
  // → normalized insight payload { kind, headline, bands, confidence, series, bullets, asOf, scope }
  previewInsight: (insightConfig) =>
    api.post('/workspace/preview', { renderMode: 'insight', insightConfig }),

  // List the user's own + shared-with-them cards.
  getCards: () => api.get('/workspace/cards'),
  createCard: (payload) => api.post('/workspace/cards', payload),
  updateCard: (id, payload) => api.put(`/workspace/cards/${id}`, payload),
  deleteCard: (id) => api.delete(`/workspace/cards/${id}`),

  // Run a saved card under the viewer's own scope. An optional scopeProjectId
  // (from the global project switcher) narrows project-scoped modules to one
  // project — the server intersects it with the viewer's access.
  // → { rows, total } (list) or { value, breakdown } (metric)
  getCardData: (id, scopeProjectId = null) =>
    api.post(`/workspace/cards/${id}/data`, scopeProjectId ? { scopeProjectId } : {}),

  // Personal layout (card order + sizes).
  getLayout: () => api.get('/workspace/layout'),
  saveLayout: (items) => api.put('/workspace/layout', { items }),
};

// =============================================================================
// 9. SALES MANAGEMENT SERVICES (/api/sales) - UNCHANGED
// =============================================================================
export const salesAPI = {
  // Get all sales
  getSales: (params = {}) => api.get('/sales', { params }),

  // Get sale by ID
  getSale: (id) => api.get(`/sales/${id}`),

  // Create new sale (booking)
  createSale: (saleData) => api.post('/sales', saleData),

  // Update sale
  updateSale: (id, saleData) => api.put(`/sales/${id}`, saleData),

  // Cancel sale
  cancelSale: (id, cancelData) => api.put(`/sales/${id}/cancel`, cancelData),

  // Delete sale (maps to the DELETE /api/sales/:id route for cancellation)
  deleteSale: (id) => api.delete(`/sales/${id}`),

  // Get sales analytics (confirmed in backend)
  getSalesAnalytics: (params = {}) => api.get('/sales/analytics', { params }),

  // Get sales pipeline (confirmed in backend)
  getSalesPipeline: (params = {}) => api.get('/sales/pipeline', { params }),

  // Booking cost sheet as a PDF (blob)
  downloadCostSheetPdf: (id) => api.get(`/sales/${id}/cost-sheet/pdf`, { responseType: 'blob' }),
};

// =============================================================================
// 10. PRICING SERVICES (/api/pricing) - UNCHANGED
// =============================================================================
export const pricingAPI = {
  // Generate cost sheet for unit (confirmed in backend)
  generateCostSheet: (unitId, costSheetData) => api.post(`/pricing/cost-sheet/${unitId}`, costSheetData),
  
  // Get dynamic pricing suggestions (confirmed in backend)
  getDynamicPricing: (projectId) => api.get(`/pricing/dynamic/${projectId}`),
};

// =============================================================================
// 11. AI INSIGHTS SERVICES (/api/ai) - UNCHANGED
// =============================================================================
export const aiAPI = {
  // Get AI insights for lead (confirmed in backend)
  getLeadInsights: (leadId) => api.get(`/ai/leads/${leadId}/insights`),
};

// =============================================================================
// 11b. AI COPILOT SERVICES (/api/ai/copilot)
// =============================================================================
export const copilotAPI = {
  // Send a chat message to AI Copilot
  chat: ({ message, conversationId, context }) =>
    api.post('/ai/copilot/chat', { message, conversationId, context }),
};

// =============================================================================
// 12. FILE MANAGEMENT SERVICES (/api/files) - UNCHANGED
// =============================================================================
export const fileAPI = {
  // Upload file (confirmed in backend)
  uploadFile: (fileData) => {
    const formData = new FormData();
    formData.append('file', fileData);
    return api.post('/files/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  
  // Get files for a specific resource (confirmed in backend)
  getFilesForResource: (resourceId) => api.get(`/files/resource/${resourceId}`),

  // Get a fresh pre-signed download URL for a single file (expires after 1 hour)
  getDownloadUrl: (fileId) => api.get(`/files/${fileId}/download`),
};

// =============================================================================
// 13. ANALYTICS SERVICES - ENHANCED FOR PHASE 1 (EXISTING + NEW)
// =============================================================================
export const analyticsAPI = {
  // =============================================================================
  // EXISTING ANALYTICS ENDPOINTS (UNCHANGED)
  // =============================================================================
  
  // Basic analytics (confirmed in backend) - UNCHANGED
  // Sales Intelligence: register + stacking + meeting-log read together (aggregates only)
  getSalesIntelligence: (params = {}) => api.get('/analytics/sales-intelligence', { params, timeout: 60000 }),
  getSalesSummary: (params = {}) => api.get('/analytics/sales-summary', { params }),
  getLeadFunnel: (params = {}) => api.get('/analytics/lead-funnel', { params }),
  getDashboard: (params = {}) => api.get('/analytics/dashboard', { params }),
  getSalesReport: (params = {}) => api.get('/analytics/sales-report', { params }),

  // =============================================================================
  // NEW ENHANCED ANALYTICS FOR PHASE 1 (ADDITIVE ONLY)
  // =============================================================================
  
  /**
   * NEW: Get real-time KPI metrics for dashboard widgets
   * Uses existing dashboard endpoint with format parameter
   */
  getRealtimeKPIs: (params = {}) => api.get('/analytics/dashboard', { 
    params: { ...params, format: 'kpi' } 
  }),
  
  /**
   * NEW: Get dashboard summary with key metrics
   * Uses existing dashboard endpoint with format parameter
   */
  getDashboardSummary: (params = {}) => api.get('/analytics/dashboard', {
    params: { ...params, format: 'summary' }
  }),

  /**
   * Channel Partner volume analytics — direct-vs-CP, by category, by firm.
   * Params: { dateFrom, dateTo, project }
   */
  getChannelPartnerVolume: (params = {}) =>
    api.get('/analytics/channel-partners/volume', { params }),

  /**
   * Channel Partner commission analytics — gated by channel_partners:view.
   * Params: { dateFrom, dateTo, project }
   */
  getChannelPartnerCommission: (params = {}) =>
    api.get('/analytics/channel-partners/commission', { params }),

  /**
   * NEW: Get sales performance trends over time
   * Uses existing sales-report endpoint with include parameter
   */
  getSalesTrends: (params = {}) => api.get('/analytics/sales-report', { 
    params: { ...params, include: 'trends' } 
  }),
  
  /**
   * NEW: Get sales team performance analytics
   * Uses existing sales-report endpoint with groupBy parameter
   */
  getTeamPerformance: (params = {}) => api.get('/analytics/sales-report', { 
    params: { ...params, groupBy: 'user', include: 'performance' } 
  }),
  
  /**
   * NEW: Get lead conversion analytics
   * Uses existing lead-funnel endpoint with focus parameter
   */
  getLeadConversion: (params = {}) => api.get('/analytics/lead-funnel', { 
    params: { ...params, focus: 'conversion' } 
  }),
  
  /**
   * NEW: Get lead source performance analytics
   * Uses existing lead-funnel endpoint with groupBy parameter
   */
  getLeadSourcePerformance: (params = {}) => api.get('/analytics/lead-funnel', { 
    params: { ...params, groupBy: 'source', include: 'performance' } 
  }),
  
  /**
   * NEW: Get lead quality metrics and analytics
   * Uses existing lead-funnel endpoint with include parameter
   */
  getLeadQualityMetrics: (params = {}) => api.get('/analytics/lead-funnel', { 
    params: { ...params, include: 'quality' } 
  }),
  
  /**
   * NEW: Export analytics data to various formats
   * Generic export functionality for all report types
   */
  exportReport: (reportType, params = {}) => api.get(`/analytics/${reportType}/export`, { 
    params,
    responseType: 'blob' // For file downloads
  }),
  
  /**
   * NEW: Schedule recurring analytics reports
   * For future implementation of automated reporting
   */
  scheduleReport: (scheduleData) => api.post('/analytics/schedule-report', scheduleData),
};

// =============================================================================
// 14. BUDGET VS ACTUAL ANALYTICS - ENHANCED (EXISTING + NEW)
// =============================================================================
export const budgetVsActualAPI = {
  // =============================================================================
  // EXISTING BUDGET ANALYTICS (UNCHANGED)
  // =============================================================================
  
  // Budget vs Actual analytics (confirmed in backend) - UNCHANGED
  getBudgetVsActual: (params = {}) => api.get('/analytics/budget-vs-actual', { params }),
  getBudgetDashboard: (params = {}) => api.get('/analytics/budget-dashboard', { params }),
  getRevenueAnalysis: (params = {}) => api.get('/analytics/revenue-analysis', { params }),
  getLeadAnalysis: (params = {}) => api.get('/analytics/lead-analysis', { params }),
  getProjectComparison: (params = {}) => api.get('/analytics/project-comparison', { params }),
  getMarketingROI: (params = {}) => api.get('/analytics/marketing-roi', { params }),
  getSalesAnalysis: (params = {}) => api.get('/analytics/sales-analysis', { params }),
  
  // Quick KPI endpoints - UNCHANGED
  getRevenueKPIs: (params = {}) => api.get('/analytics/revenue-kpis', { params }),
  getSalesKPIs: (params = {}) => api.get('/analytics/sales-kpis', { params }),
  getLeadKPIs: (params = {}) => api.get('/analytics/lead-kpis', { params }),

  // =============================================================================
  // NEW ENHANCED BUDGET ANALYTICS FOR PHASE 1 (ADDITIVE ONLY)
  // =============================================================================
  
  /**
   * NEW: Get real-time budget alerts and notifications
   * Uses existing budget-dashboard endpoint with focus parameter
   */
  getBudgetAlerts: (params = {}) => api.get('/analytics/budget-dashboard', { 
    params: { ...params, focus: 'alerts' } 
  }),
  
  /**
   * NEW: Get revenue trends and projections
   * Uses existing revenue-analysis endpoint with include parameter
   */
  getRevenueTrends: (params = {}) => api.get('/analytics/revenue-analysis', { 
    params: { ...params, include: 'trends,projections' } 
  }),
};

// =============================================================================
// 15. PREDICTIVE ANALYTICS SERVICES - UNCHANGED
// =============================================================================
export const predictiveAPI = {
  // Sales forecasting (confirmed in backend)
  getSalesForecast: (params = {}) => api.get('/analytics/predictions/sales-forecast', { params }),
  
  // Revenue projections (confirmed in backend)
  getRevenueProjection: (params = {}) => api.get('/analytics/predictions/revenue-projection', { params }),
  
  // Lead conversion probability (confirmed in backend)
  getLeadConversionProbability: (params = {}) => api.get('/analytics/predictions/lead-conversion-probability', { params }),
  
  // Inventory turnover analysis (confirmed in backend)
  getInventoryTurnover: (params = {}) => api.get('/analytics/predictions/inventory-turnover', { params }),
};

// =============================================================================
// 16. PAYMENT SERVICES - UNCHANGED
// =============================================================================
export const paymentAPI = {
  // Payment Plans
  createPaymentPlan: (planData) => api.post('/payments/plans', planData),
  getPaymentPlanDetails: (saleId) => api.get(`/payments/plans/${saleId}`),
  updatePaymentPlan: (planId, planData) => api.put(`/payments/plans/${planId}`, planData),
  
  // Installments
  getInstallments: (planId) => api.get(`/payments/installments/${planId}`),
  updateInstallment: (installmentId, installmentData) => api.put(`/payments/installments/${installmentId}`, installmentData),
  waiveInstallment: (installmentId, waiveData) => api.post(`/payments/installments/${installmentId}/waive`, waiveData),
  
  // Payment Transactions
  recordPayment: (paymentData) => api.post('/payments/transactions', paymentData),
  updatePaymentTransaction: (transactionId, transactionData) => api.put(`/payments/transactions/${transactionId}`, transactionData),
  getPaymentTransactions: (planId) => api.get(`/payments/transactions/${planId}`),
  verifyPaymentTransaction: (transactionId, verificationData) => api.post(`/payments/transactions/${transactionId}/verify`, verificationData),
  
  // Payment Reports
  getOverduePayments: (params = {}) => api.get('/payments/reports/overdue', { params }),
  getPaymentsDueToday: (params = {}) => api.get('/payments/reports/due-today', { params }),
  getPaymentStatistics: (params = {}) => api.get('/payments/reports/statistics', { params }),
  // Collection efficiency: headline metrics + per-salesperson and per-project breakdown
  getCollectionPerformance: (params = {}) => api.get('/payments/reports/collection-performance', { params }),

  // Payment receipt as a PDF (blob)
  downloadReceiptPdf: (transactionId) => api.get(`/payments/transactions/${transactionId}/receipt`, { responseType: 'blob' }),
};

// =============================================================================
// CHANNEL PARTNER SERVICES (/api/channel-partners)
// =============================================================================
export const channelPartnerAPI = {
  // Firms
  getChannelPartners: (params = {}) => api.get('/channel-partners', { params }),
  getChannelPartner: (id) => api.get(`/channel-partners/${id}`),
  createChannelPartner: (data) => api.post('/channel-partners', data),
  updateChannelPartner: (id, data) => api.put(`/channel-partners/${id}`, data),
  // Agents
  getAgents: (partnerId) => api.get(`/channel-partners/${partnerId}/agents`),
  createAgent: (partnerId, data) => api.post(`/channel-partners/${partnerId}/agents`, data),
  updateAgent: (agentId, data) => api.put(`/channel-partners/agents/${agentId}`, data),
  // Commission rules
  getCommissionRules: (params = {}) => api.get('/channel-partners/commission-rules', { params }),
  getCommissionRule: (id) => api.get(`/channel-partners/commission-rules/${id}`),
  createCommissionRule: (data) => api.post('/channel-partners/commission-rules', data),
  updateCommissionRule: (id, data) => api.put(`/channel-partners/commission-rules/${id}`, data),
  // Commission records
  getCommissionRecords: (params = {}) => api.get('/channel-partners/commission-records', { params }),
  // Pay one part of a commission directly. data: { method, reference, amount?, paidAt?, note? }
  markPayoutPaid: (recordId, index, data) =>
    api.put(`/channel-partners/commission-records/${recordId}/payouts/${index}/pay`, data),
  // Commission to recover (paid, then the booking was cancelled)
  getCommissionRecoveries: (params = {}) => api.get('/channel-partners/commission-recoveries', { params }),
  // data: { amount, recoveredOn?, method, reference, note? }
  recordCommissionRecovery: (id, data) =>
    api.post(`/channel-partners/commission-recoveries/${id}/recover`, data),
  // data: { reason }
  writeOffCommissionRecovery: (id, data) =>
    api.post(`/channel-partners/commission-recoveries/${id}/write-off`, data),
  // Booking attribution edit (UI wired in Plan 3 — see channel-partner spec)
  editSaleAttribution: (saleId, data) =>
    api.put(`/channel-partners/sales/${saleId}/attribution`, data),
  // Performance dashboard
  getDashboard: (params = {}) => api.get('/channel-partners/dashboard', { params }),
};

// =============================================================================
// PORTFOLIO SERVICES (/api/portfolio)
// =============================================================================
export const portfolioAPI = {
  getProfile: () => api.get('/portfolio/profile'),
  updateProfile: (data) => api.put('/portfolio/profile', data),
  updateProjectPortfolio: (projectId, data) => api.put(`/portfolio/projects/${projectId}`, data),
  getPortfolio: (organizationId) => api.get(`/portfolio/view/${organizationId}`),
};

// =============================================================================
// MARKETPLACE SERVICES (/api/marketplace)
// =============================================================================
export const marketplaceAPI = {
  browseDevelopers: (params = {}) => api.get('/marketplace/developers', { params }),
  browseChannelPartners: (params = {}) => api.get('/marketplace/channel-partners', { params }),
};

// =============================================================================
// PARTNERSHIP SERVICES (/api/partnerships)
// =============================================================================
export const partnershipAPI = {
  list: (params = {}) => api.get('/partnerships', { params }),
  get: (id) => api.get(`/partnerships/${id}`),
  create: (data) => api.post('/partnerships', data),
  transition: (id, data) => api.patch(`/partnerships/${id}`, data),
  inviteNewCp: (data) => api.post('/partnerships/invite-new-cp', data),
  getOffPlatformInvite: (channelPartnerId, token) =>
    api.get(`/partnerships/invite/${channelPartnerId}`, { params: { token } }),
  claimInvite: (data) => api.post('/partnerships/claim-invite', data),
};

// =============================================================================
// SP4 — CROSS-ORG LEAD LIFECYCLE & STANDALONE CP WORKSPACE
// =============================================================================

// CP-side Prospect Pipeline (/api/cp/prospects)
export const cpProspectsAPI = {
  list:                   (params)      => api.get('/cp/prospects', { params }),
  get:                    (id)          => api.get(`/cp/prospects/${id}`),
  create:                 (data)        => api.post('/cp/prospects', data),
  update:                 (id, data)    => api.put(`/cp/prospects/${id}`, data),
  delete:                 (id)          => api.delete(`/cp/prospects/${id}`),
  addActivity:            (id, data)    => api.post(`/cp/prospects/${id}/activities`, data),
  push:                   (id)          => api.post(`/cp/prospects/${id}/push`),
  proposeStatus:          (id, data)    => api.post(`/cp/prospects/${id}/propose-status`, data),
  withdrawProposedStatus: (id)          => api.delete(`/cp/prospects/${id}/proposed-status`),
  recordBooking:          (id, data)    => api.post(`/cp/prospects/${id}/booking`, data),
  addPayment:             (id, data)    => api.post(`/cp/prospects/${id}/commission/payments`, data),
  updateCommission:       (id, data)    => api.put(`/cp/prospects/${id}/commission`, data),
};

// CP-side Off-Platform Developers (/api/cp/external-developers)
export const cpExternalDevelopersAPI = {
  list:   (params) => api.get('/cp/external-developers', { params }),
  get:    (id)     => api.get(`/cp/external-developers/${id}`),
  create: (data)   => api.post('/cp/external-developers', data),
  update: (id, d)  => api.put(`/cp/external-developers/${id}`, d),
  delete: (id)     => api.delete(`/cp/external-developers/${id}`),
  invite: (id, d)  => api.post(`/cp/external-developers/${id}/invite`, d),
};

// Public External Developer invite lookup (no auth) — used by developer RegisterPage on mount.
export const externalDeveloperInviteAPI = {
  lookup: (token) => api.get(`/external-developer-invites/${token}`),
};

// Developer-side Lead Registrations queue (/api/leads/registrations)
export const leadRegistrationsAPI = {
  list:           ()         => api.get('/leads/registrations'),
  decide:         (id, data) => api.patch(`/leads/${id}/registration`, data),
  decideProposal: (id, data) => api.patch(`/leads/${id}/proposal`, data),
};

// =============================================================================
// SP5 — ANALYTICS, COMMISSION VISIBILITY & AI INSIGHTS
// =============================================================================

// CP-side analytics (Areas 1–5: pipeline, commission, agents, developers,
// reconciliation). All endpoints honour partnerAccessScope on the server.
export const cpAnalyticsAPI = {
  getPipeline:                (params) => api.get('/cp/analytics/pipeline',     { params }),
  getCommission:              (params) => api.get('/cp/analytics/commission',   { params }),
  getAgents:                  (params) => api.get('/cp/analytics/agents',       { params }),
  getDevelopers:              (params) => api.get('/cp/analytics/developers',   { params }),
  getReconciliation:          (params) => api.get('/cp/analytics/reconciliation', { params }),
  getReconciliationDetail:    (id)     => api.get(`/cp/analytics/reconciliation/${id}`),
  markReconciliationReviewed: (id)     => api.post(`/cp/analytics/reconciliation/${id}/reviewed`),
};

// CP-side AI insights pipeline. Each surface is server-cached for 24h;
// `generate` forces a fresh LLM call and bumps onDemandGenerations.
export const cpInsightsAPI = {
  get:      (surface, params) => api.get(`/cp/insights/${surface}`, { params }),
  generate: (surface, body)   => api.post(`/cp/insights/${surface}/generate`, body || {}),
  usage:    ()                => api.get('/cp/ai/usage'),
};

// CP-side Copilot (chat).
export const cpCopilotAPI = {
  message: (data) => api.post('/cp/copilot/message', data),
};

// Developer-side analytics (Areas 6–8 — CP scorecard, commission payouts,
// lead quality). Deterministic only; no AI surface for dev side beyond
// the existing dev Copilot tool extensions.
export const devAnalyticsAPI = {
  getChannelPartnerScorecard: (params) => api.get('/analytics/cp-scorecard',       { params }),
  getCommissionPayouts:       (params) => api.get('/analytics/commission-payouts', { params }),
  getLeadQuality:             (params) => api.get('/analytics/lead-quality',       { params }),
};

// =============================================================================
// SP5+ — COMMISSION INVOICES (CP issues, Dev approves + pays)
// =============================================================================

// CP-side: create + edit drafts, submit, cancel.
export const cpCommissionInvoicesAPI = {
  list:    (params)   => api.get('/cp/commission-invoices',          { params }),
  get:     (id)       => api.get(`/cp/commission-invoices/${id}`),
  create:  (data)     => api.post('/cp/commission-invoices', data),
  update:  (id, data) => api.put(`/cp/commission-invoices/${id}`, data),
  submit:  (id)       => api.post(`/cp/commission-invoices/${id}/submit`),
  cancel:  (id)       => api.post(`/cp/commission-invoices/${id}/cancel`),
};

// CP-side: commission to return after a cancelled booking (read only).
// params: { status, prospectId, limit }
export const cpCommissionRecoveriesAPI = {
  list: (params) => api.get('/cp/commission-recoveries', { params }),
};

// Dev-side: approve/reject submitted invoices; record payment on approved.
export const devCommissionInvoicesAPI = {
  list:          (params)   => api.get('/commission-invoices',                    { params }),
  get:           (id)       => api.get(`/commission-invoices/${id}`),
  approve:       (id, data) => api.post(`/commission-invoices/${id}/approve`, data || {}),
  reject:        (id, data) => api.post(`/commission-invoices/${id}/reject`, data || {}),
  recordPayment: (id, data) => api.post(`/commission-invoices/${id}/payment`, data),
};

// =============================================================================
// 18-22. ALL OTHER SERVICES REMAIN UNCHANGED
// =============================================================================

// Document services - UNCHANGED
export const documentAPI = {
  getDocuments: (params = {}) => api.get('/documents', { params }),
  getDocument: (id) => api.get(`/documents/${id}`),
  // POST /documents/upload (multipart): file, associatedResource, resourceType,
  // categoryId, and optional title, description, tags, accessLevel, expiryDate.
  uploadDocument: (documentData = {}) => {
    const formData = new FormData();
    const fields = { ...documentData };
    if (fields.category && !fields.categoryId) { fields.categoryId = fields.category; }
    delete fields.category;
    Object.keys(fields).forEach(key => {
      const value = fields[key];
      if (value === undefined || value === null) return;
      if (key === 'tags' && Array.isArray(value)) formData.append(key, value.join(','));
      else if (key === 'customFields' && typeof value === 'object') formData.append(key, JSON.stringify(value));
      else formData.append(key, value);
    });
    return api.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  searchDocuments: (q, params = {}) => api.get('/documents/search', { params: { ...params, q } }),
  getDocumentsForResource: (resourceType, resourceId, params = {}) =>
    api.get(`/documents/resource/${resourceType}/${resourceId}`, { params }),
  getDocumentAnalytics: (params = {}) => api.get('/documents/analytics', { params }),
  // A link that opens the document's file for one hour (the storage is private).
  getDocumentLink: (id) => api.get(`/files/${id}/download`),
  updateDocument: (id, documentData) => api.put(`/documents/${id}`, documentData),
  deleteDocument: (id) => api.delete(`/documents/${id}`),
  createDocumentCategory: (categoryData) => api.post('/documents/categories', categoryData),
  getDocumentCategories: () => api.get('/documents/categories'),
  getCategoryTree: () => api.get('/documents/categories/tree'),
  updateDocumentCategory: (id, categoryData) => api.put(`/documents/categories/${id}`, categoryData),
  deleteDocumentCategory: (id) => api.delete(`/documents/categories/${id}`),
  getPendingApprovals: (params = {}) => api.get('/documents/approvals/pending', { params }),
  approveDocument: (id, approvalData) => api.post(`/documents/${id}/approve`, approvalData),
  rejectDocument: (id, rejectionData) => api.post(`/documents/${id}/reject`, rejectionData),
  getDocumentTemplates: () => api.get('/documents/templates'),
  generateFromTemplate: (templateId, templateData) => api.post(`/documents/templates/${templateId}/generate`, templateData),
  getDocumentVersions: (id) => api.get(`/documents/${id}/versions`),
  // POST /documents/:id/new-version (multipart): file, and an optional changeLog.
  createDocumentVersion: (id, { file, changeLog } = {}) => {
    const formData = new FormData();
    if (file) formData.append('file', file);
    if (changeLog) formData.append('changeLog', changeLog);
    return api.post(`/documents/${id}/new-version`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  restoreDocumentVersion: (id, versionId) => api.post(`/documents/${id}/versions/${versionId}/restore`),
  shareDocument: (id, shareData) => api.post(`/documents/${id}/share`, shareData),
  getDocumentShares: (id) => api.get(`/documents/${id}/shares`),
  revokeDocumentShare: (id, shareId) => api.delete(`/documents/${id}/shares/${shareId}`),
};

// Construction services - UNCHANGED
export const constructionAPI = {
  getMilestones: (params = {}) => api.get('/construction/milestones', { params }),
  getMilestone: (id) => api.get(`/construction/milestones/${id}`),
  createMilestone: (milestoneData) => api.post('/construction/milestones', milestoneData),
  updateMilestone: (id, milestoneData) => api.put(`/construction/milestones/${id}`, milestoneData),
  deleteMilestone: (id) => api.delete(`/construction/milestones/${id}`),
  getOverdueMilestones: (params = {}) => api.get('/construction/milestones/overdue', { params }),
  updateMilestoneProgress: (id, progressData) => api.put(`/construction/milestones/${id}/progress`, progressData),
  addQualityCheck: (milestoneId, qualityData) => api.post(`/construction/milestones/${milestoneId}/quality-checks`, qualityData),
  updateQualityCheck: (milestoneId, checkId, updateData) => api.put(`/construction/milestones/${milestoneId}/quality-checks/${checkId}`, updateData),
  addIssue: (milestoneId, issueData) => api.post(`/construction/milestones/${milestoneId}/issues`, issueData),
  uploadProgressPhotos: (milestoneId, photosData) => {
    const formData = new FormData();
    photosData.forEach((photo, index) => {
      formData.append('photos', photo);
    });
    return api.post(`/construction/milestones/${milestoneId}/photos`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  getProjectTimeline: (projectId) => api.get(`/construction/projects/${projectId}/timeline`),
  getConstructionAnalytics: (params = {}) => api.get('/construction/analytics', { params }),
};

// =============================================================================
// APPROVAL SERVICES
// =============================================================================
export const approvalsAPI = {
  // Dashboard
  getDashboard: () => api.get('/approvals/dashboard'),
  // Pending queue (my queue)
  getPending: (params = {}) => api.get('/approvals/pending', { params }),
  // All requests (admin view)
  getAll: (params = {}) => api.get('/approvals', { params }),
  // Single request detail
  getApproval: (id) => api.get(`/approvals/${id}`),
  // Actions
  approve: (id, data = {}) => api.post(`/approvals/${id}/approve`, data),
  reject: (id, data) => api.post(`/approvals/${id}/reject`, data),
  cancel: (id, data = {}) => api.post(`/approvals/${id}/cancel`, data),
  // Policy management
  getPolicies: () => api.get('/approvals/policies'),
  getPolicy: (id) => api.get(`/approvals/policies/${id}`),
  createPolicy: (data) => api.post('/approvals/policies', data),
  updatePolicy: (id, data) => api.put(`/approvals/policies/${id}`, data),
};

// =============================================================================
// COMPETITIVE ANALYSIS SERVICES
// =============================================================================
export const competitiveAnalysisAPI = {
  // Dashboard
  getDashboard: () => api.get('/competitive-analysis/dashboard'),
  // Competitor CRUD
  getCompetitors: (params = {}) => api.get('/competitive-analysis/competitors', { params }),
  getCompetitor: (id) => api.get(`/competitive-analysis/competitors/${id}`),
  createCompetitor: (data) => api.post('/competitive-analysis/competitors', data),
  updateCompetitor: (id, data) => api.put(`/competitive-analysis/competitors/${id}`, data),
  deleteCompetitor: (id) => api.delete(`/competitive-analysis/competitors/${id}`),
  // AI Web Research (long-running 10-30s)
  triggerResearch: (data) => api.post('/competitive-analysis/research', data, { timeout: 60000 }),
  // CSV Import/Export
  importCSV: (formData) => api.post('/competitive-analysis/import-csv', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000,
  }),
  exportCSV: (params = {}) => api.get('/competitive-analysis/export-csv', { params, responseType: 'blob' }),
  downloadTemplate: () => api.get('/competitive-analysis/csv-template', { responseType: 'blob' }),
  // Market Intelligence
  getMarketOverview: (params) => api.get('/competitive-analysis/market-overview', { params }),
  getMarketTrends: (params) => api.get('/competitive-analysis/market-trends', { params }),
  getDemandSupply: (params) => api.get('/competitive-analysis/demand-supply', { params }),
  // AI Analysis & Recommendations
  getAnalysis: (projectId, params = {}) => api.get(`/competitive-analysis/analysis/${projectId}`, { params }),
  refreshAnalysis: (projectId, data = {}) => api.post(`/competitive-analysis/analysis/${projectId}/refresh`, data),
  // Competitive Performance Scorecard
  getScorecard: (projectId) => api.get(`/competitive-analysis/scorecard/${projectId}`),
  getScorecardAnalysis: (projectId) => api.get(`/competitive-analysis/scorecard/${projectId}/analysis`),
  // Provider Management
  getProviders: () => api.get('/competitive-analysis/providers'),
  updateProvider: (providerName, data) => api.put(`/competitive-analysis/providers/${providerName}`, data),
  syncProvider: (providerName) => api.post(`/competitive-analysis/providers/${providerName}/sync`),
};

// Contractor services - UNCHANGED
export const contractorAPI = {
  getContractors: (params = {}) => api.get('/contractors', { params }),
  getContractor: (id) => api.get(`/contractors/${id}`),
  createContractor: (contractorData) => api.post('/contractors', contractorData),
  updateContractor: (id, contractorData) => api.put(`/contractors/${id}`, contractorData),
  deleteContractor: (id) => api.delete(`/contractors/${id}`),
  getContractorAnalytics: (params = {}) => api.get('/contractors/analytics', { params }),
  getAvailableContractors: (params = {}) => api.get('/contractors/available', { params }),
  getContractorsBySpecialization: (specialization) => api.get(`/contractors/by-specialization/${specialization}`),
  uploadContractorDocument: (id, documentData) => {
    const formData = new FormData();
    formData.append('document', documentData);
    return api.post(`/contractors/${id}/documents`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  addContractorReview: (id, reviewData) => api.post(`/contractors/${id}/reviews`, reviewData),
  updateContractorStatus: (id, statusData) => api.put(`/contractors/${id}/status`, statusData),
  togglePreferredStatus: (id) => api.put(`/contractors/${id}/preferred`),
  addInternalNote: (id, noteData) => api.post(`/contractors/${id}/notes`, noteData),
};

// System services - UNCHANGED
export const systemAPI = {
  healthCheck: () => api.get('/health'),
  getApiDocs: () => api.get('/docs'),
  getPerformanceMetrics: () => api.get('/performance'),
  getAIFeatures: () => api.get('/ai-features'),
};

// Invoice services - UNCHANGED
export const invoiceAPI = {
  createInvoiceFromSale: (saleId, invoiceData) => api.post(`/invoices/from-sale/${saleId}`, invoiceData),
  getInvoices: (params = {}) => api.get('/invoices', { params }),
  getInvoice: (id) => api.get(`/invoices/${id}`),
  updateInvoice: (id, invoiceData) => api.put(`/invoices/${id}`, invoiceData),
  recordPayment: (id, paymentData) => api.post(`/invoices/${id}/payment`, paymentData),
  cancelInvoice: (id, cancellationData) => api.put(`/invoices/${id}/cancel`, cancellationData),
  getStatistics: (params = {}) => api.get('/invoices/statistics', { params }),
  getOverdueInvoices: (params = {}) => api.get('/invoices/overdue', { params }),
  exportInvoices: (params = {}) => api.get('/invoices/export', { params }),
  // Invoice as a PDF (blob)
  downloadInvoicePdf: (id) => api.get(`/invoices/${id}/pdf`, { responseType: 'blob' }),
};

// =============================================================================
// NEW UTILITY FUNCTIONS FOR ANALYTICS - PHASE 1 ENHANCEMENT
// =============================================================================

/**
 * Analytics utility functions for data processing and formatting
 * NEW: Added comprehensive utility functions for Phase 1 analytics
 */
export const analyticsUtils = {
  /**
   * Format currency values for display
   * @param {number} value - Numeric value to format
   * @param {string} currency - Currency code (default: INR)
   * @returns {string} Formatted currency string
   */
  formatCurrency: (value, currency = 'INR') => {
    if (typeof value !== 'number' || isNaN(value)) return '₹0';
    
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  },
  
  /**
   * Format percentage values for display
   * @param {number} value - Percentage value (0-100)
   * @param {number} decimals - Number of decimal places
   * @returns {string} Formatted percentage string
   */
  formatPercentage: (value, decimals = 1) => {
    if (typeof value !== 'number' || isNaN(value)) return '0%';
    return `${value.toFixed(decimals)}%`;
  },
  
  /**
   * Calculate percentage change between two values
   * @param {number} current - Current value
   * @param {number} previous - Previous value
   * @returns {number} Percentage change
   */
  calculatePercentageChange: (current, previous) => {
    if (!previous || previous === 0) return 0;
    return ((current - previous) / previous) * 100;
  },
  
  /**
   * Get appropriate color for metric based on performance
   * @param {number} value - Metric value
   * @param {number} target - Target value
   * @param {boolean} higherIsBetter - Whether higher values are better
   * @returns {string} Color code for the metric
   */
  getMetricColor: (value, target, higherIsBetter = true) => {
    if (!target) return 'info';
    
    const ratio = value / target;
    if (higherIsBetter) {
      if (ratio >= 1.1) return 'success';
      if (ratio >= 0.9) return 'warning';
      return 'error';
    } else {
      if (ratio <= 0.9) return 'success';
      if (ratio <= 1.1) return 'warning';
      return 'error';
    }
  },

  /**
   * Format large numbers with appropriate suffixes (K, M, Cr)
   * @param {number} value - Numeric value to format
   * @returns {string} Formatted number string
   */
  formatLargeNumber: (value) => {
    if (typeof value !== 'number' || isNaN(value)) return '0';
    
    const abs = Math.abs(value);
    if (abs >= 10000000) return `${(value / 10000000).toFixed(1)}Cr`; // Crores
    if (abs >= 100000) return `${(value / 100000).toFixed(1)}L`; // Lakhs
    if (abs >= 1000) return `${(value / 1000).toFixed(1)}K`; // Thousands
    return value.toString();
  },

  /**
   * Calculate trend direction based on historical data
   * @param {Array} data - Array of numeric values (oldest to newest)
   * @returns {string} Trend direction: 'up', 'down', or 'stable'
   */
  calculateTrend: (data) => {
    if (!Array.isArray(data) || data.length < 2) return 'stable';
    
    const recent = data.slice(-3); // Last 3 data points
    if (recent.length < 2) return 'stable';
    
    const change = recent[recent.length - 1] - recent[0];
    const threshold = Math.abs(recent[0]) * 0.05; // 5% threshold
    
    if (change > threshold) return 'up';
    if (change < -threshold) return 'down';
    return 'stable';
  },
};

// =============================================================================
// TASK MANAGEMENT SERVICES (/api/tasks)
// =============================================================================

export const tasksAPI = {
  // CRUD
  getTasks: (params = {}) => api.get('/tasks', { params }),
  getTask: (id) => api.get(`/tasks/${id}`),
  createTask: (data) => api.post('/tasks', data),
  updateTask: (id, data) => api.put(`/tasks/${id}`, data),
  deleteTask: (id) => api.delete(`/tasks/${id}`),

  // Status & checklist
  updateStatus: (id, data) => api.put(`/tasks/${id}/status`, data),
  toggleChecklistItem: (id, itemId, data) => api.put(`/tasks/${id}/checklist/${itemId}`, data),

  // Comments
  addComment: (id, data) => api.post(`/tasks/${id}/comments`, data),
  getComments: (id, params = {}) => api.get(`/tasks/${id}/comments`, { params }),

  // Sub-tasks
  createSubTask: (id, data) => api.post(`/tasks/${id}/subtasks`, data),

  // Special views
  getMyTasks: (params = {}) => api.get('/tasks/my', { params }),
  getTeamTasks: (params = {}) => api.get('/tasks/team', { params }),
  getOverdueTasks: (params = {}) => api.get('/tasks/overdue', { params }),
  getAnalytics: (params = {}) => api.get('/tasks/analytics', { params }),

  // Bulk operations
  bulkAssign: (data) => api.put('/tasks/bulk/assign', data),
  bulkUpdateStatus: (data) => api.put('/tasks/bulk/status', data),

  // Templates
  getTemplates: (params = {}) => api.get('/tasks/templates', { params }),
  getTemplate: (id) => api.get(`/tasks/templates/${id}`),
  createTemplate: (data) => api.post('/tasks/templates', data),
  updateTemplate: (id, data) => api.put(`/tasks/templates/${id}`, data),
  deleteTemplate: (id) => api.delete(`/tasks/templates/${id}`),
  applyTemplate: (id, data) => api.post(`/tasks/templates/${id}/apply`, data),
};

// =============================================================================
// NOTIFICATIONS API
// =============================================================================

export const notificationsAPI = {
  getNotifications: (params = {}) => api.get('/notifications', { params }),
  getUnreadCount: () => api.get('/notifications/unread-count'),
  markAsRead: (id) => api.put(`/notifications/${id}/read`),
  markAllAsRead: () => api.put('/notifications/read-all'),
  deleteNotification: (id) => api.delete(`/notifications/${id}`),
  getPreferences: () => api.get('/notifications/preferences'),
  updatePreferences: (data) => api.put('/notifications/preferences', data),
};

// =============================================================================
// NEW REAL-TIME DATA SERVICE - PHASE 1 ENHANCEMENT
// =============================================================================

/**
 * Real-time Data API Service
 * NEW: Added for Phase 1 real-time dashboard capabilities
 */
export const realTimeAPI = {
  /**
   * Subscribe to real-time analytics updates
   * @param {string} channel - Analytics channel to subscribe to
   * @param {Function} callback - Callback function for updates
   * @returns {Function} Unsubscribe function
   */
  subscribeToAnalytics: (channel, callback) => {
    // Placeholder for WebSocket integration
    console.log(`Subscribing to real-time analytics channel: ${channel}`);
    
    // Simulate real-time updates with polling for now
    const interval = setInterval(() => {
      // This would be replaced with actual WebSocket data
      callback({ channel, timestamp: new Date(), data: {} });
    }, 30000); // 30 seconds
    
    return () => {
      clearInterval(interval);
      console.log(`Unsubscribed from ${channel}`);
    };
  },
  
  /**
   * Get current system status for real-time monitoring
   * @returns {Promise} System status data
   */
  getSystemStatus: () => api.get('/analytics/system-status'),
};

// =============================================================================
// NEW INVITATION UTILITY FUNCTIONS
// =============================================================================

/**
 * Invitation utility functions for common operations
 * NEW: Added comprehensive utility functions for invitation management
 */
export const invitationUtils = {
  /**
   * Validate invitation form data
   * @param {Object} data - Invitation form data
   * @returns {Object} Validation result with errors array
   */
  validateInvitationData: (data) => {
    const errors = [];
    
    if (!data.firstName || data.firstName.trim().length < 2) {
      errors.push('First name must be at least 2 characters long');
    }
    
    if (!data.lastName || data.lastName.trim().length < 2) {
      errors.push('Last name must be at least 2 characters long');
    }
    
    if (!data.email) {
      errors.push('Email is required');
    } else {
      const emailRegex = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i;
      if (!emailRegex.test(data.email)) {
        errors.push('Please provide a valid email address');
      }
    }
    
    if (!data.role) {
      errors.push('Role is required');
    }
    
    return {
      isValid: errors.length === 0,
      errors
    };
  },
  
  /**
   * Validate password strength
   * @param {string} password - Password to validate
   * @returns {Object} Validation result with strength score
   */
  validatePassword: (password) => {
    const errors = [];
    const checks = {
      length: false,
      uppercase: false,
      lowercase: false,
      numbers: false,
      specialChar: false
    };
    
    if (!password) {
      errors.push('Password is required');
      return { isValid: false, errors, checks, strength: 0 };
    }
    
    if (password.length >= 8) {
      checks.length = true;
    } else {
      errors.push('Password must be at least 8 characters long');
    }
    
    if (/[A-Z]/.test(password)) {
      checks.uppercase = true;
    } else {
      errors.push('Password must contain at least one uppercase letter');
    }
    
    if (/[a-z]/.test(password)) {
      checks.lowercase = true;
    } else {
      errors.push('Password must contain at least one lowercase letter');
    }
    
    if (/\d/.test(password)) {
      checks.numbers = true;
    } else {
      errors.push('Password must contain at least one number');
    }
    
    if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      checks.specialChar = true;
    } else {
      errors.push('Password must contain at least one special character');
    }
    
    const strength = Object.values(checks).filter(Boolean).length / Object.keys(checks).length * 100;
    
    return {
      isValid: errors.length === 0,
      errors,
      checks,
      strength: Math.round(strength)
    };
  },
  
  /**
   * Generate role options for invitation form
   * @returns {Array} Array of role options
   */
  getRoleOptions: () => [
    { value: 'Sales Head', label: 'Sales Head' },
    { value: 'Marketing Head', label: 'Marketing Head' },
    { value: 'Finance Head', label: 'Finance Head' },
    { value: 'Sales Manager', label: 'Sales Manager' },
    { value: 'Finance Manager', label: 'Finance Manager' },
    { value: 'Channel Partner Manager', label: 'Channel Partner Manager' },
    { value: 'Sales Executive', label: 'Sales Executive' },
    { value: 'Channel Partner Admin', label: 'Channel Partner Admin' },
    { value: 'Channel Partner Agent', label: 'Channel Partner Agent' },
  ],
  
  /**
   * Check if current user can invite users with specific role
   * @param {string} currentUserRole - Current user's role
   * @param {string} targetRole - Role to check invitation permission for
   * @returns {boolean} True if invitation is allowed
   */
  canInviteRole: (currentUserRole, targetRole) => {
    const roleHierarchy = {
      'Business Head': 1,
      'Project Director': 2,
      'Sales Head': 3,
      'Marketing Head': 3,
      'Finance Head': 3,
      'Sales Manager': 4,
      'Finance Manager': 4,
      'Channel Partner Manager': 4,
      'Sales Executive': 5,
      'Channel Partner Admin': 5,
      'Channel Partner Agent': 6,
    };
    
    const currentLevel = roleHierarchy[currentUserRole] || 10;
    const targetLevel = roleHierarchy[targetRole] || 10;
    
    return currentLevel < targetLevel;
  },
  
  /**
   * Get available roles that current user can invite
   * @param {string} currentUserRole - Current user's role
   * @returns {Array} Array of available role options
   */
  getAvailableRoles: (currentUserRole) => {
    const allRoles = invitationUtils.getRoleOptions();
    return allRoles.filter(role => 
      invitationUtils.canInviteRole(currentUserRole, role.value)
    );
  },
};

// =============================================================================
// EXISTING UTILITY FUNCTIONS - UNCHANGED
// =============================================================================

// Helper function to handle API errors - UNCHANGED
export const handleAPIError = (error) => {
  if (error.response) {
    // Server responded with error status
    const message = error.response.data?.message || error.response.data?.error || 'An error occurred';
    return {
      success: false,
      message,
      status: error.response.status,
      data: error.response.data,
    };
  } else if (error.request) {
    // Network error
    return {
      success: false,
      message: 'Network error. Please check your connection.',
      status: 0,
    };
  } else {
    // Other error
    return {
      success: false,
      message: error.message || 'An unexpected error occurred',
      status: 0,
    };
  }
};

// Helper function to check if user is authenticated - UNCHANGED
export const isAuthenticated = () => {
  const token = localStorage.getItem('token');
  return !!token;
};

// Helper function to get current user - UNCHANGED
export const getCurrentUser = () => {
  const userStr = localStorage.getItem('user');
  return userStr ? JSON.parse(userStr) : null;
};

// Helper function to logout user - UNCHANGED
export const logout = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/login';
};

// =============================================================================
// LEADERSHIP DASHBOARD SERVICES (/api/leadership)
// =============================================================================
export const leadershipAPI = {
  getOverview: (params = {}) => api.get('/leadership/overview', { params }),
  getProjectComparison: (params = {}) => api.get('/leadership/project-comparison', { params }),
};

// Interceptor-free instance for PUBLIC endpoints (anonymous viewers have no token;
// must not trigger the auth 401-refresh flow on the shared `api` instance).
const publicApi = axios.create({ baseURL: BASE_URL, timeout: 30000 });

export const publicReportAPI = {
  getMeta: (slug) => publicApi.get(`/public/reports/${slug}`),
  access: (slug, body) => publicApi.post(`/public/reports/${slug}/access`, body),
  requestOtp: (slug, email) => publicApi.post(`/public/reports/${slug}/request-otp`, { email }),
};

// =============================================================================
// SUPPORT TICKETS SERVICES (/api/support)
// =============================================================================
export const supportAPI = {
  list: (params) => api.get('/support', { params }),
  get: (id) => api.get(`/support/${id}`),
  reply: (id, body) => api.post(`/support/${id}/reply`, { body }),
  addNote: (id, body) => api.post(`/support/${id}/note`, { body }),
  updateStatus: (id, status) => api.patch(`/support/${id}/status`, { status }),
  ingestTest: (payload) => api.post('/support/ingest-test', payload),
  // Helpdesk inbox (the org's public address; auto-provisioned on first read).
  getInbox: () => api.get('/support/inbox'),
  regenerateInbox: (slug) => api.post('/support/inbox/regenerate', slug ? { slug } : {}),
};

// AI voice agent — outbound calls placed through the voice provider, plus org settings.
// Admin → Import data (Excel workbooks; insert-only; every run kept in history)
export const importAPI = {
  create: (formData) => api.post('/imports', formData, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 180000 }),
  list: () => api.get('/imports'),
  get: (id) => api.get(`/imports/${id}`),
};

// Accounting connector (NetSuite first): connect, match the books, sync, log.
export const accountingAPI = {
  getProviders: () => api.get('/accounting/providers'),
  getConnection: () => api.get('/accounting/connection'),
  startConnection: (provider, accountId) => api.post('/accounting/connection/start', { provider, accountId }),
  downloadCertificate: () => api.get('/accounting/connection/certificate', { responseType: 'blob' }),
  verifyConnection: (credentials) => api.post('/accounting/connection/verify', { credentials }),
  connectDemo: (provider) => api.post('/accounting/connection/demo', { provider }),
  testConnection: () => api.post('/accounting/connection/test'),
  disconnect: () => api.delete('/accounting/connection'),
  getReferenceData: () => api.get('/accounting/reference-data'),
  saveMapping: (mapping) => api.put('/accounting/mapping', { mapping }),
  saveSettings: (settings) => api.put('/accounting/settings', settings),
  getSummary: () => api.get('/accounting/summary'),
  syncNow: () => api.post('/accounting/sync'),
  getRecords: (params = {}) => api.get('/accounting/records', { params }),
  retryRecord: (id) => api.post(`/accounting/records/${id}/retry`),
  getDemoRecords: (params = {}) => api.get('/accounting/demo/records', { params }),
  simulateDemo: (action) => api.post('/accounting/demo/simulate', { action }),
  markRecordHandled: (id) => api.post(`/accounting/records/${id}/handled`),
  // Received from the accounting system
  getInbound: (params = {}) => api.get('/accounting/inbound', { params }),
  searchBuyers: (search) => api.get('/accounting/buyers', { params: { search } }),
  addInbound: (id, body = {}) => api.post(`/accounting/inbound/${id}/add`, body),
  ignoreInbound: (id) => api.post(`/accounting/inbound/${id}/ignore`),
  restoreInbound: (id) => api.post(`/accounting/inbound/${id}/restore`),
  markInboundHandled: (id) => api.post(`/accounting/inbound/${id}/handled`),
  getBalances: () => api.get('/accounting/balances'),
};

// Lead sources: website form, Google Ads, Facebook/Instagram via lead tools,
// property portals; what arrived; telling the ads what became a booking.
export const leadSourcesAPI = {
  getSources: () => api.get('/lead-capture/sources'),
  getChoices: () => api.get('/lead-capture/choices'),
  saveSource: (kind, body) => api.put(`/lead-capture/sources/${kind}`, body),
  newAddress: (kind) => api.post(`/lead-capture/sources/${kind}/new-address`),
  sendTest: (kind) => api.post(`/lead-capture/sources/${kind}/test`),
  getSnippet: () => api.get('/lead-capture/sources/website/snippet'),
  getActivity: (params = {}) => api.get('/lead-capture/activity', { params }),
  getItem: (id) => api.get(`/lead-capture/activity/${id}`),
  makeLead: (id, body) => api.post(`/lead-capture/activity/${id}/make-lead`, body),
  dismiss: (id) => api.post(`/lead-capture/activity/${id}/dismiss`),
  upload: (formData) => api.post('/lead-capture/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 180000 }),
  getAdReporting: () => api.get('/lead-capture/ad-reporting'),
  saveGoogle: (body) => api.put('/lead-capture/ad-reporting/google', body),
  newGoogleLink: () => api.post('/lead-capture/ad-reporting/google/new-address'),
  saveMeta: (body) => api.put('/lead-capture/ad-reporting/meta', body),
  forgetMetaKey: () => api.delete('/lead-capture/ad-reporting/meta/key'),
  sendMetaTest: () => api.post('/lead-capture/ad-reporting/meta/test'),
  getAdEvents: () => api.get('/lead-capture/ad-reporting/events'),
  retryAdEvent: (id) => api.post(`/lead-capture/ad-reporting/events/${id}/retry`),
};

// Tally by files: make an import file for Tally, and compare a Tally export.
export const tallyAPI = {
  getSettings: () => api.get('/tally/settings'),
  saveSettings: (settings) => api.put('/tally/settings', { settings }),
  preview: (body) => api.post('/tally/preview', body, { timeout: 120000 }),
  makeFile: (body) => api.post('/tally/exports', body, { timeout: 120000 }),
  listFiles: () => api.get('/tally/exports'),
  downloadFile: (id, part) => api.get(`/tally/exports/${id}/file`, { params: { part }, responseType: 'blob', timeout: 120000 }),
  sendAgain: (id) => api.post(`/tally/exports/${id}/send-again`),
  getAttention: () => api.get('/tally/attention'),
  markFixed: (id) => api.post(`/tally/attention/${id}/done`),
  sentStatus: (kind, keys) => api.get('/tally/sent', { params: { kind, keys: keys.join(',') } }),
  compare: (formData) => api.post('/tally/compare', formData, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 180000 }),
};

// Payments → Match a bank statement: read a statement file, find which buyer each
// deposit is from, and record only what a person confirms.
export const bankStatementAPI = {
  banks: () => api.get('/payments/bank-statements/banks'),
  forgetLayout: (id) => api.delete(`/payments/bank-statements/layouts/${id}`),
  upload: (file, { bank, mapping, remember } = {}) => {
    const formData = new FormData();
    formData.append('file', file);
    if (bank) formData.append('bank', bank);
    if (mapping) formData.append('mapping', JSON.stringify(mapping));
    if (remember !== undefined) formData.append('remember', remember ? 'true' : 'false');
    return api.post('/payments/bank-statements', formData, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 180000 });
  },
  list: (params = {}) => api.get('/payments/bank-statements', { params }),
  get: (id, params = {}) => api.get(`/payments/bank-statements/${id}`, { params }),
  confirmLine: (id, lineId, body = {}) => api.post(`/payments/bank-statements/${id}/lines/${lineId}/confirm`, body),
  changeMatch: (id, lineId, body) => api.put(`/payments/bank-statements/${id}/lines/${lineId}/match`, body),
  notBuyer: (id, lineId, body = {}) => api.post(`/payments/bank-statements/${id}/lines/${lineId}/not-buyer`, body),
  reopen: (id, lineId) => api.post(`/payments/bank-statements/${id}/lines/${lineId}/reopen`),
  confirmSure: (id, body) => api.post(`/payments/bank-statements/${id}/confirm-sure`, body, { timeout: 180000 }),
  searchBookings: (q) => api.get('/payments/bank-statements/bookings', { params: { q } }),
};

export const voiceAPI = {
  createCall: (leadId, callReason, playbookId) => api.post('/voice/calls', { leadId, callReason, playbookId }),
  // Playbooks (when / for whom / to achieve what the agent calls)
  listPlaybooks: () => api.get('/voice/playbooks'),
  getTemplates: () => api.get('/voice/playbooks/templates'),
  createPlaybook: (body) => api.post('/voice/playbooks', body),
  updatePlaybook: (id, body) => api.put(`/voice/playbooks/${id}`, body),
  deletePlaybook: (id) => api.delete(`/voice/playbooks/${id}`),
  testPlaybook: (id, phone) => api.post(`/voice/playbooks/${id}/test-call`, { phone }),
  scanNow: () => api.post('/voice/playbooks/scan'),
  listJobs: (params) => api.get('/voice/jobs', { params }),
  cancelJob: (id) => api.post(`/voice/jobs/${id}/cancel`),
  listCalls: (leadId) => api.get('/voice/calls', { params: { leadId } }),
  getCall: (id) => api.get(`/voice/calls/${id}`),
  getSettings: () => api.get('/voice/settings'),
  updateSettings: (payload) => api.put('/voice/settings', payload),
  setupPhoneNumber: (payload) => api.post('/voice/setup/phone-number', payload),
  testCall: (payload) => api.post('/voice/test-call', payload),
};

// Public ticket status page (no auth) — uses the interceptor-free `publicApi`
// instance so anonymous viewers never trigger the 401-refresh flow.
export const publicTicketAPI = {
  get: (token) => publicApi.get(`/public/tickets/${token}`),
  reply: (token, body) => publicApi.post(`/public/tickets/${token}/reply`, { body }),
};

// ─── Reports (Leadership Report Builder) ───────────────────────────────
export const reportAPI = {
  // Block catalog for the builder palette
  getCatalog: () => api.get('/reports/catalog'),

  // Template CRUD
  listTemplates: (params = {}) => api.get('/reports/templates', { params }),
  getTemplate: (id) => api.get(`/reports/templates/${id}`),
  createTemplate: (data) => api.post('/reports/templates', data),
  updateTemplate: (id, data) => api.put(`/reports/templates/${id}`, data),
  deleteTemplate: (id) => api.delete(`/reports/templates/${id}`),

  // Ad-hoc generate (preview)
  generate: (id) => api.post(`/reports/templates/${id}/generate`),

  // Resolve an unsaved definition → live blocks (canvas preview). Heavy aggregations across
  // many blocks can exceed the default 30s, so allow longer.
  preview: (definition) => api.post('/reports/preview', definition, { timeout: 120000 }),

  // Image upload (hero/gallery/logo) → returns { url, s3Key }
  uploadImage: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/reports/uploads', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  // Generated instances + open-rate analytics
  listInstances: (params = {}) => api.get('/reports/instances', { params }),
  getInstance: (id) => api.get(`/reports/instances/${id}`),
  getInstanceAnalytics: (id) => api.get(`/reports/instances/${id}/analytics`),

  // Review & approval workflow
  submitReview: (id) => api.post(`/reports/instances/${id}/submit-review`),
  approveReport: (id, notes) => api.post(`/reports/instances/${id}/approve`, { notes }),
  requestChanges: (id, notes) => api.post(`/reports/instances/${id}/request-changes`, { notes }),
  addOverride: (id, data) => api.post(`/reports/instances/${id}/overrides`, data),
  addFlag: (id, data) => api.post(`/reports/instances/${id}/flags`, data),
  resolveFlag: (id, flagId) => api.patch(`/reports/instances/${id}/flags/${flagId}`),
  sendReport: (id) => api.post(`/reports/instances/${id}/send`),
};

// ─── Report Agent (conversational builder) ─────────────────────────────
export const reportAgentAPI = {
  // body: { sessionId?, message } → { sessionId, reply, definition, previewBlocks }
  // The agent runs a multi-step Claude tool-use loop + heavy aggregations (a full report can
  // take ~40-90s), so it needs a much longer timeout than the default 30s.
  message: (body) => api.post('/reports/agent/message', body, { timeout: 180000 }),
  getSession: (id) => api.get(`/reports/agent/sessions/${id}`),
};

// =============================================================================
// CHAT & MESSAGING SERVICES (/api/chat)
// =============================================================================
export const chatAPI = {
  // Conversations
  createConversation: (data) => api.post('/chat/conversations', data),
  getConversations: (params = {}) => api.get('/chat/conversations', { params }),
  getConversation: (id) => api.get(`/chat/conversations/${id}`),
  updateConversation: (id, data) => api.put(`/chat/conversations/${id}`, data),
  leaveConversation: (id) => api.delete(`/chat/conversations/${id}`),
  addParticipants: (id, data) => api.post(`/chat/conversations/${id}/participants`, data),
  removeParticipant: (id, userId) => api.delete(`/chat/conversations/${id}/participants/${userId}`),
  markAsRead: (id) => api.put(`/chat/conversations/${id}/read`),
  archiveConversation: (id, data) => api.put(`/chat/conversations/${id}/archive`, data),

  // Messages
  sendMessage: (convId, data) => api.post(`/chat/conversations/${convId}/messages`, data),
  getMessages: (convId, params = {}) => api.get(`/chat/conversations/${convId}/messages`, { params }),
  getPinnedMessages: (convId) => api.get(`/chat/conversations/${convId}/messages/pinned`),
  editMessage: (msgId, data) => api.put(`/chat/messages/${msgId}`, data),
  deleteMessage: (msgId) => api.delete(`/chat/messages/${msgId}`),
  toggleReaction: (msgId, data) => api.post(`/chat/messages/${msgId}/reactions`, data),
  togglePin: (msgId) => api.post(`/chat/messages/${msgId}/pin`),
  forwardMessage: (msgId, data) => api.post(`/chat/messages/${msgId}/forward`, data),
  createTaskFromMessage: (msgId, data) => api.post(`/chat/messages/${msgId}/create-task`, data),

  // Entity & Search
  getEntityConversation: (entityType, entityId) => api.get(`/chat/entity/${entityType}/${entityId}`),
  searchMessages: (params = {}) => api.get('/chat/search', { params }),
  getOnlineUsers: () => api.get('/chat/online'),
};

// =============================================================================
// PEOPLE & PERFORMANCE SERVICES (/api/people)
// =============================================================================
export const peopleAPI = {
  me:               (params = {}) => api.get('/people/me', { params }),
  member:           (userId, params = {}) => api.get(`/people/member/${userId}`, { params }),
  team:             (params = {}) => api.get('/people/team', { params }),
  org:              (params = {}) => api.get('/people/org', { params }),
  flags:            (params = {}) => api.get('/people/flags', { params }),
  getTargets:       (userId)      => api.get(`/people/targets/${userId}`),
  setTargets:       (userId, targets) => api.put(`/people/targets/${userId}`, { targets }),
  reflectionCurrent: ()           => api.get('/people/reflections/current'),
  getReflection:    (isoWeek)     => api.get(`/people/reflections/${isoWeek}`),
  saveReflection:   (isoWeek, answers) => api.put(`/people/reflections/${isoWeek}`, { answers }),
  submitReflection: (isoWeek)     => api.post(`/people/reflections/${isoWeek}/submit`),
  ackReflection:    (id, note)    => api.post(`/people/reflections/${id}/ack`, { note }),
  transcribe:       (audioBlob)   => {
    const fd = new FormData();
    fd.append('audio', audioBlob);
    return api.post('/people/reflections/transcribe', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  listReflections: (limit) => api.get('/people/reflections', { params: limit ? { limit } : {} }),
  memberReflections: (userId) => api.get(`/people/member/${userId}/reflections`),
  moraleTeam: () => api.get('/people/morale/team'),
  moraleOrg:  () => api.get('/people/morale/org'),
};

// =============================================================================
// DEFAULT EXPORT - ENHANCED FOR PHASE 1 + INVITATION SYSTEM (EXISTING + NEW)
// =============================================================================

// Default export with all APIs - ENHANCED
const apiServices = {
  // Existing APIs (ENHANCED)
  auth: authAPI,
  user: userAPI, // ENHANCED with new endpoints
  invitation: invitationAPI, // NEW section
  cpPortal: cpPortalAPI,
  roles: rolesAPI,
  project: projectAPI,
  projectPayment: projectPaymentAPI,
  tower: towerAPI,
  unit: unitAPI,
  lead: leadAPI,
  sales: salesAPI,
  pricing: pricingAPI,
  ai: aiAPI,
  copilot: copilotAPI,
  file: fileAPI,
  analytics: analyticsAPI, // ENHANCED
  budgetVsActual: budgetVsActualAPI, // ENHANCED
  predictive: predictiveAPI,
  payment: paymentAPI,
  channelPartner: channelPartnerAPI,
  portfolio: portfolioAPI,
  document: documentAPI,
  construction: constructionAPI,
  contractor: contractorAPI,
  system: systemAPI,
  invoice: invoiceAPI,

  // Tasks
  tasks: tasksAPI,

  // Notifications
  notifications: notificationsAPI,

  // Leadership Dashboard
  leadership: leadershipAPI,

  // Chat & Messaging
  chat: chatAPI,

  // Competitive Analysis
  competitiveAnalysis: competitiveAnalysisAPI,

  // Real-time
  realTime: realTimeAPI,

  // People & Performance
  people: peopleAPI,

  // Utilities (ENHANCED with new invitation utils)
  utils: {
    analytics: analyticsUtils, // NEW
    invitation: invitationUtils, // NEW
    error: handleAPIError, // EXISTING
  },
};

export default apiServices;