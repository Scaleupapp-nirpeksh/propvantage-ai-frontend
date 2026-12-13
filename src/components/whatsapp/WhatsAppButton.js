// File: src/components/whatsapp/WhatsAppButton.js
// "Message on WhatsApp" button. Opens the send dialog for one record.
// Shown only to people who can see that kind of record (the server checks too).
//
//   <WhatsAppButton type="sale" id={saleId} onPrepared={refresh} />
//   <WhatsAppButton type="installment" id={inst._id} variant="icon" />

import React, { useState } from 'react';
import { Button, IconButton, Tooltip } from '@mui/material';
import { WhatsApp } from '@mui/icons-material';
import WhatsAppSendDialog from './WhatsAppSendDialog';
import { useCanMessage, WHATSAPP_GREEN, WHATSAPP_DARK, WHATSAPP_DARKER } from './whatsappHelpers';

const WhatsAppButton = ({
  type,
  id,
  label = 'Message on WhatsApp',
  variant = 'outlined',
  size = 'medium',
  fullWidth = false,
  templateKey,
  onPrepared,
  sx,
}) => {
  const can = useCanMessage();
  const [open, setOpen] = useState(false);

  if (!type || !id || !can(type)) return null;

  const openDialog = (event) => {
    if (event) event.stopPropagation();
    setOpen(true);
  };

  const trigger = variant === 'icon' ? (
    <Tooltip title={label}>
      <IconButton aria-label={label} size={size} onClick={openDialog} sx={sx}>
        <WhatsApp fontSize={size === 'small' ? 'small' : 'medium'} sx={{ color: WHATSAPP_GREEN }} />
      </IconButton>
    </Tooltip>
  ) : (
    <Button
      variant={variant}
      size={size}
      fullWidth={fullWidth}
      onClick={openDialog}
      startIcon={<WhatsApp sx={{ color: variant === 'contained' ? '#fff' : WHATSAPP_GREEN }} />}
      sx={{
        textTransform: 'none',
        ...(variant === 'contained'
          ? { bgcolor: WHATSAPP_DARK, '&:hover': { bgcolor: WHATSAPP_DARKER } }
          : { color: WHATSAPP_DARK, borderColor: WHATSAPP_DARK, '&:hover': { borderColor: WHATSAPP_DARKER, bgcolor: 'rgba(18, 140, 126, 0.06)' } }),
        ...sx,
      }}
    >
      {label}
    </Button>
  );

  return (
    <>
      {trigger}
      {open && (
        // Stop clicks inside the dialog from reaching a clickable row behind it.
        <span onClick={(e) => e.stopPropagation()} role="presentation">
          <WhatsAppSendDialog
            open={open}
            type={type}
            id={id}
            templateKey={templateKey}
            onClose={() => setOpen(false)}
            onPrepared={onPrepared}
          />
        </span>
      )}
    </>
  );
};

export default WhatsAppButton;
