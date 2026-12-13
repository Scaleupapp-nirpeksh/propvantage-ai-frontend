// File: src/components/whatsapp/WhatsAppActivityCard.js
// Small "WhatsApp" card: messages prepared for this record and how often the
// share links were opened. With showLinks, also the record's share links with
// "Switch off" and "Make a new link".
// Server: GET /whatsapp/activity, GET /whatsapp/links, POST /whatsapp/links/:id/off|renew.

import React, { useCallback, useEffect, useState } from 'react';
import {
  Card, CardHeader, CardContent, Typography, Stack, Box, Alert, Skeleton, Button, Divider,
} from '@mui/material';
import { WhatsApp, Visibility } from '@mui/icons-material';
import { whatsappAPI } from '../../services/whatsappApi';
import ShareLinkBox from './ShareLinkBox';
import WhatsAppButton from './WhatsAppButton';
import { dataOf, formatWhen, plainError, useCanMessage, WHATSAPP_GREEN } from './whatsappHelpers';

const LANGUAGE = { en: 'English', hi: 'Hindi' };
const SHOWN = 5;

const ActivityLine = ({ item }) => {
  const opened = item.kind === 'opened';
  const details = opened
    ? [item.at ? `Last opened ${formatWhen(item.at)}` : '']
    : [item.templateTitle, LANGUAGE[item.language], formatWhen(item.at)];
  return (
    <Stack direction="row" spacing={1.25} alignItems="flex-start">
      {opened
        ? <Visibility fontSize="small" color="action" sx={{ mt: 0.25 }} />
        : <WhatsApp fontSize="small" sx={{ color: WHATSAPP_GREEN, mt: 0.25 }} />}
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" fontWeight={600}>{item.summary}</Typography>
        <Typography variant="caption" color="text.secondary">{details.filter(Boolean).join(' · ')}</Typography>
      </Box>
    </Stack>
  );
};

const WhatsAppActivityCard = ({ type, id, showLinks = false, showSendButton = true, refreshKey = 0, title = 'WhatsApp' }) => {
  const can = useCanMessage();
  const allowed = Boolean(type && id && can(type));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activity, setActivity] = useState([]);
  const [links, setLinks] = useState([]);
  const [linkBusy, setLinkBusy] = useState('');
  const [linkError, setLinkError] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [activityRes, linksRes] = await Promise.all([
        whatsappAPI.getActivity(type, id),
        showLinks ? whatsappAPI.getLinks(type, id) : Promise.resolve(null),
      ]);
      const list = dataOf(activityRes);
      setActivity(Array.isArray(list) ? list : []);
      if (showLinks) {
        const linkList = dataOf(linksRes);
        setLinks(Array.isArray(linkList) ? linkList : []);
      }
    } catch (err) {
      setError(plainError(err, 'We could not load the WhatsApp messages for this.'));
    } finally {
      setLoading(false);
    }
  }, [type, id, showLinks]);

  useEffect(() => {
    if (allowed) load();
  }, [allowed, load, refreshKey, tick]);

  if (!allowed) return null;

  const replaceLink = (next) => {
    if (!next) return;
    setLinks((prev) => prev.map((l) => (l.id === next.id ? next : l)));
  };

  const switchOff = async (link) => {
    setLinkBusy(link.id);
    setLinkError('');
    try {
      const res = await whatsappAPI.switchOffLink(link.id);
      const next = dataOf(res);
      if (next && next.id) replaceLink(next);
      else replaceLink({ ...link, active: false, url: undefined });
    } catch (err) {
      setLinkError(plainError(err, 'We could not switch off this link. Try again.'));
    } finally {
      setLinkBusy('');
    }
  };

  const renew = async (link) => {
    setLinkBusy(link.id);
    setLinkError('');
    try {
      const res = await whatsappAPI.renewLink(link.id);
      const next = dataOf(res);
      if (next && next.id) {
        setLinks((prev) => [next, ...prev.filter((l) => l.id !== link.id && l.id !== next.id)]);
      } else {
        await load();
      }
    } catch (err) {
      setLinkError(plainError(err, 'We could not make a new link. Try again.'));
    } finally {
      setLinkBusy('');
    }
  };

  const shown = showAll ? activity : activity.slice(0, SHOWN);

  return (
    <Card>
      <CardHeader
        title={title}
        avatar={<WhatsApp sx={{ color: WHATSAPP_GREEN }} />}
        titleTypographyProps={{ variant: 'h6', fontWeight: 700 }}
        action={showSendButton ? (
          <WhatsAppButton type={type} id={id} variant="icon" onPrepared={() => setTick((n) => n + 1)} />
        ) : null}
      />
      <CardContent sx={{ pt: 0 }}>
        {loading ? (
          <Stack spacing={1}>
            <Skeleton variant="text" width="80%" />
            <Skeleton variant="text" width="60%" />
          </Stack>
        ) : error ? (
          <Alert severity="error" action={<Button color="inherit" size="small" onClick={load}>Try again</Button>}>{error}</Alert>
        ) : (
          <Stack spacing={1.5}>
            {activity.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No WhatsApp messages prepared yet.
              </Typography>
            ) : (
              shown.map((item, index) => <ActivityLine key={`${item.kind}-${item.at}-${index}`} item={item} />)
            )}
            {activity.length > SHOWN && (
              <Box>
                <Button size="small" onClick={() => setShowAll((v) => !v)}>
                  {showAll ? 'Show fewer' : `Show all ${activity.length}`}
                </Button>
              </Box>
            )}

            {showLinks && links.length > 0 && (
              <>
                <Divider />
                <Typography variant="subtitle2">Share links</Typography>
                {linkError && <Alert severity="error" onClose={() => setLinkError('')}>{linkError}</Alert>}
                {links.map((link) => (
                  <ShareLinkBox
                    key={link.id}
                    link={link}
                    dense
                    busy={linkBusy === link.id}
                    onSwitchOff={switchOff}
                    onRenew={renew}
                  />
                ))}
              </>
            )}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
};

export default WhatsAppActivityCard;
