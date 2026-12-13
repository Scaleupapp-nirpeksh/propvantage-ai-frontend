// File: src/components/whatsapp/ShareLinkBox.js
// One share link: the address with a Copy button, until when it works and how
// often the buyer opened it. Optional buttons to switch it off or make a new one.

import React, { useState } from 'react';
import { Box, Typography, Button, Stack, Chip, Paper } from '@mui/material';
import { ContentCopy, Check, LinkOff, Autorenew, Link as LinkIcon } from '@mui/icons-material';
import { linkStateText, openedText } from './whatsappHelpers';

const ShareLinkBox = ({ link, onSwitchOff, onRenew, busy = false, dense = false }) => {
  const [copied, setCopied] = useState(false);
  if (!link) return null;

  const active = link.active !== false;

  const copy = async () => {
    try {
      if (navigator.clipboard && link.url) await navigator.clipboard.writeText(link.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: dense ? 1.25 : 1.5, borderRadius: 2 }}>
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <LinkIcon fontSize="small" color={active ? 'primary' : 'disabled'} />
        <Typography variant="body2" fontWeight={600}>
          {link.label ? `Share link: ${link.label}` : 'Share link'}
        </Typography>
        <Chip
          size="small"
          variant="outlined"
          color={active ? 'success' : 'default'}
          label={linkStateText(link)}
        />
        <Typography variant="caption" color="text.secondary">{openedText(link.openCount)}</Typography>
      </Stack>

      {active && link.url && (
        <Box
          sx={{
            mt: 1, px: 1, py: 0.5, bgcolor: 'action.hover', borderRadius: 1,
            fontFamily: 'monospace', fontSize: 13, wordBreak: 'break-all',
          }}
        >
          {link.url}
        </Box>
      )}

      <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
        {active && link.url && (
          <Button size="small" startIcon={copied ? <Check /> : <ContentCopy />} onClick={copy}>
            {copied ? 'Copied' : 'Copy link'}
          </Button>
        )}
        {active && onSwitchOff && (
          <Button size="small" color="error" startIcon={<LinkOff />} onClick={() => onSwitchOff(link)} disabled={busy}>
            Switch off
          </Button>
        )}
        {onRenew && (
          <Button size="small" startIcon={<Autorenew />} onClick={() => onRenew(link)} disabled={busy}>
            Make a new link
          </Button>
        )}
      </Stack>
    </Paper>
  );
};

export default ShareLinkBox;
