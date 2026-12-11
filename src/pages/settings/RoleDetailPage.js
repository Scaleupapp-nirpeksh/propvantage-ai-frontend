// File: src/pages/settings/RoleDetailPage.js
// Role detail view — read-only display of role info, permissions, and actions

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box,
  Typography,
  Button,
  Chip,
  Paper,
  Grid,
} from '@mui/material';
import {
  AdminPanelSettings,
  Edit,
  ContentCopy,
  Delete,
  ArrowBack,
  People,
  Star,
} from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { useAuth } from '../../context/AuthContext';
import { rolesAPI } from '../../services/api';
import { PageHeader, ConfirmDialog } from '../../components/common';
import { DetailPageSkeleton } from '../../components/common/LoadingSkeleton';
import { serverReason } from '../../utils/plainError';
import { ROLE_LEVEL_HELP } from '../../utils/permissions';
import PermissionCatalogGrid from '../../components/roles/PermissionCatalogGrid';
import { buildAreas, summarizeAccess, seniorityText } from '../../components/roles/roleAccess';

const RoleDetailPage = () => {
  const navigate = useNavigate();
  const { roleId } = useParams();
  const { enqueueSnackbar } = useSnackbar();
  const { checkPerm, roleLevel, isOwner } = useAuth();

  const [role, setRole] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [allRoles, setAllRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteDialog, setDeleteDialog] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchRole = useCallback(async () => {
    try {
      setLoading(true);
      // The permission list and the other roles only help describe this role
      // in words, so the page still opens if either does not arrive.
      const [response, catalogRes, rolesRes] = await Promise.all([
        rolesAPI.getRole(roleId),
        rolesAPI.getPermissionCatalog().catch(() => null),
        rolesAPI.getRoles().catch(() => null),
      ]);
      setRole(response.data?.data?.role || response.data?.role || response.data);
      setCatalog(catalogRes?.data?.data?.groups || []);
      const rolesData = rolesRes?.data?.data?.roles || rolesRes?.data?.roles || [];
      setAllRoles(Array.isArray(rolesData) ? rolesData : []);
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

  const areas = useMemo(() => buildAreas(catalog), [catalog]);
  const summary = useMemo(
    () => (role?.isOwnerRole ? 'Full control of everything.' : summarizeAccess(areas, role?.permissions || [])),
    [areas, role],
  );
  const seniority = useMemo(() => seniorityText(role, allRoles), [role, allRoles]);

  if (loading) return <DetailPageSkeleton />;
  if (!role) return null;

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

      {/* Role facts */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={4}>
          <Paper sx={{ p: 2, borderRadius: 2, height: '100%' }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              Seniority
            </Typography>
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
              {seniority || 'Not compared with other roles'}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, lineHeight: 1.3 }}>
              {ROLE_LEVEL_HELP}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={4}>
          <Paper sx={{ p: 2, borderRadius: 2, height: '100%' }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              People with this role
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <People sx={{ fontSize: 20, color: 'primary.main' }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{role.userCount || 0}</Typography>
            </Box>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={4}>
          <Paper sx={{ p: 2, borderRadius: 2, height: '100%' }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
              Type of role
            </Typography>
            <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
              {role.isOwnerRole && (
                <Chip icon={<Star sx={{ fontSize: 14 }} />} label="Owner" size="small" color="warning" />
              )}
              {role.isDefault ? (
                <Chip label="Built in" size="small" variant="outlined" />
              ) : (
                <Chip label="Made by you" size="small" color="primary" variant="outlined" />
              )}
            </Box>
          </Paper>
        </Grid>
      </Grid>

      {/* What this role can do, by area of work */}
      <Paper sx={{ p: 2.5, borderRadius: 2 }}>
        <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 0.5 }}>
          What this role can do
        </Typography>

        {summary && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {summary}
          </Typography>
        )}

        {role.isOwnerRole ? null : areas.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 2 }}>
            We could not show the details just now. Check your internet and open this page again.
          </Typography>
        ) : (
          <PermissionCatalogGrid
            catalog={catalog}
            selectedPermissions={role.permissions || []}
            readOnly
          />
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
