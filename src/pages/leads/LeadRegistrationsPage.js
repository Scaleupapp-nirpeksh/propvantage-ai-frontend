// File: src/pages/leads/LeadRegistrationsPage.js
// SP4 — Developer-side queue of pending lead registrations from Channel Partners.

import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, Chip, CircularProgress, Alert, Drawer, IconButton, Divider, Stack,
  Button, TextField, Tooltip,
} from '@mui/material';
import { Close, Refresh, Check, Cancel } from '@mui/icons-material';
import { leadRegistrationsAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';
import WhatsAppButton from '../../components/whatsapp/WhatsAppButton';

const fmtRelative = (d) => {
  if (!d) return '—';
  const date = new Date(d);
  const diff = Date.now() - date.getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} days ago`;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const fmtMoney = (n, ccy = 'INR') =>
  (n === undefined || n === null || n === '') ? '—' : `${ccy === 'INR' ? '₹' : `${ccy} `}${Number(n).toLocaleString('en-IN')}`;

const getAgentName = (lead) => {
  const partner = lead?.channelPartnerAttribution?.partners?.[0];
  const agent = partner?.agentUser;
  if (!agent) return '—';
  if (typeof agent === 'object') return `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || agent.email || '—';
  return String(agent);
};

const LeadRegistrationsPage = () => {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [snack, setSnack] = useState({ ok: '', err: '' });
  // Leads accepted or refused on this visit, so the channel partner can be told on WhatsApp.
  const [decided, setDecided] = useState([]);

  const [drawerId, setDrawerId] = useState(null);
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectNote, setRejectNote] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    leadRegistrationsAPI.list()
      .then((res) => {
        const data = res.data?.data || res.data || [];
        setItems(Array.isArray(data) ? data : []);
      })
      .catch((err) => setError('We could not load these leads. Check your internet and try again.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const closeDrawer = () => {
    setDrawerId(null);
    setRejectMode(false);
    setRejectNote('');
  };

  const handleDecide = async (id, action, note) => {
    setActionBusy(true);
    try {
      await leadRegistrationsAPI.decide(id, { action, note: note || undefined });
      const decidedLead = items.find((l) => l._id === id);
      if (decidedLead) {
        setDecided((prev) => [{ lead: decidedLead, action }, ...prev.filter((d) => d.lead._id !== id)]);
      }
      setSnack({ ok: action === 'accept' ? 'Lead accepted.' : 'Lead rejected.', err: '', leadId: id });
      closeDrawer();
      load();
    } catch (err) {
      setSnack({ ok: '', err: serverReason(err, 'We could not save your answer. Try again.') });
    } finally {
      setActionBusy(false);
    }
  };

  const drawerLead = items.find((l) => l._id === drawerId);

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>Leads from channel partners</Typography>
          <Typography variant="body2" color="text.secondary">
            Leads sent by your channel partners. Accept or reject each one.
          </Typography>
        </Box>
        <Tooltip title="Refresh"><IconButton onClick={load}><Refresh /></IconButton></Tooltip>
      </Box>

      {snack.ok && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSnack({ ok: '', err: '' })}>
          {snack.ok}
          {snack.leadId && (
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
              <Typography variant="body2">Let the channel partner know:</Typography>
              <WhatsAppButton type="cp_registration" id={snack.leadId} size="small" />
            </Stack>
          )}
        </Alert>
      )}
      {snack.err && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setSnack({ ok: '', err: '' })}>{snack.err}</Alert>}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Paper variant="outlined">
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
        ) : items.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center' }}>
            <Typography color="text.secondary">No leads waiting. Leads sent by channel partners will show here.</Typography>
          </Box>
        ) : (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Channel partner</TableCell>
                  <TableCell>Agent</TableCell>
                  <TableCell>Lead</TableCell>
                  <TableCell>Project</TableCell>
                  <TableCell>Sent</TableCell>
                  <TableCell>Already a lead?</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((lead) => (
                  <TableRow key={lead._id} hover sx={{ cursor: 'pointer' }} onClick={() => setDrawerId(lead._id)}>
                    <TableCell>{lead.cpOrgName || '—'}</TableCell>
                    <TableCell>{getAgentName(lead)}</TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {`${lead.firstName || ''} ${lead.lastName || ''}`.trim() || '—'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">{lead.phone || '—'}</Typography>
                    </TableCell>
                    <TableCell>{lead.project?.name || (typeof lead.project === 'string' ? lead.project : '—')}</TableCell>
                    <TableCell>{fmtRelative(lead.createdAt)}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      {lead.duplicateMatch ? (
                        <Chip
                          size="small"
                          color="warning"
                          label={`May be the same as ${lead.duplicateMatch.name} (last contact ${lead.duplicateMatch.lastContactedDaysAgo} days ago)`}
                          onClick={() => navigate(`/leads/${lead.duplicateMatch._id}`)}
                          sx={{ cursor: 'pointer' }}
                        />
                      ) : (
                        <Chip size="small" label="No" />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      {decided.length > 0 && (
        <Paper variant="outlined" sx={{ mt: 2, p: 2 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Decided just now</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Let each channel partner know your answer on WhatsApp.
          </Typography>
          <Stack divider={<Divider flexItem />} spacing={1}>
            {decided.map(({ lead, action }) => (
              <Stack key={lead._id} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} justifyContent="space-between">
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {`${lead.firstName || ''} ${lead.lastName || ''}`.trim() || '—'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {[lead.cpOrgName, action === 'accept' ? 'Accepted' : 'Not accepted'].filter(Boolean).join(' · ')}
                  </Typography>
                </Box>
                <WhatsAppButton type="cp_registration" id={lead._id} size="small" />
              </Stack>
            ))}
          </Stack>
        </Paper>
      )}

      {/* Detail drawer */}
      <Drawer anchor="right" open={!!drawerId} onClose={closeDrawer}
        PaperProps={{ sx: { width: { xs: '100%', sm: 480 }, p: 2 } }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
          <Typography variant="h6">Lead from channel partner</Typography>
          <IconButton onClick={closeDrawer}><Close /></IconButton>
        </Stack>
        <Divider sx={{ mb: 2 }} />
        {!drawerLead ? (
          <Typography variant="body2" color="text.secondary">This lead is no longer waiting.</Typography>
        ) : (
          <Box>
            <Typography variant="overline" color="text.secondary">Lead</Typography>
            <Typography variant="body1" sx={{ fontWeight: 600 }}>
              {`${drawerLead.firstName || ''} ${drawerLead.lastName || ''}`.trim() || '—'}
            </Typography>
            <Typography variant="body2">{drawerLead.phone || '—'}</Typography>
            {drawerLead.email && <Typography variant="body2" color="text.secondary">{drawerLead.email}</Typography>}

            <Divider sx={{ my: 2 }} />
            <Typography variant="overline" color="text.secondary">Sent by</Typography>
            <Typography variant="body2"><strong>{drawerLead.cpOrgName || '—'}</strong></Typography>
            <Typography variant="body2">Agent: {getAgentName(drawerLead)}</Typography>
            <Typography variant="caption" color="text.secondary">
              {drawerLead.createdAt ? new Date(drawerLead.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}
            </Typography>

            <Divider sx={{ my: 2 }} />
            <Typography variant="overline" color="text.secondary">Project</Typography>
            <Typography variant="body2">
              {drawerLead.project?.name || (typeof drawerLead.project === 'string' ? drawerLead.project : '—')}
            </Typography>

            {drawerLead.budget && (
              <>
                <Divider sx={{ my: 2 }} />
                <Typography variant="overline" color="text.secondary">Budget</Typography>
                <Typography variant="body2">
                  {fmtMoney(drawerLead.budget.min, drawerLead.budget.currency || 'INR')}
                  {' – '}
                  {fmtMoney(drawerLead.budget.max, drawerLead.budget.currency || 'INR')}
                </Typography>
              </>
            )}

            {/* Lead.requirements is a structured object; render each populated
                subfield. Rendering it raw triggers React error #31. */}
            {drawerLead.requirements && (() => {
              const r = drawerLead.requirements;
              const TIMELINE_LABELS = {
                'immediate': 'Right away',
                '1-3_months': '1–3 months',
                '3-6_months': '3–6 months',
                '6-12_months': '6–12 months',
                '12+_months': '12+ months',
              };
              const FLOOR_LABELS = { low: 'Low', medium: 'Medium', high: 'High' };
              const rows = [];
              if (r.timeline) rows.push(['Wants to buy in', TIMELINE_LABELS[r.timeline] || r.timeline]);
              if (r.unitType) rows.push(['Unit type', r.unitType]);
              if (r.floor?.preference && r.floor.preference !== 'any') {
                rows.push(['Floor', FLOOR_LABELS[r.floor.preference] || r.floor.preference]);
              }
              if (r.facing && r.facing !== 'Any') rows.push(['Facing', r.facing]);
              if (Array.isArray(r.amenities) && r.amenities.length) {
                rows.push(['Amenities', r.amenities.join(', ')]);
              }
              if (!rows.length && !r.specialRequirements) return null;
              return (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Typography variant="overline" color="text.secondary">Requirements</Typography>
                  {rows.map(([k, v]) => (
                    <Typography key={k} variant="body2">
                      <strong>{k}:</strong> {v}
                    </Typography>
                  ))}
                  {r.specialRequirements && (
                    <Typography variant="body2" sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>
                      <strong>Other:</strong> {r.specialRequirements}
                    </Typography>
                  )}
                </>
              );
            })()}

            {drawerLead.sourceProspect?.notes && (
              <>
                <Divider sx={{ my: 2 }} />
                <Typography variant="overline" color="text.secondary">Channel partner's note</Typography>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                  {drawerLead.sourceProspect.notes}
                </Typography>
              </>
            )}

            {drawerLead.duplicateMatch && (
              <Alert severity="warning" sx={{ mt: 2 }}
                action={
                  <Button color="inherit" size="small" onClick={() => navigate(`/leads/${drawerLead.duplicateMatch._id}`)}>
                    Open lead
                  </Button>
                }>
                May be the same as {drawerLead.duplicateMatch.name} (last contact {drawerLead.duplicateMatch.lastContactedDaysAgo} days ago).
              </Alert>
            )}

            <Divider sx={{ my: 2 }} />
            {!rejectMode ? (
              <Stack direction="row" spacing={1}>
                <Button variant="contained" color="success" startIcon={<Check />}
                  onClick={() => handleDecide(drawerLead._id, 'accept')} disabled={actionBusy}>
                  Accept lead
                </Button>
                <Button variant="outlined" color="error" startIcon={<Cancel />}
                  onClick={() => setRejectMode(true)} disabled={actionBusy}>
                  Reject
                </Button>
              </Stack>
            ) : (
              <Box>
                <Typography variant="overline" color="text.secondary">Reason for rejecting</Typography>
                <TextField fullWidth multiline minRows={3} sx={{ mt: 1, mb: 1 }}
                  placeholder="Why are you rejecting this lead?"
                  value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} />
                <Stack direction="row" spacing={1}>
                  <Button variant="contained" color="error"
                    onClick={() => handleDecide(drawerLead._id, 'reject', rejectNote)}
                    disabled={actionBusy}>
                    Reject lead
                  </Button>
                  <Button onClick={() => { setRejectMode(false); setRejectNote(''); }} disabled={actionBusy}>
                    Go back
                  </Button>
                </Stack>
              </Box>
            )}
          </Box>
        )}
      </Drawer>
    </Box>
  );
};

export default LeadRegistrationsPage;
