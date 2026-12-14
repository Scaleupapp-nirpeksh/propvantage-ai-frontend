// File: src/pages/payments/PaymentEntryForm.js
// The one form for entering money a customer has paid. Used by the "Record payment"
// page (/payments/record) and by the payment plan page.
//
// Saves with POST /payments/transactions:
//   { sale, amount, paymentDate, paymentMethod, paymentReference?, notes?, allocation? }
// With no `allocation` the server fills the oldest unpaid instalments first.
// `allocation` ({ <instalment id>: amount }) is sent only when the person
// chooses the instalments themselves.

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Box,
  Stack,
  Typography,
  Button,
  TextField,
  MenuItem,
  Alert,
  CircularProgress,
  InputAdornment,
  Autocomplete,
  Collapse,
  Link,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';

import { paymentAPI, salesAPI } from '../../services/api';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { serverReason } from '../../utils/plainError';
import { clearWhoOwes } from './whoOwesData';
import { recordPaymentConfirmingDuplicates } from './duplicatePayment';
import ConfirmDialog from '../../components/common/ConfirmDialog';

// Values are the ones the server accepts for paymentMethod.
export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash', referenceLabel: '' },
  { value: 'cheque', label: 'Cheque', referenceLabel: 'Cheque number' },
  { value: 'bank_transfer', label: 'Bank transfer (NEFT, RTGS, IMPS)', referenceLabel: 'UTR number' },
  { value: 'online_payment', label: 'UPI or online', referenceLabel: 'UPI or payment reference number' },
  { value: 'card_payment', label: 'Card', referenceLabel: 'Card slip number' },
  { value: 'demand_draft', label: 'Demand draft', referenceLabel: 'Demand draft number' },
  { value: 'home_loan', label: 'Home loan (paid by the bank)', referenceLabel: 'Bank reference number' },
];

// The server fills instalments with these statuses, oldest due date first.
const UNPAID_STATUSES = ['pending', 'due', 'overdue', 'partially_paid'];

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const round2 = (value) => Math.round(value * 100) / 100;

const amountLeft = (inst) =>
  inst?.pendingAmount === undefined || inst?.pendingAmount === null
    ? Math.max(0, num(inst?.currentAmount) - num(inst?.paidAmount))
    : Math.max(0, num(inst.pendingAmount));

const buyerName = (lead) =>
  [lead?.firstName, lead?.lastName].filter(Boolean).join(' ').trim() || 'Name not set';

const flatOf = (sale) => sale?.unit?.unitNumber || '';

const bookingLine = (sale) =>
  [buyerName(sale?.lead), sale?.project?.name, flatOf(sale) ? `Unit ${flatOf(sale)}` : '']
    .filter(Boolean)
    .join(' · ');

const joinWords = (items) => {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
};

/**
 * Unpaid instalments in the order the server fills them.
 */
export const unpaidInOrder = (installments) =>
  (Array.isArray(installments) ? installments : [])
    .filter((inst) => UNPAID_STATUSES.includes(inst.status) && amountLeft(inst) > 0)
    .sort(
      (a, b) =>
        new Date(a.currentDueDate) - new Date(b.currentDueDate) ||
        num(a.installmentNumber) - num(b.installmentNumber)
    );

/**
 * Oldest-first split of an amount across unpaid instalments.
 * @returns {{ parts: Array<{ inst: object, amount: number, full: boolean }>, extra: number }}
 */
export const splitOldestFirst = (unpaid, amount) => {
  let left = round2(num(amount));
  const parts = [];
  unpaid.forEach((inst) => {
    if (left <= 0) return;
    const owed = amountLeft(inst);
    const give = round2(Math.min(left, owed));
    if (give > 0) {
      parts.push({ inst, amount: give, full: give >= owed });
      left = round2(left - give);
    }
  });
  return { parts, extra: Math.max(0, left) };
};

/**
 * "This pays instalment 3 and part of instalment 4."
 */
export const coverageSentence = (parts) => {
  const full = parts.filter((p) => p.full).map((p) => p.inst.installmentNumber);
  const part = parts.filter((p) => !p.full).map((p) => p.inst.installmentNumber);
  const pieces = [];
  if (full.length) pieces.push(`${full.length > 1 ? 'instalments' : 'instalment'} ${joinWords(full)}`);
  if (part.length) pieces.push(`part of ${part.length > 1 ? 'instalments' : 'instalment'} ${joinWords(part)}`);
  if (!pieces.length) return '';
  return `This pays ${pieces.join(' and ')}.`;
};

const PaymentEntryForm = ({
  saleId: knownSaleId,
  sale: knownSale,
  installments: knownInstallments,
  onSaved,
  onCancel,
}) => {
  // ── Booking (buyer) ────────────────────────────────────────────────────────
  const [booking, setBooking] = useState(knownSale || null);
  const [bookingLoading, setBookingLoading] = useState(Boolean(knownSaleId && !knownSale));
  const [bookingError, setBookingError] = useState('');

  const [options, setOptions] = useState([]);
  const [searching, setSearching] = useState(false);
  const searchTimer = useRef(null);
  const searchCount = useRef(0);

  // ── Instalments of the chosen booking ──────────────────────────────────────
  const [installments, setInstallments] = useState(knownInstallments || []);
  const [planState, setPlanState] = useState(knownInstallments ? 'ready' : 'idle'); // idle | loading | ready | missing | failed

  // ── The payment ────────────────────────────────────────────────────────────
  const [amountText, setAmountText] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date());
  const [method, setMethod] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [showMore, setShowMore] = useState(false);
  const [manual, setManual] = useState(false);
  const [manualAmounts, setManualAmounts] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  // "Record it again?" when the server thinks this payment is already recorded.
  const [duplicateAsk, setDuplicateAsk] = useState(null); // { question, answer(yes) }

  const saleId = knownSaleId || booking?._id || null;

  // Known booking, not handed in: load it so the customer's name can be shown.
  useEffect(() => {
    if (!knownSaleId || knownSale) return undefined;
    let cancelled = false;
    setBookingLoading(true);
    setBookingError('');
    salesAPI
      .getSale(knownSaleId)
      .then((res) => {
        if (cancelled) return;
        const sale = res.data?.data;
        if (sale) setBooking(sale);
        else setBookingError('We could not find this booking.');
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Error loading booking:', err);
        setBookingError('We could not open this booking. Check your internet and try again.');
      })
      .finally(() => {
        if (!cancelled) setBookingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [knownSaleId, knownSale]);

  // Keep in step when the page hands in fresh data.
  useEffect(() => {
    if (knownSale) setBooking(knownSale);
  }, [knownSale]);

  useEffect(() => {
    if (knownInstallments) {
      setInstallments(knownInstallments);
      setPlanState('ready');
    }
  }, [knownInstallments]);

  // Load the instalments of the chosen booking.
  useEffect(() => {
    if (knownInstallments) return undefined;
    if (!saleId) {
      setInstallments([]);
      setPlanState('idle');
      return undefined;
    }
    let cancelled = false;
    setPlanState('loading');
    paymentAPI
      .getPaymentPlanDetails(saleId)
      .then((res) => {
        if (cancelled) return;
        setInstallments(res.data?.data?.installments || []);
        setPlanState('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setInstallments([]);
        if (err?.response?.status === 404) {
          setPlanState('missing');
        } else {
          console.error('Error loading instalments:', err);
          setPlanState('failed');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [saleId, knownInstallments]);

  // ── Customer search (the server matches name, phone, unit and project) ────────
  const runSearch = (text) => {
    const mine = ++searchCount.current;
    setSearching(true);
    salesAPI
      .getSales({
        search: text,
        status: 'Booked,Agreement Signed,Registered',
        limit: 20,
        sortBy: 'bookingDate',
        sortOrder: 'desc',
      })
      .then((res) => {
        if (mine !== searchCount.current) return;
        setOptions(Array.isArray(res.data?.data) ? res.data.data : []);
      })
      .catch((err) => {
        if (mine !== searchCount.current) return;
        console.error('Error searching bookings:', err);
        setOptions([]);
      })
      .finally(() => {
        if (mine === searchCount.current) setSearching(false);
      });
  };

  useEffect(() => {
    if (!knownSaleId) runSearch('');
    return () => clearTimeout(searchTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [knownSaleId]);

  const handleSearchInput = (event, value, reason) => {
    if (reason !== 'input') return;
    clearTimeout(searchTimer.current);
    const text = value.trim();
    if (text.length === 1) return;
    searchTimer.current = setTimeout(() => runSearch(text), 300);
  };

  const handlePickBooking = (event, sale) => {
    setBooking(sale);
    setManual(false);
    setManualAmounts({});
    setSaveError('');
  };

  // ── What the amount covers ─────────────────────────────────────────────────
  const amount = round2(num(amountText));
  const unpaid = useMemo(() => unpaidInOrder(installments), [installments]);
  const totalOwed = useMemo(() => round2(unpaid.reduce((sum, inst) => sum + amountLeft(inst), 0)), [unpaid]);
  const autoSplit = useMemo(() => splitOldestFirst(unpaid, amount), [unpaid, amount]);

  const manualTotal = round2(unpaid.reduce((sum, inst) => sum + num(manualAmounts[inst._id]), 0));
  const manualLeft = round2(amount - manualTotal);
  const manualTooMuch = unpaid.some((inst) => num(manualAmounts[inst._id]) > amountLeft(inst) + 0.001);
  const manualNegative = unpaid.some((inst) => num(manualAmounts[inst._id]) < 0);
  const manualAllFull = unpaid.every((inst) => num(manualAmounts[inst._id]) >= amountLeft(inst) - 0.001);
  const manualOk =
    !manualTooMuch &&
    !manualNegative &&
    manualTotal > 0 &&
    (Math.abs(manualLeft) < 0.005 || (manualLeft > 0 && manualAllFull));

  const startManual = () => {
    const filled = {};
    autoSplit.parts.forEach((p) => {
      filled[p.inst._id] = String(p.amount);
    });
    setManualAmounts(filled);
    setManual(true);
  };

  const methodConfig = PAYMENT_METHODS.find((m) => m.value === method);
  const needsReference = Boolean(methodConfig?.referenceLabel);
  const dateOk = paymentDate instanceof Date && !Number.isNaN(paymentDate.getTime()) && paymentDate <= new Date();

  const canSave =
    Boolean(saleId) &&
    planState === 'ready' &&
    amount > 0 &&
    dateOk &&
    Boolean(method) &&
    (!needsReference || reference.trim().length > 0) &&
    (!manual || manualOk) &&
    !saving;

  const handleSave = async () => {
    if (!canSave) return;
    const body = {
      sale: saleId,
      amount,
      paymentDate,
      paymentMethod: method,
    };
    if (needsReference && reference.trim()) body.paymentReference = reference.trim();
    if (notes.trim()) body.notes = notes.trim();
    if (manual) {
      const allocation = {};
      unpaid.forEach((inst) => {
        const give = round2(num(manualAmounts[inst._id]));
        if (give > 0) allocation[inst._id] = give;
      });
      body.allocation = allocation;
    }

    try {
      setSaving(true);
      setSaveError('');
      const askAgain = (question) => new Promise((resolve) => {
        setDuplicateAsk({ question, answer: (yes) => { setDuplicateAsk(null); resolve(yes); } });
      });
      const response = await recordPaymentConfirmingDuplicates(paymentAPI.recordPayment, body, askAgain);
      if (!response) return; // the person chose not to record it again
      clearWhoOwes();
      if (onSaved) onSaved(response.data?.data, saleId);
    } catch (err) {
      console.error('Error saving payment:', err);
      setSaveError(serverReason(err, 'We could not save this payment. Check your internet and try again.'));
    } finally {
      setSaving(false);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  if (bookingLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
        <CircularProgress size={32} />
      </Box>
    );
  }

  if (bookingError) {
    return (
      <Stack spacing={2}>
        <Alert severity="error">{bookingError}</Alert>
        {onCancel && (
          <Box>
            <Button onClick={onCancel}>Back</Button>
          </Box>
        )}
      </Stack>
    );
  }

  const nextUnpaid = unpaid[0];

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <Stack spacing={2.5}>
        {/* Customer */}
        {knownSaleId ? (
          <Box>
            <Typography variant="caption" color="text.secondary">Customer</Typography>
            <Typography variant="subtitle1" fontWeight={600}>{bookingLine(booking)}</Typography>
          </Box>
        ) : (
          <Autocomplete
            fullWidth
            options={options}
            value={booking}
            loading={searching}
            filterOptions={(list) => list}
            isOptionEqualToValue={(option, value) => option._id === value._id}
            getOptionLabel={(sale) => bookingLine(sale)}
            noOptionsText="No booking found. Check the spelling."
            loadingText="Searching..."
            onInputChange={handleSearchInput}
            onChange={handlePickBooking}
            renderOption={(props, sale) => (
              <Box component="li" {...props} key={sale._id}>
                <Box>
                  <Typography variant="body2" fontWeight={600}>{buyerName(sale.lead)}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {[sale.project?.name, flatOf(sale) ? `Unit ${flatOf(sale)}` : '', sale.lead?.phone]
                      .filter(Boolean)
                      .join(' · ')}
                  </Typography>
                </Box>
              </Box>
            )}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Customer"
                placeholder="Type a name, phone or unit no."
                autoFocus
                InputProps={{
                  ...params.InputProps,
                  endAdornment: (
                    <>
                      {searching ? <CircularProgress color="inherit" size={18} /> : null}
                      {params.InputProps.endAdornment}
                    </>
                  ),
                }}
              />
            )}
          />
        )}

        {/* State of the customer's payment plan */}
        {saleId && planState === 'loading' && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <CircularProgress size={16} />
            <Typography variant="body2" color="text.secondary">Getting the instalments...</Typography>
          </Box>
        )}
        {saleId && planState === 'missing' && (
          <Alert
            severity="warning"
            action={
              <Button color="inherit" size="small" component={RouterLink} to={`/payments/plans/${saleId}`}>
                Add payment plan
              </Button>
            }
          >
            This booking has no payment plan yet. Add a payment plan first, then enter the payment.
          </Alert>
        )}
        {saleId && planState === 'failed' && (
          <Alert severity="error">
            We could not get the instalments for this booking. Check your internet and try again.
          </Alert>
        )}
        {saleId && planState === 'ready' && (
          <Typography variant="body2" color="text.secondary">
            {unpaid.length > 0
              ? `Outstanding: ${formatCurrency(totalOwed)} in ${unpaid.length} ${unpaid.length === 1 ? 'instalment' : 'instalments'}.`
              : 'All instalments are paid.'}
          </Typography>
        )}

        {/* Amount, date, how paid */}
        <TextField
          fullWidth
          required
          label="Amount received"
          type="number"
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
          inputProps={{ min: 0, step: 'any', inputMode: 'decimal' }}
          InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
          helperText={
            planState === 'ready' && nextUnpaid && !amountText ? (
              <Link
                component="button"
                type="button"
                underline="hover"
                onClick={() => setAmountText(String(amountLeft(nextUnpaid)))}
              >
                {`Use ${formatCurrency(amountLeft(nextUnpaid))} (instalment ${nextUnpaid.installmentNumber})`}
              </Link>
            ) : undefined
          }
        />

        <DatePicker
          label="Date received"
          value={paymentDate}
          onChange={(date) => setPaymentDate(date)}
          format="dd/MM/yyyy"
          disableFuture
          slotProps={{
            textField: {
              fullWidth: true,
              required: true,
              helperText: paymentDate && !dateOk ? 'Choose today or an earlier date.' : undefined,
            },
          }}
        />

        <TextField
          select
          fullWidth
          required
          label="How it was paid"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
        >
          {PAYMENT_METHODS.map((m) => (
            <MenuItem key={m.value} value={m.value}>{m.label}</MenuItem>
          ))}
        </TextField>

        {needsReference && (
          <TextField
            fullWidth
            required
            label={methodConfig.referenceLabel}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        )}

        {/* What this payment covers */}
        {planState === 'ready' && amount > 0 && !manual && (
          <Alert severity={autoSplit.extra > 0 ? 'warning' : 'info'} icon={false}>
            <Typography variant="body2">
              {autoSplit.parts.length > 0
                ? coverageSentence(autoSplit.parts)
                : 'All instalments are already paid.'}
              {autoSplit.extra > 0 &&
                ` This is ${formatCurrency(autoSplit.extra)} more than the outstanding amount. Check the amount.`}
            </Typography>
            {unpaid.length > 1 && (
              <Link component="button" type="button" variant="body2" onClick={startManual} sx={{ mt: 0.5 }}>
                Choose instalments myself
              </Link>
            )}
          </Alert>
        )}

        {planState === 'ready' && manual && (
          <Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, flexWrap: 'wrap', mb: 1 }}>
              <Typography variant="subtitle2">Which instalments this pays</Typography>
              <Link component="button" type="button" variant="body2" onClick={() => setManual(false)}>
                Fill the oldest instalments first
              </Link>
            </Box>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Instalment</TableCell>
                    <TableCell>Due date</TableCell>
                    <TableCell align="right">Outstanding</TableCell>
                    <TableCell align="right">From this payment</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {unpaid.map((inst) => {
                    const over = num(manualAmounts[inst._id]) > amountLeft(inst) + 0.001;
                    return (
                      <TableRow key={inst._id}>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>Instalment {inst.installmentNumber}</Typography>
                          {inst.description && (
                            <Typography variant="caption" color="text.secondary">{inst.description}</Typography>
                          )}
                        </TableCell>
                        <TableCell>{formatDate(inst.currentDueDate, { format: 'medium' })}</TableCell>
                        <TableCell align="right">{formatCurrency(amountLeft(inst))}</TableCell>
                        <TableCell align="right" sx={{ width: 170 }}>
                          <TextField
                            size="small"
                            type="number"
                            value={manualAmounts[inst._id] ?? ''}
                            onChange={(e) => setManualAmounts((prev) => ({ ...prev, [inst._id]: e.target.value }))}
                            error={over}
                            helperText={over ? 'More than the outstanding amount' : undefined}
                            inputProps={{ min: 0, step: 'any', 'aria-label': `Amount for instalment ${inst.installmentNumber}` }}
                            InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            {amount > 0 && manualLeft > 0.005 && (
              <Typography variant="body2" color={manualAllFull ? 'text.secondary' : 'warning.main'} sx={{ mt: 1 }}>
                {manualAllFull
                  ? `${formatCurrency(manualLeft)} is more than the outstanding amount. Check the amount.`
                  : `${formatCurrency(manualLeft)} is not given to any instalment yet.`}
              </Typography>
            )}
            {amount > 0 && manualLeft < -0.005 && (
              <Typography variant="body2" color="error" sx={{ mt: 1 }}>
                {`The instalments add up to ${formatCurrency(-manualLeft)} more than the amount received.`}
              </Typography>
            )}
          </Box>
        )}

        {/* Optional */}
        <Box>
          <Link component="button" type="button" variant="body2" onClick={() => setShowMore((open) => !open)}>
            {showMore ? 'Hide more details' : 'More details'}
          </Link>
          <Collapse in={showMore} unmountOnExit>
            <TextField
              fullWidth
              multiline
              minRows={2}
              label="Notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              sx={{ mt: 2 }}
            />
          </Collapse>
        </Box>

        {saveError && <Alert severity="error">{saveError}</Alert>}

        <ConfirmDialog
          open={Boolean(duplicateAsk)}
          title="Already recorded?"
          message={duplicateAsk?.question || ''}
          confirmLabel="Record it again"
          cancelLabel="Don't record"
          variant="warning"
          onConfirm={() => duplicateAsk?.answer(true)}
          onCancel={() => duplicateAsk?.answer(false)}
        />

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
          {onCancel && (
            <Button onClick={onCancel} disabled={saving}>Cancel</Button>
          )}
          <Button variant="contained" onClick={handleSave} disabled={!canSave}>
            {saving ? <CircularProgress size={20} color="inherit" /> : 'Save payment'}
          </Button>
        </Box>
      </Stack>
    </LocalizationProvider>
  );
};

export default PaymentEntryForm;
