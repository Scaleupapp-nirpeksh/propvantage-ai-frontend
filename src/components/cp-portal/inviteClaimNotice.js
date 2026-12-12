// File: src/components/cp-portal/inviteClaimNotice.js
// Carries the result of accepting a developer's invite from the sign-up page
// to the dashboard. The sign-up page is taken off the screen the moment the
// account is created, so it cannot show the result itself; the dashboard
// shows it instead. Kept for this browser tab only.

const KEY = 'cpInviteClaim';
export const INVITE_CLAIM_EVENT = 'cp-invite-claim';

/** @param {{ state: 'pending'|'joined'|'failed', developerName?: string, message?: string } | null} notice */
export const writeInviteClaim = (notice) => {
  try {
    if (notice) window.sessionStorage.setItem(KEY, JSON.stringify(notice));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Private browsing can refuse storage; the dashboard then shows no notice.
  }
  try { window.dispatchEvent(new Event(INVITE_CLAIM_EVENT)); } catch { /* older browsers */ }
};

export const readInviteClaim = () => {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    const notice = raw ? JSON.parse(raw) : null;
    return notice && typeof notice === 'object' && typeof notice.state === 'string' ? notice : null;
  } catch {
    return null;
  }
};
