// File: src/components/calendar/AddToCalendarButton.js
// "Add to calendar" for one item — a lead's next follow-up or site visit, a
// task, a booking's payment due. Google Calendar and Outlook open their own
// page with the event filled in (no account with us needed); "Download for any
// calendar" saves a small calendar file that any calendar app opens.
import React, { useState } from 'react';
import {
  Button, IconButton, Tooltip, Menu, MenuItem, ListItemIcon, ListItemText,
  CircularProgress, Typography, Box, Divider,
} from '@mui/material';
import { EventAvailable, Google, Microsoft, Download } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { calendarAPI } from '../../services/calendarApi';
import { downloadFromApi, blobErrorMessage } from '../../utils/downloadFile';
import { serverReason } from '../../utils/plainError';

const AddToCalendarButton = ({
  type, id,
  label = 'Add to calendar',
  compact = false,
  size = 'small',
  variant = 'outlined',
  disabled = false,
}) => {
  const { enqueueSnackbar } = useSnackbar();
  const [anchor, setAnchor] = useState(null);
  const [loading, setLoading] = useState(false);
  const [links, setLinks] = useState(null);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  const open = async (event) => {
    setAnchor(event.currentTarget);
    if (links || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await calendarAPI.getEvent(type, id);
      setLinks(res.data?.data?.links || null);
    } catch (err) {
      setError(serverReason(err, 'We could not get this ready for your calendar. Try again.'));
    } finally {
      setLoading(false);
    }
  };

  const close = () => setAnchor(null);

  const download = async () => {
    setDownloading(true);
    try {
      await downloadFromApi(calendarAPI.downloadEvent(type, id), 'propvantage.ics', 'text/calendar');
      enqueueSnackbar('Saved. Open the file to add it to your calendar.', { variant: 'success' });
      close();
    } catch (err) {
      enqueueSnackbar(await blobErrorMessage(err, 'We could not make the calendar file. Try again.'), { variant: 'error' });
    } finally {
      setDownloading(false);
    }
  };

  const linkItem = (href, icon, text, hint) => (
    <MenuItem
      component="a"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={close}
      disabled={!href}
    >
      <ListItemIcon>{icon}</ListItemIcon>
      <ListItemText primary={text} secondary={hint} />
    </MenuItem>
  );

  const trigger = compact ? (
    <Tooltip title={label}>
      <span>
        <IconButton size="small" onClick={open} disabled={disabled} aria-label={label}>
          <EventAvailable fontSize="small" />
        </IconButton>
      </span>
    </Tooltip>
  ) : (
    <Button
      size={size}
      variant={variant}
      startIcon={<EventAvailable />}
      onClick={open}
      disabled={disabled}
      sx={{ textTransform: 'none' }}
    >
      {label}
    </Button>
  );

  return (
    <>
      {trigger}
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={close}>
        {loading && (
          <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <CircularProgress size={18} />
            <Typography variant="body2">Getting it ready…</Typography>
          </Box>
        )}
        {!loading && error && (
          <Box sx={{ px: 2, py: 1.5, maxWidth: 320 }}>
            <Typography variant="body2" color="error">{error}</Typography>
          </Box>
        )}
        {!loading && !error && links && [
          <React.Fragment key="google">{linkItem(links.google, <Google fontSize="small" />, 'Add to Google Calendar')}</React.Fragment>,
          <React.Fragment key="outlook">{linkItem(links.outlook, <Microsoft fontSize="small" />, 'Add to Outlook', 'Outlook.com or Hotmail')}</React.Fragment>,
          <React.Fragment key="office">{linkItem(links.office365, <Microsoft fontSize="small" />, 'Add to Outlook (work account)', 'Office 365 at work')}</React.Fragment>,
          <Divider key="divider" />,
          <MenuItem key="download" onClick={download} disabled={downloading}>
            <ListItemIcon>{downloading ? <CircularProgress size={18} /> : <Download fontSize="small" />}</ListItemIcon>
            <ListItemText primary="Download for any calendar" secondary="iPhone, Mac, Outlook on a computer" />
          </MenuItem>,
        ]}
      </Menu>
    </>
  );
};

export default AddToCalendarButton;
