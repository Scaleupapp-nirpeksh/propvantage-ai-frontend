// src/pages/payments/bankStatement/BankStatementReviewPage.js
// /payments/bank-statements/:id — every deposit on one statement, with the buyer we
// think it is from. A person confirms each one (or all the Sure ones together);
// nothing is recorded without that press.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid,
  Paper, Stack, Tab, Tabs, Typography,
} from '@mui/material';
import { ArrowBack, CheckCircleOutline, DoneAll, LockOutlined } from '@mui/icons-material';
import { useSnackbar } from 'notistack';

import { useAuth } from '../../../context/AuthContext';
import { bankStatementAPI } from '../../../services/api';
import { PageHeader } from '../../../components/common';
import StatementTotals from './StatementTotals';
import { ChangeMatchDialog, ConfirmLineDialog, NotBuyerDialog } from './LineDialogs';
import {
  CONFIDENCE, NO_RECORD_WORDS, STATE_WORDS, TABS, accessFor, allocationText, dayText, periodText, plural,
  reasonFrom, rupees, whenText,
} from './bankStatementHelpers';

const EMPTY_WORDS = {
  to_review: 'Nothing is waiting for you on this statement.',
  sure: 'No Sure matches are waiting.',
  recorded: 'Nothing has been recorded from this statement yet.',
  left_over: 'Nothing is left over.',
  all: 'This statement has no deposits.',
};

const statementLine = (s) => [
  s.bankName,
  s.accountLast4 ? `account ending ${s.accountLast4}` : '',
  periodText(s),
  s.projectName,
].filter((x) => x && x !== '—').join(' · ');

/** "Already in PropVantage as receipt TXN-1 for Rohan Shah (₹5,00,000 on 2 Dec 2026)." */
const alreadyText = (a) => {
  let text = 'Already in PropVantage';
  if (a.transactionNumber) text += ` as receipt ${a.transactionNumber}`;
  if (a.buyerName) text += ` for ${a.buyerName}`;
  if (a.amount !== undefined && a.amount !== null) {
    text += ` (${rupees(a.amount)}${a.paymentDate ? ` on ${dayText(a.paymentDate)}` : ''})`;
  }
  return `${text}.`;
};

// ---- What we know about one deposit ----------------------------------------------------

const MatchDetails = ({ line }) => {
  const m = line.match;
  const conf = CONFIDENCE[line.confidence] || CONFIDENCE.none;
  const stateWords = STATE_WORDS[line.state];

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
        {stateWords && <Chip size="small" color={stateWords.color} label={stateWords.label} />}
        {line.state === 'to_review' && <Chip size="small" color={conf.color} variant={conf.variant} label={conf.label} />}
      </Stack>

      {line.state === 'recorded' && line.recorded && (
        <Typography variant="body2">
          Recorded{line.recorded.transactionNumber ? ` · receipt ${line.recorded.transactionNumber}` : ''}
          {line.recorded.recordedBy ? ` · by ${line.recorded.recordedBy}` : ''}
          {line.recorded.recordedAt ? ` on ${whenText(line.recorded.recordedAt)}` : ''}
        </Typography>
      )}

      {line.state === 'already_recorded' && line.alreadyRecorded && (
        <Box>
          <Typography variant="body2">{alreadyText(line.alreadyRecorded)}</Typography>
          {line.alreadyRecorded.why && (
            <Typography variant="body2" color="text.secondary">{line.alreadyRecorded.why}</Typography>
          )}
        </Box>
      )}

      {line.state === 'not_buyer' && (
        <Typography variant="body2" color="text.secondary">
          {line.note ? `“${line.note}”` : 'Set aside.'}
          {line.handledBy ? ` · ${line.handledBy}` : ''}{line.handledAt ? ` on ${whenText(line.handledAt)}` : ''}
        </Typography>
      )}

      {line.state === 'failed' && line.message && (
        <Alert severity="error" sx={{ py: 0 }}>{line.message}</Alert>
      )}

      {m && m.hidden && (
        <Stack direction="row" spacing={0.75} alignItems="center">
          <LockOutlined fontSize="small" color="action" />
          <Typography variant="body2" color="text.secondary">A booking in a project you do not have access to</Typography>
        </Stack>
      )}

      {m && !m.hidden && (
        <Box>
          <Typography variant="body1" fontWeight={700}>{m.buyerName}</Typography>
          <Typography variant="body2" color="text.secondary">
            {[m.unit, m.projectName].filter(Boolean).join(' · ')}
            {m.outstanding !== undefined && m.outstanding !== null ? ` · ${rupees(m.outstanding)} still to pay` : ''}
          </Typography>
        </Box>
      )}

      {!m && line.state === 'to_review' && (
        <Typography variant="body2" color="text.secondary">
          {line.message || 'We could not find which buyer this is from.'}
        </Typography>
      )}

      {m && !m.hidden && (m.reasons || []).length > 0 && (
        <Box component="ul" sx={{ m: 0, pl: 0, listStyle: 'none' }}>
          {m.reasons.map((r) => (
            <Box component="li" key={r} sx={{ display: 'flex', gap: 0.75, alignItems: 'flex-start' }}>
              <CheckCircleOutline sx={{ fontSize: 16, mt: '2px', color: 'success.main' }} />
              <Typography variant="body2">{r}</Typography>
            </Box>
          ))}
        </Box>
      )}

      {m && !m.hidden && (m.warnings || []).map((w) => (
        <Alert key={w} severity="warning" sx={{ py: 0 }}>{w}</Alert>
      ))}

      {m && !m.hidden && line.state === 'to_review' && (
        <Typography variant="body2" color="text.secondary">{allocationText(m.allocation)}</Typography>
      )}

      {line.state === 'to_review' && (line.alternatives || []).length > 0 && (
        <Typography variant="caption" color="text.secondary">
          Also possible: {line.alternatives.map((a) => [a.buyerName, a.unit].filter(Boolean).join(' ')).join('; ')}
        </Typography>
      )}
    </Stack>
  );
};

// ---- The page -------------------------------------------------------------------------

const BankStatementReviewPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { enqueueSnackbar } = useSnackbar();
  const { canUse, canRecord } = accessFor(useAuth());

  const [tab, setTab] = useState('to_review');
  const [statement, setStatement] = useState(null);
  const [lines, setLines] = useState([]);
  const [undoNote, setUndoNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState(location.state?.notice || '');
  const [pageMessage, setPageMessage] = useState(null);

  const [busyLine, setBusyLine] = useState('');
  const [confirming, setConfirming] = useState(null);
  const [changing, setChanging] = useState(null);
  const [settingAside, setSettingAside] = useState(null);
  const [askAll, setAskAll] = useState(null); // { count, total } exactly as shown in the question
  const [allBusy, setAllBusy] = useState(false);

  const requestNo = useRef(0);

  const load = useCallback(async () => {
    const mine = ++requestNo.current;
    setLoading(true);
    try {
      const res = await bankStatementAPI.get(id, { show: tab });
      if (mine !== requestNo.current) return;
      const d = res.data?.data || {};
      setStatement(d.statement || null);
      setLines(d.lines || []);
      setUndoNote(d.undoNote || '');
      setLoadError('');
    } catch (err) {
      if (mine !== requestNo.current) return;
      setLoadError(
        err?.response?.status === 404
          ? 'We could not find this statement. It may have been removed.'
          : reasonFrom(err, 'We could not open this statement. Check your internet and try again.'),
      );
    } finally {
      if (mine === requestNo.current) setLoading(false);
    }
  }, [id, tab]);

  useEffect(() => { if (canUse) load(); }, [canUse, load]);

  if (!canUse) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">You are not allowed to match bank statements. Ask your admin.</Alert>
      </Box>
    );
  }

  /** Put the server's fresh line and totals on screen. */
  const applyResult = (res) => {
    const d = res?.data?.data || {};
    if (d.statement) setStatement(d.statement);
    if (d.line) setLines((ls) => ls.map((l) => (l._id === d.line._id ? d.line : l)));
    return d;
  };

  const recordedMessage = (d) => {
    const no = d?.line?.recorded?.transactionNumber;
    return no ? `Recorded. Receipt ${no}.` : 'Recorded.';
  };

  // A 409 on a confirm means it is already recorded: treat it as done and reload.
  const alreadyDone = (err) => {
    setPageMessage({ severity: 'info', text: reasonFrom(err, 'This payment is already recorded.') });
    load();
  };

  const confirmOne = async () => {
    const line = confirming;
    setBusyLine(line._id);
    try {
      const res = await bankStatementAPI.confirmLine(id, line._id);
      const d = applyResult(res);
      enqueueSnackbar(recordedMessage(d), { variant: 'success' });
    } catch (err) {
      if (err?.response?.status === 409) alreadyDone(err);
      else enqueueSnackbar(reasonFrom(err, 'We could not record this payment. Try again.'), { variant: 'error' });
    } finally {
      setBusyLine('');
      setConfirming(null);
    }
  };

  const setAside = async (note) => {
    const line = settingAside;
    setBusyLine(line._id);
    try {
      const res = await bankStatementAPI.notBuyer(id, line._id, note ? { note } : {});
      applyResult(res);
      enqueueSnackbar('Marked as not a buyer payment.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(reasonFrom(err, 'We could not save this. Try again.'), { variant: 'error' });
    } finally {
      setBusyLine('');
      setSettingAside(null);
    }
  };

  const putBack = async (line) => {
    setBusyLine(line._id);
    try {
      const res = await bankStatementAPI.reopen(id, line._id);
      applyResult(res);
      enqueueSnackbar('Put back for review.', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(reasonFrom(err, 'We could not put this back. Try again.'), { variant: 'error' });
    } finally {
      setBusyLine('');
    }
  };

  const confirmAllSure = async () => {
    const asked = askAll;
    setAllBusy(true);
    try {
      const res = await bankStatementAPI.confirmSure(id, { count: asked.count, total: asked.total });
      const d = res.data?.data || {};
      if (d.statement) setStatement(d.statement);
      const failed = d.failed || [];
      const recorded = Number(d.recorded) || 0;
      if (failed.length > 0) {
        setPageMessage({
          severity: 'warning',
          text: `Recorded ${plural(recorded, 'payment', 'payments')}. ${plural(failed.length, 'payment', 'payments')} could not be recorded: ${failed.map((f) => f.message).filter(Boolean).join(' ')}`,
        });
      } else {
        enqueueSnackbar(`Recorded ${plural(recorded, 'payment', 'payments')}.`, { variant: 'success' });
      }
    } catch (err) {
      setPageMessage({
        severity: 'warning',
        text: reasonFrom(err, err?.response?.status === 409
          ? 'The list changed since you looked. Please check it again.'
          : 'We could not record these payments. Try again.'),
      });
    } finally {
      setAllBusy(false);
      setAskAll(null);
      load();
    }
  };

  const sure = statement?.summary?.sure || { count: 0, total: 0 };
  const sureCount = Number(sure.count) || 0;

  const actionsFor = (line) => {
    const busy = Boolean(busyLine) || allBusy;
    if (line.state === 'not_buyer' || line.state === 'failed') {
      return (
        <Button size="small" variant="outlined" onClick={() => putBack(line)} disabled={busy}>
          {busyLine === line._id ? 'Putting back…' : 'Put back'}
        </Button>
      );
    }
    if (line.state !== 'to_review') return null;
    const m = line.match;
    const canConfirm = canRecord && m && !m.hidden;
    return (
      <>
        {canConfirm && (
          <Button size="small" variant="contained" onClick={() => setConfirming(line)} disabled={busy}>
            Confirm
          </Button>
        )}
        <Button size="small" variant="outlined" onClick={() => setChanging(line)} disabled={busy}>
          Change
        </Button>
        <Button size="small" color="inherit" onClick={() => setSettingAside(line)} disabled={busy}>
          Not a buyer payment
        </Button>
      </>
    );
  };

  return (
    <Box sx={{ width: '100%', p: { xs: 2, md: 3 } }}>
      <PageHeader
        title={statement?.fileName || 'Bank statement'}
        subtitle={statement ? statementLine(statement) : 'Match a bank statement'}
        actions={
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button startIcon={<ArrowBack />} onClick={() => navigate('/payments/bank-statements')}>
              All statements
            </Button>
            {canRecord && sureCount > 0 && (
              <Button
                variant="contained"
                color="success"
                startIcon={<DoneAll />}
                onClick={() => setAskAll({ count: sureCount, total: Number(sure.total) || 0 })}
                disabled={allBusy || Boolean(busyLine)}
              >
                Confirm all Sure ones
              </Button>
            )}
          </Stack>
        }
      />

      {notice && <Alert severity="info" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}
      {pageMessage && (
        <Alert severity={pageMessage.severity} sx={{ mb: 2 }} onClose={() => setPageMessage(null)}>
          {pageMessage.text}
        </Alert>
      )}
      {!canRecord && <Alert severity="info" sx={{ mb: 2 }}>{NO_RECORD_WORDS}</Alert>}

      {loadError && !statement && (
        <Alert
          severity="error"
          action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}
        >
          {loadError}
        </Alert>
      )}

      {statement && (
        <>
          {statement.uploadedBy?.name && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Uploaded by {statement.uploadedBy.name}{statement.uploadedAt ? ` on ${whenText(statement.uploadedAt)}` : ''}.
            </Typography>
          )}

          <StatementTotals summary={statement.summary} />

          {undoNote && <Alert severity="info" sx={{ mb: 2 }}>{undoNote}</Alert>}

          <Tabs
            value={tab}
            onChange={(e, v) => setTab(v)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
          >
            {TABS.map((t) => (
              <Tab key={t.value} value={t.value} label={t.label} sx={{ textTransform: 'none' }} />
            ))}
          </Tabs>

          {loadError && <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>}

          {loading && lines.length === 0 ? (
            <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress size={28} /></Box>
          ) : lines.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', borderRadius: 2 }}>
              <Typography color="text.secondary">{EMPTY_WORDS[tab]}</Typography>
            </Paper>
          ) : (
            <Stack spacing={1.5} sx={{ opacity: loading ? 0.6 : 1 }}>
              {lines.map((line) => {
                const day = dayText(line.valueDate || line.date);
                const otherDay = line.valueDate && line.date && dayText(line.date) !== day ? dayText(line.date) : '';
                return (
                  <Paper key={line._id} variant="outlined" sx={{ p: 2, borderRadius: 2 }} data-testid={`line-${line._id}`}>
                    <Grid container spacing={2}>
                      <Grid item xs={12} md={4}>
                        <Typography variant="h6" fontWeight={700}>{rupees(line.amount)}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {day}{otherDay ? ` (statement date ${otherDay})` : ''}
                        </Typography>
                        <Typography variant="body2" sx={{ mt: 1, wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>
                          {line.narration}
                        </Typography>
                        {line.reference && (
                          <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-all' }}>
                            Reference {line.reference}
                          </Typography>
                        )}
                      </Grid>
                      <Grid item xs={12} md={5}>
                        <MatchDetails line={line} />
                      </Grid>
                      <Grid item xs={12} md={3}>
                        <Stack spacing={1} alignItems={{ xs: 'stretch', md: 'flex-end' }}>
                          {actionsFor(line)}
                        </Stack>
                      </Grid>
                    </Grid>
                  </Paper>
                );
              })}
            </Stack>
          )}
        </>
      )}

      {loading && !statement && !loadError && (
        <Box sx={{ py: 8, textAlign: 'center' }}><CircularProgress /></Box>
      )}

      {/* ---- Questions ---- */}
      {confirming && (
        <ConfirmLineDialog
          line={confirming}
          busy={busyLine === confirming._id}
          onCancel={() => setConfirming(null)}
          onConfirm={confirmOne}
        />
      )}

      {settingAside && (
        <NotBuyerDialog
          line={settingAside}
          busy={busyLine === settingAside._id}
          onCancel={() => setSettingAside(null)}
          onConfirm={setAside}
        />
      )}

      {changing && (
        <ChangeMatchDialog
          statementId={id}
          line={changing}
          canRecord={canRecord}
          onClose={() => setChanging(null)}
          onSaved={(res) => {
            applyResult(res);
            setChanging(null);
            enqueueSnackbar('Saved. Check it and press Confirm when you are ready.', { variant: 'success' });
          }}
          onRecorded={(res, err) => {
            setChanging(null);
            if (err) { alreadyDone(err); return; }
            const d = applyResult(res);
            enqueueSnackbar(recordedMessage(d), { variant: 'success' });
          }}
        />
      )}

      <Dialog open={Boolean(askAll)} onClose={allBusy ? undefined : () => setAskAll(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Confirm all Sure ones</DialogTitle>
        <DialogContent>
          {askAll && (
            <Typography>
              Record {plural(askAll.count, 'payment', 'payments')} totalling {rupees(askAll.total)}? Each is recorded as a bank transfer on its value date.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAskAll(null)} disabled={allBusy}>Cancel</Button>
          <Button variant="contained" color="success" onClick={confirmAllSure} disabled={allBusy}>
            {allBusy ? 'Recording…' : askAll ? `Record ${plural(askAll.count, 'payment', 'payments')}` : 'Record'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default BankStatementReviewPage;
