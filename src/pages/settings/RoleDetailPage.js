// File: src/pages/settings/RoleDetailPage.js
// Role detail view — read-only display of role info, permissions, and actions

import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box,
  Typography,
  Button,
  Chip,
  Paper,
  Grid,
  alpha,
  useTheme,
  Divider,
} from '@mui/material';
import {
  AdminPanelSettings,
  Edit,
  ContentCopy,
  Delete,
  ArrowBack,
  Shield,
  People,
  Star,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { useAuth } from '../../context/AuthContext';
import { rolesAPI } from '../../services/api';
import { PageHeader, ConfirmDialog } from '../../components/common';
import { DetailPageSkeleton } from '../../components/common/LoadingSkeleton';
import { serverReason } from '../../utils/plainError';
import { permissionAreaLabel, permissionLabel, ROLE_LEVEL_HELP } from '../../utils/permissions';

const getLevelColor = (level, theme) => {
  if (level === 0) return theme.palette.error.main;
  if (level <= 2) return theme.palette.warning.main;
  if (level <= 3) return theme.palette.info.main;
  if (level <= 5) return theme.palette.primary.main;
  return theme.palette.grey[500];
};

const RoleDetailPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const { roleId } = useParams();
  const { enqueueSnackbar } = useSnackbar();
  const { checkPerm, roleLevel, isOwner } = useAuth();

  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchRole = useCallback(async () => {
    try {
      setLoading(true);
      const response = await rolesAPI.getRole(roleId);
      setRole(response.data?.data?.role || response.data?.role || response.data);
    } catch (err) {
      enqueueSnackbar('We could not open this role. Check your internet and try again.', { variant: 'error' });
      navigate('/roles');
    } finally {
      setLoading(false);
    }
  }, [roleId, enqueueSnackbar, navigate]);

  useEffect(() => {
    fetchRole();
  }, [fetchRole]);

  const canEdit = role && !role.isOwnerRole && (isOwner || role.level > roleLevel);
  const canDelete = role && !role.isOwnerRole && (role.userCount || 0) === 0 && (isOwner || role.level > roleLevel);

  const handleDuplicate = async () => {
    try {
      await rolesAPI.duplicateRole(roleId);
      enqueueSnackbar('Role copied', { variant: 'success' });
      navigate('/roles');
    } catch (err) {
      enqueueSnackbar(serverReason(err, 'We could not copy this role. Try again.'), { variant: 'error' });
    }
  };

  const handleDelete = async () => {
    try {
      setDeleting(true);
      await rolesAPI.deleteRole(roleId);
      enqueueSnackbar('Role deleted', { variant: 'success' });
      navigate('/roles');
    } catch (err) {
      enqueueSnackbar(serverReason(err, 'We could not delete this role. Move its people to another role and try again.'), { variant: 'error' });
    } finally {
      setDeleting(false);
      setDeleteDialog(false);
    }
  };

  // Group permissions by module for display
  const permissionsByModule = (role?.permissions || []).reduce((acc, perm) => {
    const [mod] = perm.split(':');
    if (!acc[mod]) acc[mod] = [];
    acc[mod].push(perm);
    return acc;
  }, {});

  if (loading) return <DetailPageSkeleton />;
  if (!role) return null;

  const levelColor = getLevelColor(role.level, theme);

  return (
    <Box>
      <PageHeader
        title={role.name}
        subtitle={role.description || 'No description yet'}
        icon={AdminPanelSettings}
        actions={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button
              size="small"
              startIcon={<ArrowBack />}
              onClick={() => navigate('/roles')}
            >
              Back
            </Button>
            {checkPerm('roles:update') && canEdit && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<Edit />}
                onClick={() => navigate(`/roles/${roleId}/edit`)}
              >
                Edit
              </Button>
            )}
            {checkPerm('roles:create') && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<ContentCopy />}
                onClick={handleDuplicate}
              >
                Make a copy
              </Button>
            )}
            {checkPerm('roles:delete') && canDelete && (
              <Button
                variant="outlined"
                color="error"
                size="small"
                startIcon={<Delete />}
                onClick={() => setDeleteDialog(true)}
              >
                Delete
              </Button>
            )}
          </Box>
        }
      />

      {/* Role info cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} sm={3}>
          <Paper sx={{ p: 2, textAlign: 'center', borderRadius: 2 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                bgcolor: alpha(levelColor, 0.1),
                color: levelColor,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                mx: 'auto',
                mb: 1,
                fontWeight: 700,
                fontSize: '0.875rem',
              }}
            >
              {role.level}
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              Level
            </Typography>
            <Typography variant="caption" color="text.disabled" sx={{ display: 'block', mt: 0.5, lineHeight: 1.3 }}>
              {ROLE_LEVEL_HELP}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Paper sx={{ p: 2, textAlign: 'center', borderRadius: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5, mb: 1 }}>
              <People sx={{ fontSize: 20, color: 'primary.main' }} />
              <Typography variant="h6">{role.userCount || 0}</Typography>
            </Box>
            <Typography variant="caption" color="text.secondary">
              People with this role
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Paper sx={{ p: 2, textAlign: 'center', borderRadius: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5, mb: 1 }}>
              <Shield sx={{ fontSize: 20, color: 'info.main' }} />
              <Typography variant="h6">{(role.permissions || []).length}</Typography>
            </Box>
            <Typography variant="caption" color="text.secondary">
              Things this role can do
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={3}>
          <Paper sx={{ p: 2, textAlign: 'center', borderRadius: 2 }}>
            <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'center', flexWrap: 'wrap', mb: 1 }}>
              {role.isOwnerRole && (
                <Chip icon={<Star sx={{ fontSize: 14 }} />} label="Owner" size="small" color="warning" />
              )}
              {role.isDefault ? (
                <Chip label="Built in" size="small" variant="outlined" />
              ) : (
                <Chip label="Made by you" size="small" color="primary" variant="outlined" />
              )}
            </Box>
            <Typography variant="caption" color="text.secondary">
              Type of role
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      {/* Permissions grouped by module */}
      <Paper sx={{ p: 2.5, borderRadius: 2 }}>
        <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 2 }}>
          What this role can do ({(role.permissions || []).length})
        </Typography>
        <Divider sx={{ mb: 2 }} />

        {Object.keys(permissionsByModule).length === 0 ? (
          <Typography color="text.disabled" sx={{ py: 2, textAlign: 'center' }}>
            This role cannot do anything yet.
          </Typography>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {Object.entries(permissionsByModule).map(([mod, perms]) => (
              <Box key={mod}>
                <Typography
                  variant="caption"
                  fontWeight={600}
                  sx={{
                    color: 'text.secondary',
                    mb: 0.75,
                    display: 'block',
                  }}
                >
                  {permissionAreaLabel(mod)} ({perms.length})
                </Typography>
                <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                  {perms.map((perm) => {
                    return (
                      <Chip
                        key={perm}
                        label={permissionLabel(perm)}
                        size="small"
                        sx={{
                          bgcolor: alpha(theme.palette.primary.main, 0.08),
                          color: 'primary.main',
                          fontWeight: 500,
                          fontSize: '0.688rem',
                        }}
                      />
                    );
                  })}
                </Box>
              </Box>
            ))}
          </Box>
        )}
      </Paper>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={deleteDialog}
        title="Delete role"
        message={`Delete the role "${role.name}"? You cannot undo this.`}
        confirmLabel="Delete"
        confirmColor="error"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteDialog(false)}
      />
    </Box>
  );
};

export default RoleDetailPage;
