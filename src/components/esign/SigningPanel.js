// File: src/components/esign/SigningPanel.js
// "Signing" card for one record (a booking, lead, channel partner or
// brokerage invoice): what was sent from it, who has signed, and a
// "Send for signing" button. Shows nothing to people without esign:send.
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardContent, Divider, Skeleton, Stack, Typography,
} from '@mui/material';
import Draw from '@mui/icons-material/Draw';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { useAuth } from '../../context/AuthContext';
import { esignAPI } from '../../services/esignAPI';
import SendForSigningButton from './SendForSigningButton';
import { RequestStatusChip } from './EsignBits';
import { canSendForSigning, dayIST, progressText, reasonFrom, signingBasePath } from './esignText';

const SHOW = 5;

const SigningPanel = ({ linkedKind, linkedId, title = 'Signing', sx }) => {
  const auth = useAuth();
  const navigate = useNavigate();
  const allowed = canSendForSigning(auth);
  const base = signingBasePath(auth);

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!allowed || !linkedId) { setLoading(false); return; }
    setLoading(true);
    setError('');
    try {
      const res = await esignAPI.list({ linkedKind, linkedId, limit: SHOW });
      const data = res.data?.data || {};
      setItems(data.items || []);
      setTotal(data.pagination?.total ?? (data.items || []).length);
    } catch (err) {
      setError(reasonFrom(err, 'We could not load the documents sent for signing.'));
    } finally {
      setLoading(false);
    }
  }, [allowed, linkedKind, linkedId]);

  useEffect(() => { load(); }, [load]);

  if (!allowed || !linkedId) return null;

  return (
    <Card sx={sx}>
      <CardContent>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
          <Draw color="primary" fontSize="small" />
          <Typography variant="subtitle1" sx={{ fontWeight: 700, flexGrow: 1 }}>{title}</Typography>
          <SendForSigningButton linkedKind={linkedKind} linkedId={linkedId} onSent={load} variant="contained" />
        </Stack>

        {error && (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert>
        )}

        {loading ? (
          <Stack spacing={1}>
            <Skeleton variant="rounded" height={44} />
            <Skeleton variant="rounded" height={44} />
          </Stack>
        ) : !error && items.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            Nothing sent for signing yet. Send a document and follow who has signed here.
          </Typography>
        ) : (
          <Stack divider={<Divider flexItem />}>
            {items.map((r) => (
              <Box
                key={r.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`${base}/${r.id}`)}
                onKeyDown={(e) => { if (e.key === 'Enter') navigate(`${base}/${r.id}`); }}
                sx={{
                  display: 'flex', alignItems: 'center', gap: 1.5, py: 1.25, px: 0.5, cursor: 'pointer', borderRadius: 1,
                  '&:hover': { bgcolor: 'action.hover' },
                }}
              >
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>{r.title}</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {[r.documentKindLabel, progressText(r.progress), dayIST(r.createdAt)].filter(Boolean).join(' · ')}
                  </Typography>
                </Box>
                <RequestStatusChip status={r.status} />
                <ChevronRight color="action" fontSize="small" />
              </Box>
            ))}
          </Stack>
        )}

        {total > items.length && (
          <Button size="small" sx={{ mt: 1, textTransform: 'none' }} onClick={() => navigate(`${base}?linkedKind=${linkedKind}&linkedId=${linkedId}`)}>
            See all {total}
          </Button>
        )}
      </CardContent>
    </Card>
  );
};

export default SigningPanel;
