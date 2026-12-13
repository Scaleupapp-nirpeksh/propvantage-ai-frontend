// File: src/pages/settings/whatsapp/LinkSettingsPanel.js
// General WhatsApp settings: how long share links work, the language messages
// open in, and the site location link of each project (used in site visit messages).
// Server: PUT /whatsapp/settings.

import React, { useEffect, useMemo, useState } from 'react';
import {
  Paper, Typography, Stack, TextField, MenuItem, Button, Alert, Link, Box, InputAdornment,
  CircularProgress, Divider,
} from '@mui/material';
import { Save, OpenInNew } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { whatsappAPI } from '../../../services/whatsappApi';
import { plainError, dataOf } from '../../../components/whatsapp/whatsappHelpers';

const projectIdOf = (p) => (p && typeof p === 'object' ? p._id : p);

const fromSettings = (settings) => {
  const saved = {};
  (settings?.projectLocations || []).forEach((loc) => {
    const pid = projectIdOf(loc.project);
    if (pid) saved[pid] = loc.link || '';
  });
  const locations = {};
  const suggested = {};
  (settings?.projects || []).forEach((p) => {
    if (saved[p._id]) locations[p._id] = saved[p._id];
    else {
      locations[p._id] = p.suggestedLink || '';
      suggested[p._id] = Boolean(p.suggestedLink);
    }
  });
  return {
    days: String(settings?.linkValidityDays ?? 30),
    language: settings?.defaultLanguage === 'hi' ? 'hi' : 'en',
    locations,
    suggested,
  };
};

const looksLikeLink = (value) => /^https?:\/\/\S+$/i.test(String(value || '').trim());

const LinkSettingsPanel = ({ settings, canManage, onSaved }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [form, setForm] = useState(() => fromSettings(settings));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { setForm(fromSettings(settings)); }, [settings]);

  const projects = useMemo(() => settings?.projects || [], [settings]);
  const daysNumber = Number(form.days);
  const daysOk = Number.isInteger(daysNumber) && daysNumber >= 1 && daysNumber <= 365;
  const badLinks = projects.filter((p) => form.locations[p._id] && !looksLikeLink(form.locations[p._id]));

  const save = async () => {
    if (!daysOk) { setError('Choose a number of days from 1 to 365.'); return; }
    if (badLinks.length) { setError(`Check the location link for ${badLinks.map((p) => p.name).join(', ')}. It should start with https://`); return; }
    setSaving(true);
    setError('');
    try {
      const body = {
        linkValidityDays: daysNumber,
        defaultLanguage: form.language,
        projectLocations: projects
          .filter((p) => String(form.locations[p._id] || '').trim())
          .map((p) => ({ project: p._id, link: String(form.locations[p._id]).trim() })),
      };
      const res = await whatsappAPI.saveSettings(body);
      enqueueSnackbar('WhatsApp settings saved.', { variant: 'success' });
      const answer = dataOf(res);
      if (onSaved) {
        onSaved({
          linkValidityDays: body.linkValidityDays,
          defaultLanguage: body.defaultLanguage,
          projectLocations: body.projectLocations.map((l) => ({ project: { _id: l.project }, link: l.link })),
          ...(answer && typeof answer === 'object' ? answer : {}),
        });
      }
    } catch (err) {
      setError(plainError(err, 'We could not save the settings. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const readOnly = !canManage;

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Typography variant="h6" fontWeight={700} sx={{ mb: 0.5 }}>Share links</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Some messages carry a link to a document, like the cost sheet or a receipt. The buyer can open
          it without signing in. After this many days the link stops working.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label="Share links stop working after"
            type="number"
            value={form.days}
            onChange={(e) => setForm((f) => ({ ...f, days: e.target.value }))}
            InputProps={{ readOnly, endAdornment: <InputAdornment position="end">days</InputAdornment> }}
            inputProps={{ min: 1, max: 365, 'aria-label': 'Share links stop working after (days)' }}
            error={!daysOk}
            helperText={daysOk ? 'From 1 to 365 days. Usually 30.' : 'Choose a number from 1 to 365.'}
            sx={{ maxWidth: 280 }}
          />
          <TextField
            select
            label="Messages open in"
            value={form.language}
            onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}
            disabled={readOnly}
            helperText="People can still switch to the other language each time."
            sx={{ maxWidth: 280 }}
          >
            <MenuItem value="en">English</MenuItem>
            <MenuItem value="hi">Hindi</MenuItem>
          </TextField>
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Typography variant="h6" fontWeight={700} sx={{ mb: 0.5 }}>Site location link</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          A Google Maps link for each project. It goes into site visit messages so the buyer can find the way.
        </Typography>
        {projects.length === 0 ? (
          <Typography variant="body2" color="text.secondary">No projects yet.</Typography>
        ) : (
          <Stack spacing={2} divider={<Divider flexItem />}>
            {projects.map((p) => {
              const value = form.locations[p._id] || '';
              const fromSuggestion = form.suggested[p._id] && value === p.suggestedLink;
              return (
                <Box key={p._id}>
                  <TextField
                    label={p.name}
                    fullWidth
                    size="small"
                    value={value}
                    placeholder="https://maps.app.goo.gl/..."
                    onChange={(e) => {
                      const next = e.target.value;
                      setForm((f) => ({ ...f, locations: { ...f.locations, [p._id]: next } }));
                    }}
                    InputProps={{ readOnly }}
                    inputProps={{ 'aria-label': `Site location link for ${p.name}` }}
                    error={Boolean(value) && !looksLikeLink(value)}
                  />
                  <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mt: 0.5 }} flexWrap="wrap" useFlexGap>
                    {fromSuggestion && (
                      <Typography variant="caption" color="text.secondary">
                        Suggested from the project address. Check that it opens the right place.
                      </Typography>
                    )}
                    {looksLikeLink(value) && (
                      <Link href={value} target="_blank" rel="noopener noreferrer" variant="caption" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                        Open in maps <OpenInNew sx={{ fontSize: 14 }} />
                      </Link>
                    )}
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        )}
      </Paper>

      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}

      {canManage && (
        <Box>
          <Button
            variant="contained"
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <Save />}
            onClick={save}
            disabled={saving}
          >
            Save settings
          </Button>
        </Box>
      )}
    </Stack>
  );
};

export default LinkSettingsPanel;
