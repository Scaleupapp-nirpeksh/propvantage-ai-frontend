// File: src/components/kyc/IdentityChecksCard.js
// "Identity checks" on a lead or booking (buyer + co-applicants), on a
// developer's channel partner firm, and on a partner's own firm profile.
// One row per number: what is on file (masked), the result chip, and Check.
// Renders nothing when the person may not see these checks.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Card, CardContent, Typography, Stack, Box, Button, Divider, Skeleton, Alert,
} from '@mui/material';
import { VerifiedUser } from '@mui/icons-material';
import kycAPI from '../../services/kycAPI';
import KycCheckDialog from './KycCheckDialog';
import { KIND_LABEL, KIND_ORDER, KycResultChip, errorText } from './kycUi';

const Row = ({ kind, check, onOpen }) => (
  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} sx={{ py: 0.75 }}>
    <Typography variant="body2" sx={{ fontWeight: 600, minWidth: 150 }}>
      {KIND_LABEL[kind]}{check.optional ? ' (if any)' : ''}
    </Typography>
    <Typography variant="body2" sx={{ fontFamily: 'monospace', minWidth: 150, color: check.onFile ? 'text.primary' : 'text.secondary' }}>
      {check.onFile || '—'}
    </Typography>
    <Box sx={{ flexGrow: 1 }}><KycResultChip result={check.result} /></Box>
    {(check.canRun || check.result) && (
      <Button size="small" variant={check.canRun ? 'outlined' : 'text'} onClick={onOpen} aria-label={`${check.canRun ? 'Check' : 'See'} ${KIND_LABEL[kind]}`}>
        {check.canRun ? 'Check' : 'See'}
      </Button>
    )}
  </Stack>
);

/**
 * @param {{ subject: { type: 'lead'|'channel_partner'|'my_firm', id?: string }, title?: string }} props
 */
const IdentityChecksCard = ({ subject, title = 'Identity checks' }) => {
  const [view, setView] = useState(null);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null); // { person, kind }

  const load = useCallback(async () => {
    try {
      const res = await kycAPI.getChecks(subject);
      setView(res.data.data);
      setError('');
    } catch (err) {
      const status = err?.response?.status;
      if (status === 403 || status === 404) setHidden(true);
      else setError(errorText(err, 'We could not load the identity checks.'));
    }
  }, [subject.type, subject.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (subject.type === 'my_firm' || subject.id) load(); }, [load, subject.type, subject.id]);

  if (hidden) return null;

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 0.5, display: 'flex', alignItems: 'center', gap: 1 }}>
          <VerifiedUser color="primary" />
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {view?.liveChecks?.connected
            ? `PAN, Aadhaar and GST. PAN and GST are confirmed with your ${view.liveChecks.providerName} account.`
            : 'PAN, Aadhaar and GST. Free checks; the owner can connect a checking service in Settings → Identity checks to confirm names.'}
        </Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {!view && !error && <Skeleton variant="rounded" height={96} />}
        {view && (
          <Stack divider={<Divider flexItem />} spacing={1.5}>
            {view.people.map((p) => (
              <Box key={p.person}>
                {view.people.length > 1 || subject.type === 'lead' ? (
                  <Typography variant="subtitle2" sx={{ mb: 0.5 }}>{p.label}{p.name ? ` — ${p.name}` : ''}</Typography>
                ) : null}
                {KIND_ORDER.filter((k) => p.checks[k]).map((k) => (
                  <Row key={k} kind={k} check={p.checks[k]} onOpen={() => setOpen({ person: p.person, kind: k })} />
                ))}
              </Box>
            ))}
          </Stack>
        )}
      </CardContent>
      {view && open && (
        <KycCheckDialog
          open
          onClose={() => setOpen(null)}
          subject={subject}
          view={view}
          person={open.person}
          kind={open.kind}
          onChecked={setView}
        />
      )}
    </Card>
  );
};

export default IdentityChecksCard;
