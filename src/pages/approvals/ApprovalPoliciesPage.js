// File: src/pages/approvals/ApprovalPoliciesPage.js
// Policy management for approval system — list, toggle, edit thresholds

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Switch,
  FormControlLabel,
  Alert,
  Button,
  TextField,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Chip,
  Divider,
  alpha,
} from '@mui/material';
import {
  ArrowBack,
  Percent,
  Cancel,
  TrendingUp,
  Replay,
  EditCalendar,
  Paid,
  Receipt,
  Edit,
  Save,
  Refresh,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { approvalsAPI } from '../../services/api';
import { PageHeader, TableSkeleton } from '../../components/common';
import { serverReason } from '../../utils/plainError';

const APPROVAL_TYPE_CONFIG = {
  DISCOUNT_APPROVAL:        { label: 'Discount',                 icon: Percent,      color: '#f57c00' },
  SALE_CANCELLATION:        { label: 'Booking cancellation',     icon: Cancel,       color: '#e53935' },
  PRICE_OVERRIDE:           { label: 'Price change',             icon: TrendingUp,   color: '#8e24aa' },
  REFUND_APPROVAL:          { label: 'Refund',                   icon: Replay,       color: '#00897b' },
  INSTALLMENT_MODIFICATION: { label: 'Instalment change',        icon: EditCalendar, color: '#1e88e5' },
  COMMISSION_PAYOUT:        { label: 'Commission payment',       icon: Paid,         color: '#43a047' },
  INVOICE_APPROVAL:         { label: 'Invoice',                  icon: Receipt,      color: '#3949ab' },
};

const ApprovalPoliciesPage = () => {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();

  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editPolicy, setEditPolicy] = useState(null);
  const [editData, setEditData] = useState(null);
  const [saving, setSaving] = useState(false);

  const fetchPolicies = useCallback(async () => {
    try {
      setLoading(true);
      const res = await approvalsAPI.getPolicies();
      setPolicies(res.data?.data || res.data || []);
    } catch (error) {
      enqueueSnackbar('We could not load the approval rules. Check your internet and try again.', { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar]);

  useEffect(() => { fetchPolicies(); }, [fetchPolicies]);

  const handleToggleEnabled = async (policy) => {
    try {
      await approvalsAPI.updatePolicy(policy._id, { isEnabled: !policy.isEnabled });
      setPolicies(prev => prev.map(p => p._id === policy._id ? { ...p, isEnabled: !p.isEnabled } : p));
      enqueueSnackbar(`${policy.displayName} ${!policy.isEnabled ? 'turned on' : 'turned off'}`, { variant: 'success' });
    } catch (error) {
      enqueueSnackbar(serverReason(error, 'We could not save this rule. Try again.'), { variant: 'error' });
    }
  };

  const openEdit = (policy) => {
    setEditPolicy(policy);
    setEditData({
      slaHours: policy.slaHours,
      requiredApprovals: policy.requiredApprovals,
      escalationConfig: { ...policy.escalationConfig },
      discountThresholds: policy.discountThresholds ? [...policy.discountThresholds.map(t => ({ ...t }))] : [],
      priceOverrideThresholdPercent: policy.priceOverrideThresholdPercent,
      amountThresholds: policy.amountThresholds ? [...policy.amountThresholds.map(t => ({ ...t }))] : [],
    });
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      const updatePayload = {
        slaHours: editData.slaHours,
        requiredApprovals: editData.requiredApprovals,
        escalationConfig: editData.escalationConfig,
      };

      if (editPolicy.approvalType === 'DISCOUNT_APPROVAL') {
        updatePayload.discountThresholds = editData.discountThresholds;
      }
      if (editPolicy.approvalType === 'PRICE_OVERRIDE') {
        updatePayload.priceOverrideThresholdPercent = editData.priceOverrideThresholdPercent;
      }
      if (editPolicy.approvalType === 'REFUND_APPROVAL') {
        updatePayload.amountThresholds = editData.amountThresholds;
      }

      await approvalsAPI.updatePolicy(editPolicy._id, updatePayload);
      enqueueSnackbar('Rule saved', { variant: 'success' });
      setEditPolicy(null);
      fetchPolicies();
    } catch (error) {
      enqueueSnackbar(serverReason(error, 'We could not save this rule. Check the numbers and try again.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <TableSkeleton />;

  return (
    <Box>
      <PageHeader
        title="Approval rules"
        subtitle="Set what needs approval, who approves, and how fast"
        actions={
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button startIcon={<Refresh />} onClick={fetchPolicies}>Refresh</Button>
            <Button variant="outlined" startIcon={<ArrowBack />} onClick={() => navigate('/approvals')}>
              Back to approvals
            </Button>
          </Box>
        }
      />

      <Alert severity="info" sx={{ mb: 2 }}>
        Each rule covers one kind of request. When a rule is on, that request waits for a yes or no from a senior before it takes effect. When it is off, the request goes through without asking.
      </Alert>

      {/* Policy List */}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {policies.map((policy) => {
          const cfg = APPROVAL_TYPE_CONFIG[policy.approvalType] || { label: policy.approvalType, color: '#757575' };
          const Icon = cfg.icon;
          return (
            <Card key={policy._id} variant="outlined">
              <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', py: 2, '&:last-child': { pb: 2 } }}>
                <Box sx={{ width: 40, height: 40, borderRadius: 2, bgcolor: alpha(cfg.color, 0.1), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {Icon && <Icon sx={{ color: cfg.color }} />}
                </Box>
                <Box sx={{ flex: 1, minWidth: 200 }}>
                  <Typography variant="subtitle1" fontWeight={600}>{policy.displayName}</Typography>
                  {policy.description && (
                    <Typography variant="caption" color="text.secondary">{policy.description}</Typography>
                  )}
                </Box>
                <Chip label={`Answer within ${policy.slaHours} hours`} size="small" variant="outlined" />
                <Chip label={`${policy.requiredApprovals} approver${policy.requiredApprovals > 1 ? 's' : ''}`} size="small" variant="outlined" />
                <FormControlLabel
                  control={
                    <Switch
                      checked={Boolean(policy.isEnabled)}
                      onChange={() => handleToggleEnabled(policy)}
                      color="success"
                    />
                  }
                  label={policy.isEnabled ? 'Rule is on' : 'Rule is off'}
                  sx={{ mr: 0, minWidth: 130 }}
                />
                <Button size="small" variant="outlined" startIcon={<Edit fontSize="small" />} onClick={() => openEdit(policy)}>
                  Change rule
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </Box>

      {/* Edit Dialog */}
      <Dialog open={!!editPolicy} onClose={() => setEditPolicy(null)} maxWidth="md" fullWidth>
        <DialogTitle>Change rule: {editPolicy?.displayName}</DialogTitle>
        <DialogContent>
          {editData && (
            <Box sx={{ mt: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
              <Typography variant="body2" color="text.secondary">
                This rule says how long a senior has to answer, how many people must say yes, and what happens if nobody answers in time.
              </Typography>
              {/* Common fields */}
              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                <TextField
                  label="Answer within (hours)"
                  type="number"
                  size="small"
                  value={editData.slaHours}
                  onChange={(e) => setEditData(prev => ({ ...prev, slaHours: Number(e.target.value) }))}
                  sx={{ width: 180 }}
                />
                <TextField
                  label="Approvals needed"
                  type="number"
                  size="small"
                  value={editData.requiredApprovals}
                  onChange={(e) => setEditData(prev => ({ ...prev, requiredApprovals: Number(e.target.value) }))}
                  sx={{ width: 160 }}
                />
              </Box>

              {/* Escalation config */}
              <Box>
                <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>If nobody answers in time</Typography>
                <FormControlLabel
                  sx={{ mb: 1 }}
                  control={
                    <Switch
                      checked={editData.escalationConfig?.enabled || false}
                      onChange={(e) => setEditData(prev => ({
                        ...prev,
                        escalationConfig: { ...prev.escalationConfig, enabled: e.target.checked },
                      }))}
                      size="small"
                    />
                  }
                  label={editData.escalationConfig?.enabled ? 'Send it to someone more senior' : 'Do nothing (it keeps waiting)'}
                />
                {editData.escalationConfig?.enabled && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                    The request moves one person higher each time. Enter how many hours to wait before each move.
                  </Typography>
                )}
                {editData.escalationConfig?.enabled && (
                  <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                    <TextField label="First move after (hours)" type="number" size="small" value={editData.escalationConfig.level1AfterHours || ''} onChange={(e) => setEditData(prev => ({ ...prev, escalationConfig: { ...prev.escalationConfig, level1AfterHours: Number(e.target.value) } }))} sx={{ width: 200 }} />
                    <TextField label="Second move after (hours)" type="number" size="small" value={editData.escalationConfig.level2AfterHours || ''} onChange={(e) => setEditData(prev => ({ ...prev, escalationConfig: { ...prev.escalationConfig, level2AfterHours: Number(e.target.value) } }))} sx={{ width: 200 }} />
                    <TextField label="Third move after (hours)" type="number" size="small" value={editData.escalationConfig.level3AfterHours || ''} onChange={(e) => setEditData(prev => ({ ...prev, escalationConfig: { ...prev.escalationConfig, level3AfterHours: Number(e.target.value) } }))} sx={{ width: 200 }} />
                  </Box>
                )}
              </Box>

              <Divider />

              {/* Type-specific: Discount Thresholds */}
              {editPolicy?.approvalType === 'DISCOUNT_APPROVAL' && editData.discountThresholds?.length > 0 && (
                <Box>
                  <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>Discount limit for each role</Typography>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Role</TableCell>
                        <TableCell>Seniority (a lower number is more senior)</TableCell>
                        <TableCell>Highest discount % they can give without asking</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {editData.discountThresholds.map((t, idx) => (
                        <TableRow key={idx}>
                          <TableCell>{t.roleSlug?.replace(/-/g, ' ')}</TableCell>
                          <TableCell>{t.roleLevel}</TableCell>
                          <TableCell>
                            <TextField
                              type="number"
                              size="small"
                              value={t.maxDiscountPercentage}
                              onChange={(e) => {
                                const updated = [...editData.discountThresholds];
                                updated[idx] = { ...updated[idx], maxDiscountPercentage: Number(e.target.value) };
                                setEditData(prev => ({ ...prev, discountThresholds: updated }));
                              }}
                              sx={{ width: 80 }}
                              inputProps={{ min: 0, max: 100 }}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}

              {/* Type-specific: Price Override Threshold */}
              {editPolicy?.approvalType === 'PRICE_OVERRIDE' && (
                <Box>
                  <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>Price change limit</Typography>
                  <TextField
                    label="Limit %"
                    type="number"
                    size="small"
                    value={editData.priceOverrideThresholdPercent}
                    onChange={(e) => setEditData(prev => ({ ...prev, priceOverrideThresholdPercent: Number(e.target.value) }))}
                    sx={{ width: 140 }}
                    helperText="A price change bigger than this % of the base price needs approval."
                  />
                </Box>
              )}

              {/* Type-specific: Refund Amount Brackets */}
              {editPolicy?.approvalType === 'REFUND_APPROVAL' && editData.amountThresholds?.length > 0 && (
                <Box>
                  <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>Who approves which amount</Typography>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>From (₹)</TableCell>
                        <TableCell>Up to (₹)</TableCell>
                        <TableCell>Who approves</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {editData.amountThresholds.map((t, idx) => (
                        <TableRow key={idx}>
                          <TableCell>
                            <TextField
                              type="number"
                              size="small"
                              value={t.minAmount}
                              onChange={(e) => {
                                const updated = [...editData.amountThresholds];
                                updated[idx] = { ...updated[idx], minAmount: Number(e.target.value) };
                                setEditData(prev => ({ ...prev, amountThresholds: updated }));
                              }}
                              sx={{ width: 120 }}
                            />
                          </TableCell>
                          <TableCell>
                            {t.maxAmount == null ? 'No limit' : (
                              <TextField
                                type="number"
                                size="small"
                                value={t.maxAmount}
                                onChange={(e) => {
                                  const updated = [...editData.amountThresholds];
                                  updated[idx] = { ...updated[idx], maxAmount: Number(e.target.value) };
                                  setEditData(prev => ({ ...prev, amountThresholds: updated }));
                                }}
                                sx={{ width: 120 }}
                              />
                            )}
                          </TableCell>
                          <TableCell>{t.approverRoleSlug?.replace(/-/g, ' ')}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditPolicy(null)}>Cancel</Button>
          <Button variant="contained" startIcon={<Save />} onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save rule'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ApprovalPoliciesPage;
