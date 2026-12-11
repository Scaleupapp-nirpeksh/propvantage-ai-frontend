// File: src/pages/channel-partners/CommissionRecordListPage.js
// Description: The one Commission screen. Tabs: To pay, Paid, Bills from
//   brokers (only when brokers have sent bills) and Rules.
//   Data: /api/channel-partners/commission-records (one row per payment of a
//   commission), /api/commission-invoices (bills) and
//   /api/channel-partners/commission-rules.

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Box, Typography, Table, TableBody, TableCell, TableHead, TableRow,
  CircularProgress, Alert, Button, MenuItem, TextField, Stack, Tabs, Tab,
  Dialog, DialogTitle, DialogContent, DialogActions, TableContainer,
} from '@mui/material';
import { channelPartnerAPI, devCommissionInvoicesAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import ChannelPartnerAttributionFields from '../../components/channel-partners/ChannelPartnerAttributionFields';
import PageHeader from '../../components/common/PageHeader';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { serverReason } from '../../utils/plainError';
import CommissionBillsPanel, { OPEN_BILL_STATUSES, SHOWN_BILL_STATUSES } from './CommissionBillsPanel';
import CommissionRulesPanel from './CommissionRulesPanel';
import { inr, fmtDate, TRIGGER_LABEL, personName } from './commissionText';

const TAB_KEYS = ['topay', 'paid', 'bills', 'rules'];

// What tells two bookings apart. The server sends the project, the booking
// date and the booking price. Buyer and flat are shown when they are present
// (the buyer name is also known when the broker has sent a bill).
const bookingLines = (record, buyerBySale) => {
  const sale = record.sale && typeof record.sale === 'object' ? record.sale : {};
  const saleId = sale._id || record.sale;
  const buyer = personName(sale.lead) || buyerBySale[String(saleId)] || '';
  const flat = sale.unit?.unitNumber || '';
  const first = [buyer, flat ? `Unit ${flat}` : '', sale.project?.name].filter(Boolean).join(' · ');
  const second = [
    sale.bookingDate ? `Booked ${fmtDate(sale.bookingDate)}` : '',
    sale.salePrice ? `Price ${inr(sale.salePrice)}` : '',
  ].filter(Boolean).join(' · ');
  return { first: first || 'Booking', second };
};

const CommissionRecordListPage = ({ initialTab = 'topay' }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { checkPerm } = useAuth();
  const canSeeBills = checkPerm('commission_invoices:view');
  const canPay = checkPerm('channel_partners:manage_commissions');
  const canChangeBrokers = checkPerm('channel_partners:edit_booking_attribution');

  const [records, setRecords] = useState([]);
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [brokerFilter, setBrokerFilter] = useState(searchParams.get('broker') || '');

  const [payTarget, setPayTarget] = useState(null); // { record, payout, index }
  const [paying, setPaying] = useState(false);

  const [editSale, setEditSale] = useState(null); // { saleId, title }
  const [editValue, setEditValue] = useState({ viaChannelPartner: false, partners: [] });
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const loadAll = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError('');
    try {
      const res = await channelPartnerAPI.getCommissionRecords();
      setRecords(res.data?.data || []);
    } catch (e) {
      setError('We could not load commission. Check your internet and try again.');
    } finally {
      if (showSpinner) setLoading(false);
    }
    if (canSeeBills) {
      try {
        const res = await devCommissionInvoicesAPI.list({ limit: 200 });
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        setBills(list.filter((b) => SHOWN_BILL_STATUSES.includes(b.status)));
      } catch (e) {
        setBills([]);
      }
    }
  }, [canSeeBills]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const showBills = bills.length > 0;
  const wantedTab = TAB_KEYS.includes(searchParams.get('tab')) ? searchParams.get('tab') : initialTab;
  const tab = wantedTab === 'bills' && !showBills ? 'topay' : wantedTab;
  const setTab = (next) => {
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  // Buyer name per booking, learnt from bills (the bill carries the lead).
  const buyerBySale = useMemo(() => {
    const map = {};
    bills.forEach((b) => {
      const saleId = b.sale?._id || b.sale;
      const name = personName(b.lead);
      if (saleId && name) map[String(saleId)] = name;
    });
    return map;
  }, [bills]);

  // Commission that already has a bill from the broker waiting to be settled.
  // A bill names its commission row when the server linked one; otherwise we
  // match on the booking.
  const hasOpenBill = useMemo(() => {
    const byRecord = {};
    const bySale = {};
    bills.forEach((b) => {
      if (!OPEN_BILL_STATUSES.includes(b.status)) return;
      const recordId = b.commissionRecord?._id || b.commissionRecord;
      const saleId = b.sale?._id || b.sale;
      if (recordId) byRecord[String(recordId)] = true;
      else if (saleId) bySale[String(saleId)] = true;
    });
    return (record) =>
      Boolean(byRecord[String(record._id)] || bySale[String(record.sale?._id || record.sale)]);
  }, [bills]);

  const brokerOptions = useMemo(() => {
    const map = {};
    records.forEach((r) => {
      const id = r.channelPartner?._id;
      if (id) map[id] = r.channelPartner.firmName || 'Channel partner';
    });
    return Object.entries(map).sort((a, b) => a[1].localeCompare(b[1]));
  }, [records]);

  const payments = useMemo(() => {
    const rows = [];
    records.forEach((record) => {
      if (brokerFilter && String(record.channelPartner?._id) !== String(brokerFilter)) return;
      (record.payouts || []).forEach((payout, index) => rows.push({ record, payout, index }));
    });
    return rows;
  }, [records, brokerFilter]);

  const toPay = useMemo(
    () => payments.filter((x) => x.payout.status === 'pending' && x.record.status !== 'cancelled'),
    [payments]
  );
  const paid = useMemo(
    () => payments
      .filter((x) => x.payout.status === 'paid')
      .sort((a, b) => new Date(b.payout.paidOn || 0) - new Date(a.payout.paidOn || 0)),
    [payments]
  );
  const sum = (rows) => rows.reduce((a, x) => a + (Number(x.payout.amount) || 0), 0);
  const noAmountCount = toPay.filter((x) => !x.record.commissionRule && !Number(x.record.netAmount)).length;

  const confirmPay = async () => {
    if (!payTarget) return;
    setPaying(true);
    setActionError('');
    try {
      await channelPartnerAPI.markPayoutPaid(payTarget.record._id, payTarget.index);
      setPayTarget(null);
      await loadAll(false);
    } catch (e) {
      setPayTarget(null);
      setActionError(serverReason(e, 'We could not mark this payment as paid. Try again.'));
    } finally {
      setPaying(false);
    }
  };

  // Open the "change brokers" dialog for a booking, filled from that booking's
  // live commission rows (cancelled ones are brokers already removed).
  const openEditDialog = (record) => {
    const saleId = record.sale?._id || record.sale;
    const saleRecords = records.filter(
      (r) => String(r.sale?._id || r.sale) === String(saleId) && r.status !== 'cancelled'
    );
    setEditError('');
    setEditSale({ saleId, title: bookingLines(record, buyerBySale).first });
    setEditValue({
      viaChannelPartner: true,
      partners: saleRecords.map((r) => ({
        channelPartner: r.channelPartner?._id || r.channelPartner,
        agent: r.agent?._id || r.agent || null,
        sharePct: r.sharePct,
        _rowKey: `prefill-${r._id}`,
      })),
    });
  };

  const saveEdit = async () => {
    const validPartners = (editValue.partners || []).filter(
      (p) => p.channelPartner && Number(p.sharePct) > 0
    );
    const total = validPartners.reduce((a, p) => a + Number(p.sharePct), 0);
    if (editValue.viaChannelPartner && (validPartners.length === 0 || Math.abs(total - 100) > 0.01)) {
      setEditError('The shares must add up to 100%.');
      return;
    }
    setSavingEdit(true);
    setEditError('');
    try {
      await channelPartnerAPI.editSaleAttribution(editSale.saleId, {
        viaChannelPartner: editValue.viaChannelPartner,
        partners: validPartners.map((p) => ({
          channelPartner: p.channelPartner,
          agent: p.agent || null,
          sharePct: Number(p.sharePct) || 0,
        })),
      });
      await loadAll(false);
      setEditSale(null);
    } catch (e) {
      setEditError(serverReason(e, 'We could not save the channel partners for this booking. Try again.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const brokerCell = (record) => (
    <TableCell>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {record.channelPartner?.firmName || 'Channel partner not set'}
      </Typography>
      {(record.agent?.name || Number(record.sharePct) < 100) && (
        <Typography variant="caption" color="text.secondary">
          {[record.agent?.name, Number(record.sharePct) < 100 ? `${record.sharePct}% share` : '']
            .filter(Boolean).join(' · ')}
        </Typography>
      )}
    </TableCell>
  );

  const bookingCell = (record) => {
    const lines = bookingLines(record, buyerBySale);
    return (
      <TableCell>
        <Typography variant="body2">{lines.first}</Typography>
        {lines.second && (
          <Typography variant="caption" color="text.secondary">{lines.second}</Typography>
        )}
      </TableCell>
    );
  };

  const paymentCell = (record, payout) => (
    <TableCell>
      <Typography variant="body2">{TRIGGER_LABEL[payout.trigger] || 'Not set'}</Typography>
      {(record.payouts || []).length > 1 && payout.label && (
        <Typography variant="caption" color="text.secondary">{payout.label}</Typography>
      )}
    </TableCell>
  );

  const filterKnown = brokerOptions.some(([id]) => String(id) === String(brokerFilter));
  const brokerFilterField = (brokerOptions.length > 1 || brokerFilter) && (
    <TextField
      size="small"
      select
      label="Channel partner"
      value={brokerFilter}
      onChange={(e) => setBrokerFilter(e.target.value)}
      sx={{ minWidth: 220, mb: 2 }}
    >
      <MenuItem value="">All channel partners</MenuItem>
      {brokerFilter && !filterKnown && (
        <MenuItem value={brokerFilter}>Chosen channel partner (no commission yet)</MenuItem>
      )}
      {brokerOptions.map(([id, name]) => (
        <MenuItem key={id} value={id}>{name}</MenuItem>
      ))}
    </TextField>
  );

  const renderToPay = () => (
    <Box>
      {brokerFilterField}
      {noAmountCount > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {noAmountCount === 1 ? '1 payment shows' : `${noAmountCount} payments show`} ₹0 because
          no commission rule matched the booking. Add a rule in Rules. Then choose Change channel partners
          on the booking and save, and the amount is worked out again.
        </Alert>
      )}
      {toPay.length === 0 ? (
        <Alert severity="info">
          Nothing to pay. Commission shows here when a booking has a channel partner.
        </Alert>
      ) : (
        <>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>{inr(sum(toPay))}</strong> to pay in {toPay.length}{' '}
            {toPay.length === 1 ? 'payment' : 'payments'}
            {brokerFilter ? ' for this channel partner' : ', all channel partners'}. Amounts are after TDS.
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Channel partner</TableCell>
                  <TableCell>Booking</TableCell>
                  <TableCell>Pay</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {toPay.map(({ record, payout, index }) => {
                  const billed = hasOpenBill(record);
                  return (
                    <TableRow key={`${record._id}-${index}`} hover>
                      {brokerCell(record)}
                      {bookingCell(record)}
                      {paymentCell(record, payout)}
                      <TableCell align="right">
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{inr(payout.amount)}</Typography>
                        {billed && (
                          <Typography variant="caption" color="text.secondary">
                            Channel partner sent an invoice
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        {canChangeBrokers && (
                          <Button size="small" onClick={() => openEditDialog(record)}>
                            Change channel partners
                          </Button>
                        )}
                        {canPay && (
                          billed ? (
                            <Button size="small" variant="outlined" sx={{ ml: 1 }} onClick={() => setTab('bills')}>
                              See invoice
                            </Button>
                          ) : (
                            <Button
                              size="small"
                              variant="contained"
                              sx={{ ml: 1 }}
                              onClick={() => setPayTarget({ record, payout, index })}
                            >
                              Mark paid
                            </Button>
                          )
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}
    </Box>
  );

  const renderPaid = () => (
    <Box>
      {brokerFilterField}
      {paid.length === 0 ? (
        <Alert severity="info">No commission paid yet.</Alert>
      ) : (
        <>
          <Typography variant="body2" sx={{ mb: 1 }}>
            <strong>{inr(sum(paid))}</strong> paid in {paid.length}{' '}
            {paid.length === 1 ? 'payment' : 'payments'}
            {brokerFilter ? ' for this channel partner' : ', all channel partners'}. Amounts are after TDS.
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Channel partner</TableCell>
                  <TableCell>Booking</TableCell>
                  <TableCell>Paid for</TableCell>
                  <TableCell>Paid on</TableCell>
                  <TableCell align="right">Amount</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {paid.map(({ record, payout, index }) => (
                  <TableRow key={`${record._id}-${index}`} hover>
                    {brokerCell(record)}
                    {bookingCell(record)}
                    {paymentCell(record, payout)}
                    <TableCell>{payout.paidOn ? fmtDate(payout.paidOn) : 'Not set'}</TableCell>
                    <TableCell align="right">{inr(payout.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}
    </Box>
  );

  const payBooking = payTarget ? bookingLines(payTarget.record, buyerBySale).first : '';

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader title="Commission" subtitle="What you owe channel partners, what you have paid, and the rules." />

      <Tabs value={tab} onChange={(e, v) => setTab(v)} sx={{ mb: 2 }} variant="scrollable" scrollButtons="auto">
        <Tab value="topay" label={toPay.length ? `To pay (${toPay.length})` : 'To pay'} />
        <Tab value="paid" label="Paid" />
        {showBills && <Tab value="bills" label="Invoices" />}
        <Tab value="rules" label="Rules" />
      </Tabs>

      {error && tab !== 'rules' && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {actionError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setActionError('')}>{actionError}</Alert>
      )}

      {tab === 'rules' && <CommissionRulesPanel />}

      {tab !== 'rules' && loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      )}
      {tab === 'topay' && !loading && !error && renderToPay()}
      {tab === 'paid' && !loading && !error && renderPaid()}
      {tab === 'bills' && !loading && (
        <CommissionBillsPanel bills={bills} onChanged={() => loadAll(false)} />
      )}

      <ConfirmDialog
        open={Boolean(payTarget)}
        variant="info"
        title="Mark as paid"
        message={payTarget
          ? `Mark ${inr(payTarget.payout.amount)} to ${payTarget.record.channelPartner?.firmName || 'this broker'} as paid (${payBooking})? Do this only after the money is sent. It cannot be changed back here.`
          : ''}
        confirmLabel="Mark paid"
        onConfirm={confirmPay}
        onCancel={() => setPayTarget(null)}
        loading={paying}
      />

      <Dialog open={Boolean(editSale)} onClose={() => !savingEdit && setEditSale(null)} fullWidth maxWidth="sm">
        <DialogTitle>Change channel partners{editSale?.title ? ` — ${editSale.title}` : ''}</DialogTitle>
        <DialogContent>
          <Stack spacing={1} sx={{ mt: 1 }}>
            {editError && <Alert severity="error">{editError}</Alert>}
            <Typography variant="body2" color="text.secondary">
              Commission not yet paid is worked out again from the rule in use now.
            </Typography>
            <ChannelPartnerAttributionFields value={editValue} onChange={setEditValue} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditSale(null)} disabled={savingEdit}>Cancel</Button>
          <Button variant="contained" onClick={saveEdit} disabled={savingEdit}>
            {savingEdit ? 'Saving…' : 'Save channel partners'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CommissionRecordListPage;
