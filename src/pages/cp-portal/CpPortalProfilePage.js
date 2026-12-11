import React, { useEffect, useState } from 'react';
import {
  Box, Typography, TextField, MenuItem, Button, Grid, Alert, CircularProgress,
} from '@mui/material';
import { cpPortalAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';
import { CP_CATEGORY_OPTIONS } from '../../constants/channelPartnerCategories';

const CpPortalProfilePage = () => {
  const [org, setOrg] = useState(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    cpPortalAPI.getOrgProfile()
      .then((res) => setOrg(res.data?.data || null))
      .catch(() => setError('We could not show your firm profile. Check your internet and try again.'));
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
      <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>Firm profile</Typography>
      <Grid container spacing={2}>
        <Grid item xs={12}>
          <TextField fullWidth label="Firm name" value={org.name || ''} onChange={setField('name')}
            disabled={saving} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth select label="Type of firm" value={org.category || ''} onChange={setField('category')}
            disabled={saving}>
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
            disabled={saving} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="City" value={org.city || ''} onChange={setField('city')}
            disabled={saving} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="Phone" value={org.contactInfo?.phone || ''} onChange={setContact('phone')}
            disabled={saving} />
        </Grid>
        <Grid item xs={12} sm={6}>
          <TextField fullWidth label="Website" value={org.contactInfo?.website || ''} onChange={setContact('website')}
            disabled={saving} />
        </Grid>
        <Grid item xs={12}>
          <TextField fullWidth label="Address" value={org.contactInfo?.address || ''} onChange={setContact('address')}
            disabled={saving} />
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
            onChange={setMarketing('logoUrl')} disabled={saving}
            placeholder="https://…" />
        </Grid>
        <Grid item xs={12}>
          <TextField fullWidth multiline minRows={3} label="About your firm"
            value={cpp.about || ''} onChange={setMarketing('about')} disabled={saving} />
        </Grid>
        <Grid item xs={12}>
          <TextField fullWidth label="Areas served" value={areasServedValue}
            onChange={setMarketing('areasServed')} disabled={saving}
            helperText="Put a comma between areas, e.g. Bandra, Andheri, Powai" />
        </Grid>
        <Grid item xs={12}>
          <TextField fullWidth multiline minRows={3} label="Track record"
            value={cpp.trackRecord || ''} onChange={setMarketing('trackRecord')}
            disabled={saving}
            helperText="Projects you have sold and how many bookings." />
        </Grid>
      </Grid>

      {error && <Alert severity="error" sx={{ mt: 3 }}>{error}</Alert>}
      {ok && <Alert severity="success" sx={{ mt: 3 }} onClose={() => setOk('')}>{ok}</Alert>}
      <Button variant="contained" sx={{ mt: 2 }} onClick={save} disabled={saving || !String(org.name || '').trim()}>
        {saving ? 'Saving…' : 'Save firm profile'}
      </Button>
    </Box>
  );
};

export default CpPortalProfilePage;
