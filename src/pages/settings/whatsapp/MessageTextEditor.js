// File: src/pages/settings/whatsapp/MessageTextEditor.js
// One message: its English and Hindi text, the Hindi switch, Save and
// "Back to starting text". Read-only for people who cannot change message texts.
// Server: PUT /whatsapp/templates/:key, POST /whatsapp/templates/:key/reset,
//         DELETE /whatsapp/templates/:key (own messages only).

import React, { useEffect, useMemo, useState } from 'react';
import {
  Accordion, AccordionSummary, AccordionDetails, Box, Typography, Stack, Chip, Button,
  ToggleButton, ToggleButtonGroup, Switch, FormControlLabel, Alert, CircularProgress,
} from '@mui/material';
import { ExpandMore, Save, Restore, DeleteOutline } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { whatsappAPI } from '../../../services/whatsappApi';
import { ConfirmDialog } from '../../../components/common';
import { plainError, dataOf } from '../../../components/whatsapp/whatsappHelpers';
import FillInText from './FillInText';

const LANGUAGE_NAME = { en: 'English', hi: 'Hindi' };

const fromTemplate = (template) => ({
  en: template?.en?.body || '',
  hi: template?.hi?.body || '',
  hiEnabled: template?.hi ? template.hi.enabled !== false : false,
});

const MessageTextEditor = ({
  template, canManage, placeholders = [], contexts = [], sampleValues = {}, onSaved, onDeleted,
  defaultExpanded = false,
}) => {
  const { enqueueSnackbar } = useSnackbar();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [language, setLanguage] = useState('en');
  const [draft, setDraft] = useState(() => fromTemplate(template));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null); // 'reset' | 'delete'
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    setDraft(fromTemplate(template));
    setError('');
  }, [template]);

  const saved = fromTemplate(template);
  const enChanged = draft.en !== saved.en;
  const hiChanged = draft.hi !== saved.hi || draft.hiEnabled !== saved.hiEnabled;
  const dirty = enChanged || hiChanged;

  const labelOf = useMemo(() => {
    const map = {};
    placeholders.forEach((p) => { map[p.key] = p.label; });
    return map;
  }, [placeholders]);
  const words = (template.placeholders && template.placeholders.length
    ? template.placeholders.map((key) => ({ key, label: labelOf[key] || key }))
    : placeholders);

  const usedOn = (template.contexts || [])
    .map((key) => contexts.find((c) => c.key === key)?.label || key)
    .join(', ');
  const edited = Boolean(template.en?.isEdited || template.hi?.isEdited);
  const hiOff = template.hi ? template.hi.enabled === false : true;
  const tooLong = draft.en.length > 1500 || draft.hi.length > 1500;

  const current = language === 'hi' ? draft.hi : draft.en;
  const defaultBody = language === 'hi' ? template.hi?.defaultBody : template.en?.defaultBody;
  const canReset = !template.isCustom && Boolean(defaultBody) &&
    (current !== defaultBody || (language === 'hi' ? template.hi?.isEdited : template.en?.isEdited));

  const save = async () => {
    if (!dirty) return;
    if (!draft.en.trim()) {
      setError('Write the English message. It cannot be empty.');
      return;
    }
    if (draft.hiEnabled && !draft.hi.trim()) {
      setError('Write the Hindi message, or switch the Hindi version off.');
      return;
    }
    const body = {};
    if (enChanged) body.en = { body: draft.en };
    if (hiChanged) body.hi = { body: draft.hi, enabled: draft.hiEnabled };
    setSaving(true);
    setError('');
    try {
      const res = await whatsappAPI.updateTemplate(template.key, body);
      const next = dataOf(res);
      enqueueSnackbar(`Saved "${template.title}".`, { variant: 'success' });
      if (onSaved) onSaved(next && next.key ? next : { ...template, en: { ...template.en, body: draft.en }, hi: { ...template.hi, body: draft.hi, enabled: draft.hiEnabled } });
    } catch (err) {
      setError(plainError(err, 'We could not save this message. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const runConfirm = async () => {
    setConfirmBusy(true);
    setError('');
    try {
      if (confirm === 'reset') {
        const res = await whatsappAPI.resetTemplate(template.key, language);
        const next = dataOf(res);
        enqueueSnackbar(`The ${LANGUAGE_NAME[language]} text is back to the starting text.`, { variant: 'success' });
        if (onSaved && next && next.key) onSaved(next);
      } else if (confirm === 'delete') {
        await whatsappAPI.deleteTemplate(template.key);
        enqueueSnackbar(`"${template.title}" is deleted.`, { variant: 'success' });
        if (onDeleted) onDeleted(template.key);
      }
      setConfirm(null);
    } catch (err) {
      setConfirm(null);
      setError(plainError(err, confirm === 'delete' ? 'We could not delete this message. Try again.' : 'We could not put back the starting text. Try again.'));
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <Accordion
      expanded={expanded}
      onChange={(e, next) => setExpanded(next)}
      disableGutters
      variant="outlined"
      TransitionProps={{ unmountOnExit: true }}
      sx={{ borderRadius: 2, '&:before': { display: 'none' }, mb: 1 }}
    >
      <AccordionSummary expandIcon={<ExpandMore />} aria-controls={`wa-${template.key}-content`} id={`wa-${template.key}-header`}>
        <Box sx={{ minWidth: 0, flexGrow: 1 }}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography fontWeight={700}>{template.title}</Typography>
            {template.isCustom && <Chip size="small" color="secondary" variant="outlined" label="Your own" />}
            {edited && <Chip size="small" color="info" variant="outlined" label="Changed" />}
            {hiOff && <Chip size="small" variant="outlined" label="English only" />}
          </Stack>
          {template.description && (
            <Typography variant="body2" color="text.secondary">{template.description}</Typography>
          )}
          {usedOn && (
            <Typography variant="caption" color="text.secondary">{`Used on: ${usedOn}`}</Typography>
          )}
        </Box>
      </AccordionSummary>

      <AccordionDetails>
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={language}
              onChange={(e, next) => next && setLanguage(next)}
              aria-label={`Language for ${template.title}`}
            >
              <ToggleButton value="en" sx={{ textTransform: 'none', px: 2 }}>English</ToggleButton>
              <ToggleButton value="hi" sx={{ textTransform: 'none', px: 2 }}>Hindi</ToggleButton>
            </ToggleButtonGroup>
            {language === 'hi' && (
              <FormControlLabel
                control={(
                  <Switch
                    checked={draft.hiEnabled}
                    disabled={!canManage}
                    onChange={(e) => setDraft((d) => ({ ...d, hiEnabled: e.target.checked }))}
                  />
                )}
                label={draft.hiEnabled ? 'Hindi version on' : 'Hindi version off'}
              />
            )}
          </Stack>

          {language === 'hi' && !draft.hiEnabled && (
            <Alert severity="info">
              The Hindi version is off. People can send this message in English only.
            </Alert>
          )}

          <FillInText
            key={language}
            label={language === 'hi' ? 'Hindi message' : 'English message'}
            inputLabel={`${LANGUAGE_NAME[language]} message for ${template.title}`}
            value={current}
            onChange={(value) => setDraft((d) => ({ ...d, [language]: value }))}
            readOnly={!canManage}
            disabled={language === 'hi' && !draft.hiEnabled}
            words={words}
            allWords={placeholders}
            sampleValues={sampleValues}
          />

          {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}

          {canManage && (
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Button
                variant="contained"
                startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <Save />}
                onClick={save}
                disabled={!dirty || saving || tooLong}
              >
                Save
              </Button>
              {!template.isCustom && (
                <Button startIcon={<Restore />} onClick={() => setConfirm('reset')} disabled={!canReset || saving}>
                  Back to starting text
                </Button>
              )}
              {template.isCustom && (
                <Button color="error" startIcon={<DeleteOutline />} onClick={() => setConfirm('delete')} disabled={saving}>
                  Delete this message
                </Button>
              )}
              {dirty && (
                <Button color="inherit" onClick={() => { setDraft(saved); setError(''); }} disabled={saving}>
                  Undo changes
                </Button>
              )}
            </Stack>
          )}
        </Stack>
      </AccordionDetails>

      <ConfirmDialog
        open={Boolean(confirm)}
        variant="warning"
        title={confirm === 'delete' ? 'Delete this message?' : 'Put back the starting text?'}
        message={confirm === 'delete'
          ? `"${template.title}" will no longer be offered when someone messages on WhatsApp.`
          : `The ${LANGUAGE_NAME[language]} text of "${template.title}" goes back to how it was at the start. Your changes to it are lost.`}
        confirmLabel={confirm === 'delete' ? 'Delete message' : 'Back to starting text'}
        onConfirm={runConfirm}
        onCancel={() => setConfirm(null)}
        loading={confirmBusy}
      />
    </Accordion>
  );
};

export default MessageTextEditor;
