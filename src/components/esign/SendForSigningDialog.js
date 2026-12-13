// File: src/components/esign/SendForSigningDialog.js
// "Send for signing": choose the document, who signs it and how, then send.
// Opened from a booking, lead, channel partner, brokerage invoice, or the
// signing list (no record). Server: GET /esign/options, POST /esign/requests.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  Divider, FormControlLabel, IconButton, Paper, Radio, RadioGroup, Stack, TextField, Tooltip, Typography,
  useMediaQuery, useTheme,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import AttachFile from '@mui/icons-material/AttachFile';
import CheckCircle from '@mui/icons-material/CheckCircle';
import Close from '@mui/icons-material/Close';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import Draw from '@mui/icons-material/Draw';
import { esignAPI, buildSendBody } from '../../services/esignAPI';
import { useAuth } from '../../context/AuthContext';
import { LegalNote } from './EsignBits';
import { SIGN_METHOD_LABELS, STAMP_STATES, reasonFrom, signingBasePath } from './esignText';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_PDF_BYTES = 20 * 1024 * 1024;

const emptyStamp = (defaults = {}) => ({
  wanted: false,
  state: defaults.stampState || '',
  value: '',
  articleCode: '',
  description: '',
  firstParty: '',
  secondParty: '',
  paidBy: '',
});

const SectionTitle = ({ children, hint }) => (
  <Box sx={{ mb: 1.25 }}>
    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{children}</Typography>
    {hint && <Typography variant="body2" color="text.secondary">{hint}</Typography>}
  </Box>
);

// Shown after sending. Only offered where the page can move to another screen.
const OpenRequestButton = ({ path, onDone }) => {
  const navigate = useNavigate();
  return (
    <Button variant="contained" onClick={() => { onDone(); navigate(path); }} sx={{ textTransform: 'none' }}>
      See the progress
    </Button>
  );
};

/**
 * @param {object} props
 * @param {boolean} props.open
 * @param {() => void} props.onClose
 * @param {'sale'|'lead'|'channel_partner'|'commission_invoice'|'none'} [props.linkedKind]
 * @param {string} [props.linkedId]
 * @param {(request: object) => void} [props.onSent]  called with the new request
 */
const SendForSigningDialog = ({ open, onClose, linkedKind = 'none', linkedId, onSent }) => {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const inRouter = useInRouterContext();
  const auth = useAuth();
  const keyRef = useRef(0);
  const nextKey = () => { keyRef.current += 1; return `s${keyRef.current}`; };

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [options, setOptions] = useState(null);

  const [documentKind, setDocumentKind] = useState('other');
  const [sourceId, setSourceId] = useState('');
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [signers, setSigners] = useState([]);
  const [signingOrder, setSigningOrder] = useState('sequential');
  const [expiresInDays, setExpiresInDays] = useState('7');
  const [method, setMethod] = useState('otp');
  const [stamp, setStamp] = useState(emptyStamp());

  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(null);

  // Load what can be sent from this record each time the form opens.
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    setLoading(true);
    setLoadError('');
    setSent(null);
    setFormError('');
    esignAPI.getOptions(linkedKind, linkedId)
      .then((res) => {
        if (!alive) return;
        const o = res.data?.data || {};
        setOptions(o);
        const kinds = o.documentKinds || [];
        const first = kinds.find((k) => k.canMake) || kinds.find((k) => k.id === 'other') || kinds[0];
        setDocumentKind(first?.id || 'other');
        setSourceId(first?.sourceOptions?.[0]?.id || '');
        setFile(null);
        setTitle('');
        setMessage('');
        const defaultMethod = o.provider?.defaults?.signMethod || 'aadhaar';
        const suggested = (o.suggestedSigners || []).map((s) => ({
          key: nextKey(),
          name: s.name || '',
          email: s.email || '',
          phone: s.phone || '',
          role: s.role || 'other',
          signMethod: defaultMethod,
          noEmailSaved: s.hasEmail === false,
        }));
        setSigners(suggested.length ? suggested : [{
          key: nextKey(), name: '', email: '', phone: '', role: linkedKind === 'sale' || linkedKind === 'lead' ? 'buyer' : 'other', signMethod: defaultMethod, noEmailSaved: false,
        }]);
        setSigningOrder('sequential');
        setExpiresInDays(String(o.expiry?.defaultDays || 7));
        setMethod('otp');
        setStamp(emptyStamp(o.provider?.defaults));
      })
      .catch((err) => {
        if (alive) setLoadError(reasonFrom(err, 'We could not open this form. Try again.'));
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, linkedKind, linkedId]);

  const kinds = useMemo(() => options?.documentKinds || [], [options]);
  const kind = kinds.find((k) => k.id === documentKind) || null;
  const roles = options?.roles?.length ? options.roles : [{ id: 'other', label: 'Signer' }];
  const provider = options?.provider || { connected: false };
  const maxSigners = options?.maxSigners || 10;
  const minDays = options?.expiry?.minDays || 1;
  const maxDays = options?.expiry?.maxDays || 90;
  const useProvider = method === 'provider' && provider.connected;
  const sourceOptions = kind?.sourceOptions || null;

  const changeKind = (id) => {
    setDocumentKind(id);
    const next = kinds.find((k) => k.id === id);
    setSourceId(next?.sourceOptions?.[0]?.id || '');
    setFormError('');
  };

  const pickFile = (event) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    if (!/\.pdf$/i.test(chosen.name) && chosen.type !== 'application/pdf') {
      setFormError('Please choose a PDF file.');
      return;
    }
    if (chosen.size > MAX_PDF_BYTES) {
      setFormError('This PDF is larger than 20 MB. Please choose a smaller file.');
      return;
    }
    setFormError('');
    setFile(chosen);
  };

  const updateSigner = (key, field, value) =>
    setSigners((list) => list.map((s) => (s.key === key ? { ...s, [field]: value } : s)));
  const removeSigner = (key) => setSigners((list) => list.filter((s) => s.key !== key));
  const moveSigner = (index, step) => setSigners((list) => {
    const target = index + step;
    if (target < 0 || target >= list.length) return list;
    const next = list.slice();
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });
  const addSigner = () => setSigners((list) => [...list, {
    key: nextKey(), name: '', email: '', phone: '', role: 'other', signMethod: provider.defaults?.signMethod || 'aadhaar', noEmailSaved: false,
  }]);

  /** The first thing stopping the send, in plain words, or ''. */
  const problem = () => {
    if (!signers.length) return 'Add at least one person to sign.';
    if (signers.length > maxSigners) return `At most ${maxSigners} people can sign one document.`;
    const seen = new Set();
    for (let i = 0; i < signers.length; i += 1) {
      const s = signers[i];
      const name = s.name.trim();
      const email = s.email.trim().toLowerCase();
      if (name.length < 2) return `Enter the full name of signer ${i + 1}.`;
      if (!email) return `Enter an email for ${name}. The signing code is sent there.`;
      if (!EMAIL_RE.test(email)) return `The email for ${name} does not look right.`;
      if (seen.has(email)) return `${email} is listed twice. Each signer needs their own email.`;
      seen.add(email);
    }
    if (!file) {
      if (!kind || kind.needsUpload || !kind.canMake) return 'Attach the PDF you want signed.';
      if (sourceOptions && sourceOptions.length && !sourceId) return 'Choose which demand letter to send.';
    }
    const days = Number(expiresInDays);
    if (!Number.isInteger(days) || days < minDays || days > maxDays) {
      return `The link can stay open for ${minDays} to ${maxDays} days.`;
    }
    if (useProvider && stamp.wanted) {
      if (!stamp.state) return 'Choose the state for the e-stamp.';
      const value = Number(stamp.value);
      if (stamp.value === '' || !Number.isFinite(value) || value < 0) return 'Enter the stamp value your team has decided, in rupees.';
    }
    return '';
  };

  const send = async () => {
    const why = problem();
    if (why) {
      setFormError(why);
      return;
    }
    setFormError('');
    setSending(true);
    const fields = {
      documentKind,
      linkedKind,
      linkedId: linkedKind !== 'none' ? linkedId : undefined,
      sourceId: !file && sourceOptions && sourceId ? sourceId : undefined,
      title: title.trim() || undefined,
      message: message.trim() || undefined,
      signers: signers.map((s) => ({
        name: s.name.trim(),
        email: s.email.trim(),
        phone: s.phone.trim(),
        role: s.role,
        ...(useProvider ? { signMethod: s.signMethod } : {}),
      })),
      signingOrder,
      expiresInDays: Number(expiresInDays),
      method: useProvider ? 'provider' : 'otp',
      stamp: useProvider && stamp.wanted ? {
        wanted: true,
        state: stamp.state,
        value: Number(stamp.value),
        articleCode: stamp.articleCode.trim(),
        description: stamp.description.trim(),
        firstParty: stamp.firstParty.trim(),
        secondParty: stamp.secondParty.trim(),
        paidBy: stamp.paidBy.trim(),
      } : undefined,
    };
    try {
      const res = await esignAPI.send(buildSendBody(fields, file));
      const request = res.data?.data || {};
      setSent(request);
      if (onSent) onSent(request);
    } catch (err) {
      setFormError(reasonFrom(err, 'We could not send this for signing. Try again.'));
    } finally {
      setSending(false);
    }
  };

  const close = () => { if (!sending) onClose(); };

  // ── After sending ─────────────────────────────────────────────────────────
  const sentView = sent && (
    <Stack spacing={2} alignItems="center" sx={{ textAlign: 'center', py: 3 }}>
      <CheckCircle color="success" sx={{ fontSize: 56 }} />
      <Typography variant="h6" sx={{ fontWeight: 700 }}>Sent for signing</Typography>
      {sent.reference && <Chip label={`Reference ${sent.reference}`} variant="outlined" />}
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 420 }}>
        {sent.method === 'provider'
          ? `${provider.providerName || 'Your provider'} will email each signer their Aadhaar e-sign link.`
          : sent.signingOrder === 'parallel'
            ? 'Everyone has been emailed a private link to read and sign.'
            : `${sent.signers?.[0]?.name || 'The first signer'} has been emailed a private link. The next person gets theirs after the one before signs.`}
        {' '}You will get an alert as each person signs.
      </Typography>
    </Stack>
  );

  // ── The form ──────────────────────────────────────────────────────────────
  const form = options && (
    <Stack spacing={3}>
      {options.linked?.label && (
        <Alert severity="success" icon={false} sx={{ py: 0.5 }}>
          For: <strong>{options.linked.label}</strong>
        </Alert>
      )}

      {/* What is being signed */}
      <Box>
        <SectionTitle>What are you sending?</SectionTitle>
        <Stack spacing={2}>
          <TextField
            select
            fullWidth
            label="Document"
            value={documentKind}
            onChange={(e) => changeKind(e.target.value)}
            SelectProps={{ native: true }}
            InputLabelProps={{ shrink: true }}
          >
            {kinds.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}{k.canMake ? ' — we make it from the record' : ' — attach the PDF'}
              </option>
            ))}
          </TextField>

          {sourceOptions && sourceOptions.length > 0 && !file && (
            <TextField
              select
              fullWidth
              label="Which demand letter?"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              SelectProps={{ native: true }}
              InputLabelProps={{ shrink: true }}
            >
              {sourceOptions.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </TextField>
          )}

          <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
              <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                {file ? (
                  <>
                    <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-all' }}>{file.name}</Typography>
                    <Typography variant="caption" color="text.secondary">This PDF is what people will sign.</Typography>
                  </>
                ) : kind?.canMake ? (
                  <>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>We'll make this from the record.</Typography>
                    <Typography variant="caption" color="text.secondary">Or attach your own PDF, for example on your letterhead.</Typography>
                  </>
                ) : (
                  <>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>Attach the PDF</Typography>
                    <Typography variant="caption" color="text.secondary">Choose the PDF you want signed (up to 20 MB).</Typography>
                  </>
                )}
              </Box>
              {file ? (
                <Button color="inherit" startIcon={<Close />} onClick={() => setFile(null)} sx={{ textTransform: 'none' }}>
                  Remove
                </Button>
              ) : (
                <Button component="label" variant="outlined" startIcon={<AttachFile />} sx={{ textTransform: 'none', whiteSpace: 'nowrap' }}>
                  Attach a PDF
                  <input hidden type="file" accept="application/pdf,.pdf" onChange={pickFile} data-testid="esign-file-input" />
                </Button>
              )}
            </Stack>
          </Paper>

          <TextField
            fullWidth
            label="Title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            helperText="Leave it empty and we will name it from the record."
            inputProps={{ maxLength: 200 }}
          />
          <TextField
            fullWidth
            multiline
            minRows={2}
            label="Note to signers (optional)"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            helperText="Shown in the email and on the signing page."
            inputProps={{ maxLength: 1000 }}
          />
        </Stack>
      </Box>

      <Divider />

      {/* Who signs */}
      <Box>
        <SectionTitle hint={signingOrder === 'sequential' ? 'They sign in this order. Use the arrows to change it.' : 'Everyone gets the link at the same time.'}>
          Who signs?
        </SectionTitle>
        <Stack spacing={1.5}>
          {signers.map((s, index) => {
            const emailOk = EMAIL_RE.test(s.email.trim());
            return (
              <Paper key={s.key} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.25 }}>
                  <Chip size="small" color="primary" label={signingOrder === 'sequential' ? index + 1 : '•'} sx={{ minWidth: 28 }} />
                  <Typography variant="body2" sx={{ fontWeight: 600, flexGrow: 1, minWidth: 0 }} noWrap>
                    {s.name.trim() || `Signer ${index + 1}`}
                  </Typography>
                  <Tooltip title="Move up">
                    <span>
                      <IconButton size="small" aria-label={`Move signer ${index + 1} up`} disabled={index === 0} onClick={() => moveSigner(index, -1)}>
                        <ArrowUpward fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title="Move down">
                    <span>
                      <IconButton size="small" aria-label={`Move signer ${index + 1} down`} disabled={index === signers.length - 1} onClick={() => moveSigner(index, 1)}>
                        <ArrowDownward fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title="Remove">
                    <span>
                      <IconButton size="small" aria-label={`Remove signer ${index + 1}`} disabled={signers.length === 1} onClick={() => removeSigner(s.key)}>
                        <DeleteOutline fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                </Stack>
                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                  <TextField size="small" label="Full name" value={s.name} onChange={(e) => updateSigner(s.key, 'name', e.target.value)} />
                  <TextField
                    size="small"
                    label="Email"
                    type="email"
                    value={s.email}
                    onChange={(e) => updateSigner(s.key, 'email', e.target.value)}
                    error={Boolean(s.email.trim()) && !emailOk}
                    helperText={s.email.trim() && !emailOk ? 'This email does not look right.' : ''}
                  />
                  <TextField size="small" label="Phone (optional)" value={s.phone} onChange={(e) => updateSigner(s.key, 'phone', e.target.value)} />
                  <TextField
                    select
                    size="small"
                    label="Signs as"
                    value={s.role}
                    onChange={(e) => updateSigner(s.key, 'role', e.target.value)}
                    SelectProps={{ native: true }}
                    InputLabelProps={{ shrink: true }}
                  >
                    {roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </TextField>
                  {useProvider && (
                    <TextField
                      select
                      size="small"
                      label="How they sign"
                      value={s.signMethod}
                      onChange={(e) => updateSigner(s.key, 'signMethod', e.target.value)}
                      SelectProps={{ native: true }}
                      InputLabelProps={{ shrink: true }}
                    >
                      {(provider.signMethods || ['aadhaar']).map((m) => <option key={m} value={m}>{SIGN_METHOD_LABELS[m] || m}</option>)}
                    </TextField>
                  )}
                </Box>
                {s.noEmailSaved && !emailOk && (
                  <Alert severity="warning" sx={{ mt: 1.25, py: 0 }}>
                    No email is saved for {s.name.trim() || 'this person'}. Type their email: the signing code is sent there.
                  </Alert>
                )}
              </Paper>
            );
          })}
          {signers.length < maxSigners && (
            <Box>
              <Button startIcon={<Add />} onClick={addSigner} sx={{ textTransform: 'none' }}>Add a signer</Button>
            </Box>
          )}
        </Stack>

        {signers.length > 1 && (
          <RadioGroup
            row
            value={signingOrder}
            onChange={(e) => setSigningOrder(e.target.value)}
            sx={{ mt: 1.5, gap: { sm: 2 } }}
          >
            <FormControlLabel value="sequential" control={<Radio />} label="One after another" />
            <FormControlLabel value="parallel" control={<Radio />} label="All at once" />
          </RadioGroup>
        )}
      </Box>

      <Divider />

      {/* How they sign */}
      <Box>
        <SectionTitle>How do they sign?</SectionTitle>
        <RadioGroup value={useProvider ? 'provider' : 'otp'} onChange={(e) => setMethod(e.target.value)}>
          <FormControlLabel
            value="otp"
            control={<Radio />}
            label={(
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>One-time code by email</Typography>
                <Typography variant="caption" color="text.secondary">
                  They read the document, type their name and enter a code we email them. Nothing to set up.
                </Typography>
              </Box>
            )}
            sx={{ alignItems: 'flex-start', mb: 1, '& .MuiRadio-root': { pt: 0.5 } }}
          />
          {provider.connected && (
            <FormControlLabel
              value="provider"
              control={<Radio />}
              label={(
                <Box>
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>Aadhaar e-sign through {provider.providerName}</Typography>
                    {!provider.verified && <Chip size="small" color="warning" variant="outlined" label="Not yet tried with a real account" />}
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    For agreements that need Aadhaar e-sign or an e-stamp. {provider.providerName} emails each signer.
                  </Typography>
                </Box>
              )}
              sx={{ alignItems: 'flex-start', '& .MuiRadio-root': { pt: 0.5 } }}
            />
          )}
        </RadioGroup>

        {useProvider && provider.supportsStamp && (
          <Paper variant="outlined" sx={{ p: 1.5, mt: 1.5, borderRadius: 2 }}>
            <FormControlLabel
              control={<Checkbox checked={stamp.wanted} onChange={(e) => setStamp((p) => ({ ...p, wanted: e.target.checked }))} />}
              label={<Typography variant="body2" sx={{ fontWeight: 600 }}>Add an e-stamp</Typography>}
            />
            {stamp.wanted && (
              <Stack spacing={1.5} sx={{ mt: 1 }}>
                <Alert severity="warning" sx={{ py: 0 }}>
                  Enter the value your team has decided; PropVantage does not work out stamp duty.
                </Alert>
                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                  <TextField
                    select
                    size="small"
                    label="State"
                    value={stamp.state}
                    onChange={(e) => setStamp((p) => ({ ...p, state: e.target.value }))}
                    SelectProps={{ native: true }}
                    InputLabelProps={{ shrink: true }}
                  >
                    <option value="">Choose the state</option>
                    {(STAMP_STATES.includes(stamp.state) || !stamp.state ? STAMP_STATES : [stamp.state, ...STAMP_STATES])
                      .map((st) => <option key={st} value={st}>{st}</option>)}
                  </TextField>
                  <TextField
                    size="small"
                    label="Stamp value (₹)"
                    type="number"
                    value={stamp.value}
                    onChange={(e) => setStamp((p) => ({ ...p, value: e.target.value }))}
                    inputProps={{ min: 0, step: 1, inputMode: 'decimal' }}
                  />
                  <TextField size="small" label="Article (optional)" value={stamp.articleCode} onChange={(e) => setStamp((p) => ({ ...p, articleCode: e.target.value }))} />
                  <TextField size="small" label="Description (optional)" value={stamp.description} onChange={(e) => setStamp((p) => ({ ...p, description: e.target.value }))} />
                  <TextField size="small" label="First party (optional)" value={stamp.firstParty} onChange={(e) => setStamp((p) => ({ ...p, firstParty: e.target.value }))} />
                  <TextField size="small" label="Second party (optional)" value={stamp.secondParty} onChange={(e) => setStamp((p) => ({ ...p, secondParty: e.target.value }))} />
                  <TextField size="small" label="Stamp paid by (optional)" value={stamp.paidBy} onChange={(e) => setStamp((p) => ({ ...p, paidBy: e.target.value }))} />
                </Box>
              </Stack>
            )}
          </Paper>
        )}

        <TextField
          sx={{ mt: 2, maxWidth: 260 }}
          size="small"
          type="number"
          label="Link stays open for (days)"
          value={expiresInDays}
          onChange={(e) => setExpiresInDays(e.target.value)}
          inputProps={{ min: minDays, max: maxDays, step: 1, inputMode: 'numeric' }}
          helperText={`${minDays} to ${maxDays} days`}
        />
      </Box>

      <LegalNote points={options.legalPoints} note={options.legalNote} />
    </Stack>
  );

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="md" fullScreen={isPhone} scroll="paper">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Draw color="primary" />
        <Box component="span" sx={{ flexGrow: 1 }}>Send for signing</Box>
        <IconButton aria-label="Close" onClick={close} disabled={sending}><Close /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
        )}
        {!loading && loadError && <Alert severity="error">{loadError}</Alert>}
        {!loading && !loadError && (sent ? sentView : form)}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2, gap: 1, flexWrap: 'wrap' }}>
        {sent ? (
          <>
            <Button onClick={onClose} sx={{ textTransform: 'none' }}>Done</Button>
            {inRouter && sent.id && (
              <OpenRequestButton path={`${signingBasePath(auth)}/${sent.id}`} onDone={onClose} />
            )}
          </>
        ) : (
          <>
            {formError && (
              <Alert severity="error" sx={{ width: '100%', mb: 1 }}>{formError}</Alert>
            )}
            <Button onClick={close} disabled={sending} sx={{ textTransform: 'none' }}>Cancel</Button>
            <Button
              variant="contained"
              onClick={send}
              disabled={sending || loading || Boolean(loadError)}
              startIcon={sending ? <CircularProgress size={16} color="inherit" /> : <Draw />}
              sx={{ textTransform: 'none', minHeight: 44 }}
            >
              {sending ? 'Sending…' : 'Send for signing'}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default SendForSigningDialog;
