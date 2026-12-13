// File: src/components/whatsapp/WhatsAppSendDialog.js
// The one "Message on WhatsApp" dialog, used on every screen.
//   1. Pick the message (and English or Hindi), fill the few small details.
//   2. Read and change the message, then Open WhatsApp.
// WhatsApp opens with the message ready; the person presses Send there. We
// cannot know it was sent, so we only ever say "prepared".
// Server: GET /whatsapp/options, POST /whatsapp/compose, POST /whatsapp/log.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography, Box, Stack,
  Alert, CircularProgress, Radio, RadioGroup, FormControlLabel, TextField, MenuItem,
  ToggleButton, ToggleButtonGroup, IconButton, Divider, useMediaQuery, useTheme,
} from '@mui/material';
import { WhatsApp, Close, ArrowBack, PictureAsPdf, Person } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { whatsappAPI } from '../../services/whatsappApi';
import { downloadFromApi, blobErrorMessage } from '../../utils/downloadFile';
import ShareLinkBox from './ShareLinkBox';
import {
  buildWaUrl, openWhatsApp, plainError, dataOf, PREPARED_MESSAGE,
  WHATSAPP_GREEN, WHATSAPP_DARK, WHATSAPP_DARKER,
} from './whatsappHelpers';

const initialExtra = (template) => {
  const extra = {};
  (template?.asks || []).forEach((ask) => {
    extra[ask.key] = ask.value ?? '';
  });
  return extra;
};

const pickLanguage = (template, preferred) => (template?.hasHindi && preferred === 'hi' ? 'hi' : 'en');

const docIdFromPath = (path) => {
  const match = /\/documents\/[^/]+\/([^/]+)\/pdf/.exec(path || '');
  return match ? decodeURIComponent(match[1]) : null;
};

const AskField = ({ ask, value, onChange, disabled }) => {
  const common = {
    fullWidth: true,
    size: 'small',
    label: ask.label,
    value: value ?? '',
    disabled,
    onChange: (e) => onChange(ask.key, e.target.value),
  };
  if (ask.type === 'date') return <TextField {...common} type="date" InputLabelProps={{ shrink: true }} />;
  if (ask.type === 'time') return <TextField {...common} type="time" InputLabelProps={{ shrink: true }} />;
  if (ask.type === 'file') {
    const choices = ask.choices || [];
    if (choices.length === 0) {
      return (
        <Typography variant="body2" color="text.secondary">
          No {String(ask.label || 'file').toLowerCase()} has been added to this project yet.
        </Typography>
      );
    }
    return (
      <TextField {...common} select>
        {choices.map((choice) => (
          <MenuItem key={choice.value} value={choice.value}>{choice.label}</MenuItem>
        ))}
      </TextField>
    );
  }
  const long = ask.key === 'documents' || ask.key === 'reason';
  return <TextField {...common} multiline={long} minRows={long ? 2 : undefined} />;
};

const WhatsAppSendDialog = ({ open, onClose, type, id, onPrepared, templateKey: wantedKey }) => {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const { enqueueSnackbar } = useSnackbar();

  const [step, setStep] = useState('choose');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [options, setOptions] = useState(null);
  const [templateKey, setTemplateKey] = useState('');
  const [language, setLanguage] = useState('en');
  const [extra, setExtra] = useState({});
  const [composing, setComposing] = useState(false);
  const [composeError, setComposeError] = useState('');
  const [composed, setComposed] = useState(null);
  const [text, setText] = useState('');
  const [opening, setOpening] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  const templates = useMemo(() => {
    const list = options?.templates || [];
    return [...list.filter((t) => t.available !== false), ...list.filter((t) => t.available === false)];
  }, [options]);
  const template = templates.find((t) => t.key === templateKey) || null;
  const recipient = options?.recipient || null;

  const chooseTemplate = useCallback((key, answer = options) => {
    const list = answer?.templates || [];
    const next = list.find((t) => t.key === key);
    if (!next) return;
    setTemplateKey(key);
    setExtra(initialExtra(next));
    setLanguage(pickLanguage(next, answer?.defaultLanguage));
    setComposeError('');
  }, [options]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await whatsappAPI.getOptions(type, id);
      const answer = dataOf(res) || {};
      setOptions(answer);
      const list = answer.templates || [];
      const usable = (key) => list.find((t) => t.key === key && t.available !== false);
      const first = usable(wantedKey) || usable(answer.suggested) || list.find((t) => t.available !== false);
      if (first) chooseTemplate(first.key, answer);
    } catch (err) {
      setLoadError(plainError(err, 'We could not open the WhatsApp messages. Try again.'));
    } finally {
      setLoading(false);
    }
  }, [type, id, wantedKey, chooseTemplate]);

  // Fresh start each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setStep('choose');
    setOptions(null);
    setTemplateKey('');
    setComposed(null);
    setText('');
    setComposeError('');
    setDownloadError('');
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, type, id]);

  const close = () => {
    if (opening) return;
    if (onClose) onClose();
  };

  const prepare = async () => {
    if (!template) return;
    setComposing(true);
    setComposeError('');
    try {
      const cleaned = {};
      (template.asks || []).forEach((ask) => {
        const value = extra[ask.key];
        if (value !== undefined && value !== null && String(value).trim() !== '') cleaned[ask.key] = value;
      });
      const res = await whatsappAPI.compose({ type, id, templateKey: template.key, language, extra: cleaned });
      const answer = dataOf(res) || {};
      setComposed(answer);
      setText(answer.text || '');
      setDownloadError('');
      setStep('review');
    } catch (err) {
      setComposeError(plainError(err, 'We could not prepare this message. Try again.'));
    } finally {
      setComposing(false);
    }
  };

  const openNow = () => {
    if (!composed || !text.trim()) return;
    const finalText = text;
    // Open first, straight from the click, so the browser does not block the new tab.
    openWhatsApp(buildWaUrl(composed.phone, finalText));
    const body = {
      type,
      id,
      templateKey: composed.templateKey || templateKey,
      language: composed.language || language,
      text: finalText,
      method: composed.link ? 'link' : 'text',
      bulk: false,
    };
    if (composed.link?.id) body.linkId = composed.link.id;
    setOpening(true);
    whatsappAPI.log(body)
      .then((res) => {
        enqueueSnackbar(PREPARED_MESSAGE, { variant: 'success' });
        if (onPrepared) onPrepared(dataOf(res));
      })
      .catch(() => {
        enqueueSnackbar('WhatsApp is open with your message. We could not note it on the timeline.', { variant: 'warning' });
      })
      .finally(() => {
        setOpening(false);
        if (onClose) onClose();
      });
  };

  const linkDocument = composed ? (template?.linkDocument || composed.link?.kind) : template?.linkDocument;
  const pdfDocument = (options?.documents || []).find(
    (d) => d.kind === linkDocument && d.pdf && d.available !== false
  );

  const downloadPdf = async () => {
    if (!pdfDocument) return;
    setDownloading(true);
    setDownloadError('');
    try {
      const docId = docIdFromPath(pdfDocument.pdfPath) || id;
      await downloadFromApi(
        whatsappAPI.downloadPdf(pdfDocument.kind, docId),
        pdfDocument.fileName || `${pdfDocument.label || 'Document'}.pdf`
      );
    } catch (err) {
      setDownloadError(await blobErrorMessage(err, 'We could not download the PDF. Try again.'));
    } finally {
      setDownloading(false);
    }
  };

  const anyAvailable = templates.some((t) => t.available !== false);
  const recipientName = composed?.recipientName || recipient?.name || '';
  const phoneDisplay = composed ? composed.phoneDisplay : recipient?.phoneDisplay;
  const hasPhone = composed ? Boolean(composed.phone) : Boolean(recipient?.hasPhone);
  const missing = composed?.missing || [];

  return (
    <Dialog open={Boolean(open)} onClose={close} fullWidth maxWidth="sm" fullScreen={fullScreen} aria-labelledby="wa-send-title">
      <DialogTitle id="wa-send-title" sx={{ display: 'flex', alignItems: 'center', gap: 1, pr: 6 }}>
        <WhatsApp sx={{ color: WHATSAPP_GREEN }} />
        Message on WhatsApp
        <IconButton aria-label="Close" onClick={close} sx={{ position: 'absolute', right: 8, top: 8 }} disabled={opening}>
          <Close />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
            <CircularProgress size={32} />
          </Box>
        )}

        {!loading && loadError && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>
            {loadError}
          </Alert>
        )}

        {!loading && !loadError && options && (
          <Stack spacing={2}>
            {/* Who it goes to */}
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Person color="action" />
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary">To</Typography>
                <Typography fontWeight={700} sx={{ wordBreak: 'break-word' }}>
                  {recipientName || 'Not known'}
                  {hasPhone && phoneDisplay ? (
                    <Typography component="span" color="text.secondary" fontWeight={400}>{` · ${phoneDisplay}`}</Typography>
                  ) : null}
                </Typography>
              </Box>
            </Stack>
            {!hasPhone && (
              <Alert severity="warning">
                No phone number is saved{recipientName ? ` for ${recipientName}` : ''}. WhatsApp will open and you choose who to send it to.
              </Alert>
            )}

            {step === 'choose' && (
              <>
                {!anyAvailable && (
                  <Alert severity="info">Nothing can be sent for this right now. The reasons are shown below each message.</Alert>
                )}
                <Box>
                  <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Which message?</Typography>
                  <RadioGroup
                    value={templateKey}
                    onChange={(e) => chooseTemplate(e.target.value)}
                    aria-label="Which message?"
                  >
                    {templates.map((t) => (
                      <FormControlLabel
                        key={t.key}
                        value={t.key}
                        disabled={t.available === false}
                        control={<Radio size="small" />}
                        sx={{ alignItems: 'flex-start', mr: 0, '& .MuiRadio-root': { pt: 0.5 } }}
                        label={(
                          <Box sx={{ py: 0.5 }}>
                            <Typography variant="body2" fontWeight={600}>{t.title}</Typography>
                            {t.available === false && t.reason && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{t.reason}</Typography>
                            )}
                          </Box>
                        )}
                      />
                    ))}
                  </RadioGroup>
                </Box>

                {template?.hasHindi && (
                  <Box>
                    <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Language</Typography>
                    <ToggleButtonGroup
                      exclusive
                      size="small"
                      value={language}
                      onChange={(e, next) => next && setLanguage(next)}
                      aria-label="Language"
                    >
                      <ToggleButton value="en" sx={{ textTransform: 'none', px: 2 }}>English</ToggleButton>
                      <ToggleButton value="hi" sx={{ textTransform: 'none', px: 2 }}>Hindi</ToggleButton>
                    </ToggleButtonGroup>
                  </Box>
                )}

                {template && (template.asks || []).length > 0 && (
                  <Stack spacing={1.5}>
                    <Typography variant="subtitle2">A few details for this message</Typography>
                    {template.asks.map((ask) => (
                      <AskField
                        key={ask.key}
                        ask={ask}
                        value={extra[ask.key]}
                        disabled={composing}
                        onChange={(key, value) => setExtra((prev) => ({ ...prev, [key]: value }))}
                      />
                    ))}
                  </Stack>
                )}

                {composeError && <Alert severity="error">{composeError}</Alert>}
              </>
            )}

            {step === 'review' && composed && (
              <>
                {missing.length > 0 && (
                  <Alert severity="info">Fill in the blanks before sending. Look for ____ in the message.</Alert>
                )}
                <TextField
                  label="Message"
                  multiline
                  minRows={6}
                  fullWidth
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  helperText="You can change anything here before opening WhatsApp."
                  inputProps={{ 'aria-label': 'Message' }}
                />

                {composed.link && <ShareLinkBox link={composed.link} dense />}

                {pdfDocument && (
                  <Box>
                    <Button
                      variant="outlined"
                      size="small"
                      startIcon={downloading ? <CircularProgress size={14} /> : <PictureAsPdf />}
                      onClick={downloadPdf}
                      disabled={downloading}
                    >
                      Download PDF
                    </Button>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                      To send the PDF itself, download it and attach it in WhatsApp.
                    </Typography>
                    {downloadError && <Alert severity="error" sx={{ mt: 1 }}>{downloadError}</Alert>}
                  </Box>
                )}

                <Divider />
                <Typography variant="body2" color="text.secondary">
                  WhatsApp opens in a new tab with this message ready. Check it there and press Send.
                </Typography>
              </>
            )}
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 1.5, flexWrap: 'wrap', gap: 1 }}>
        {step === 'review' ? (
          <>
            <Button startIcon={<ArrowBack />} onClick={() => setStep('choose')} disabled={opening}>
              Choose another message
            </Button>
            <Box sx={{ flexGrow: 1 }} />
            <Button
              variant="contained"
              startIcon={opening ? <CircularProgress size={16} color="inherit" /> : <WhatsApp />}
              onClick={openNow}
              disabled={opening || !text.trim()}
              sx={{ bgcolor: WHATSAPP_DARK, '&:hover': { bgcolor: WHATSAPP_DARKER } }}
            >
              Open WhatsApp
            </Button>
          </>
        ) : (
          <>
            <Button onClick={close}>Cancel</Button>
            <Button
              variant="contained"
              onClick={prepare}
              disabled={loading || Boolean(loadError) || !template || template.available === false || composing}
              startIcon={composing ? <CircularProgress size={16} color="inherit" /> : null}
            >
              Prepare message
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default WhatsAppSendDialog;
