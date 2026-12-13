// File: src/pages/cp-portal/CpPortalProfilePage.js
// /partner/profile — the firm's own details and what developers see about it.
// Everyone in the firm can read it (cp_org:view); only people who may change
// it (cp_org:manage — owners and managers) get boxes they can type in and the
// Save button. On a phone it is one column with a full-width Save button.

import React, { useEffect, useState } from 'react';
import {
  Box, Typography, TextField, MenuItem, Button, Grid, Alert, CircularProgress,
} from '@mui/material';
import { cpPortalAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';
import { useIsPhone } from '../../components/cp-portal/cpFormat';
import { cpCan, CP_PERMS } from '../../components/cp-portal/cpAccess';
import { CP_CATEGORY_OPTIONS } from '../../constants/channelPartnerCategories';
import IdentityChecksCard from '../../components/kyc/IdentityChecksCard';

const CpPortalProfilePage = () => {
  const [org, setOrg] = useState(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [saving, setSaving] = useState(false);
  const isPhone = useIsPhone();
  const canEdit = cpCan(useAuth())(CP_PERMS.ORG_MANAGE);
  // Boxes are locked while saving, and always for someone who may not change them.
  const locked = saving || !canEdit;

  useEffect(() => {
    cpPortalAPI.getOrgProfile()
      .then((res) => setOrg(res.data?.data || null))
      .catch((err) => setError(serverReason(err, 'We could not show your firm profile. Check your internet and try again.')));
  }, []);

  const setField = (k) => (e) => setOrg((o) => ({ ...o, [k]: e.target.value }));
  const setContact = (k) => (e) =>
    setOrg((o) => ({ ...o, contactInfo: { ...(o.contactInfo || {}), [k]: e.target.value } }));
  const setMarketing = (k) => (e) =>
    setOrg((o) => ({
      ...o,
      channelPartnerProfile: { ...(o.channelPartnerProfile || {}), [k]: e.target.value },
    }));

  const save = async () => {
    setSaving(true); setError(''); setOk('');
    try {
      const cpp = org.channelPartnerProfile || {};
      const areasServed = String(cpp.areasServed ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await cpPortalAPI.updateOrgProfile({
        name: org.name, category: org.category, country: org.country, city: org.city,
        contactInfo: org.contactInfo,
        channelPartnerProfile: {
          logoUrl: cpp.logoUrl || '',
          about: cpp.about || '',
          areasServed,
          trackRecord: cpp.trackRecord || '',
        },
      });
      setOrg(res.data?.data || org);
      setOk('Firm profile saved.');
    } catch (err) {
      setError(serverReason(err, 'We could not save your firm profile. Check your internet and try again.'));
    } finally {
      setSaving(false);
    }
  };

  // areasServed comes back from the API as an array; the text field edits a CSV string.
  const cpp = org?.channelPartnerProfile || {};
  const areasServedValue = Array.isArray(cpp.areasServed)
    ? cpp.areasServed.join(', ')
    : (cpp.areasServed || '');

  if (!org) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
      {error ? <Alert severity="error">{error}</Alert> : <CircularProgress />}
    </Box>;
  }

  return (
    <Box sx={{ maxWidth: 640 }}>
      <Typography variant="h5" sx={{ fontWeight: 700, mb: canEdit ? 2 : 1 }}>Firm profile</Typography>
      {!canEdit && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Only your firm’s owner or a manager can change these details.
        </Alert>
      )}
      <Grid container spacing={2}>
        <Grid item xs={12}>
          <TextField fullWidth label="Firm name" value={org.name || ''} onChange={setField('name')}
            disabled={locked} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth select label="Type of firm" value={org.category || ''} onChange={setField('category')}
            disabled={locked}>
            {CP_CATEGORY_OPTIONS.map((c) => <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>)}
          </TextField>
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="RERA registration number"
            value={org.reraRegistrationNumber || ''} InputProps={{ readOnly: true }}
            helperText="To change this, contact support." />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="Country" value={org.country || ''} onChange={setField('country')}
            disabled={locked} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="City" value={org.city || ''} onChange={setField('city')}
            disabled={locked} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="Phone" value={org.contactInfo?.phone || ''} onChange={setContact('phone')}
            disabled={locked} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="Website" value={org.contactInfo?.website || ''} onChange={setContact('website')}
            disabled={locked} />
        </Grid>
        <Grid item xs={12}>
          <TextField fullWidth label="Address" value={org.contactInfo?.address || ''} onChange={setContact('address')}
            disabled={locked} />
        </Grid>
      </Grid>

      <Typography variant="h6" sx={{ fontWeight: 700, mt: 4, mb: 1 }}>
        What developers see about you
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Developers see this when they look for channel partners in the marketplace.
      </Typography>
      <Grid container spacing={2}>
        <Grid item xs={12}>
          <TextField fullWidth label="Link to your logo" value={cpp.logoUrl || ''}
            onChange={setMarketing('logoUrl')} disabled={locked}
            placeholder="https://…" />
        </Grid>
        <Grid item xs={12}>
          <TextField fullWidth multiline minRows={3} label="About your firm"
            value={cpp.about || ''} onChange={setMarketing('about')} disabled={locked} />
        </Grid>
        <Grid item xs={12}>
          <TextField fullWidth label="Areas served" value={areasServedValue}
            onChange={setMarketing('areasServed')} disabled={locked}
            helperText="Put a comma between areas, e.g. Bandra, Andheri, Powai" />
        </Grid>
        <Grid item xs={12}>
          <TextField fullWidth multiline minRows={3} label="Track record"
            value={cpp.trackRecord || ''} onChange={setMarketing('trackRecord')}
            disabled={locked}
            helperText="Projects you have sold and how many bookings." />
        </Grid>
      </Grid>

      {error && <Alert severity="error" sx={{ mt: 3 }}>{error}</Alert>}
      {ok && <Alert severity="success" sx={{ mt: 3 }} onClose={() => setOk('')}>{ok}</Alert>}
      {canEdit && (
        <Button variant="contained" sx={{ mt: 2 }} onClick={save} fullWidth={isPhone} size={isPhone ? 'large' : 'medium'}
          disabled={saving || !String(org.name || '').trim()}>
          {saving ? 'Saving…' : 'Save firm profile'}
        </Button>
      )}

      {/* Your firm's PAN and GST number, checked (developers ask for these papers) */}
      <Box sx={{ mt: 4 }}>
        <IdentityChecksCard subject={{ type: 'my_firm' }} title="Papers checked" />
      </Box>
    </Box>
  );
};

export default CpPortalProfilePage;
