// src/pages/payments/bankStatement/LineDialogs.js
// The questions asked about one deposit on a bank statement:
//   - ConfirmLineDialog: "Record this payment?" (names buyer, unit, amount and date)
//   - ChangeMatchDialog: choose another booking, optionally split across its instalments
//   - NotBuyerDialog:    mark the deposit as not a buyer payment (with an optional note)
// A payment is recorded only when the person presses the final "Record payment".
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, List, ListItemButton, ListItemText, Radio, RadioGroup, Stack, TextField, Typography,
} from '@mui/material';
import { bankStatementAPI } from '../../../services/api';
import { allocationText, dayText, reasonFrom, rupees } from './bankStatementHelpers';

const lineDay = (line) => dayText(line?.valueDate || line?.date);

const unitWords = (m) => [m?.unit, m?.projectName].filter(Boolean).join(', ');

/** One sentence naming the money, the buyer, the unit and the day. */
const recordQuestion = (line, m) =>
  `Record ${rupees(line?.amount)} from ${m?.buyerName || 'this buyer'}${unitWords(m) ? ` for ${unitWords(m)}` : ''}, received on ${lineDay(line)}?`;

// ---- Confirm ---------------------------------------------------------------------------

export const ConfirmLineDialog = ({ line, busy, onCancel, onConfirm }) => {
  const m = line?.match;
  return (
    <Dialog open={Boolean(line)} onClose={busy ? undefined : onCancel} maxWidth="sm" fullWidth>
      <DialogTitle>Record this payment?</DialogTitle>
      <DialogContent>
        <Typography sx={{ mb: 1.5 }}>{recordQuestion(line, m)}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {allocationText(m?.allocation)}.
        </Typography>
        <Typography variant="body2" color="text.secondary">
          It is recorded as a bank transfer on its value date{line?.reference ? `, with reference ${line.reference}` : ''}.
        </Typography>
        {(m?.warnings || []).map((w) => (
          <Alert key={w} severity="warning" sx={{ mt: 1.5 }}>{w}</Alert>
        ))}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={onConfirm} disabled={busy}>
          {busy ? 'Recording…' : 'Record payment'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ---- Not a buyer payment -----------------------------------------------------------------

export const NotBuyerDialog = ({ line, busy, onCancel, onConfirm }) => {
  const [note, setNote] = useState('');
  useEffect(() => { setNote(''); }, [line]);
  return (
    <Dialog open={Boolean(line)} onClose={busy ? undefined : onCancel} maxWidth="xs" fullWidth>
      <DialogTitle>Not a buyer payment</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>
          {rupees(line?.amount)} on {lineDay(line)} will be set aside and not matched to any buyer. You can put it back later.
        </Typography>
        <TextField
          fullWidth
          size="small"
          label="What is this money? (optional)"
          placeholder="For example: rent from shop 3"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          inputProps={{ maxLength: 300 }}
          disabled={busy}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={() => onConfirm(note.trim())} disabled={busy}>
          {busy ? 'Saving…' : 'Not a buyer payment'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ---- Change the match ------------------------------------------------------------------------

const toNumber = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Checks on a split; '' when it is fine. */
export const splitProblem = (installments, amounts, creditAmount) => {
  let sum = 0;
  for (const inst of installments) {
    const raw = amounts[inst.installmentId];
    if (raw === undefined || raw === '') continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return `Enter a proper amount for instalment ${inst.installmentNumber}.`;
    if (n > toNumber(inst.pending) + 0.001) {
      return `Instalment ${inst.installmentNumber} has only ${rupees(inst.pending)} due.`;
    }
    sum += n;
  }
  if (sum <= 0) return 'Enter an amount for at least one instalment.';
  if (sum > toNumber(creditAmount) + 0.001) return `The split adds up to more than this deposit (${rupees(creditAmount)}).`;
  return '';
};

export const ChangeMatchDialog = ({ statementId, line, canRecord, onClose, onSaved, onRecorded }) => {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [chosen, setChosen] = useState(null);
  const [mode, setMode] = useState('oldest');
  const [amounts, setAmounts] = useState({});
  const [step, setStep] = useState('pick');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Quick picks: the current match (unless it is out of reach) and the other suggestions.
  const quickPicks = useMemo(() => {
    const picks = [];
    const m = line?.match;
    if (m && !m.hidden && (m.saleId || m.paymentPlanId)) picks.push({ ...m, why: 'Current match' });
    (line?.alternatives || []).forEach((a) => {
      if (!picks.some((p) => p.saleId === a.saleId && p.paymentPlanId === a.paymentPlanId)) {
        picks.push({ ...a, why: 'Also possible' });
      }
    });
    return picks;
  }, [line]);

  useEffect(() => {
    const q = search.trim();
    if (chosen || q.length < 2) { setResults([]); setSearched(false); return undefined; }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await bankStatementAPI.searchBookings(q);
        setResults(res.data?.data?.bookings || []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
        setSearched(true);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [search, chosen]);

  const pick = (booking) => {
    setChosen(booking);
    setMode('oldest');
    setAmounts({});
    setError('');
    setStep('pick');
  };

  // A suggestion carries no instalments; look the booking up so a split is possible.
  const pickSuggestion = async (s) => {
    pick({ ...s, installments: null });
    const q = s.unit || s.buyerName;
    if (!q || String(q).trim().length < 2) { setChosen((c) => (c ? { ...c, installments: [] } : c)); return; }
    try {
      const res = await bankStatementAPI.searchBookings(String(q).trim());
      const found = (res.data?.data?.bookings || []).find(
        (b) => (s.saleId && b.saleId === s.saleId) || (s.paymentPlanId && b.paymentPlanId === s.paymentPlanId),
      );
      setChosen((c) => (c && c.saleId === s.saleId ? { ...c, ...(found || {}), installments: found?.installments || [] } : c));
    } catch {
      setChosen((c) => (c && c.saleId === s.saleId ? { ...c, installments: [] } : c));
    }
  };

  const open = Boolean(line);
  const credit = toNumber(line?.amount);
  const installments = (chosen?.installments || []).filter((i) => toNumber(i.pending) > 0);
  const canSplit = installments.length > 0;
  const problem = mode === 'split' ? splitProblem(installments, amounts, credit) : '';
  const placed = installments.reduce((sum, i) => sum + toNumber(amounts[i.installmentId]), 0);

  const splitBody = () => {
    const out = {};
    installments.forEach((i) => {
      const n = toNumber(amounts[i.installmentId]);
      if (n > 0) out[i.installmentId] = n;
    });
    return out;
  };

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const body = {};
      if (chosen.saleId) body.saleId = chosen.saleId;
      if (chosen.paymentPlanId) body.paymentPlanId = chosen.paymentPlanId;
      const res = await bankStatementAPI.changeMatch(statementId, line._id, body);
      onSaved(res);
    } catch (err) {
      setError(reasonFrom(err, 'We could not save this choice. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const record = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await bankStatementAPI.confirmLine(statementId, line._id, {
        paymentPlanId: chosen.paymentPlanId,
        allocation: mode === 'split' ? splitBody() : 'oldest',
      });
      onRecorded(res);
    } catch (err) {
      if (err?.response?.status === 409) { onRecorded(null, err); return; }
      setError(reasonFrom(err, 'We could not record this payment. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{step === 'confirm' ? 'Record this payment?' : 'Whose payment is this?'}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2, wordBreak: 'break-word' }}>
          {rupees(credit)} on {lineDay(line)} · {line?.narration}
        </Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {step === 'confirm' && chosen ? (
          <Box>
            <Typography sx={{ mb: 1.5 }}>{recordQuestion(line, chosen)}</Typography>
            {mode === 'split' ? (
              <Box sx={{ mb: 1 }}>
                {installments.filter((i) => toNumber(amounts[i.installmentId]) > 0).map((i) => (
                  <Typography key={i.installmentId} variant="body2">
                    Instalment {i.installmentNumber}{i.description ? ` (${i.description})` : ''} — {rupees(amounts[i.installmentId])}
                  </Typography>
                ))}
                {credit - placed > 0.001 && (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {rupees(credit - placed)} is not placed on an instalment.
                  </Typography>
                )}
              </Box>
            ) : (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Oldest unpaid instalments first.</Typography>
            )}
            <Typography variant="body2" color="text.secondary">
              It is recorded as a bank transfer on its value date{line?.reference ? `, with reference ${line.reference}` : ''}.
            </Typography>
          </Box>
        ) : !chosen ? (
          <Box>
            {quickPicks.length > 0 && (
              <>
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Suggestions</Typography>
                <List dense sx={{ mb: 1 }}>
                  {quickPicks.map((p) => (
                    <ListItemButton key={`${p.saleId}-${p.paymentPlanId}`} onClick={() => pickSuggestion(p)}>
                      <ListItemText
                        primary={`${p.buyerName || 'Buyer'} — ${unitWords(p) || 'booking'}`}
                        secondary={p.why}
                      />
                    </ListItemButton>
                  ))}
                </List>
              </>
            )}
            <TextField
              autoFocus
              fullWidth
              size="small"
              label="Find a booking"
              placeholder="Buyer name, unit number or phone"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              helperText="Type at least 2 letters. Only bookings with a payment plan are shown."
              InputProps={{ endAdornment: searching ? <CircularProgress size={16} /> : null }}
            />
            <List dense sx={{ maxHeight: 260, overflow: 'auto' }}>
              {results.map((b) => (
                <ListItemButton key={`${b.saleId}-${b.paymentPlanId}`} onClick={() => pick(b)}>
                  <ListItemText
                    primary={`${b.buyerName || 'Buyer'} — ${unitWords(b) || 'booking'}`}
                    secondary={b.outstanding !== undefined ? `${rupees(b.outstanding)} still to pay` : undefined}
                  />
                </ListItemButton>
              ))}
              {searched && !searching && results.length === 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ p: 1 }}>
                  No booking matches. Try the unit number or the buyer's phone.
                </Typography>
              )}
            </List>
          </Box>
        ) : (
          <Stack spacing={2}>
            <Box>
              <Chip
                color="info"
                label={`${chosen.buyerName || 'Buyer'} — ${unitWords(chosen) || 'booking'}`}
                onDelete={busy ? undefined : () => pick(null)}
              />
              {chosen.outstanding !== undefined && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                  {rupees(chosen.outstanding)} still to pay on this booking.
                </Typography>
              )}
            </Box>

            <RadioGroup value={mode} onChange={(e) => { setMode(e.target.value); setError(''); }}>
              <FormControlLabel value="oldest" control={<Radio size="small" />} label="Oldest unpaid instalments first" disabled={busy} />
              <FormControlLabel
                value="split"
                control={<Radio size="small" />}
                label="Split it across instalments myself"
                disabled={busy || !canSplit}
              />
            </RadioGroup>
            {chosen.installments === null && (
              <Typography variant="caption" color="text.secondary">Looking up the instalments…</Typography>
            )}

            {mode === 'split' && (
              <Stack spacing={1.25}>
                {installments.map((i) => (
                  <Stack key={i.installmentId} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600}>
                        Instalment {i.installmentNumber}{i.description ? ` · ${i.description}` : ''}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {rupees(i.pending)} due{i.dueDate ? ` on ${dayText(i.dueDate)}` : ''}{i.status === 'overdue' ? ' · overdue' : ''}
                      </Typography>
                    </Box>
                    <TextField
                      size="small"
                      type="number"
                      label="Amount (₹)"
                      value={amounts[i.installmentId] ?? ''}
                      onChange={(e) => setAmounts((a) => ({ ...a, [i.installmentId]: e.target.value }))}
                      inputProps={{ min: 0, step: '0.01', 'aria-label': `Amount for instalment ${i.installmentNumber}` }}
                      sx={{ width: { xs: '100%', sm: 170 } }}
                      disabled={busy}
                    />
                  </Stack>
                ))}
                <Typography variant="body2" color="text.secondary">
                  Placed {rupees(placed)} of {rupees(credit)}.
                </Typography>
                {problem && <Alert severity="warning">{problem}</Alert>}
              </Stack>
            )}

            {mode === 'split' && (
              <Typography variant="caption" color="text.secondary">
                A split is used only when you record the payment now.
              </Typography>
            )}
            {!canRecord && (
              <Typography variant="caption" color="text.secondary">
                You can save the buyer, but recording a payment needs the 'Record payments' permission.
              </Typography>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
        {step === 'confirm' ? (
          <>
            <Button onClick={() => setStep('pick')} disabled={busy}>Back</Button>
            <Button variant="contained" onClick={record} disabled={busy}>
              {busy ? 'Recording…' : 'Record payment'}
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onClose} disabled={busy}>Cancel</Button>
            {chosen && (
              <Button variant="outlined" onClick={save} disabled={busy || mode === 'split'}>
                {busy ? 'Saving…' : 'Save this buyer'}
              </Button>
            )}
            {chosen && canRecord && (
              <Button
                variant="contained"
                onClick={() => { setError(''); setStep('confirm'); }}
                disabled={busy || !chosen.paymentPlanId || Boolean(problem)}
              >
                Record now
              </Button>
            )}
          </>
        )}
      </DialogActions>
    </Dialog>
  );
};
