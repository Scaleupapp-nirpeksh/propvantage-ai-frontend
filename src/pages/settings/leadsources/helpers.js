// File: src/pages/settings/leadsources/helpers.js
// Small shared pieces for Settings > Lead sources.
import { serverReason } from '../../../utils/plainError';

export const errorMessage = (error, fallback) => {
  if (!error?.response) return 'No internet right now. Check your connection and try again.';
  return serverReason(error, fallback);
};

/** Copy text; resolves true when it worked. */
export const copyText = async (text) => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'absolute';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
};

/**
 * Share the address and how to connect: the phone's or browser's share sheet
 * when there is one, otherwise the text is copied to paste into an email or WhatsApp.
 * Resolves to 'shared' | 'copied' | 'cancelled' | 'failed'.
 */
export const shareText = async (title, text) => {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
};

export const STATUS_CHIP = {
  accepted: { color: 'success' },
  duplicate: { color: 'info' },
  rejected: { color: 'default' },
  review: { color: 'warning' },
  test: { color: 'secondary' },
  dismissed: { color: 'default' },
};

export const FILTERS = [
  { id: '', label: 'Everything' },
  { id: 'review', label: 'Needs you' },
  { id: 'accepted', label: 'Added' },
  { id: 'duplicate', label: 'Already a lead' },
  { id: 'rejected', label: 'Not added' },
  { id: 'test', label: 'Tests' },
];

export const PORTALS = ['99acres', 'MagicBricks', 'Housing.com', 'NoBroker', 'Square Yards', 'Makaan', 'CommonFloor'];

/** "3 new" style counts for a filter chip. */
export const countLabel = (label, n) => (n ? `${label} (${n})` : label);

export const STAGE_ORDER = ['qualified', 'site_visit', 'booked'];
