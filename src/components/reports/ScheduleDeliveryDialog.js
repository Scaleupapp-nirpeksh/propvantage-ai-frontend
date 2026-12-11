// File: src/components/reports/ScheduleDeliveryDialog.js
import React, { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Switch, FormControlLabel,
  TextField, MenuItem, Typography, Box, Divider, Chip, Alert, Collapse,
  ToggleButton, ToggleButtonGroup, RadioGroup, Radio, Stack,
} from '@mui/material';
import { Add, ExpandMore, ExpandLess, PersonAdd } from '@mui/icons-material';
import {
  FREQUENCIES, FREQUENCY_LABELS, DAY_OPTIONS, DATE_OPTIONS, timeOptions, zoneOptions, browserZone,
  toServerSchedule, scheduleToWords, addRecipients, peopleCount,
} from './scheduleWords';

const LINK_DAYS = [30, 90, 180, 365];

/**
 * When a report is created and sent, and who gets it.
 * Works on its own copy and hands everything back in one go when the person saves.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {object} props.schedule  template.schedule
 * @param {object} props.delivery  template.delivery ({ mode, recipients: [{ email, name?, role? }], … })
 * @param {object} props.access    template.access ({ gate, expiresAfterDays })
 * @param {string} [props.myEmail] the signed-in person's email, for "Add me"
 * @param {boolean} [props.saving]
 * @param {(next: { schedule, delivery, access }) => void} props.onSave
 * @param {() => void} props.onClose
 */
const ScheduleDeliveryDialog = ({ open, schedule = {}, delivery = {}, access = {}, myEmail = '', saving = false, onSave, onClose }) => {
  const [draft, setDraft] = useState(() => toServerSchedule(schedule));
  const [people, setPeople] = useState([]);
  const [mode, setMode] = useState('review_then_send');
  const [gate, setGate] = useState('email');
  const [linkDays, setLinkDays] = useState(90);
  const [typed, setTyped] = useState('');
  const [emailError, setEmailError] = useState(null);
  const [moreOpen, setMoreOpen] = useState(false);

  // Start from what is saved each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    // A report that was never scheduled starts in this browser's time zone (India time for most people).
    const start = toServerSchedule({ ...schedule, timezone: schedule.enabled ? schedule.timezone : browserZone() });
    setDraft(start);
    setPeople((Array.isArray(delivery.recipients) ? delivery.recipients : []).filter((r) => r && r.email));
    setMode(delivery.mode || 'review_then_send');
    setGate(access.gate || 'email');
    setLinkDays(Number(access.expiresAfterDays) || 90);
    setTyped('');
    setEmailError(null);
    setMoreOpen(false);
    // Only when it opens: typing must not be thrown away if the page re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const patch = (change) => setDraft((d) => ({ ...d, ...change }));

  const addTyped = (text = typed) => {
    const result = addRecipients(people, text);
    if (result.error) { setEmailError(result.error); return null; }
    setPeople(result.recipients);
    setTyped('');
    setEmailError(null);
    return result.recipients;
  };

  const removePerson = (email) => setPeople((list) => list.filter((r) => r.email !== email));

  const myEmailOnList = myEmail && people.some((r) => String(r.email).toLowerCase() === myEmail.toLowerCase());

  const handleSave = () => {
    // Anything still sitting in the email box counts, as long as it is a full address.
    const finalPeople = typed.trim() ? addTyped() : people;
    if (!finalPeople) return;
    onSave({
      schedule: toServerSchedule(draft),
      delivery: { ...delivery, mode, recipients: finalPeople.map(({ _key, ...r }) => r) },
      access: { ...access, gate, expiresAfterDays: linkDays },
    });
  };

  const words = scheduleToWords(draft, { withZone: true });
  const linkDayChoices = LINK_DAYS.includes(linkDays) ? LINK_DAYS : [...LINK_DAYS, linkDays].sort((a, b) => a - b);

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Schedule and send</DialogTitle>
      <DialogContent>
        <FormControlLabel
          control={<Switch checked={draft.enabled} onChange={(e) => patch({ enabled: e.target.checked })} />}
          label="Create and send this report regularly"
        />

        {draft.enabled ? (
          <Box sx={{ mt: 1.5 }}>
            <Typography variant="subtitle2" sx={{ mb: 0.75 }}>How often</Typography>
            <ToggleButtonGroup
              exclusive fullWidth size="small" color="primary" value={draft.frequency}
              onChange={(_e, value) => { if (value) patch({ frequency: value }); }}
            >
              {FREQUENCIES.map((f) => (
                <ToggleButton key={f} value={f} sx={{ textTransform: 'none' }}>{FREQUENCY_LABELS[f]}</ToggleButton>
              ))}
            </ToggleButtonGroup>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 2 }}>
              {draft.frequency === 'weekly' && (
                <TextField select fullWidth size="small" label="On" value={draft.dayOfWeek}
                  onChange={(e) => patch({ dayOfWeek: Number(e.target.value) })}>
                  {DAY_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
              )}
              {draft.frequency === 'monthly' && (
                <TextField select fullWidth size="small" label="On the" value={draft.dayOfMonth}
                  onChange={(e) => patch({ dayOfMonth: Number(e.target.value) })}
                  SelectProps={{ MenuProps: { PaperProps: { sx: { maxHeight: 280 } } } }}>
                  {DATE_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
              )}
              <TextField select fullWidth size="small" label="At" value={draft.time}
                onChange={(e) => patch({ time: e.target.value })}
                SelectProps={{ MenuProps: { PaperProps: { sx: { maxHeight: 280 } } } }}>
                {timeOptions(draft.time).map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
              <TextField select fullWidth size="small" label="Time zone" value={draft.timezone}
                onChange={(e) => patch({ timezone: e.target.value })}>
                {zoneOptions(draft.timezone).map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Stack>

            {draft.frequency === 'monthly' && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                Dates stop at the 28th so that no month is missed.
              </Typography>
            )}

            <Alert severity="info" icon={false} sx={{ mt: 2 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{words}</Typography>
            </Alert>
          </Box>
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            This report is created only when someone presses “Create report now”.
          </Typography>
        )}

        <Divider sx={{ my: 2.5 }} />

        <Typography variant="subtitle2">Who gets it by email</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
          Each person gets a link to open the report.
        </Typography>

        {people.length > 0 && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}>
            {people.map((r) => (
              <Chip key={r.email} label={r.name ? `${r.name} (${r.email})` : r.email}
                onDelete={() => removePerson(r.email)} />
            ))}
          </Box>
        )}

        <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
          <TextField
            fullWidth size="small" label="Email address" placeholder="name@company.com"
            value={typed} error={Boolean(emailError)} helperText={emailError || ' '}
            onChange={(e) => { setTyped(e.target.value); if (emailError) setEmailError(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTyped(); } }}
          />
          <Button variant="outlined" startIcon={<Add />} onClick={() => addTyped()} disabled={!typed.trim()}
            sx={{ flexShrink: 0, height: 40 }}>
            Add
          </Button>
        </Box>
        {myEmail && !myEmailOnList && (
          <Button size="small" startIcon={<PersonAdd />} onClick={() => addTyped(myEmail)} sx={{ mt: -1 }}>
            Add me ({myEmail})
          </Button>
        )}

        {draft.enabled && people.length === 0 && (
          <Alert severity="warning" sx={{ mt: 1.5 }}>
            Nobody is on the list yet. The report will still be created and kept under Past reports, but no email will go out.
          </Alert>
        )}

        {draft.enabled && (
          <>
            <Divider sx={{ my: 2.5 }} />
            <Typography variant="subtitle2">Before it is emailed</Typography>
            <RadioGroup value={mode} onChange={(e) => setMode(e.target.value)}>
              <FormControlLabel value="review_then_send" control={<Radio size="small" />}
                label="Someone approves it first, then emails it" />
              <FormControlLabel value="auto_send" control={<Radio size="small" />}
                label={people.length ? `Email it straight away to ${peopleCount(people.length)}, with no approval` : 'Email it straight away, with no approval'} />
            </RadioGroup>
          </>
        )}

        <Button size="small" color="inherit" onClick={() => setMoreOpen((v) => !v)}
          endIcon={moreOpen ? <ExpandLess /> : <ExpandMore />} sx={{ mt: 1.5, color: 'text.secondary' }}>
          More options
        </Button>
        <Collapse in={moreOpen} unmountOnExit>
          <Stack spacing={2} sx={{ mt: 1.5 }}>
            <TextField select fullWidth size="small" label="To open the report, the reader" value={gate}
              onChange={(e) => setGate(e.target.value)}>
              <MenuItem value="email">Types their email</MenuItem>
              <MenuItem value="email_otp">Types their email and a code we email them (safer)</MenuItem>
              {gate === 'public' && <MenuItem value="public">Needs nothing. Anyone with the link can open it</MenuItem>}
            </TextField>
            <TextField select fullWidth size="small" label="The link keeps working for" value={linkDays}
              onChange={(e) => setLinkDays(Number(e.target.value))}>
              {linkDayChoices.map((d) => <MenuItem key={d} value={d}>{d} days</MenuItem>)}
            </TextField>
          </Stack>
        </Collapse>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving…' : 'Save schedule'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ScheduleDeliveryDialog;
