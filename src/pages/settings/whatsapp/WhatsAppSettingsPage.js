// File: src/pages/settings/whatsapp/WhatsAppSettingsPage.js
// Settings > WhatsApp messages. The ready-made messages people send from the
// app (grouped by where they are used, in English and Hindi), the person's
// own messages, and the general settings (share links, language, site location).
// Everyone signed in can read; changing needs "messages:manage_templates".
// Server: GET /whatsapp/templates, GET /whatsapp/settings.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Typography, Button, Stack, Alert, Tabs, Tab,
} from '@mui/material';
import { WhatsApp, Add } from '@mui/icons-material';
import { useAuth } from '../../../context/AuthContext';
import { PageHeader } from '../../../components/common';
import { FormSkeleton } from '../../../components/common/LoadingSkeleton';
import { whatsappAPI } from '../../../services/whatsappApi';
import {
  GROUPS, groupOf, plainError, dataOf, MANAGE_PERMISSION, WHATSAPP_GREEN,
} from '../../../components/whatsapp/whatsappHelpers';
import MessageTextEditor from './MessageTextEditor';
import AddMessageDialog from './AddMessageDialog';
import LinkSettingsPanel from './LinkSettingsPanel';

const WhatsAppSettingsPage = () => {
  const { checkPerm } = useAuth();
  const allowedByRole = Boolean(checkPerm && checkPerm(MANAGE_PERMISSION));

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [catalog, setCatalog] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [settings, setSettings] = useState(null);
  const [tab, setTab] = useState(0);
  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [templatesRes, settingsRes] = await Promise.all([
        whatsappAPI.getTemplates(),
        whatsappAPI.getSettings(),
      ]);
      const t = dataOf(templatesRes) || {};
      setCatalog({
        canManage: t.canManage,
        placeholders: t.placeholders || [],
        contexts: t.contexts || [],
        sampleValues: t.sampleValues || {},
      });
      setTemplates(t.templates || []);
      setSettings(dataOf(settingsRes) || {});
    } catch (err) {
      setLoadError(plainError(err, 'We could not open the WhatsApp messages. Check your internet and try again.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Both must agree: the role has the permission, and the server does not say no.
  const canManage = allowedByRole && catalog?.canManage !== false;
  const canManageSettings = allowedByRole && settings?.canManage !== false;

  const grouped = useMemo(() => {
    const map = {};
    GROUPS.forEach((g) => { map[g.key] = []; });
    templates.forEach((t) => { map[groupOf(t)].push(t); });
    return map;
  }, [templates]);

  const replaceTemplate = (next) => {
    if (!next || !next.key) return;
    setTemplates((prev) => prev.map((t) => (t.key === next.key ? next : t)));
  };

  const removeTemplate = (key) => setTemplates((prev) => prev.filter((t) => t.key !== key));

  const header = (
    <PageHeader
      title="WhatsApp messages"
      subtitle="Ready-made messages your team sends on WhatsApp, in English and Hindi"
      icon={WhatsApp}
      actions={canManage && tab === 0 && !loading && !loadError ? (
        <Button variant="contained" startIcon={<Add />} onClick={() => setAdding(true)} sx={{ textTransform: 'none' }}>
          Add your own message
        </Button>
      ) : null}
    />
  );

  if (loading) return <Box>{header}<FormSkeleton /></Box>;

  if (loadError) {
    return (
      <Box>
        {header}
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{loadError}</Alert>
      </Box>
    );
  }

  return (
    <Box>
      {header}

      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, mb: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="flex-start">
          <WhatsApp sx={{ color: WHATSAPP_GREEN, mt: 0.25 }} />
          <Typography variant="body2">
            PropVantage never sends WhatsApp messages by itself. When someone taps <strong>Message on WhatsApp</strong>,
            WhatsApp opens with the message ready, and they press Send. The message is noted on the lead or booking.
          </Typography>
        </Stack>
      </Paper>

      {!canManage && (
        <Alert severity="info" sx={{ mb: 2 }}>
          You can read these messages. Only people allowed to change message texts can edit them.
        </Alert>
      )}

      {justAdded && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setJustAdded('')}>
          {`"${justAdded}" is added. Your team can pick it when they message on WhatsApp.`}
        </Alert>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2, mb: 2 }}>
        <Tabs value={tab} onChange={(e, v) => setTab(v)} variant="scrollable" allowScrollButtonsMobile>
          <Tab label="Message texts" sx={{ textTransform: 'none' }} />
          <Tab label="Links and site location" sx={{ textTransform: 'none' }} />
        </Tabs>
      </Paper>

      {tab === 0 && (
        <Stack spacing={3}>
          {GROUPS.map((group) => (grouped[group.key].length === 0 ? null : (
            <Box key={group.key} component="section" aria-label={group.title}>
              <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>{group.title}</Typography>
              {grouped[group.key].map((template) => (
                <MessageTextEditor
                  key={template.key}
                  template={template}
                  canManage={canManage}
                  placeholders={catalog.placeholders}
                  contexts={catalog.contexts}
                  sampleValues={catalog.sampleValues}
                  onSaved={replaceTemplate}
                  onDeleted={removeTemplate}
                />
              ))}
            </Box>
          )))}
          {templates.length === 0 && (
            <Typography color="text.secondary">No messages yet.</Typography>
          )}
        </Stack>
      )}

      {tab === 1 && (
        <LinkSettingsPanel
          settings={settings}
          canManage={canManageSettings}
          onSaved={(next) => { if (next && typeof next === 'object') setSettings((prev) => ({ ...prev, ...next })); }}
        />
      )}

      {canManage && (
        <AddMessageDialog
          open={adding}
          onClose={() => setAdding(false)}
          contexts={catalog.contexts}
          placeholders={catalog.placeholders}
          sampleValues={catalog.sampleValues}
          onCreated={(created) => {
            setAdding(false);
            if (created && created.key) {
              setTemplates((prev) => [...prev, created]);
              setJustAdded(created.title || 'Your message');
            } else {
              load();
            }
          }}
        />
      )}
    </Box>
  );
};

export default WhatsAppSettingsPage;
