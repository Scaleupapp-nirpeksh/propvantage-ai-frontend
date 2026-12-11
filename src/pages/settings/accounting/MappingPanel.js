// File: src/pages/settings/accounting/MappingPanel.js
// Step 2: "Match your books". The questions, the dropdown choices (read from the
// customer's own accounting system) and the suggested answers all come from the
// server, so this screen works unchanged for any accounting system.
import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Paper, Typography, Button, Stack, Alert, TextField, MenuItem,
  RadioGroup, FormControlLabel, Radio, Collapse, CircularProgress,
} from '@mui/material';
import { ExpandMore, ExpandLess } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { accountingAPI } from '../../../services/api';
import { errorMessage, getAt, setAt } from './helpers';
import { serverReason } from '../../../utils/plainError';

const isVisible = (field, mapping) =>
  !field.showWhen || field.showWhen.in.includes(getAt(mapping, field.showWhen.path));

const optionsFor = (field, mapping) =>
  field.optionsBy ? field.optionsBy.lists[getAt(mapping, field.optionsBy.path)] || [] : field.options || [];

const Field = ({ field, mapping, onChange }) => {
  const value = getAt(mapping, field.path) || '';
  const options = optionsFor(field, mapping);

  if (field.type === 'choice') {
    return (
      <Box>
        <Typography fontWeight={600} sx={{ mb: 0.5 }}>{field.label}</Typography>
        <RadioGroup value={value} onChange={(e) => onChange(field.path, e.target.value)}>
          {options.map((option) => (
            <FormControlLabel
              key={option.id}
              value={option.id}
              control={<Radio size="small" />}
              sx={{ alignItems: 'flex-start', mb: 0.5 }}
              label={(
                <Box sx={{ pt: 0.9 }}>
                  <Typography variant="body2" fontWeight={600}>{option.name}</Typography>
                  {option.help && <Typography variant="caption" color="text.secondary">{option.help}</Typography>}
                </Box>
              )}
            />
          ))}
        </RadioGroup>
      </Box>
    );
  }

  // A saved answer that is no longer in the list would make the dropdown misbehave.
  const known = !value || options.some((o) => o.id === value);
  return (
    <TextField
      select
      fullWidth
      size="small"
      label={field.label}
      value={known ? value : ''}
      onChange={(e) => onChange(field.path, e.target.value)}
      required={Boolean(field.required)}
      error={Boolean(field.required) && !value}
      helperText={!options.length ? 'Nothing to choose from. This list is empty in your accounts software.' : undefined}
      SelectProps={{ displayEmpty: Boolean(field.emptyLabel) }}
      InputLabelProps={field.emptyLabel ? { shrink: true } : undefined}
    >
      {field.emptyLabel && <MenuItem value=""><em>{field.emptyLabel}</em></MenuItem>}
      {options.map((option) => (
        <MenuItem key={option.id} value={option.id}>{option.name}</MenuItem>
      ))}
    </TextField>
  );
};

const Section = ({ section, mapping, onChange }) => {
  const visible = section.fields.filter((f) => isVisible(f, mapping));
  const main = visible.filter((f) => !f.advanced);
  const advanced = visible.filter((f) => f.advanced);
  const advancedInUse = advanced.some((f) => getAt(mapping, f.path));
  const [open, setOpen] = useState(advancedInUse);

  return (
    <Paper variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
      <Typography variant="h6" fontWeight={700}>{section.title}</Typography>
      {section.help && <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{section.help}</Typography>}
      <Stack spacing={2} sx={{ maxWidth: 640 }}>
        {main.map((field) => (
          <Field key={field.path.join('.')} field={field} mapping={mapping} onChange={onChange} />
        ))}
        {advanced.length > 0 && (
          <Box>
            <Button
              size="small"
              onClick={() => setOpen((v) => !v)}
              endIcon={open ? <ExpandLess /> : <ExpandMore />}
              sx={{ textTransform: 'none' }}
            >
              {open ? 'Hide these choices' : 'Choose differently for some kinds (you can skip this)'}
            </Button>
            <Collapse in={open} unmountOnExit>
              <Stack spacing={2} sx={{ mt: 2 }}>
                {advanced.map((field) => (
                  <Field key={field.path.join('.')} field={field} mapping={mapping} onChange={onChange} />
                ))}
              </Stack>
            </Collapse>
          </Box>
        )}
      </Stack>
    </Paper>
  );
};

const MappingPanel = ({ connection, onSaved, onCancel }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [schema, setSchema] = useState([]);
  const [mapping, setMapping] = useState({});
  const [prefilled, setPrefilled] = useState(false);
  const [problems, setProblems] = useState([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await accountingAPI.getReferenceData();
      const data = res.data.data;
      const firstTime = !connection.mappingCompletedAt;
      setSchema(data.schema || []);
      setMapping(firstTime ? data.suggested || {} : data.current || {});
      setPrefilled(firstTime);
    } catch (err) {
      setLoadError(errorMessage(err, 'We could not read the lists from your accounts software. Try again.'));
    } finally {
      setLoading(false);
    }
  }, [connection.mappingCompletedAt]);

  useEffect(() => { load(); }, [load]);

  const change = (path, value) => {
    setProblems([]);
    setMapping((prev) => setAt(prev, path, value));
  };

  const save = async () => {
    setSaving(true);
    setProblems([]);
    try {
      const res = await accountingAPI.saveMapping(mapping);
      enqueueSnackbar('Saved.', { variant: 'success' });
      onSaved(res.data.data);
    } catch (err) {
      const list = err?.response?.data?.problems;
      setProblems(Array.isArray(list) && list.length ? list : [errorMessage(err, serverReason(err, 'We could not save. Try again.'))]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Paper variant="outlined" sx={{ p: 4, borderRadius: 2, textAlign: 'center' }}>
        <CircularProgress size={28} />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          Reading the lists from {connection.providerName}…
        </Typography>
      </Paper>
    );
  }

  if (loadError) {
    return (
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>
        {loadError}
      </Alert>
    );
  }

  return (
    <Stack spacing={2}>
      {prefilled && (
        <Alert severity="info">
          We have filled in what we could recognise from your {connection.providerName} lists. Please check every answer before saving:
          a wrong choice here sends money to the wrong place in your books.
        </Alert>
      )}
      {problems.length > 0 && (
        <Alert severity="error">
          {problems.length === 1 ? problems[0] : (
            <Box component="ul" sx={{ m: 0, pl: 2.5 }}>{problems.map((p) => <li key={p}>{p}</li>)}</Box>
          )}
        </Alert>
      )}
      {schema.map((section) => (
        <Section key={section.id} section={section} mapping={mapping} onChange={change} />
      ))}
      <Stack direction="row" spacing={1}>
        <Button variant="contained" onClick={save} disabled={saving} sx={{ textTransform: 'none' }}>
          {saving ? 'Saving…' : 'Save and continue'}
        </Button>
        {onCancel && (
          <Button color="inherit" onClick={onCancel} disabled={saving} sx={{ textTransform: 'none' }}>Cancel</Button>
        )}
      </Stack>
    </Stack>
  );
};

export default MappingPanel;
