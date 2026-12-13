// File: src/pages/channel-partners/ChannelPartnerFormPage.js
// Description: Create / edit a channel partner firm, with inline agent management.

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import {
  Box, Typography, TextField, MenuItem, Button, Grid, Card, CardContent,
  Stack, Collapse, Table, TableBody, TableCell, TableHead, TableRow, Alert,
  CircularProgress, Dialog, DialogTitle, DialogContent, DialogActions, Autocomplete,
} from '@mui/material';
import { ExpandMore, ExpandLess } from '@mui/icons-material';
import { channelPartnerAPI, projectAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';
import IdentityChecksCard from '../../components/kyc/IdentityChecksCard';
import WhatsAppButton from '../../components/whatsapp/WhatsAppButton';
import WhatsAppActivityCard from '../../components/whatsapp/WhatsAppActivityCard';
import SigningPanel from '../../components/esign/SigningPanel';

const emptyForm = {
  firmName: '', reraRegistrationNumber: '', pan: '', gstin: '',
  primaryContact: { name: '', email: '', phone: '' },
  address: '', status: 'active', category: 'broker_firm',
  approvedProjects: [],
  bankDetails: { accountName: '', accountNumber: '', ifsc: '', bankName: '' },
  agreementNotes: '',
};

const PAYOUT_DETAILS_HINT = 'The bank account number, PAN and GSTIN are shown in part. People who handle commission payments see them in full.';

const AGENT_STATUS_LABEL = { active: 'Active', inactive: 'Inactive', suspended: 'Suspended', blacklisted: 'Blacklisted' };

const ChannelPartnerFormPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const isEdit = Boolean(id);

  const [form, setForm] = useState(emptyForm);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [agentDialog, setAgentDialog] = useState(false);
  const [agentForm, setAgentForm] = useState({ name: '', email: '', phone: '', reraAgentNumber: '' });
  const [projects, setProjects] = useState([]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [whatsAppKey, setWhatsAppKey] = useState(0);

  useEffect(() => {
    projectAPI.getProjects()
      .then((res) => setProjects(res.data?.data || res.data || []))
      .catch(() => setProjects([]));
  }, []);

  const load = useCallback(async () => {
    if (!isEdit) return;
    setLoading(true);
    try {
      const res = await channelPartnerAPI.getChannelPartner(id);
      const d = res.data.data;
      setForm({
        ...emptyForm, ...d,
        primaryContact: { ...emptyForm.primaryContact, ...d.primaryContact },
        bankDetails: { ...emptyForm.bankDetails, ...d.bankDetails },
        approvedProjects: (d.approvedProjects || []).map((p) => p._id || p),
      });
      setAgents(d.agents || []);
    } catch (e) {
      setError('We could not load this channel partner. Check your internet and try again.');
    } finally {
      setLoading(false);
    }
  }, [id, isEdit]);

  useEffect(() => {
    load();
  }, [load]);

  const setField = (path, value) => {
    setForm((prev) => {
      if (path.includes('.')) {
        const [group, key] = path.split('.');
        return { ...prev, [group]: { ...prev[group], [key]: value } };
      }
      return { ...prev, [path]: value };
    });
  };

  const save = async () => {
    if (!form.firmName.trim()) {
      setError('Enter the firm name.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (isEdit) {
        const res = await channelPartnerAPI.updateChannelPartner(id, form);
        // The rest was saved, but bank and tax details were left as they were.
        if (res?.data?.payoutDetailsNotChanged) {
          enqueueSnackbar(
            res.data.message || 'Bank and tax details can only be changed by someone who handles commission payments.',
            { variant: 'warning', autoHideDuration: 12000 }
          );
        }
        navigate(`/channel-partners/${id}`);
      } else {
        const res = await channelPartnerAPI.createChannelPartner(form);
        const created = res.data?.data;
        navigate(created?._id ? `/channel-partners/${created._id}` : '/channel-partners');
      }
    } catch (e) {
      setError(serverReason(e, 'We could not save this channel partner. Check the details and try again.'));
    } finally {
      setSaving(false);
    }
  };

  const addAgent = async () => {
    if (!agentForm.name.trim()) return;
    try {
      const res = await channelPartnerAPI.createAgent(id, agentForm);
      setAgents((prev) => [...prev, res.data.data]);
      setAgentDialog(false);
      setAgentForm({ name: '', email: '', phone: '', reraAgentNumber: '' });
    } catch (e) {
      setError(serverReason(e, 'We could not add this agent. Check the details and try again.'));
    }
  };

  // PAN, GSTIN and bank account arrive partly hidden for people who do not
  // handle commission payments. They can read them but not change them.
  const payoutHidden = isEdit && Boolean(form.payoutDetailsHidden);
  const payoutFieldProps = payoutHidden ? { InputProps: { readOnly: true } } : {};

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between" sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700 }}>
          {isEdit ? 'Edit channel partner' : 'Add channel partner'}
        </Typography>
        {isEdit && (
          <WhatsAppButton type="channel_partner" id={id} onPrepared={() => setWhatsAppKey((n) => n + 1)} />
        )}
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <TextField fullWidth label="Firm name" required value={form.firmName}
                onChange={(e) => setField('firmName', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Contact person" value={form.primaryContact.name}
                onChange={(e) => setField('primaryContact.name', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Phone" value={form.primaryContact.phone}
                onChange={(e) => setField('primaryContact.phone', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="RERA registration no." value={form.reraRegistrationNumber}
                onChange={(e) => setField('reraRegistrationNumber', e.target.value)}
                helperText="The firm's RERA agent registration number, as on its certificate." />
            </Grid>
            <Grid item xs={12}>
              <Autocomplete
                multiple
                options={projects}
                value={projects.filter((p) => form.approvedProjects.includes(p._id))}
                getOptionLabel={(o) => o.name || ''}
                isOptionEqualToValue={(o, v) => o._id === v._id}
                onChange={(e, vals) => setField('approvedProjects', vals.map((v) => v._id))}
                renderInput={(params) => (
                  <TextField {...params} label="Projects they can sell"
                    placeholder="Choose projects" />
                )}
              />
            </Grid>
          </Grid>

          <Button
            size="small"
            sx={{ mt: 2 }}
            onClick={() => setMoreOpen((o) => !o)}
            endIcon={moreOpen ? <ExpandLess /> : <ExpandMore />}
          >
            More details
          </Button>
          <Collapse in={moreOpen} unmountOnExit>
            <Grid container spacing={2} sx={{ mt: 0 }}>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth select label="Status" value={form.status}
                  onChange={(e) => setField('status', e.target.value)}
                  helperText="Only an active channel partner can be chosen on a new lead or booking. Suspended and Blacklisted both stop that.">
                  <MenuItem value="active">Active</MenuItem>
                  <MenuItem value="suspended">Suspended</MenuItem>
                  <MenuItem value="blacklisted">Blacklisted</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth select label="Type of channel partner" value={form.category}
                  onChange={(e) => setField('category', e.target.value)}
                  helperText="Only used to group channel partners in reports.">
                  <MenuItem value="broker_firm">Broker firm</MenuItem>
                  <MenuItem value="individual_agent">Individual agent</MenuItem>
                  <MenuItem value="corporate">Corporate</MenuItem>
                  <MenuItem value="digital_aggregator">Digital aggregator</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Email" value={form.primaryContact.email}
                  onChange={(e) => setField('primaryContact.email', e.target.value)} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="PAN" value={form.pan} {...payoutFieldProps}
                  onChange={(e) => setField('pan', e.target.value)} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="GSTIN" value={form.gstin} {...payoutFieldProps}
                  onChange={(e) => setField('gstin', e.target.value)} />
              </Grid>
              <Grid item xs={12}>
                <TextField fullWidth label="Address" value={form.address}
                  onChange={(e) => setField('address', e.target.value)} />
              </Grid>
              <Grid item xs={12}>
                <Typography variant="subtitle2">Bank details (to pay commission)</Typography>
                {payoutHidden && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {PAYOUT_DETAILS_HINT} PAN, GSTIN and bank details cannot be changed here.
                  </Typography>
                )}
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Account holder name" value={form.bankDetails.accountName} {...payoutFieldProps}
                  onChange={(e) => setField('bankDetails.accountName', e.target.value)} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Account number" value={form.bankDetails.accountNumber} {...payoutFieldProps}
                  onChange={(e) => setField('bankDetails.accountNumber', e.target.value)} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="IFSC code" value={form.bankDetails.ifsc} {...payoutFieldProps}
                  onChange={(e) => setField('bankDetails.ifsc', e.target.value)} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Bank name" value={form.bankDetails.bankName} {...payoutFieldProps}
                  onChange={(e) => setField('bankDetails.bankName', e.target.value)} />
              </Grid>
              <Grid item xs={12}>
                <TextField fullWidth multiline rows={2} label="Agreement notes" value={form.agreementNotes}
                  onChange={(e) => setField('agreementNotes', e.target.value)} />
              </Grid>
            </Grid>
          </Collapse>

          <Stack direction="row" spacing={2} sx={{ mt: 3 }}>
            <Button variant="contained" onClick={save} disabled={saving}>
              {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add channel partner'}
            </Button>
            <Button onClick={() => navigate('/channel-partners')} disabled={saving}>
              {isEdit ? 'Back to channel partners' : 'Cancel'}
            </Button>
            {isEdit && (
              <Button onClick={() => navigate(`/channel-partners/commission-records?broker=${id}`)} disabled={saving}>
                See commission
              </Button>
            )}
          </Stack>
        </CardContent>
      </Card>

      {/* Papers checked: the firm's PAN and GST number */}
      {isEdit && (
        <Box sx={{ mb: 3 }}>
          <IdentityChecksCard subject={{ type: 'channel_partner', id }} title="Papers checked" />
        </Box>
      )}

      {isEdit && (
        <Card>
          <CardContent>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>Agents</Typography>
              <Button size="small" variant="outlined" onClick={() => setAgentDialog(true)}>
                Add agent
              </Button>
            </Box>
            {agents.length === 0 ? (
              <Typography variant="body2" color="text.secondary">No agents yet.</Typography>
            ) : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell>Phone</TableCell>
                    <TableCell>Email</TableCell>
                    <TableCell>RERA agent no.</TableCell>
                    <TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {agents.map((a) => (
                    <TableRow key={a._id}>
                      <TableCell>{a.name}</TableCell>
                      <TableCell>{a.phone || '—'}</TableCell>
                      <TableCell>{a.email || '—'}</TableCell>
                      <TableCell>{a.reraAgentNumber || '—'}</TableCell>
                      <TableCell>{AGENT_STATUS_LABEL[a.status] || a.status || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {isEdit && (
        <Box sx={{ mt: 3 }}>
          <WhatsAppActivityCard type="channel_partner" id={id} refreshKey={whatsAppKey} showSendButton={false} />
        </Box>
      )}
      {/* Sign documents: empanelment / channel partner agreement */}
      {isEdit && <SigningPanel linkedKind="channel_partner" linkedId={id} sx={{ mt: 3 }} />}

      <Dialog open={agentDialog} onClose={() => setAgentDialog(false)} fullWidth maxWidth="sm">
        <DialogTitle>Add agent</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="Name" required value={agentForm.name}
              onChange={(e) => setAgentForm((p) => ({ ...p, name: e.target.value }))} />
            <TextField label="Phone" value={agentForm.phone}
              onChange={(e) => setAgentForm((p) => ({ ...p, phone: e.target.value }))} />
            <TextField label="Email" value={agentForm.email}
              onChange={(e) => setAgentForm((p) => ({ ...p, email: e.target.value }))} />
            <TextField label="RERA agent no." value={agentForm.reraAgentNumber}
              onChange={(e) => setAgentForm((p) => ({ ...p, reraAgentNumber: e.target.value }))} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAgentDialog(false)}>Cancel</Button>
          <Button variant="contained" onClick={addAgent}>Add agent</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ChannelPartnerFormPage;
