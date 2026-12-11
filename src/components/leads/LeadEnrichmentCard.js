// File: src/components/leads/LeadEnrichmentCard.js
// Description: Read-only AI enrichment card for the lead detail page.
//   Renders the enrichment.status lifecycle (idle / pending / researching /
//   completed / failed) and hosts the re-run / add-sources dialog.

import React, { useState } from 'react';
import {
  Card, CardContent, Typography, Box, Stack, Chip, Button, CircularProgress,
  Alert, Link, Dialog, DialogTitle, DialogContent, DialogActions, TextField,
} from '@mui/material';
import { AutoAwesome, Refresh, OpenInNew } from '@mui/icons-material';
import { leadAPI } from '../../services/api';
import { serverReason } from '../../utils/plainError';

const CATEGORY_COLORS = {
  seniority: 'primary',
  industry: 'info',
  employer_scale: 'secondary',
  wealth: 'success',
  other: 'default',
};

const emptySources = (enrichment) => ({
  linkedinUrl: enrichment.sources?.linkedinUrl || '',
  companyWebsite: enrichment.sources?.companyWebsite || '',
  articleUrls: (enrichment.sources?.articleUrls || []).length
    ? [...enrichment.sources.articleUrls]
    : [''],
});

const LeadEnrichmentCard = ({ lead, onRefresh }) => {
  const enrichment = lead?.enrichment || {};
  const status = enrichment.status || 'idle';

  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sources, setSources] = useState(emptySources(enrichment));

  const openDialog = () => {
    setSources(emptySources(enrichment));
    setError('');
    setDialogOpen(true);
  };

  const setArticle = (i, val) => {
    setSources((prev) => {
      const next = [...prev.articleUrls];
      next[i] = val;
      return { ...prev, articleUrls: next };
    });
  };

  const addArticle = () =>
    setSources((prev) => ({ ...prev, articleUrls: [...prev.articleUrls, ''] }));

  const submitEnrichment = async () => {
    const cleanArticles = sources.articleUrls.map((u) => u.trim()).filter(Boolean);
    const payload = {
      linkedinUrl: sources.linkedinUrl.trim(),
      companyWebsite: sources.companyWebsite.trim(),
      articleUrls: cleanArticles,
    };
    if (!payload.linkedinUrl && !payload.companyWebsite && !cleanArticles.length) {
      setError('Paste at least one link.');
      return;
    }
    try {
      setSubmitting(true);
      await leadAPI.enrichLead(lead._id, payload);
      setDialogOpen(false);
      if (onRefresh) onRefresh();
    } catch (e) {
      setError(serverReason(e, 'We could not start. Check the links and try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
          <Typography
            variant="h6"
            sx={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}
          >
            <AutoAwesome color="primary" />
            About this lead
          </Typography>
          {status === 'completed' && (
            <Button size="small" startIcon={<Refresh />} onClick={openDialog}>
              Look again
            </Button>
          )}
        </Box>

        {status === 'idle' && (
          <Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Paste a link to the lead's LinkedIn page, company website or a news
              article. We will read it and write a short note about this lead.
            </Typography>
            <Button variant="outlined" size="small" onClick={openDialog}>
              Add links
            </Button>
          </Box>
        )}

        {(status === 'pending' || status === 'researching') && (
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 2 }}>
              <CircularProgress size={22} />
              <Typography variant="body2" color="text.secondary">
                Reading the links. This takes about 30 seconds.
              </Typography>
            </Box>
            {/* Recovery affordance: if a job is stuck (e.g. the server restarted
                mid-research), the user can still re-trigger it from here. */}
            <Button size="small" startIcon={<Refresh />} onClick={openDialog}>
              Taking too long? Start again
            </Button>
          </Box>
        )}

        {status === 'failed' && (
          <Box>
            <Alert severity="error" sx={{ mb: 2 }}>
              We could not read the links. Check them and try again.
            </Alert>
            <Button variant="outlined" size="small" startIcon={<Refresh />} onClick={openDialog}>
              Try again
            </Button>
          </Box>
        )}

        {status === 'completed' && (
          <Stack spacing={2}>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
              {enrichment.summary || 'We found nothing useful in the links.'}
            </Typography>

            {enrichment.signals?.length > 0 && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {enrichment.signals.map((sig, i) => (
                  <Chip
                    key={i}
                    label={sig.label}
                    size="small"
                    color={CATEGORY_COLORS[sig.category] || 'default'}
                  />
                ))}
              </Box>
            )}

            {enrichment.sourcesUsed?.length > 0 && (
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Links used
                </Typography>
                <Stack spacing={0.5} sx={{ mt: 0.5 }}>
                  {enrichment.sourcesUsed.map((s, i) => (
                    <Link
                      key={i}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      variant="body2"
                      sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
                    >
                      <OpenInNew sx={{ fontSize: 14 }} />
                      {s.label}
                    </Link>
                  ))}
                </Stack>
              </Box>
            )}

            {enrichment.researchedAt && (
              <Typography variant="caption" color="text.secondary">
                Written on {new Date(enrichment.researchedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
              </Typography>
            )}
          </Stack>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Links about this lead</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label="LinkedIn page link"
              fullWidth
              value={sources.linkedinUrl}
              onChange={(e) => setSources((p) => ({ ...p, linkedinUrl: e.target.value }))}
              placeholder="https://www.linkedin.com/in/..."
            />
            <TextField
              label="Company website link"
              fullWidth
              value={sources.companyWebsite}
              onChange={(e) => setSources((p) => ({ ...p, companyWebsite: e.target.value }))}
              placeholder="https://company.com"
            />
            {sources.articleUrls.map((url, i) => (
              <TextField
                key={i}
                label={`News article link ${i + 1}`}
                fullWidth
                value={url}
                onChange={(e) => setArticle(i, e.target.value)}
                placeholder="https://..."
              />
            ))}
            <Button size="small" onClick={addArticle} sx={{ alignSelf: 'flex-start' }}>
              Add another article
            </Button>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="contained" onClick={submitEnrichment} disabled={submitting}>
            {submitting ? 'Starting…' : 'Read the links'}
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
};

export default LeadEnrichmentCard;
