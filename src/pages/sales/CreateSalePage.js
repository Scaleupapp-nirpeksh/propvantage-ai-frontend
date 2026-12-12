/**
 * File: src/pages/sales/CreateSalePage.js
 * New booking in three steps: Unit -> Customer -> Cost sheet and payment plan.
 *
 * Prices are never made up here. The cost sheet comes from the server
 * (POST /api/pricing/cost-sheet/:unitId — unit price, floor rise, location
 * charges, the project's extra charges and its GST rate). Anything the server
 * does not define is left out; the person can add a charge by name and amount.
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  TextField,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Divider,
  Alert,
  CircularProgress,
  IconButton,
  Stack,
  InputAdornment,
  List,
  ListItemButton,
  ListItemText,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Stepper,
  Step,
  StepButton,
  Radio,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import { ArrowBack, Search, Add, ExpandMore, DeleteOutline } from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { projectAPI, unitAPI, leadAPI, salesAPI, pricingAPI, projectPaymentAPI } from '../../services/api';
import { formatCurrency, formatDate } from '../../utils/formatters';
import ChannelPartnerAttributionFields from '../../components/channel-partners/ChannelPartnerAttributionFields';
import { serverReason } from '../../utils/plainError';

// ============================================================================
// HELPERS
// ============================================================================

const STEPS = ['Unit', 'Customer', 'Cost sheet and payment plan'];
const FLATS_SHOWN = 50;

const idOf = (x) => (x && typeof x === 'object' ? x._id || x.id : x) || '';

const leadName = (lead) =>
  [lead?.firstName, lead?.lastName].filter(Boolean).join(' ').trim() || 'No name';

const digitsOf = (text) => String(text || '').replace(/\D/g, '');

// A typed amount -> a number (0 when empty or not a number).
const toAmount = (value) => {
  const n = Number(String(value ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// The lead search on the server is a pattern match; "+91" must be sent as plain text.
const plainSearch = (text) => text.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const flatLabel = (unit) => {
  if (!unit) return '';
  const tower = unit.tower?.towerName;
  return tower ? `${tower} - ${unit.unitNumber}` : unit.unitNumber;
};

// Names the server uses for its own cost sheet lines -> the words we show.
const SERVER_LINE_NAMES = {
  'Base Price': 'Base price',
  'Floor Rise Charges': 'Floor rise charges',
  'PLC (Park Facing)': 'PLC (park facing)',
  'PLC (Corner Unit)': 'PLC (corner unit)',
};

/**
 * Read the server's cost sheet (services/pricingService.js generateCostSheetForUnit):
 * { costBreakdown: [{ item, amount, isBold? }], finalPayableAmount }.
 * Charge lines come before the "Sub-Total" row; the GST row, if the project
 * has a GST rate, comes after it as "GST (5%)".
 */
const readServerCostSheet = (sheet) => {
  const rows = Array.isArray(sheet?.costBreakdown) ? sheet.costBreakdown : [];
  const lines = [];
  let gstRate = null;
  let pastSubTotal = false;

  rows.forEach((row) => {
    const item = String(row?.item || '');
    const amount = Number(row?.amount);
    if (!item || !Number.isFinite(amount)) return;
    if (row.isBold || item === 'Sub-Total') {
      pastSubTotal = true;
      return;
    }
    if (!pastSubTotal) {
      lines.push({
        name: SERVER_LINE_NAMES[item] || item,
        amount,
        category: item === 'Base Price' ? 'base_price' : 'other_charges',
      });
      return;
    }
    const gst = /^GST \(([\d.]+)%\)$/.exec(item);
    if (gst) gstRate = Number(gst[1]);
  });

  return lines.length > 0 ? { lines, gstRate } : null;
};

/**
 * Due dates worked out the same way the server does when it makes the real
 * instalments (services/paymentService.js createPaymentPlan): "time_based"
 * rows add their days to the row before; every other row counts from booking.
 */
const buildSchedule = (plan, total) => {
  if (!plan || !Array.isArray(plan.installments)) return [];
  let runningDays = 0;
  return plan.installments.map((inst, index) => {
    const dueDate = new Date();
    if (inst.milestoneType === 'time_based') {
      runningDays += Number(inst.dueAfterDays) || 0;
      dueDate.setDate(dueDate.getDate() + runningDays);
    } else {
      dueDate.setDate(dueDate.getDate() + (Number(inst.dueAfterDays) || 0));
    }
    return {
      installmentNumber: inst.installmentNumber || index + 1,
      description: inst.description,
      percentage: inst.percentage,
      amount: Math.round((total * (Number(inst.percentage) || 0)) / 100),
      dueDate: dueDate.toISOString(),
      milestoneType: inst.milestoneType,
    };
  });
};

// Carry the lead's broker over to the booking so it is not lost.
const brokerFromLead = (lead) => {
  const attribution = lead?.channelPartnerAttribution;
  if (attribution?.viaChannelPartner !== true) return { viaChannelPartner: false, partners: [] };
  return {
    viaChannelPartner: true,
    partners: (attribution.partners || [])
      .filter((p) => p && p.channelPartner)
      .map((p) => ({
        channelPartner: p.channelPartner?._id || p.channelPartner,
        agent: p.agent?._id || p.agent || null,
        agentUser: p.agentUser?._id || p.agentUser || null,
        sharePct: Number(p.sharePct) || 0,
      })),
  };
};

// ============================================================================
// STEP 1 — FLAT
// ============================================================================

const FlatStep = ({ projects, projectId, onProjectChange, units, unitsLoading, unitsFailed, unit, onChoose }) => {
  const [towerId, setTowerId] = useState('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    setTowerId('all');
    setQuery('');
  }, [projectId]);

  const towers = useMemo(() => {
    const seen = new Map();
    units.forEach((u) => {
      const id = idOf(u.tower);
      if (id && !seen.has(id)) seen.set(id, u.tower?.towerName || 'Tower');
    });
    return Array.from(seen, ([id, name]) => ({ id, name }));
  }, [units]);

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    return units.filter((u) => {
      if (towerId !== 'all' && idOf(u.tower) !== towerId) return false;
      if (q && !String(u.unitNumber || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [units, towerId, query]);

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" sx={{ mb: 2 }}>Choose the unit</Typography>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
          <TextField
            select
            fullWidth
            size="small"
            label="Project"
            value={projectId}
            onChange={(e) => onProjectChange(e.target.value)}
          >
            {projects.map((p) => (
              <MenuItem key={p._id} value={p._id}>{p.name}</MenuItem>
            ))}
          </TextField>
          {towers.length > 0 && (
            <TextField
              select
              fullWidth
              size="small"
              label="Tower"
              value={towerId}
              onChange={(e) => setTowerId(e.target.value)}
            >
              <MenuItem value="all">All towers</MenuItem>
              {towers.map((t) => (
                <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>
              ))}
            </TextField>
          )}
          <TextField
            fullWidth
            size="small"
            label="Unit no."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={!projectId}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start"><Search fontSize="small" /></InputAdornment>
              ),
            }}
          />
        </Stack>

        {!projectId && (
          <Typography variant="body2" color="text.secondary">
            {projects.length === 0 ? 'No projects yet. Add a project first.' : 'Choose a project to see its units.'}
          </Typography>
        )}

        {projectId && unitsLoading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>
        )}

        {projectId && !unitsLoading && unitsFailed && (
          <Alert severity="error">We could not get the units. Check your internet and choose the project again.</Alert>
        )}

        {projectId && !unitsLoading && !unitsFailed && matching.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            {units.length === 0
              ? 'No units are available in this project.'
              : 'No unit matches. Check the unit no. or the tower.'}
          </Typography>
        )}

        {projectId && !unitsLoading && matching.length > 0 && (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox" />
                    <TableCell>Unit no.</TableCell>
                    <TableCell>Tower</TableCell>
                    <TableCell>Floor</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell align="right">Area (sq ft)</TableCell>
                    <TableCell align="right">Price</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {matching.slice(0, FLATS_SHOWN).map((u) => {
                    const chosen = unit && unit._id === u._id;
                    return (
                      <TableRow
                        key={u._id}
                        hover
                        selected={!!chosen}
                        onClick={() => onChoose(u)}
                        sx={{ cursor: 'pointer' }}
                      >
                        <TableCell padding="checkbox">
                          <Radio checked={!!chosen} size="small" inputProps={{ 'aria-label': `Choose unit ${u.unitNumber}` }} />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>{u.unitNumber}</TableCell>
                        <TableCell>{u.tower?.towerName || '-'}</TableCell>
                        <TableCell>{u.floor ?? '-'}</TableCell>
                        <TableCell>{u.type || '-'}</TableCell>
                        <TableCell align="right">{u.areaSqft ? Number(u.areaSqft).toLocaleString('en-IN') : '-'}</TableCell>
                        <TableCell align="right">{u.currentPrice ? formatCurrency(u.currentPrice) : 'Not set'}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            {matching.length > FLATS_SHOWN && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                Showing {FLATS_SHOWN} of {matching.length} units. Type the unit no. to find one.
              </Typography>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};

// ============================================================================
// STEP 2 — BUYER
// ============================================================================

const AddBuyerDialog = ({ open, onClose, projectId, assignedTo, onCreated }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const [existing, setExisting] = useState(null);

  useEffect(() => {
    if (open) {
      setName('');
      setPhone('');
      setErrors({});
      setFailure('');
      setExisting(null);
    }
  }, [open]);

  const save = async (skipExistingCheck) => {
    const nextErrors = {};
    const cleanName = name.trim().replace(/\s+/g, ' ');
    const cleanPhone = phone.trim();
    if (!cleanName) nextErrors.name = 'Enter the name';
    if (!cleanPhone) nextErrors.phone = 'Enter the phone number';
    else if (!/^[+]?[\d\s\-()]{10,}$/.test(cleanPhone)) nextErrors.phone = 'Enter a phone number with at least 10 digits';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setFailure('');
    setSaving(true);
    try {
      // The server does not stop two leads with one phone number, so look first.
      if (!skipExistingCheck) {
        const last10 = digitsOf(cleanPhone).slice(-10);
        try {
          const res = await leadAPI.getLeads({ search: last10, limit: 10 });
          const found = (res.data?.data?.leads || []).find((l) => digitsOf(l.phone).slice(-10) === last10);
          if (found) {
            setExisting(found);
            return;
          }
        } catch (lookupError) {
          // Could not look; carry on and let the server decide.
        }
      }

      const [firstName, ...rest] = cleanName.split(' ');
      const res = await leadAPI.createLead({
        project: projectId,
        firstName,
        lastName: rest.join(' '),
        phone: cleanPhone,
        assignedTo,
      });
      const created = res.data?.data || res.data;
      if (!created?._id) throw new Error('No lead returned');
      onCreated(created);
    } catch (error) {
      console.error('Error adding buyer:', error);
      setFailure(serverReason(error, 'We could not add this customer. Check your internet and try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Add a new customer</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {failure && <Alert severity="error">{failure}</Alert>}
          {existing && (
            <Alert
              severity="warning"
              action={
                <Button color="inherit" size="small" onClick={() => onCreated(existing)}>
                  Use this lead
                </Button>
              }
            >
              A lead with this phone number already exists: {leadName(existing)}.
            </Alert>
          )}
          <TextField
            label="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={!!errors.name}
            helperText={errors.name}
            autoFocus
            fullWidth
          />
          <TextField
            label="Phone"
            value={phone}
            onChange={(e) => { setPhone(e.target.value); setExisting(null); }}
            error={!!errors.phone}
            helperText={errors.phone}
            inputProps={{ inputMode: 'tel' }}
            fullWidth
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving} color="inherit">Cancel</Button>
        {existing ? (
          <Button onClick={() => save(true)} disabled={saving}>Add as a new lead anyway</Button>
        ) : (
          <Button variant="contained" onClick={() => save(false)} disabled={saving}>
            {saving ? 'Adding...' : 'Add customer'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

const BuyerStep = ({ buyer, onChoose, projectId, assignedTo, broker, onBrokerChange }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchFailed(false);
      try {
        const params = { limit: 20 };
        if (query.trim()) params.search = plainSearch(query);
        const res = await leadAPI.getLeads(params);
        const list = res.data?.data?.leads || res.data?.leads || [];
        if (!cancelled) setResults(Array.isArray(list) ? list : []);
      } catch (error) {
        if (!cancelled) {
          setResults([]);
          setSearchFailed(true);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const leadHasBroker = buyer?.channelPartnerAttribution?.viaChannelPartner === true;

  return (
    <Stack spacing={2}>
      <Card>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 2 }}>Choose the customer</Typography>

          {buyer && (
            <Alert severity="success" sx={{ mb: 2 }} action={
              <Button color="inherit" size="small" onClick={() => onChoose(null)}>Change</Button>
            }>
              {leadName(buyer)}{buyer.phone ? ` - ${buyer.phone}` : ''}
            </Alert>
          )}

          {!buyer && (
            <>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 1 }}>
                <TextField
                  fullWidth
                  size="small"
                  placeholder="Search leads by name or phone"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  inputProps={{ 'aria-label': 'Search leads by name or phone' }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start"><Search fontSize="small" /></InputAdornment>
                    ),
                    endAdornment: searching ? <CircularProgress size={16} /> : null,
                  }}
                />
                <Button
                  variant="outlined"
                  startIcon={<Add />}
                  onClick={() => setAddOpen(true)}
                  disabled={!projectId}
                  sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                >
                  Add a new customer
                </Button>
              </Stack>

              {searchFailed && (
                <Alert severity="error" sx={{ mt: 1 }}>We could not get the leads. Check your internet and try again.</Alert>
              )}

              {!searchFailed && !searching && results.length === 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                  {query.trim() ? 'No lead matches. Check the spelling, or add a new customer.' : 'No leads yet. Add a new customer.'}
                </Typography>
              )}

              {results.length > 0 && (
                <List dense disablePadding>
                  {results.map((lead) => (
                    <ListItemButton key={lead._id} divider onClick={() => onChoose(lead)}>
                      <ListItemText primary={leadName(lead)} secondary={lead.phone || 'No phone number'} />
                    </ListItemButton>
                  ))}
                </List>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Accordion defaultExpanded={broker.viaChannelPartner} disableGutters>
        <AccordionSummary expandIcon={<ExpandMore />}>
          <Typography variant="subtitle2">More details: channel partner</Typography>
        </AccordionSummary>
        <AccordionDetails>
          {leadHasBroker && (
            <Alert severity="info" sx={{ mb: 2 }}>
              The channel partner is filled in from the lead. Untick only if this booking did not come through a channel partner.
            </Alert>
          )}
          <ChannelPartnerAttributionFields value={broker} onChange={onBrokerChange} />
        </AccordionDetails>
      </Accordion>

      <AddBuyerDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        projectId={projectId}
        assignedTo={assignedTo}
        onCreated={(lead) => {
          setAddOpen(false);
          onChoose(lead);
        }}
      />
    </Stack>
  );
};

// ============================================================================
// STEP 3 — PRICE AND PAYMENT PLAN
// ============================================================================

const MoneyRow = ({ label, value, bold }) => (
  <TableRow>
    <TableCell sx={{ fontWeight: bold ? 700 : 400, borderBottom: bold ? 'none' : undefined }}>
      {label}
    </TableCell>
    <TableCell align="right" sx={{ fontWeight: bold ? 700 : 400, whiteSpace: 'nowrap', borderBottom: bold ? 'none' : undefined }}>
      {value}
    </TableCell>
  </TableRow>
);

const CostSheetCard = ({
  cost, costLoading, totals,
  discountText, onDiscountChange,
  gstText, onGstChange,
  extras, onExtrasChange,
}) => {
  const setExtra = (index, field, value) =>
    onExtrasChange(extras.map((line, i) => (i === index ? { ...line, [field]: value } : line)));

  if (costLoading || !cost) {
    return (
      <Card>
        <CardContent sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></CardContent>
      </Card>
    );
  }

  const serverHasGst = cost.gstRate !== null;

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" sx={{ mb: 1 }}>Cost sheet</Typography>

        {!cost.fromServer && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            We could not get this project's charges and tax. Only the base price is shown. Add the other charges and the tax yourself.
          </Alert>
        )}

        <TableContainer>
          <Table size="small">
            <TableBody>
              {cost.lines.map((line, index) => (
                // eslint-disable-next-line react/no-array-index-key
                <MoneyRow key={`${index}-${line.name}`} label={line.name} value={formatCurrency(line.amount)} />
              ))}

              <TableRow>
                <TableCell>
                  Discount
                  {totals.discount > 0 && totals.flatPrice > 0 && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {((totals.discount / totals.flatPrice) * 100).toFixed(2)}% of the base price. A discount may need approval.
                    </Typography>
                  )}
                </TableCell>
                <TableCell align="right">
                  <TextField
                    size="small"
                    value={discountText}
                    onChange={(e) => onDiscountChange(e.target.value)}
                    error={totals.discountTooBig}
                    helperText={totals.discountTooBig ? 'More than the price' : undefined}
                    inputProps={{ inputMode: 'numeric', 'aria-label': 'Discount in rupees', style: { textAlign: 'right' } }}
                    InputProps={{ startAdornment: <InputAdornment position="start">- ₹</InputAdornment> }}
                    sx={{ width: 180 }}
                  />
                </TableCell>
              </TableRow>

              {serverHasGst ? (
                <MoneyRow label={`GST (${cost.gstRate}%)`} value={formatCurrency(totals.gst)} />
              ) : (
                <TableRow>
                  <TableCell>
                    GST
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      This project has no GST rate set. Type the rate, or leave it empty for no GST.
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={1} alignItems="center" justifyContent="flex-end">
                      <TextField
                        size="small"
                        value={gstText}
                        onChange={(e) => onGstChange(e.target.value)}
                        error={totals.gstRateBad}
                        inputProps={{ inputMode: 'decimal', 'aria-label': 'GST percent', style: { textAlign: 'right' } }}
                        InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                        sx={{ width: 110 }}
                      />
                      <Typography variant="body2" sx={{ minWidth: 90, textAlign: 'right' }}>{formatCurrency(totals.gst)}</Typography>
                    </Stack>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>

        <Typography variant="subtitle2" sx={{ mt: 3 }}>Other charges</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
          Add any charge that is not in the list above. Type the full amount. No tax is added to it.
        </Typography>
        <Stack spacing={1}>
          {extras.map((line, index) => (
            <Stack key={line.key} direction="row" spacing={1} alignItems="center">
              <TextField
                size="small"
                label="Charge name"
                value={line.name}
                onChange={(e) => setExtra(index, 'name', e.target.value)}
                sx={{ flex: 1 }}
              />
              <TextField
                size="small"
                label="Amount"
                value={line.amount}
                onChange={(e) => setExtra(index, 'amount', e.target.value)}
                inputProps={{ inputMode: 'numeric', style: { textAlign: 'right' } }}
                InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                sx={{ width: 180 }}
              />
              <IconButton
                aria-label="Remove this charge"
                onClick={() => onExtrasChange(extras.filter((_, i) => i !== index))}
                size="small"
              >
                <DeleteOutline fontSize="small" />
              </IconButton>
            </Stack>
          ))}
        </Stack>
        <Button
          size="small"
          startIcon={<Add />}
          sx={{ mt: 1 }}
          onClick={() => onExtrasChange([...extras, { key: `c${Date.now()}`, name: '', amount: '' }])}
        >
          Add a charge
        </Button>

        <Divider sx={{ my: 2 }} />
        <Table size="small">
          <TableBody>
            <MoneyRow label="Total price" value={formatCurrency(totals.total)} bold />
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};

const blankPlanRow = () => ({ key: `r${Date.now()}${Math.random()}`, description: '', percentage: '', dueAfterDays: '' });

const NewPlanDialog = ({ open, onClose, projectId, projectName, onSaved }) => {
  const [name, setName] = useState('');
  const [rows, setRows] = useState([]);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setRows([blankPlanRow()]);
      setFailure('');
    }
  }, [open]);

  const setRow = (index, field, value) =>
    setRows((list) => list.map((row, i) => (i === index ? { ...row, [field]: value } : row)));

  const totalPercent = rows.reduce((sum, row) => sum + (Number(row.percentage) || 0), 0);
  const rowsComplete = rows.length > 0 && rows.every((row) => row.description.trim() && Number(row.percentage) > 0);
  const addsUp = Math.abs(totalPercent - 100) < 0.01;

  const save = async () => {
    if (!name.trim()) { setFailure('Give the plan a name.'); return; }
    if (!rowsComplete) { setFailure('Give each instalment a name and a percent.'); return; }
    if (!addsUp) { setFailure(`The instalments add up to ${totalPercent}%. They must add up to 100%.`); return; }

    setFailure('');
    setSaving(true);
    try {
      // POST /api/projects/:projectId/payment-templates — needs name, planType
      // and instalments (description + percentage) that add up to 100.
      await projectPaymentAPI.createPaymentPlanTemplate(projectId, {
        name: name.trim(),
        planType: 'custom',
        installments: rows.map((row, index) => ({
          installmentNumber: index + 1,
          description: row.description.trim(),
          percentage: Number(row.percentage),
          dueAfterDays: Math.max(0, Math.round(Number(row.dueAfterDays) || 0)),
          // 'custom' rows are due this many days after the booking date.
          milestoneType: 'custom',
        })),
      });
      await onSaved(name.trim());
    } catch (error) {
      console.error('Error saving payment plan:', error);
      setFailure(serverReason(error, 'We could not save this payment plan. You may not be allowed to add plans. Ask your admin.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>New payment plan for this project</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Alert severity="info">
            This plan is saved for {projectName || 'the whole project'}. Anyone can use it for other bookings in this project.
          </Alert>
          {failure && <Alert severity="error">{failure}</Alert>}
          <TextField label="Plan name" value={name} onChange={(e) => setName(e.target.value)} fullWidth autoFocus />

          {rows.map((row, index) => (
            <Stack key={row.key} direction="row" spacing={1} alignItems="center">
              <TextField
                size="small"
                label={`Instalment ${index + 1}`}
                value={row.description}
                onChange={(e) => setRow(index, 'description', e.target.value)}
                sx={{ flex: 1 }}
              />
              <TextField
                size="small"
                label="Percent"
                value={row.percentage}
                onChange={(e) => setRow(index, 'percentage', e.target.value)}
                inputProps={{ inputMode: 'decimal' }}
                InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                sx={{ width: 110 }}
              />
              <TextField
                size="small"
                label="Days after booking"
                value={row.dueAfterDays}
                onChange={(e) => setRow(index, 'dueAfterDays', e.target.value)}
                inputProps={{ inputMode: 'numeric' }}
                sx={{ width: 150 }}
              />
              <IconButton
                aria-label="Remove this instalment"
                size="small"
                disabled={rows.length === 1}
                onClick={() => setRows((list) => list.filter((_, i) => i !== index))}
              >
                <DeleteOutline fontSize="small" />
              </IconButton>
            </Stack>
          ))}

          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Button size="small" startIcon={<Add />} onClick={() => setRows((list) => [...list, blankPlanRow()])}>
              Add an instalment
            </Button>
            <Typography variant="body2" color={addsUp ? 'success.main' : 'text.secondary'}>
              Adds up to {totalPercent}% of 100%
            </Typography>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving} color="inherit">Cancel</Button>
        <Button variant="contained" onClick={save} disabled={saving}>
          {saving ? 'Saving...' : 'Save plan for this project'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const PaymentPlanCard = ({ plans, plansLoading, plan, onChoose, schedule, onNewPlan }) => (
  <Card>
    <CardContent>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1, gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="h6">Payment plan</Typography>
        <Button size="small" startIcon={<Add />} onClick={onNewPlan}>New plan for this project</Button>
      </Box>

      {plansLoading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress /></Box>
      )}

      {!plansLoading && plans.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          This project has no payment plan yet. Add a plan for this project to go on.
        </Typography>
      )}

      {!plansLoading && plans.length > 0 && (
        <List dense disablePadding>
          {plans.map((p) => {
            const chosen = plan && idOf(plan) === idOf(p);
            return (
              <ListItemButton key={idOf(p) || p.name} selected={!!chosen} divider onClick={() => onChoose(p)}>
                <Radio checked={!!chosen} size="small" sx={{ mr: 1 }} inputProps={{ 'aria-label': `Choose ${p.name}` }} />
                <ListItemText
                  primary={p.name}
                  secondary={`${(p.installments || []).length} instalments`}
                />
              </ListItemButton>
            );
          })}
        </List>
      )}

      {plan && schedule.length > 0 && (
        <TableContainer sx={{ mt: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Instalment</TableCell>
                <TableCell>Due</TableCell>
                <TableCell align="right">Percent</TableCell>
                <TableCell align="right">Amount</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {schedule.map((row) => (
                <TableRow key={row.installmentNumber}>
                  <TableCell>{row.description}</TableCell>
                  <TableCell>{formatDate(row.dueDate)}</TableCell>
                  <TableCell align="right">{row.percentage}%</TableCell>
                  <TableCell align="right">{formatCurrency(row.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </CardContent>
  </Card>
);

// ============================================================================
// PAGE
// ============================================================================

const CreateSalePage = () => {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { canAccess, user } = useAuth();
  const [searchParams] = useSearchParams();
  const topRef = useRef(null);

  // Query params other screens use: ?leadId= (from the lead page), ?project=,
  // and ?unitId= for a unit that is already chosen.
  const leadIdParam = searchParams.get('leadId');
  const projectParam = searchParams.get('project');
  const unitIdParam = searchParams.get('unitId');

  const [step, setStep] = useState(0);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Unit
  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectId, setProjectId] = useState('');
  const [units, setUnits] = useState([]);
  const [unitsLoading, setUnitsLoading] = useState(false);
  const [unitsFailed, setUnitsFailed] = useState(false);
  const [unit, setUnit] = useState(null);

  // Customer
  const [buyer, setBuyer] = useState(null);
  const [broker, setBroker] = useState({ viaChannelPartner: false, partners: [] });
  const [prefillDone, setPrefillDone] = useState(!leadIdParam && !unitIdParam);

  // Price
  const [cost, setCost] = useState(null); // { lines, gstRate, fromServer }
  const [costLoading, setCostLoading] = useState(false);
  const [discountText, setDiscountText] = useState('');
  const [gstText, setGstText] = useState('');
  const [extras, setExtras] = useState([]);

  // Payment plan
  const [plans, setPlans] = useState([]);
  const [plansLoading, setPlansLoading] = useState(false);
  const [plan, setPlan] = useState(null);
  const [planDialogOpen, setPlanDialogOpen] = useState(false);

  const canCreateSales = canAccess?.salesPipeline ? canAccess.salesPipeline() : true;
  const unitProjectId = idOf(unit?.project) || projectId;
  const unitProject = useMemo(
    () => projects.find((p) => p._id === unitProjectId) || null,
    [projects, unitProjectId]
  );

  const goTo = useCallback((nextStep) => {
    setStep(nextStep);
    setError(null);
    setTimeout(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }, []);

  // ---- Projects ------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await projectAPI.getProjects();
        const list = res.data?.data || res.data || [];
        if (cancelled) return;
        const valid = Array.isArray(list) ? list : [];
        setProjects(valid);
        if (projectParam && valid.some((p) => p._id === projectParam)) setProjectId(projectParam);
        else if (valid.length === 1) setProjectId((current) => current || valid[0]._id);
      } catch (loadError) {
        console.error('Error loading projects:', loadError);
        if (!cancelled) setError('We could not get your projects. Check your internet and try again.');
      } finally {
        if (!cancelled) setProjectsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [projectParam]);

  // ---- Units free to book in the chosen project -----------------------------
  useEffect(() => {
    if (!projectId) {
      setUnits([]);
      return undefined;
    }
    let cancelled = false;
    setUnitsLoading(true);
    setUnitsFailed(false);
    (async () => {
      try {
        const res = await unitAPI.getUnits({ project: projectId, status: 'available' });
        const list = res.data?.data || [];
        if (!cancelled) setUnits(Array.isArray(list) ? list : []);
      } catch (loadError) {
        console.error('Error loading units:', loadError);
        if (!cancelled) {
          setUnits([]);
          setUnitsFailed(true);
        }
      } finally {
        if (!cancelled) setUnitsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [projectId]);

  // ---- Arriving with a lead or a unit already chosen ------------------------
  useEffect(() => {
    if (!leadIdParam && !unitIdParam) return undefined;
    let cancelled = false;
    (async () => {
      let gotLead = false;
      let gotUnit = false;

      if (leadIdParam) {
        try {
          const res = await leadAPI.getLead(leadIdParam);
          const lead = res?.data?.data || res?.data?.lead || res?.data;
          if (!cancelled && lead && (lead._id || lead.id)) {
            gotLead = true;
            setBuyer(lead);
            setBroker(brokerFromLead(lead));
          }
        } catch (loadError) {
          console.warn('[CreateSale] could not load the lead', loadError?.message);
        }
      }

      if (unitIdParam) {
        try {
          const res = await unitAPI.getUnit(unitIdParam);
          const found = res?.data?.data || res?.data;
          if (!cancelled && found?._id && found.status === 'available') {
            gotUnit = true;
            setUnit(found);
            setProjectId(idOf(found.project));
          } else if (!cancelled && found?._id) {
            setError('That unit is not available. Choose another unit.');
          }
        } catch (loadError) {
          console.warn('[CreateSale] could not load the unit', loadError?.message);
        }
      }

      if (cancelled) return;
      // Skip the steps that are already done.
      if (gotUnit) setStep(gotLead ? 2 : 1);
      setPrefillDone(true);
    })();
    return () => { cancelled = true; };
  }, [leadIdParam, unitIdParam]);

  // ---- Cost sheet from the server -------------------------------------------
  const unitId = unit?._id || '';
  const unitPrice = unit?.currentPrice;
  useEffect(() => {
    setDiscountText('');
    setGstText('');
    setExtras([]);
    if (!unitId) {
      setCost(null);
      setCostLoading(false);
      return undefined;
    }
    let cancelled = false;
    setCostLoading(true);
    (async () => {
      let next = null;
      try {
        const res = await pricingAPI.generateCostSheet(unitId, {});
        const read = readServerCostSheet(res.data);
        if (read) next = { ...read, fromServer: true };
      } catch (loadError) {
        console.error('Error loading cost sheet:', loadError);
      }
      if (!next) {
        // Only what we know for sure: the price saved on the unit.
        next = {
          lines: [{ name: 'Base price', amount: Number(unitPrice) || 0, category: 'base_price' }],
          gstRate: null,
          fromServer: false,
        };
      }
      if (!cancelled) {
        setCost(next);
        setCostLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [unitId, unitPrice]);

  // ---- Payment plans of the unit's project ----------------------------------
  const loadPlans = useCallback(async () => {
    if (!unitProjectId) return [];
    let list = [];
    try {
      const res = await projectPaymentAPI.getPaymentPlanTemplates(unitProjectId);
      list = res.data?.data || [];
    } catch (loadError) {
      // Not allowed to read the plan list: use the plans sent with the project.
      list = unitProject?.activePaymentTemplates || unitProject?.paymentConfiguration?.paymentPlanTemplates || [];
    }
    return (Array.isArray(list) ? list : []).filter((p) => p && p.isActive !== false);
  }, [unitProjectId, unitProject]);

  useEffect(() => {
    setPlan(null);
    if (!unitId) {
      setPlans([]);
      setPlansLoading(false);
      return undefined;
    }
    let cancelled = false;
    setPlansLoading(true);
    loadPlans().then((list) => {
      if (cancelled) return;
      setPlans(list);
      if (list.length === 1) setPlan(list[0]);
      setPlansLoading(false);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId, unitProjectId]);

  const handlePlanSaved = async (planName) => {
    const list = await loadPlans();
    setPlans(list);
    const saved = list.find((p) => p.name === planName);
    if (saved) setPlan(saved);
    setPlanDialogOpen(false);
  };

  // ---- Totals ---------------------------------------------------------------
  const totals = useMemo(() => {
    const lines = cost?.lines || [];
    const subTotal = lines.reduce((sum, line) => sum + line.amount, 0);
    const flatPrice = lines.find((line) => line.category === 'base_price')?.amount || 0;
    const typedDiscount = toAmount(discountText);
    const discountTooBig = typedDiscount > subTotal;
    const discount = discountTooBig ? 0 : typedDiscount;
    const afterDiscount = subTotal - discount;

    const serverHasGst = cost ? cost.gstRate !== null : false;
    const typedGst = gstText.trim() === '' ? 0 : Number(gstText);
    const gstRateBad = !serverHasGst && (!Number.isFinite(typedGst) || typedGst < 0 || typedGst > 100);
    const gstRate = serverHasGst ? cost.gstRate : (gstRateBad ? 0 : typedGst);
    const gst = Math.round((afterDiscount * gstRate) / 100);

    const filledExtras = extras.filter((line) => line.name.trim() || String(line.amount).trim());
    const extrasBad = filledExtras.some((line) => !line.name.trim() || toAmount(line.amount) <= 0);
    const extraTotal = filledExtras.reduce((sum, line) => sum + toAmount(line.amount), 0);

    return {
      subTotal, flatPrice, discount, discountTooBig, afterDiscount,
      gstRate, gstRateBad, gst, filledExtras, extrasBad, extraTotal,
      total: afterDiscount + gst + extraTotal,
    };
  }, [cost, discountText, gstText, extras]);

  const schedule = useMemo(() => buildSchedule(plan, totals.total), [plan, totals.total]);

  // ---- Choosing ---------------------------------------------------------------
  const handleBuyerChoose = (lead) => {
    setBuyer(lead);
    setBroker(brokerFromLead(lead));
  };

  const handleProjectChange = (nextProjectId) => {
    setProjectId(nextProjectId);
    setUnit(null);
  };

  const stepDone = [!!unit, !!buyer, false];
  const canOpenStep = (index) => index === 0 || (index === 1 && !!unit) || (index === 2 && !!unit && !!buyer);

  const handleNext = () => {
    if (step === 0) goTo(buyer ? 2 : 1);
    else if (step === 1) goTo(2);
  };

  const handleBack = () => {
    if (step === 0) navigate('/sales');
    else goTo(step - 1);
  };

  // ---- Save -------------------------------------------------------------------
  const handleSave = async () => {
    if (!unit || !buyer || !cost) return;

    if (totals.discountTooBig) { setError('The discount is more than the price. Lower the discount.'); return; }
    if (totals.gstRateBad) { setError('The GST rate must be a number from 0 to 100.'); return; }
    if (totals.extrasBad) { setError('Give each added charge a name and an amount, or remove it.'); return; }
    if (totals.total <= 0) { setError('This unit has no price. Set the price on the unit first.'); return; }
    if (!plan) { setError('Choose a payment plan.'); return; }

    const brokerPartners = (broker.partners || []).filter((p) => p.channelPartner && Number(p.sharePct) > 0);
    if (broker.viaChannelPartner) {
      const shareSum = brokerPartners.reduce((sum, p) => sum + Number(p.sharePct), 0);
      if (brokerPartners.length === 0 || Math.abs(shareSum - 100) > 0.01) {
        setError('The channel partner commission shares must add up to 100%. Open the Customer step to fix them.');
        return;
      }
    }

    // GST per line, with the discount spread over the lines, so the lines add up to the GST shown.
    const share = totals.subTotal > 0 ? totals.afterDiscount / totals.subTotal : 0;
    let gstLeft = totals.gst;
    const serverComponents = cost.lines.map((line, index) => {
      const isLast = index === cost.lines.length - 1;
      const gstAmount = isLast ? gstLeft : Math.round((line.amount * share * totals.gstRate) / 100);
      gstLeft -= gstAmount;
      return {
        name: line.name,
        amount: line.amount,
        category: line.category,
        taxable: true,
        gstRate: totals.gstRate,
        gstAmount,
      };
    });
    const extraComponents = totals.filledExtras.map((line) => ({
      name: line.name.trim(),
      amount: toAmount(line.amount),
      category: 'other_charges',
      taxable: false,
      gstRate: 0,
      gstAmount: 0,
      addedByUser: true,
    }));

    // The server reads totals.finalAmount as the booking price (salesController createSale).
    const costSheetSnapshot = {
      components: [...serverComponents, ...extraComponents],
      basePrice: totals.flatPrice,
      additionalCharges: totals.subTotal - totals.flatPrice + totals.extraTotal,
      discountAmount: totals.discount,
      negotiatedPrice: totals.flatPrice - totals.discount,
      gstRate: totals.gstRate,
      gst: totals.gst,
      totalAmount: totals.total,
      totals: {
        subTotal: totals.subTotal,
        discount: totals.discount,
        gst: totals.gst,
        otherCharges: totals.extraTotal,
        finalAmount: totals.total,
      },
      chargesFromServer: cost.fromServer,
      timestamp: new Date().toISOString(),
    };

    const saleData = {
      unitId: unit._id,
      leadId: buyer._id || buyer.id,
      costSheetSnapshot,
      discountAmount: totals.discount,
      paymentPlanSnapshot: {
        templateId: idOf(plan),
        templateName: plan.name,
        schedule,
      },
    };

    if (broker.viaChannelPartner && brokerPartners.length > 0) {
      saleData.channelPartnerAttribution = {
        viaChannelPartner: true,
        partners: brokerPartners.map((p) => ({
          channelPartner: p.channelPartner,
          agent: p.agent || null,
          sharePct: Number(p.sharePct) || 0,
        })),
      };
    }

    try {
      setSubmitting(true);
      setError(null);
      const response = await salesAPI.createSale(saleData);
      const responseData = response.data;
      const createdSale = responseData.data || responseData;

      // The booking is saved, but the server may add a caution, for example a
      // channel partner who is not approved for this project. These stay on
      // screen after the page changes, long enough to read.
      (Array.isArray(responseData.warnings) ? responseData.warnings : []).forEach((w) => {
        if (w?.message) enqueueSnackbar(w.message, { variant: 'warning', autoHideDuration: 15000 });
      });

      // A discount above the person's limit goes for approval first.
      if (responseData.pendingApproval) {
        navigate('/sales', { state: { message: 'Booking sent for approval' } });
        return;
      }
      navigate(`/sales/${createdSale._id}`, { state: { message: 'Booking saved' } });
    } catch (saveError) {
      console.error('Error creating sale:', saveError);
      setError(serverReason(saveError, 'We could not save this booking. The unit may have just been booked by someone else. Check and try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  // ---- Render -------------------------------------------------------------------
  if (!canCreateSales) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">
          <Typography variant="h6">You cannot add bookings</Typography>
          <Typography variant="body2">Your login is not allowed to add bookings. Ask your admin.</Typography>
        </Alert>
        <Button variant="contained" startIcon={<ArrowBack />} onClick={() => navigate('/sales')} sx={{ mt: 2 }}>
          Back to bookings
        </Button>
      </Box>
    );
  }

  const loadingFirst = projectsLoading || !prefillDone;
  const nextDisabled = step === 0 ? !unit : !buyer;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100vh - 64px)', m: { xs: -2, sm: -3 } }}>
      <Box sx={{ position: 'sticky', top: 0, zIndex: 10, bgcolor: 'background.default', px: { xs: 2, sm: 3 }, pt: { xs: 2, sm: 3 }, pb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1.5 }}>
          <IconButton onClick={() => navigate('/sales')} size="small" aria-label="Back to bookings">
            <ArrowBack />
          </IconButton>
          <Typography variant="h5" component="h1" fontWeight="bold">New booking</Typography>
        </Box>
        <Stepper nonLinear activeStep={step} alternativeLabel>
          {STEPS.map((label, index) => (
            <Step key={label} completed={stepDone[index]} disabled={!canOpenStep(index)}>
              <StepButton onClick={() => goTo(index)}>{label}</StepButton>
            </Step>
          ))}
        </Stepper>
      </Box>

      <Box ref={topRef} sx={{ flex: 1, px: { xs: 2, sm: 3 }, py: 2 }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>
        )}

        {loadingFirst ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
        ) : (
          <>
            {step === 0 && (
              <FlatStep
                projects={projects}
                projectId={projectId}
                onProjectChange={handleProjectChange}
                units={units}
                unitsLoading={unitsLoading}
                unitsFailed={unitsFailed}
                unit={unit}
                onChoose={setUnit}
              />
            )}

            {step === 1 && (
              <BuyerStep
                buyer={buyer}
                onChoose={handleBuyerChoose}
                projectId={unitProjectId}
                assignedTo={user?._id || user?.id}
                broker={broker}
                onBrokerChange={setBroker}
              />
            )}

            {step === 2 && (
              <Stack spacing={2}>
                <CostSheetCard
                  cost={cost}
                  costLoading={costLoading}
                  totals={totals}
                  discountText={discountText}
                  onDiscountChange={setDiscountText}
                  gstText={gstText}
                  onGstChange={setGstText}
                  extras={extras}
                  onExtrasChange={setExtras}
                />

                <PaymentPlanCard
                  plans={plans}
                  plansLoading={plansLoading}
                  plan={plan}
                  onChoose={setPlan}
                  schedule={schedule}
                  onNewPlan={() => setPlanDialogOpen(true)}
                />

                <Card>
                  <CardContent>
                    <Typography variant="h6" sx={{ mb: 1 }}>Check before you save</Typography>
                    <Table size="small">
                      <TableBody>
                        <MoneyRow label="Unit" value={`${flatLabel(unit)}${unitProject?.name ? `, ${unitProject.name}` : ''}`} />
                        <MoneyRow label="Customer" value={`${leadName(buyer)}${buyer?.phone ? ` - ${buyer.phone}` : ''}`} />
                        {totals.discount > 0 && <MoneyRow label="Discount" value={`- ${formatCurrency(totals.discount)}`} />}
                        <MoneyRow label="Payment plan" value={plan ? plan.name : 'Not chosen'} />
                        <MoneyRow label="Total price" value={formatCurrency(totals.total)} bold />
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>

                <NewPlanDialog
                  open={planDialogOpen}
                  onClose={() => setPlanDialogOpen(false)}
                  projectId={unitProjectId}
                  projectName={unitProject?.name}
                  onSaved={handlePlanSaved}
                />
              </Stack>
            )}
          </>
        )}
      </Box>

      <Box sx={{ position: 'sticky', bottom: 0, zIndex: 10, bgcolor: 'background.paper', borderTop: '1px solid', borderColor: 'divider', px: { xs: 2, sm: 3 }, py: 1.5, display: 'flex', justifyContent: 'space-between', gap: 2 }}>
        <Button onClick={handleBack} disabled={submitting} color="inherit">
          {step === 0 ? 'Cancel' : 'Back'}
        </Button>
        {step < 2 ? (
          <Button variant="contained" onClick={handleNext} disabled={loadingFirst || nextDisabled}>
            Next
          </Button>
        ) : (
          <Button variant="contained" onClick={handleSave} disabled={submitting || costLoading || !cost}>
            {submitting ? 'Saving...' : 'Save booking'}
          </Button>
        )}
      </Box>
    </Box>
  );
};

export default CreateSalePage;
