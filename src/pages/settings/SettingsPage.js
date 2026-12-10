// File: src/pages/settings/SettingsPage.js
// Settings home: one place that links to every settings screen the user may open.
import React from 'react';
import { Box, Grid, Paper, Typography, Stack, Chip, ButtonBase } from '@mui/material';
import {
  Settings, People, AdminPanelSettings, VpnKey, ConfirmationNumber,
  RecordVoiceOver, CloudUpload, Notifications, Person, ChevronRight, Business, AccountBalance,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { PageHeader } from '../../components/common';

const SettingsPage = () => {
  const navigate = useNavigate();
  const { user, organization, canAccess, isOwner, checkPerm } = useAuth();
  const roleName = user?.roleRef?.name || user?.role || '';

  // Same access rules as the side menu.
  const sections = [
    { title: 'Users', description: 'Invite people, change roles, deactivate accounts.', icon: People, path: '/settings/users', allowed: canAccess.userManagement() },
    { title: 'Roles', description: 'Define what each role can see and do.', icon: AdminPanelSettings, path: '/roles', allowed: canAccess.systemSettings() },
    { title: 'Project Access', description: 'Choose which projects each person can open.', icon: VpnKey, path: '/settings/project-access', allowed: canAccess.projectManagement() },
    { title: 'Helpdesk', description: 'Support email address and ticket settings.', icon: ConfirmationNumber, path: '/settings/support', allowed: true },
    { title: 'Voice Agent', description: 'AI calling: playbooks, calling hours and scheduled calls.', icon: RecordVoiceOver, path: '/settings/voice', allowed: true },
    { title: 'Accounting', description: 'Send buyers, invoices and receipts to NetSuite.', icon: AccountBalance, path: '/settings/accounting', allowed: isOwner || (checkPerm && checkPerm('integrations:manage')) },
    { title: 'Import Data', description: 'Load leads, units and sales from Excel.', icon: CloudUpload, path: '/settings/import-data', allowed: isOwner || roleName === 'Business Head' },
    { title: 'Notifications', description: 'Choose which alerts you receive.', icon: Notifications, path: '/settings/notifications', allowed: true },
    { title: 'My Profile', description: 'Your name, phone number and password.', icon: Person, path: '/profile', allowed: true },
  ].filter((s) => s.allowed);

  return (
    <Box>
      <PageHeader title="Settings" subtitle="Manage your organisation and your account" icon={Settings} />

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, mb: 3 }}>
        <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" useFlexGap>
          <Business color="primary" />
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary">Organisation</Typography>
            <Typography variant="h6" fontWeight={700} noWrap>{organization?.name || '—'}</Typography>
          </Box>
          {organization?.type && <Chip size="small" label={String(organization.type).replace(/_/g, ' ')} sx={{ textTransform: 'capitalize' }} />}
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
