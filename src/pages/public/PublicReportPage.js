// File: src/pages/public/PublicReportPage.js
import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  Box, Container, Paper, TextField, Button, Typography, CircularProgress, Stack, Alert,
} from '@mui/material';
import { Lock, Summarize, PictureAsPdf } from '@mui/icons-material';
import { publicReportAPI } from '../../services/api';
import '../../styles/print.css';
import ReportBlockRenderer from '../../components/reports/ReportBlockRenderer';
import { getReportTheme } from '../../utils/reportThemes';
import { serverReason } from '../../utils/plainError';

const PublicReportPage = () => {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('t');
  const [status, setStatus] = useState('loading'); // loading | gate | viewing | error
  const [meta, setMeta] = useState(null);
  const [report, setReport] = useState(null);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const loadMeta = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await publicReportAPI.getMeta(slug);
      setMeta(res.data?.data || null);
      setStatus('gate');
    } catch (err) {
      setError(err.response?.status === 410
        ? 'This report link is no longer open. Ask the sender for a new link.'
        : serverReason(err, 'We could not find this report. Check the link or ask the sender for a new one.'));
      setStatus('error');
    }
  }, [slug]);

  useEffect(() => { loadMeta(); }, [loadMeta]);

  useEffect(() => {
    if (!token || status === 'viewing') return;
    let cancelled = false;
    (async () => {
      try {
        const res = await publicReportAPI.access(slug, { token });
        if (!cancelled) { setReport(res.data?.data || null); setStatus('viewing'); }
      } catch (err) {
        // Invalid/expired token → fall back to the email gate (status stays 'gate' once meta loads).
      }
    })();
    return () => { cancelled = true; };
  }, [token, slug, status]);

  const isOtp = meta?.gate === 'email_otp';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email) return;
    setSubmitting(true); setError(null);
    try {
      if (isOtp && !codeSent) {
        await publicReportAPI.requestOtp(slug, email);
        setCodeSent(true);
      } else {
        const res = await publicReportAPI.access(slug, isOtp ? { email, otp } : { email });
        setReport(res.data?.data || null);
        setStatus('viewing');
      }
    } catch (err) {
      setError(serverReason(err, 'We could not open the report. Check your email and code, then try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (status === 'loading') {
    return <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}><CircularProgress /></Box>;
  }

  if (status === 'error') {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', p: 2 }}>
        <Alert severity="warning" sx={{ maxWidth: 480 }}>{error}</Alert>
      </Box>
    );
  }

  if (status === 'gate') {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', p: 2, bgcolor: 'background.default' }}>
        <Paper elevation={0} sx={{ p: 4, maxWidth: 420, width: '100%', border: (t) => `1px solid ${t.palette.divider}`, borderRadius: 3 }}>
          <Stack spacing={2} alignItems="center" textAlign="center">
            <Summarize color="primary" sx={{ fontSize: 40 }} />
            <Typography variant="h6" fontWeight={700}>{meta?.title || 'Report'}</Typography>
            {meta?.periodLabel && <Typography variant="body2" color="text.secondary">{meta.periodLabel}</Typography>}
            <Typography variant="body2" color="text.secondary">
              <Lock sx={{ fontSize: 14, mr: 0.5, verticalAlign: 'text-bottom' }} />
              Enter your email to see this report.
            </Typography>
            <Box component="form" onSubmit={handleSubmit} sx={{ width: '100%' }}>
              <TextField
                fullWidth type="email" size="small" label="Your email" required
                value={email} onChange={(e) => setEmail(e.target.value)} sx={{ mb: 2 }}
              />
              {isOtp && codeSent && (
                <TextField fullWidth size="small" label="6-digit code" value={otp}
                  onChange={(e) => setOtp(e.target.value)} sx={{ mb: 2 }} inputProps={{ inputMode: 'numeric', maxLength: 6 }} />
              )}
              {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
              <Button fullWidth type="submit" variant="contained" disabled={submitting}>
                {submitting ? 'Please wait…' : (isOtp && !codeSent ? 'Send me a code' : 'Open report')}
              </Button>
            </Box>
          </Stack>
        </Paper>
      </Box>
    );
  }

  // status === 'viewing'
  const themePreset = report?.theme?.preset || meta?.theme?.preset;
  const accentColor = report?.theme?.accentColor || meta?.theme?.accentColor;
  const t = getReportTheme(themePreset);
  const accent = accentColor || t.accent;
  const blocks = (report?.blocks || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  return (
    <Box id="report-print-root" sx={{ bgcolor: t.page, minHeight: '100vh', py: { xs: 2, md: 4 } }}>
      <Container maxWidth="md">
        <Box className="no-print" sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
          <Button size="small" startIcon={<PictureAsPdf />} onClick={() => window.print()} sx={{ color: accent }}>Save as PDF</Button>
        </Box>
        <Stack spacing={2.5}>
          {blocks.map((block) => (
            <Box key={block.id} className="report-block">
              <ReportBlockRenderer block={block} images={report?.images || []} themePreset={themePreset} accentColor={accentColor} />
            </Box>
          ))}
          <Typography variant="caption" textAlign="center" sx={{ pt: 2, color: t.subtext }}>
            Made with PropVantage AI{report?.periodLabel ? ` · ${report.periodLabel}` : ''}
          </Typography>
        </Stack>
      </Container>
    </Box>
  );
};

export default PublicReportPage;
