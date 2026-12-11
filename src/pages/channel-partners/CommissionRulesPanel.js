// File: src/pages/channel-partners/CommissionRulesPanel.js
// Description: "Rules" tab of the Commission screen — the list of commission
//   rules, and which one is used for new bookings.
//   Server: GET /api/channel-partners/commission-rules.

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, Button, Table, TableBody, TableCell, TableHead, TableRow,
  Chip, CircularProgress, Alert, TableContainer,
} from '@mui/material';
import { Add } from '@mui/icons-material';
import { channelPartnerAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { inr, TRIGGER_LABEL } from './commissionText';

export const rateText = (rate) =>
  rate?.method === 'flat'
    ? `${inr(rate.flatAmount || 0)} fixed`
    : `${rate?.percentage || 0}% of ${rate?.basis === 'base_price' ? 'base price' : 'booking price'}`;

const paidWhenText = (payout) => {
  const parts = payout?.schedule === 'tranches' ? payout.tranches || [] : [];
  if (parts.length === 0) return TRIGGER_LABEL.on_booking;
  if (parts.length === 1) return TRIGGER_LABEL[parts[0].trigger] || 'Not set';
  return `In ${parts.length} parts`;
};

// The server uses the newest rule in use for the project; if the project has
// none, the newest rule in use for all projects. The list comes newest first.
const markUse = (rules) => {
  const seen = {};
  return rules.map((r) => {
    if (r.status !== 'active') return { ...r, use: 'off' };
    const key = r.appliesToProject?._id || r.appliesToProject || 'all';
    if (seen[key]) return { ...r, use: 'replaced' };
    seen[key] = true;
    return { ...r, use: 'on' };
  });
};

const USE_CHIP = {
  on: { label: 'In use', color: 'success' },
  replaced: { label: 'Replaced by a newer rule', color: 'default' },
  off: { label: 'Not in use', color: 'default' },
};

const CommissionRulesPanel = () => {
  const navigate = useNavigate();
  const { checkPerm } = useAuth();
  const canEdit = checkPerm('channel_partners:manage_commission_rules');
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchRules = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await channelPartnerAPI.getCommissionRules();
      setRules(markUse(res.data?.data || []));
    } catch (e) {
      setError('We could not load commission rules. Check your internet and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRules();
  }, [fetchRules]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, mb: 2 }}>
        <Typography variant="body2" color="text.secondary">
          A rule says how much commission a channel partner gets on a booking. A rule for one project is
          used before the rule for all projects. Rules apply to new bookings.
        </Typography>
        {canEdit && (
          <Button
            variant="contained"
            startIcon={<Add />}
            sx={{ flexShrink: 0 }}
            onClick={() => navigate('/channel-partners/commission-rules/create')}
          >
            Add rule
          </Button>
        )}
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {!error && rules.length === 0 && (
        <Alert severity="info">
          No commission rules yet. Without a rule, commission on a booking shows as ₹0.
          {canEdit ? ' Add your first rule.' : ''}
        </Alert>
      )}

      {rules.length > 0 && (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>For</TableCell>
                <TableCell>Commission</TableCell>
                <TableCell>Paid</TableCell>
                <TableCell>TDS</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rules.map((r) => (
                <TableRow
                  key={r._id}
                  hover
                  sx={{ cursor: 'pointer' }}
                  onClick={() => navigate(`/channel-partners/commission-rules/${r._id}`)}
                >
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {r.appliesToProject?.name || 'All projects'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">{r.name}</Typography>
                  </TableCell>
                  <TableCell>{rateText(r.rate)}</TableCell>
                  <TableCell>{paidWhenText(r.payout)}</TableCell>
                  <TableCell>{r.tdsPercent || 0}%</TableCell>
                  <TableCell>
                    <Chip size="small" label={USE_CHIP[r.use].label} color={USE_CHIP[r.use].color} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
};

export default CommissionRulesPanel;
