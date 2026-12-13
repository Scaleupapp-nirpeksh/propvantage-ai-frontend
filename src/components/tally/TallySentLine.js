// File: src/components/tally/TallySentLine.js
// The small "Sent to Tally on <date>" line under a payment, from
// GET /api/tally/sent. Asked only for people who have "accounting:tally"
// (never a role name); for everyone else, or if the call fails, nothing shows.
import React, { useEffect, useMemo, useState } from 'react';
import { Typography } from '@mui/material';
import { tallyAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { formatDate } from '../../utils/formatters';

/**
 * Which of these PropVantage items were sent to Tally.
 * @param {string} kind  'receipt' for payments received (see the server's TALLY_KINDS)
 * @param {string[]} keys  the record ids
 * @returns {Object<string, { lastSentAt: string, needsFixInTally: boolean }>} by id
 */
export const useTallySent = (kind, keys) => {
  const { isOwner, checkPerm } = useAuth();
  const allowed = Boolean(isOwner || (checkPerm && checkPerm('accounting:tally')));
  const keyList = useMemo(() => [...new Set((keys || []).filter(Boolean).map(String))].sort().join(','), [keys]);
  const [sent, setSent] = useState({});

  useEffect(() => {
    if (!allowed || !keyList) { setSent({}); return undefined; }
    let alive = true;
    tallyAPI.sentStatus(kind, keyList.split(','))
      .then((res) => {
        if (!alive) return;
        const rows = res?.data?.data || [];
        setSent(Object.fromEntries(rows.map((r) => [String(r.key), r])));
      })
      .catch(() => { if (alive) setSent({}); });
    return () => { alive = false; };
  }, [allowed, kind, keyList]);

  return sent;
};

/** One line under a payment row. Shows nothing when the item was not sent. */
const TallySentLine = ({ info }) => {
  if (!info?.lastSentAt) return null;
  return (
    <Typography variant="caption" color={info.needsFixInTally ? 'warning.main' : 'text.secondary'} display="block">
      {info.needsFixInTally
        ? 'Changed after it was sent to Tally: fix it in Tally'
        : `Sent to Tally on ${formatDate(info.lastSentAt, { format: 'medium' })}`}
    </Typography>
  );
};

export default TallySentLine;
