// File: src/pages/settings/SettingsPage.js
// Settings home: one place that links to every settings screen the user may open.
import React from 'react';
import { Box, Grid, Paper, Typography, Stack, Chip, ButtonBase } from '@mui/material';
import {
  Settings, People, AdminPanelSettings, VpnKey, ConfirmationNumber,
  RecordVoiceOver, CloudUpload, Notifications, Person, ChevronRight, Business, AccountBalance, VerifiedUser, WhatsApp, ReceiptLong, Draw,
} from '@mui/icons-material';
import { MoveToInbox } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common';

const SettingsPage = () => {
  const navigate = useNavigate();
  const { user, organization, canAccess, isOwner, checkPerm } = useAuth();
  const roleName = user?.roleRef?.name || user?.role || '';

  // Same access rules as the side menu.
  const sections = [
    { title: 'People', description: 'Add people, change their role, or switch off an account.', icon: People, path: '/settings/users', allowed: canAccess.userManagement() },
    { title: 'Roles', description: 'Decide what each role can see and do.', icon: AdminPanelSettings, path: '/roles', allowed: canAccess.systemSettings() },
    { title: 'Who sees which project', description: 'Choose which projects each person can open.', icon: VpnKey, path: '/settings/project-access', allowed: canAccess.projectManagement() },
    { title: 'Help requests', description: 'Where help requests from your team are sent.', icon: ConfirmationNumber, path: '/settings/support', allowed: true },
    { title: 'WhatsApp messages', description: 'The ready-made WhatsApp messages your team sends, in English and Hindi.', icon: WhatsApp, path: '/settings/whatsapp', allowed: true },
    { title: 'Automatic calls', description: 'Let the app phone leads for you: what it says and when it calls.', icon: RecordVoiceOver, path: '/settings/voice', allowed: true },
    { title: 'Lead sources', description: 'Bring in leads from your website, Google Ads, Facebook, Instagram and property portals.', icon: MoveToInbox, path: '/settings/lead-sources', allowed: Boolean(checkPerm && checkPerm('lead_sources:view')) },
    { title: 'Accounts software', description: 'Keep customers, invoices and receipts in step with NetSuite.', icon: AccountBalance, path: '/settings/accounting', allowed: isOwner || (checkPerm && checkPerm('integrations:manage')) },
    { title: 'Identity checks', description: 'Check PAN, Aadhaar and GST; connect your Surepass, Signzy or Karza account.', icon: VerifiedUser, path: '/settings/identity-checks', allowed: isOwner || (checkPerm && checkPerm('kyc:manage_provider')) },
    { title: 'Tally', description: 'Send buyers, invoices and payments to Tally as a file, and check Tally against PropVantage.', icon: ReceiptLong, path: '/settings/accounting/tally', allowed: isOwner || (checkPerm && checkPerm('accounting:tally')) },
    { title: 'Bank statements', description: "Match deposits in your bank statement to buyers' payments.", icon: AccountBalance, path: '/payments/bank-statements', allowed: isOwner || (checkPerm && checkPerm('payments:bank_statement')) },
    { title: 'Sign documents', description: 'Signing by email code works already. Connect your own Leegality or Digio for Aadhaar e-sign and e-stamp.', icon: Draw, path: '/settings/esign', allowed: isOwner || (checkPerm && checkPerm('esign:manage_provider')) },
    { title: 'Bring in data', description: 'Load leads, units and bookings from Excel.', icon: CloudUpload, path: '/settings/import-data', allowed: isOwner || roleName === 'Business Head' },
    { title: 'Alerts', description: 'Choose which alerts you get.', icon: Notifications, path: '/settings/notifications', allowed: true },
    { title: 'My details', description: 'Your name, phone number and password.', icon: Person, path: '/profile', allowed: true },
  ].filter((s) => s.allowed);

  return (
    <Box>
      <PageHeader title="Settings" subtitle="Your company and your own account" icon={Settings} />

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, mb: 3 }}>
        <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
          <Business color="primary" />
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary">Organisation</Typography>
            <Typography variant="h6" fontWeight={700} noWrap>{organization?.name || '—'}</Typography>
          </Box>
          {roleName && <Chip size="small" variant="outlined" label={`Signed in as ${roleName}`} />}
        </Stack>
      </Paper>

      <Grid container spacing={2}>
        {sections.map(({ title, description, icon: Icon, path }) => (
          <Grid item xs={12} sm={6} md={4} key={path}>
            <ButtonBase
              onClick={() => navigate(path)}
              sx={{ width: '100%', textAlign: 'left', borderRadius: 2, display: 'block' }}
            >
              <Paper
                variant="outlined"
                sx={{
                  p: 2.5, borderRadius: 2, height: '100%',
                  display: 'flex', alignItems: 'center', gap: 2,
                  transition: 'border-color 120ms, box-shadow 120ms',
                  '&:hover': { borderColor: 'primary.main', boxShadow: 2 },
                }}
              >
                <Icon color="primary" />
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography fontWeight={700}>{title}</Typography>
                  <Typography variant="body2" color="text.secondary">{description}</Typography>
                </Box>
                <ChevronRight color="action" />
              </Paper>
            </ButtonBase>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
};

export default SettingsPage;
