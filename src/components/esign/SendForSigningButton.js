// File: src/components/esign/SendForSigningButton.js
// A "Send for signing" button that opens the form. Shows nothing to people
// who may not send documents (permission esign:send).
import React, { useState } from 'react';
import { Button } from '@mui/material';
import Draw from '@mui/icons-material/Draw';
import { useAuth } from '../../context/AuthContext';
import SendForSigningDialog from './SendForSigningDialog';
import { canSendForSigning } from './esignText';

const SendForSigningButton = ({
  linkedKind = 'none', linkedId, onSent, label = 'Send for signing', size = 'small', variant = 'outlined', fullWidth = false, sx,
}) => {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  if (!canSendForSigning(auth)) return null;
  return (
    <>
      <Button
        size={size}
        variant={variant}
        fullWidth={fullWidth}
        startIcon={<Draw />}
        onClick={() => setOpen(true)}
        sx={{ textTransform: 'none', whiteSpace: 'nowrap', ...sx }}
      >
        {label}
      </Button>
      {open && (
        <SendForSigningDialog
          open={open}
          onClose={() => setOpen(false)}
          linkedKind={linkedKind}
          linkedId={linkedId}
          onSent={onSent}
        />
      )}
    </>
  );
};

export default SendForSigningButton;
