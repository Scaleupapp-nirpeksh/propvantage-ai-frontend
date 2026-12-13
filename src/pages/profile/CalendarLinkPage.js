// File: src/pages/profile/CalendarLinkPage.js
// My profile → Calendar. "Your PropVantage diary in your own calendar":
// a private calendar link that Google Calendar, Outlook or an iPhone reads by
// itself, what goes into it, and how to add it.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Box, Grid, Paper, Typography, Button, Stack, Alert, TextField, InputAdornment,
  IconButton, Tooltip, Switch, FormControlLabel, RadioGroup, Radio, FormControl,
  FormLabel, Select, MenuItem, InputLabel, Chip, Divider, List, ListItem, ListItemText,
  CircularProgress,
} from '@mui/material';
import {
  CalendarMonth, ContentCopy, Google, Microsoft, Apple, Lock, Autorenew, LinkOff,
  ArrowBack, OpenInNew,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { calendarAPI } from '../../services/calendarApi';
import { PageHeader, ConfirmDialog } from '../../components/common';
import { FormSkeleton } from '../../components/common/LoadingSkeleton';
import { serverReason } from '../../utils/plainError';

const cardSx = { p: 3, borderRadius: 2, mb: 3 };
const IST = 'Asia/Kolkata';

export const REMINDER_LABELS = {
  0: 'No reminder',
  10: '10 minutes before',
  15: '15 minutes before',
  30: '30 minutes before',
  60: '1 hour before',
  120: '2 hours before',
  1440: '1 day before',
};

const KIND_HINTS = {
  siteVisits: 'Site visits booked with your leads.',
  followUps: 'Calls, meetings and messages you said you would do.',
  tasks: 'Tasks given to you that have a due date.',
  milestones: 'Construction work you are in charge of, on its planned finish day.',
  payments: 'Days when a buyer’s payment falls due.',
};

/** What a calendar's check of the link came to, in plain words. */
export const fetchResultText = (f) => {
  switch (f?.result) {
    case 'served': return `Sent ${f.events} ${f.events === 1 ? 'item' : 'items'}`;
    case 'old_link': return 'Your old link was used. Nothing was sent.';
    case 'stopped': return 'Your stopped link was used. Nothing was sent.';
    case 'not_allowed': return 'Nothing was sent: your access has changed.';
    default: return '';
  }
};

const whenText = (date) => {
  if (!date) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: IST,
  }).format(new Date(date));
};

/** "Mon, 14 Dec · 11:00 am" or "Mon, 14 Dec · all day", in India time. */
export const itemWhen = (item) => {
  if (item.allDay) {
    const d = new Date(`${item.startDay}T00:00:00+05:30`);
    const day = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: IST }).format(d);
    return `${day} · all day`;
  }
  const d = new Date(item.start);
  const day = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: IST }).format(d);
  const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: IST }).format(d);
  return `${day} · ${time}`;
};

/** The path of a link back into the website ("/leads/…"), for in-app navigation. */
export const pathOf = (url) => {
  try {
    const u = new URL(url);
    return `${u.pathname}${u.search}`;
  } catch (_) {
    return '/';
  }
};

const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {
    return false;
  }
};

const CalendarLinkPage = () => {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [settings, setSettings] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null); // 'new' | 'stop'
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');

  const loadPreview = useCallback(async () => {
    try {
      setPreviewError('');
      const res = await calendarAPI.getItems({ days: 14, pastDays: 0 });
      setPreview(res.data?.data?.items || []);
    } catch (error) {
      setPreviewError(serverReason(error, 'We could not load what is coming up. Try again.'));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await calendarAPI.getSettings();
        if (!cancelled) setSettings(res.data?.data || null);
      } catch (error) {
        if (!cancelled) setLoadError(serverReason(error, 'We could not load your calendar settings. Check your internet and try again.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    loadPreview();
    return () => { cancelled = true; };
  }, [loadPreview]);

  const makeLink = async () => {
    setBusy(true);
    try {
      const res = await calendarAPI.makeLink();
      setSettings(res.data?.data || null);
      enqueueSnackbar(res.data?.message || 'Your calendar link is ready.', { variant: 'success' });
    } catch (error) {
      enqueueSnackbar(serverReason(error, 'We could not make your link. Try again.'), { variant: 'error' });
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const stopLink = async () => {
    setBusy(true);
    try {
      const res = await calendarAPI.stopLink();
      setSettings(res.data?.data || null);
      enqueueSnackbar(res.data?.message || 'Your calendar link has stopped.', { variant: 'success' });
    } catch (error) {
      enqueueSnackbar(serverReason(error, 'We could not stop your link. Try again.'), { variant: 'error' });
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const save = async (body) => {
    try {
      const res = await calendarAPI.updateSettings(body);
      setSettings(res.data?.data || null);
      enqueueSnackbar('Saved. Your calendar picks this up the next time it checks.', { variant: 'success' });
      loadPreview();
    } catch (error) {
      enqueueSnackbar(serverReason(error, 'We could not save that. Try again.'), { variant: 'error' });
    }
  };

  const onCopy = async () => {
    const ok = await copyText(settings?.link?.https || '');
    enqueueSnackbar(ok ? 'Link copied' : 'Select the link and copy it.', { variant: ok ? 'success' : 'info' });
  };

  if (loading) {
    return (
      <Box>
        <PageHeader title="Calendar" icon={CalendarMonth} loading />
        <FormSkeleton />
      </Box>
    );
  }

  const link = settings?.link;
  const availableKinds = (settings?.kinds || []).filter((k) => k.available);

  return (
    <Box sx={{ maxWidth: 1000 }}>
      <PageHeader
        title="Calendar"
        subtitle="See your PropVantage diary in Google Calendar, Outlook or your iPhone"
        icon={CalendarMonth}
        actions={(
          <Button startIcon={<ArrowBack />} onClick={() => navigate('/profile')} sx={{ textTransform: 'none' }}>
            My profile
          </Button>
        )}
      />

      {loadError && <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>}

      {settings && (
        <>
          <Paper variant="outlined" sx={cardSx}>
            <Typography variant="h6" fontWeight={700} gutterBottom>Your calendar link</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Add this private link to your own calendar once. Your site visits, follow-ups, tasks and
              payment dues then show up there by themselves, and stay up to date as they change.
            </Typography>

            {!link ? (
              <Stack spacing={2} alignItems="flex-start">
                <Button
                  variant="contained"
                  startIcon={busy ? <CircularProgress size={18} color="inherit" /> : <CalendarMonth />}
                  onClick={makeLink}
                  disabled={busy}
                  sx={{ textTransform: 'none' }}
                >
                  Make my calendar link
                </Button>
                {(settings.retiredLinks || []).length > 0 && (
                  <Typography variant="caption" color="text.secondary">
                    Your earlier link is stopped. Calendars that still use it get nothing.
                  </Typography>
                )}
              </Stack>
            ) : (
              <Stack spacing={2}>
                <Alert severity="warning" icon={<Lock />}>
                  Keep this link private. Anyone who has it can see your site visits, follow-ups and
                  customer names (never phone numbers or PAN). If it was shared by mistake, make a new
                  link — the old one stops at once.
                </Alert>
                <TextField
                  fullWidth
                  label="Your private calendar link"
                  value={link.https}
                  InputProps={{
                    readOnly: true,
                    endAdornment: (
                      <InputAdornment position="end">
                        <Tooltip title="Copy link">
                          <IconButton onClick={onCopy} edge="end" aria-label="Copy link"><ContentCopy /></IconButton>
                        </Tooltip>
                      </InputAdornment>
                    ),
                  }}
                  onFocus={(e) => e.target.select()}
                />
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Button variant="contained" startIcon={<Google />} href={link.google} target="_blank" rel="noopener noreferrer" sx={{ textTransform: 'none' }}>
                    Add to Google Calendar
                  </Button>
                  <Button variant="outlined" startIcon={<Microsoft />} href={link.outlook} target="_blank" rel="noopener noreferrer" sx={{ textTransform: 'none' }}>
                    Add to Outlook
                  </Button>
                  <Button variant="outlined" startIcon={<Microsoft />} href={link.office365} target="_blank" rel="noopener noreferrer" sx={{ textTransform: 'none' }}>
                    Outlook (work account)
                  </Button>
                  <Button variant="outlined" startIcon={<Apple />} href={link.webcal} sx={{ textTransform: 'none' }}>
                    iPhone or Mac
                  </Button>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {settings.lastFetchedAt
                    ? `Last checked by ${settings.lastClient || 'a calendar'} on ${whenText(settings.lastFetchedAt)}.`
                    : 'No calendar has read your link yet. After you add it, items can take a few hours to appear — Google Calendar checks only a few times a day.'}
                </Typography>
                <Divider />
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Button startIcon={<Autorenew />} onClick={() => setConfirm('new')} disabled={busy} sx={{ textTransform: 'none' }}>
                    Make a new link
                  </Button>
                  <Button color="error" startIcon={<LinkOff />} onClick={() => setConfirm('stop')} disabled={busy} sx={{ textTransform: 'none' }}>
                    Stop my link
                  </Button>
                </Stack>
              </Stack>
            )}
          </Paper>

          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Paper variant="outlined" sx={cardSx}>
                <Typography variant="h6" fontWeight={700} gutterBottom>What to show</Typography>
                {availableKinds.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    There is nothing your role can show in a calendar yet. Ask your administrator if you need it.
                  </Typography>
                ) : (
                  <Stack spacing={0.5}>
                    {availableKinds.map((k) => (
                      <Box key={k.key}>
                        <FormControlLabel
                          control={(
                            <Switch
                              checked={Boolean(k.on)}
                              onChange={(e) => save({ include: { [k.key]: e.target.checked } })}
                              inputProps={{ 'aria-label': k.label }}
                            />
                          )}
                          label={<Typography variant="body1" fontWeight={600}>{k.label}</Typography>}
                        />
                        <Typography variant="caption" color="text.secondary" component="div" sx={{ ml: 6, mt: -0.5, mb: 1 }}>
                          {KIND_HINTS[k.key]}
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                )}

                {settings.canChoosePaymentScope && availableKinds.some((k) => k.key === 'payments' && k.on) && (
                  <FormControl sx={{ mt: 2 }}>
                    <FormLabel>Payment dues to show</FormLabel>
                    <RadioGroup
                      value={settings.paymentScope}
                      onChange={(e) => save({ paymentScope: e.target.value })}
                    >
                      <FormControlLabel value="mine" control={<Radio />} label="Only bookings I made" />
                      <FormControlLabel value="projects" control={<Radio />} label="Every booking in my projects" />
                    </RadioGroup>
                  </FormControl>
                )}

                <FormControl fullWidth sx={{ mt: 2 }} size="small">
                  <InputLabel id="cal-reminder">Reminder</InputLabel>
                  <Select
                    labelId="cal-reminder"
                    label="Reminder"
                    value={settings.reminderMinutes}
                    onChange={(e) => save({ reminderMinutes: Number(e.target.value) })}
                  >
                    {(settings.reminderChoices || []).map((m) => (
                      <MenuItem key={m} value={m}>{REMINDER_LABELS[m] || `${m} minutes before`}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
                  Items with no time (payment dues, milestones) remind you at 9 in the morning. Some calendars
                  use their own reminder settings instead.
                </Typography>
              </Paper>
            </Grid>

            <Grid item xs={12} md={6}>
              <Paper variant="outlined" sx={cardSx}>
                <Typography variant="h6" fontWeight={700} gutterBottom>How to add it</Typography>
                <Typography variant="subtitle2" sx={{ mt: 1 }}>Google Calendar</Typography>
                <Typography variant="body2" color="text.secondary">
                  Press “Add to Google Calendar” above and then “Add”. Or, on a computer, open Google Calendar,
                  next to “Other calendars” press +, choose “From URL”, paste your link and press “Add calendar”.
                </Typography>
                <Typography variant="subtitle2" sx={{ mt: 2 }}>Outlook</Typography>
                <Typography variant="body2" color="text.secondary">
                  Press “Add to Outlook” above. Or, in Outlook, choose “Add calendar”, then “Subscribe from web”,
                  paste your link, give it a name and press “Import”.
                </Typography>
                <Typography variant="subtitle2" sx={{ mt: 2 }}>iPhone</Typography>
                <Typography variant="body2" color="text.secondary">
                  Open this page on your iPhone and press “iPhone or Mac”, then “Subscribe”. Or go to
                  Settings → Calendar → Accounts → Add Account → Other → Add Subscribed Calendar, and paste your link.
                  In the PropVantage iPhone app you can also add items straight to the phone’s calendar.
                </Typography>
                <Alert severity="info" sx={{ mt: 2 }}>
                  Your calendar can show these items but cannot change them. To move a site visit or finish a
                  task, do it in PropVantage — your calendar follows.
                </Alert>
              </Paper>
            </Grid>
          </Grid>

          <Paper variant="outlined" sx={cardSx}>
            <Typography variant="h6" fontWeight={700} gutterBottom>Coming up in the next two weeks</Typography>
            {previewError && <Alert severity="error">{previewError}</Alert>}
            {!previewError && preview === null && <CircularProgress size={22} />}
            {!previewError && preview && preview.length === 0 && (
              <Typography variant="body2" color="text.secondary">Nothing in the next two weeks.</Typography>
            )}
            {!previewError && preview && preview.length > 0 && (
              <List dense disablePadding>
                {preview.slice(0, 30).map((item) => (
                  <ListItem
                    key={item.key}
                    disableGutters
                    secondaryAction={(
                      <Tooltip title="Open">
                        <IconButton edge="end" onClick={() => navigate(pathOf(item.url))} aria-label={`Open ${item.title}`}>
                          <OpenInNew fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                  >
                    <ListItemText
                      primary={item.title}
                      secondary={itemWhen(item)}
                    />
                    <Chip label={item.kindLabel} size="small" sx={{ mr: 5 }} />
                  </ListItem>
                ))}
              </List>
            )}
          </Paper>

          {(settings.recentFetches || []).length > 0 && (
            <Paper variant="outlined" sx={cardSx}>
              <Typography variant="h6" fontWeight={700} gutterBottom>When your link was read</Typography>
              <List dense disablePadding>
                {settings.recentFetches.slice(0, 10).map((f, i) => (
                  <ListItem key={`${f.at}-${i}`} disableGutters>
                    <ListItemText
                      primary={`${f.client || 'A calendar'} · ${fetchResultText(f)}`}
                      secondary={whenText(f.at)}
                      primaryTypographyProps={{ color: f.result === 'served' ? 'text.primary' : 'warning.main' }}
                    />
                  </ListItem>
                ))}
              </List>
            </Paper>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirm === 'new'}
        title="Make a new link?"
        message="Your old link stops working at once, and any calendar using it will empty. Add the new link to your calendar afterwards."
        confirmLabel="Make a new link"
        variant="warning"
        loading={busy}
        onConfirm={makeLink}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'stop'}
        title="Stop your calendar link?"
        message="Your items will disappear from your calendar the next time it checks. You can make a new link at any time."
        confirmLabel="Stop my link"
        variant="danger"
        loading={busy}
        onConfirm={stopLink}
        onCancel={() => setConfirm(null)}
      />
    </Box>
  );
};

export default CalendarLinkPage;
