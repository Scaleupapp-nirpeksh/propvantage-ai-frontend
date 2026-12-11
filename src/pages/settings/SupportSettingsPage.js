// File: src/pages/settings/SupportSettingsPage.js
// Admin view of the org's helpdesk address (auto-provisioned). Share this address
// with clients; inbound mail to it becomes tickets routed to the right dept head.
import React, { useEffect, useState, useCallback } from 'react';
import {
  Box, Paper, Typography, TextField, IconButton, Tooltip, Button, Stack,
  Chip, Divider, CircularProgress, Dialog, DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import { ContentCopy, Autorenew, SupportAgent, MarkEmailRead } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { useAuth } from '../../context/AuthContext';
import { supportAPI } from '../../services/api';
import { PageHeader } from '../../components/common';
import { serverReason } from '../../utils/plainError';

const PREFIXES = ['legal', 'sales', 'crm', 'finance'];

const SupportSettingsPage = () => {
  const { enqueueSnackbar } = useSnackbar();
  const { isOwner, user } = useAuth();
  const canManage = isOwner || ['Business Head', 'admin', 'owner'].includes(user?.role);

  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(true);
  const [regenOpen, setRegenOpen] = useState(false);
  const [slug, setSlug] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await supportAPI.getInbox();
      setAddress(res.data?.data?.address || '');
    } catch (err) {
      enqueueSnackbar('We could not open the help address. Check your internet and try again.', { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [enqueueSnackbar]);

  useEffect(() => { load(); }, [load]);

  const copy = () => {
    navigator.clipboard?.writeText(address);
    enqueueSnackbar('Address copied', { variant: 'success' });
  };

  const regenerate = async () => {
    setBusy(true);
    try {
      const res = await supportAPI.regenerateInbox(slug.trim() || undefined);
      setAddress(res.data?.data?.address || '');
      setRegenOpen(false);
      setSlug('');
      enqueueSnackbar('Address changed', { variant: 'success' });
    } catch (err) {
      enqueueSnackbar(serverReason(err, 'We could not change the address. Use only letters and numbers and try again.'), { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <PageHeader title="Help requests" subtitle="The email address customers write to for help" icon={SupportAgent} />

      <Paper variant="outlined" sx={{ p: { xs: 2.5, sm: 4 }, borderRadius: 2, maxWidth: 760 }}>
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1 }}>
          <MarkEmailRead color="primary" />
          <Typography variant="h6" fontWeight={700}>Your help address</Typography>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
          Give this address to your customers. Every email they send here becomes
          a help request. The customer gets a reply at once with a link to follow it,
          and the request goes to the right department head.
        </Typography>

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress size={22} /></Box>
        ) : (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <TextField
                value={address}
                size="small"
                fullWidth
                InputProps={{ readOnly: true, sx: { fontWeight: 600, fontSize: '1rem' } }}
                sx={{ maxWidth: 520 }}
              />
              <Tooltip title="Copy">
                <IconButton onClick={copy}><ContentCopy fontSize="small" /></IconButton>
              </Tooltip>
              {canManage && (
                <Tooltip title="Change address">
                  <IconButton onClick={() => setRegenOpen(true)}><Autorenew fontSize="small" /></IconButton>
                </Tooltip>
              )}
            </Box>

            <Divider sx={{ my: 3 }} />

            <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
              Who gets each request
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              Ask customers to start the email subject with one of these words.
              The request then goes to the head of that department:
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {PREFIXES.map((p) => (
                <Chip key={p} label={`${p} — …`} size="small" sx={{ textTransform: 'capitalize' }} />
              ))}
              <Chip label="anything else → sorted by hand" size="small" variant="outlined" />
            </Stack>
          </>
        )}
      </Paper>

      <Dialog open={regenOpen} onClose={() => setRegenOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Change help address</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Pick a new first part for the address. Emails sent to the old address will stop reaching you, so
            change this only while setting up.
          </Typography>
          <TextField
            label="New first part"
            placeholder="e.g. 25south"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            fullWidth size="small"
            helperText="Letters and numbers only. Leave empty to use your company name."
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRegenOpen(false)} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={regenerate} disabled={busy}>
            {busy ? 'Saving…' : 'Change address'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default SupportSettingsPage;
