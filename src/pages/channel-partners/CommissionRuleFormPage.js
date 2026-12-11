// File: src/pages/channel-partners/CommissionRuleFormPage.js
// Description: Add / edit a commission rule. One short form: which project,
//   how much, of what, paid when, TDS. The rest is under "More details".
//   Server: POST/PUT /api/channel-partners/commission-rules.

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, TextField, MenuItem, Button, Card, CardContent, Stack, IconButton,
  Alert, CircularProgress, Autocomplete, Typography, Collapse,
  ToggleButton, ToggleButtonGroup, InputAdornment,
} from '@mui/material';
import { Delete, Add, ExpandMore, ExpandLess } from '@mui/icons-material';
import { channelPartnerAPI, projectAPI } from '../../services/api';
import PageHeader from '../../components/common/PageHeader';
import { serverReason } from '../../utils/plainError';
import { TRIGGERS, TRIGGER_LABEL } from './commissionText';
import { rateText } from './CommissionRulesPanel';

const RULES_PATH = '/channel-partners/commission-records?tab=rules';
const IN_PARTS = 'parts';

// Nothing is pre-filled: the rate and TDS are typed by the person.
const emptyForm = {
  name: '', description: '', appliesToProject: null,
  method: 'percentage', percentage: '', flatAmount: '', basis: 'sale_price',
  paidWhen: 'on_booking', parts: [],
  tdsPercent: '', status: 'active',
};

const newPart = () => ({
  label: '', percentage: '', trigger: 'on_booking', _key: `p${Date.now()}${Math.random()}`,
});

const CommissionRuleFormPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [form, setForm] = useState(emptyForm);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    projectAPI.getProjects()
      .then((res) => {
        const list = res.data?.data || res.data || [];
        setProjects(Array.isArray(list) ? list : []);
      })
      .catch(() => setProjects([]));
  }, []);

  const load = useCallback(async () => {
    if (!isEdit) return;
    setLoading(true);
    try {
      const res = await channelPartnerAPI.getCommissionRule(id);
      const d = res.data.data;
      const parts = d.payout?.schedule === 'tranches' ? d.payout.tranches || [] : [];
      const oneFullPart = parts.length === 1 && Number(parts[0].percentage) === 100;
      setForm({
        name: d.name || '',
        description: d.description || '',
        appliesToProject: d.appliesToProject?._id || d.appliesToProject || null,
        method: d.rate?.method === 'flat' ? 'flat' : 'percentage',
        percentage: d.rate?.percentage ?? '',
        flatAmount: d.rate?.flatAmount ?? '',
        basis: d.rate?.basis || 'sale_price',
        paidWhen: parts.length === 0 ? 'on_booking' : oneFullPart ? parts[0].trigger : IN_PARTS,
        parts: parts.length > 0 && !oneFullPart
          ? parts.map((t, i) => ({ label: t.label, percentage: t.percentage, trigger: t.trigger, _key: `p${i}` }))
          : [],
        tdsPercent: d.tdsPercent ?? '',
        status: d.status || 'active',
      });
    } catch (e) {
      setLoadFailed(true);
      setError('We could not open this rule. Check your internet and try again.');
    } finally {
      setLoading(false);
    }
  }, [id, isEdit]);

  useEffect(() => {
    load();
  }, [load]);

  const set = (key, value) => setForm((p) => ({ ...p, [key]: value }));
  const setPart = (i, key, value) => setForm((p) => {
    const parts = [...p.parts];
    parts[i] = { ...parts[i], [key]: value };
    return { ...p, parts };
  });
  const addPart = () => setForm((p) => ({ ...p, parts: [...p.parts, newPart()] }));
  const removePart = (i) => setForm((p) => ({ ...p, parts: p.parts.filter((_, idx) => idx !== i) }));

  const choosePaidWhen = (value) => setForm((p) => ({
    ...p,
    paidWhen: value,
    parts: value === IN_PARTS && p.parts.length === 0 ? [newPart(), newPart()] : p.parts,
  }));

  const partsTotal = form.parts.reduce((a, t) => a + (Number(t.percentage) || 0), 0);

  const save = async () => {
    const isFlat = form.method === 'flat';
    const amount = Number(isFlat ? form.flatAmount : form.percentage);
    if (!(amount > 0)) {
      setError(isFlat ? 'Enter the commission amount in rupees.' : 'Enter the commission percentage.');
      return;
    }
    if (!isFlat && amount > 100) {
      setError('The commission percentage cannot be more than 100.');
      return;
    }
    const tds = Number(form.tdsPercent);
    if (form.tdsPercent === '' || Number.isNaN(tds) || tds < 0 || tds > 100) {
      setError('Enter the TDS percentage. Enter 0 if no TDS is cut.');
      return;
    }
    if (form.paidWhen === IN_PARTS) {
      if (form.parts.length < 2) {
        setError('Add at least two parts, or choose one time to pay.');
        return;
      }
      if (Math.abs(partsTotal - 100) > 0.01) {
        setError(`The parts must add up to 100%. They now add up to ${partsTotal}%.`);
        return;
      }
    }

    const rate = {
      method: isFlat ? 'flat' : 'percentage',
      percentage: isFlat ? 0 : amount,
      flatAmount: isFlat ? amount : 0,
      basis: form.basis,
    };
    let payout = { schedule: 'lump_sum', tranches: [] };
    if (form.paidWhen === IN_PARTS) {
      payout = {
        schedule: 'tranches',
        tranches: form.parts.map((t) => ({
          label: (t.label || '').trim() || TRIGGER_LABEL[t.trigger],
          percentage: Number(t.percentage) || 0,
          trigger: t.trigger,
        })),
      };
    } else if (form.paidWhen !== 'on_booking') {
      // The server pays "all at once" on booking. For any other single time we
      // send one part of 100% with that time.
      payout = {
        schedule: 'tranches',
        tranches: [{ label: 'Full commission', percentage: 100, trigger: form.paidWhen }],
      };
    }
    const projectName = projects.find((p) => p._id === form.appliesToProject)?.name;
    const payload = {
      // The server needs a name. If none is typed we build it from the rule itself.
      name: form.name.trim() || `${rateText(rate)} – ${projectName || 'All projects'}`,
      description: form.description,
      appliesToProject: form.appliesToProject || null,
      rate,
      payout,
      tdsPercent: tds,
      status: form.status,
    };

    setSaving(true);
    setError('');
    try {
      if (isEdit) {
        await channelPartnerAPI.updateCommissionRule(id, payload);
      } else {
        await channelPartnerAPI.createCommissionRule(payload);
      }
      navigate(RULES_PATH);
    } catch (e) {
      setError(serverReason(e, 'We could not save this rule. Check the details and try again.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (loadFailed) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>
        <Button variant="contained" onClick={() => navigate(RULES_PATH)}>Back to commission rules</Button>
      </Box>
    );
  }

  const isFlat = form.method === 'flat';

  return (
    <Box sx={{ p: 3, maxWidth: 640 }}>
      <PageHeader
        title={isEdit ? 'Edit commission rule' : 'Add commission rule'}
        subtitle="Applies to new bookings that come through a channel partner. It is the same for every channel partner."
      />

      <Card>
        <CardContent>
          <Stack spacing={2.5}>
            <Autocomplete
              options={projects}
              value={projects.find((p) => p._id === form.appliesToProject) || null}
              getOptionLabel={(o) => o.name || ''}
              isOptionEqualToValue={(o, v) => o._id === v._id}
              onChange={(e, val) => set('appliesToProject', val?._id || null)}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Project"
                  placeholder="All projects"
                  InputLabelProps={{ ...params.InputLabelProps, shrink: true }}
                  helperText="Leave empty to use this rule for all projects."
                />
              )}
            />

            <Box>
              <Typography variant="body2" sx={{ mb: 1 }}>Commission</Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'flex-start' }}>
                <ToggleButtonGroup
                  exclusive
                  size="small"
                  value={form.method}
                  onChange={(e, v) => v && set('method', v)}
                  aria-label="Commission type"
                >
                  <ToggleButton value="percentage">Percentage</ToggleButton>
                  <ToggleButton value="flat">Fixed amount</ToggleButton>
                </ToggleButtonGroup>
                {isFlat ? (
                  <TextField
                    size="small"
                    type="number"
                    label="Amount for each booking"
                    value={form.flatAmount}
                    onChange={(e) => set('flatAmount', e.target.value)}
                    InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                    inputProps={{ min: 0 }}
                    sx={{ flex: 1 }}
                  />
                ) : (
                  <>
                    <TextField
                      size="small"
                      type="number"
                      label="Percentage"
                      value={form.percentage}
                      onChange={(e) => set('percentage', e.target.value)}
                      InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                      inputProps={{ min: 0, max: 100, step: 'any' }}
                      sx={{ width: { sm: 140 } }}
                    />
                    <TextField
                      size="small"
                      select
                      label="Of"
                      value={form.basis}
                      onChange={(e) => set('basis', e.target.value)}
                      sx={{ flex: 1 }}
                    >
                      <MenuItem value="sale_price">Booking price</MenuItem>
                      <MenuItem value="base_price">Base price of the unit</MenuItem>
                    </TextField>
                  </>
                )}
              </Stack>
            </Box>

            <TextField
              select
              label="Paid when"
              value={form.paidWhen}
              onChange={(e) => choosePaidWhen(e.target.value)}
              helperText="This is a note for your team. You still mark each payment as paid yourself."
            >
              {TRIGGERS.map((t) => (
                <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>
              ))}
              <MenuItem value={IN_PARTS}>In parts</MenuItem>
            </TextField>

            {form.paidWhen === IN_PARTS && (
              <Box>
                {form.parts.map((t, i) => (
                  <Stack key={t._key} direction="row" spacing={1} sx={{ mb: 1 }} alignItems="center">
                    <TextField
                      size="small"
                      type="number"
                      label="Share"
                      value={t.percentage}
                      onChange={(e) => setPart(i, 'percentage', e.target.value)}
                      InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                      sx={{ width: 120 }}
                    />
                    <TextField
                      size="small"
                      select
                      label="Paid when"
                      value={t.trigger}
                      onChange={(e) => setPart(i, 'trigger', e.target.value)}
                      sx={{ flex: 1 }}
                    >
                      {TRIGGERS.map((tr) => (
                        <MenuItem key={tr.value} value={tr.value}>{tr.label}</MenuItem>
                      ))}
                    </TextField>
                    <IconButton aria-label="Remove this part" onClick={() => removePart(i)}>
                      <Delete />
                    </IconButton>
                  </Stack>
                ))}
                <Button size="small" startIcon={<Add />} onClick={addPart}>Add part</Button>
                <Typography
                  variant="caption"
                  sx={{ display: 'block', mt: 1 }}
                  color={Math.abs(partsTotal - 100) <= 0.01 ? 'text.secondary' : 'error'}
                >
                  Total: {partsTotal}%. It must be 100%.
                </Typography>
              </Box>
            )}

            <TextField
              type="number"
              label="TDS"
              value={form.tdsPercent}
              onChange={(e) => set('tdsPercent', e.target.value)}
              InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
              inputProps={{ min: 0, max: 100, step: 'any' }}
              helperText="Tax cut from the commission before you pay the channel partner. Enter 0 for none."
            />

            <Box>
              <Button
                size="small"
                onClick={() => setMoreOpen((o) => !o)}
                endIcon={moreOpen ? <ExpandLess /> : <ExpandMore />}
              >
                More details
              </Button>
              <Collapse in={moreOpen} unmountOnExit>
                <Stack spacing={2} sx={{ mt: 2 }}>
                  <TextField
                    label="Rule name"
                    value={form.name}
                    onChange={(e) => set('name', e.target.value)}
                    helperText="If left empty, the rule is named after its rate and project."
                  />
                  <TextField
                    label="Note"
                    value={form.description}
                    onChange={(e) => set('description', e.target.value)}
                  />
                  <TextField
                    select
                    label="Use this rule"
                    value={form.status}
                    onChange={(e) => set('status', e.target.value)}
                    helperText="A rule not in use is kept but ignored for new bookings."
                  >
                    <MenuItem value="active">In use</MenuItem>
                    <MenuItem value="inactive">Not in use</MenuItem>
                  </TextField>
                </Stack>
              </Collapse>
            </Box>

            {error && <Alert severity="error">{error}</Alert>}

            <Stack direction="row" spacing={2}>
              <Button variant="contained" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save rule'}
              </Button>
              <Button onClick={() => navigate(RULES_PATH)} disabled={saving}>Cancel</Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
};

export default CommissionRuleFormPage;
