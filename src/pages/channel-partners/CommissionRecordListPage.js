// File: src/pages/channel-partners/CommissionRecordListPage.js
// Description: The one Commission screen. Tabs: To pay, Paid, To recover
//   (commission paid on bookings that were later cancelled), Invoices (only
//   when channel partners have sent invoices) and Rules.
//   Data: /api/channel-partners/commission-records (one row per part of a
//   commission), /api/channel-partners/commission-recoveries,
//   /api/commission-invoices and /api/channel-partners/commission-rules.

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import {
  Box, Typography, Table, TableBody, TableCell, TableHead, TableRow,
  CircularProgress, Alert, Button, MenuItem, TextField, Stack, Tabs, Tab,
  Dialog, DialogTitle, DialogContent, DialogActions, TableContainer,
} from '@mui/material';
import { channelPartnerAPI, devCommissionInvoicesAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import ChannelPartnerAttributionFields from '../../components/channel-partners/ChannelPartnerAttributionFields';
import PageHeader from '../../components/common/PageHeader';
import CommissionPaymentDialog, { PAY_METHOD_LABEL } from '../../components/channel-partners/CommissionPaymentDialog';
import { serverReason } from '../../utils/plainError';
import CommissionBillsPanel, { OPEN_BILL_STATUSES, SHOWN_BILL_STATUSES } from './CommissionBillsPanel';
import CommissionRulesPanel from './CommissionRulesPanel';
import CommissionRecoveriesPanel from './CommissionRecoveriesPanel';
import { inr, fmtDate, TRIGGER_LABEL, personName } from './commissionText';

const TAB_KEYS = ['topay', 'paid', 'recover', 'bills', 'rules'];

const roundMoney = (n) => Math.round((Number(n) || 0) * 100) / 100;

// What has been paid on one part of a commission. A part is 'paid' only when
// paid in full; a part payment shows in paidAmount.
const paidOnPart = (payout) =>
  payout?.status === 'paid' ? Number(payout.amount) || 0 : roundMoney(payout?.paidAmount);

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
  const { enqueueSnackbar } = useSnackbar();
  const canSeeBills = checkPerm('commission_invoices:view');
  const canPay = checkPerm('channel_partners:manage_commissions');
  const canChangeBrokers = checkPerm('channel_partners:edit_booking_attribution');

  const [records, setRecords] = useState([]);
  const [bills, setBills] = useState([]);
  const [recoveries, setRecoveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [brokerFilter, setBrokerFilter] = useState(searchParams.get('broker') || '');

  const [payTarget, setPayTarget] = useState(null); // { record, payout, index, outstanding }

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
    try {
      const res = await channelPartnerAPI.getCommissionRecoveries({ limit: 200 });
      setRecoveries(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (e) {
      setRecoveries([]);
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
      (record.payouts || []).forEach((payout, index) => {
        const paidAmount = paidOnPart(payout);
        const outstanding = Math.max(0, roundMoney((Number(payout.amount) || 0) - paidAmount));
        rows.push({ record, payout, index, paidAmount, outstanding });
      });
    });
    return rows;
  }, [records, brokerFilter]);

  const shownRecoveries = useMemo(
    () => recoveries.filter(
      (e) => !brokerFilter || String(e.channelPartner?._id || e.channelPartner) === String(brokerFilter)
    ),
    [recoveries, brokerFilter]
  );
  const toRecoverCount = shownRecoveries.filter((e) => e.status === 'to_recover').length;

  const toPay = useMemo(
    () => payments.filter((x) => x.payout.status === 'pending' && x.record.status !== 'cancelled'),
    [payments]
  );
  const paid = useMemo(
    () => payments
      .filter((x) => x.paidAmount > 0 || x.payout.status === 'paid')
      .sort((a, b) => new Date(b.payout.paidOn || 0) - new Date(a.payout.paidOn || 0)),
    [payments]
  );
  const sumOutstanding = (rows) => rows.reduce((a, x) => a + x.outstanding, 0);
  const sumPaid = (rows) => rows.reduce((a, x) => a + x.paidAmount, 0);
  // The server says where the rate came from; 'none' means no rate was found.
  const noAmountCount = toPay.filter((x) => x.record.rateSource === 'none').length;

  // Save a payment for one part of a commission. Errors (for example, the
  // channel partner already has an invoice for it) show inside the form.
  const savePayment = async ({ amount, date, method, reference }) => {
    const res = await channelPartnerAPI.markPayoutPaid(payTarget.record._id, payTarget.index, {
      amount, paidAt: date, method, reference,
    });
    setPayTarget(null);
    setNotice(res?.data?.alreadyPaid ? 'This part was already paid in full. Nothing new was saved.' : '');
    await loadAll(false);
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
      const res = await channelPartnerAPI.editSaleAttribution(editSale.saleId, {
        viaChannelPartner: editValue.viaChannelPartner,
        partners: validPartners.map((p) => ({
          channelPartner: p.channelPartner,
          agent: p.agent || null,
          sharePct: Number(p.sharePct) || 0,
        })),
      });
      await loadAll(false);
      setEditSale(null);
      (Array.isArray(res?.data?.warnings) ? res.data.warnings : []).forEach((w) => {
        if (w?.message) enqueueSnackbar(w.message, { variant: 'warning', autoHideDuration: 12000 });
      });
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
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{lines.second}</Typography>
        )}
        {record.rateUsed?.label && (
          <Typography
            variant="caption"
            color={record.rateSource === 'none' ? 'warning.main' : 'text.secondary'}
            sx={{ display: 'block' }}
          >
            {record.rateSource === 'none' ? record.rateUsed.label : `Commission: ${record.rateUsed.label}`}
          </Typography>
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
          no commission rate was found for the booking. Add a rule in Rules. Then choose Change channel partners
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
            <strong>{inr(sumOutstanding(toPay))}</strong> to pay in {toPay.length}{' '}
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
                {toPay.map(({ record, payout, index, paidAmount, outstanding }) => {
                  const billed = hasOpenBill(record);
                  return (
                    <TableRow key={`${record._id}-${index}`} hover>
                      {brokerCell(record)}
                      {bookingCell(record)}
                      {paymentCell(record, payout)}
                      <TableCell align="right">
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{inr(outstanding)}</Typography>
                        {paidAmount > 0 && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            Partly paid: {inr(paidAmount)} paid, {inr(outstanding)} outstanding
                          </Typography>
                        )}
                        {billed && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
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
                              onClick={() => { setNotice(''); setPayTarget({ record, payout, index, outstanding }); }}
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
            <strong>{inr(sumPaid(paid))}</strong> paid in {paid.length}{' '}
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
                  <TableCell align="right">Amount paid</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {paid.map(({ record, payout, index, paidAmount, outstanding }) => {
                  // How each payment on this part was made, when the server kept it.
                  const lines = (record.payments || []).filter((p) => p.payoutIndex === index);
                  return (
                    <TableRow key={`${record._id}-${index}`} hover>
                      {brokerCell(record)}
                      {bookingCell(record)}
                      {paymentCell(record, payout)}
                      <TableCell>
                        <Typography variant="body2">{payout.paidOn ? fmtDate(payout.paidOn) : 'Not set'}</Typography>
                        {lines.map((line, i) => (
                          <Typography key={i} variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            {[
                              lines.length > 1 ? fmtDate(line.paidOn) : '',
                              lines.length > 1 ? inr(line.amount) : '',
                              PAY_METHOD_LABEL[line.method] || '',
                              line.reference ? `Ref ${line.reference}` : '',
                            ].filter(Boolean).join(' · ')}
                          </Typography>
                        ))}
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{inr(paidAmount)}</Typography>
                        {outstanding > 0 && payout.status !== 'paid' && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            Partly paid: {inr(paidAmount)} paid, {inr(outstanding)} outstanding
                          </Typography>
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

  const payBooking = payTarget ? bookingLines(payTarget.record, buyerBySale).first : '';

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader title="Commission" subtitle="What you owe channel partners, what you have paid, what is to be recovered, and the rules." />

      <Tabs value={tab} onChange={(e, v) => setTab(v)} sx={{ mb: 2 }} variant="scrollable" scrollButtons="auto">
        <Tab value="topay" label={toPay.length ? `To pay (${toPay.length})` : 'To pay'} />
        <Tab value="paid" label="Paid" />
        <Tab value="recover" label={toRecoverCount ? `To recover (${toRecoverCount})` : 'To recover'} />
        {showBills && <Tab value="bills" label="Invoices" />}
        <Tab value="rules" label="Rules" />
      </Tabs>

      {error && tab !== 'rules' && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && (
        <Alert severity="info" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>
      )}

      {tab === 'rules' && <CommissionRulesPanel />}

      {tab !== 'rules' && loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      )}
      {tab === 'topay' && !loading && !error && renderToPay()}
      {tab === 'paid' && !loading && !error && renderPaid()}
      {tab === 'recover' && !loading && !error && (
        <Box>
          {brokerFilterField}
          <CommissionRecoveriesPanel recoveries={shownRecoveries} onChanged={() => loadAll(false)} />
        </Box>
      )}
      {tab === 'bills' && !loading && (
        <CommissionBillsPanel bills={bills} onChanged={() => loadAll(false)} />
      )}

      <CommissionPaymentDialog
        open={Boolean(payTarget)}
        title="Mark as paid"
        intro={payTarget
          ? `Commission paid to ${payTarget.record.channelPartner?.firmName || 'this channel partner'} (${payBooking}). Do this only after the money is sent. It cannot be changed back here.`
          : ''}
        outstanding={payTarget?.outstanding}
        saveLabel="Mark paid"
        fallbackError="We could not mark this payment as paid. Check your internet and try again."
        onSave={savePayment}
        onClose={() => setPayTarget(null)}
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
