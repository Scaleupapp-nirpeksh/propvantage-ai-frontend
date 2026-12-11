import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Box,
  Typography,
  TextField,
  Button,
  Paper,
  alpha,
  useTheme,
  Alert,
  MenuItem,
} from '@mui/material';
import { Save, ArrowBack } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { useAuth } from '../../context/AuthContext';
import { rolesAPI } from '../../services/api';
import { PageHeader } from '../../components/common';
import { DetailPageSkeleton } from '../../components/common/LoadingSkeleton';
import PermissionCatalogGrid from '../../components/roles/PermissionCatalogGrid';
import {
  buildAreas,
  summarizeAccess,
  seniorityOptions,
  canUseLevel,
} from '../../components/roles/roleAccess';
import { serverReason } from '../../utils/plainError';
import { ROLE_LEVEL_HELP } from '../../utils/permissions';

// ---------------------------------------------------------------------------
// CreateEditRolePage
// Used for both /roles/create and /roles/:roleId/edit
//
// The server takes { name, description, level, permissions }. This screen only
// changes how those are chosen: copy an existing role, pick one access level
// per area of work, and pick seniority by comparing with existing roles.
// ---------------------------------------------------------------------------

const MAX_NAME_LENGTH = 50;
const MAX_DESC_LENGTH = 200;

const roleIdOf = (role) => String(role?._id || role?.id || '');

const CreateEditRolePage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const { roleId } = useParams();
  const { enqueueSnackbar } = useSnackbar();
  const { roleLevel: userRoleLevel, isOwner } = useAuth();

  const isEditMode = Boolean(roleId);

  // ---- Form state ----
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [level, setLevel] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState([]);

  // ---- Data state ----
  const [catalog, setCatalog] = useState([]);
  const [existingRole, setExistingRole] = useState(null);
  const [allRoles, setAllRoles] = useState([]);
  const [templateRoleId, setTemplateRoleId] = useState('');

  // ---- UI state ----
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');

  const isOwnerRole = existingRole?.isOwnerRole === true;

  // ------------------------------------------------------------------
  // Fetch catalog + the organisation's roles + this role (edit) on mount
  // ------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      setLoading(true);
      try {
        // The roles list feeds "Start from" and the seniority choice. The form
        // still works without it, so a failure there does not close the page.
        const [catalogRes, rolesRes, roleRes] = await Promise.all([
          rolesAPI.getPermissionCatalog(),
          rolesAPI.getRoles().catch(() => null),
          isEditMode ? rolesAPI.getRole(roleId) : Promise.resolve(null),
        ]);
        if (cancelled) return;

        setCatalog(catalogRes.data?.data?.groups || []);

        const rolesData = rolesRes?.data?.data?.roles
          || rolesRes?.data?.roles
          || rolesRes?.data?.data
          || [];
        const roles = Array.isArray(rolesData) ? rolesData : [];
        setAllRoles(roles);

        if (isEditMode) {
          const role = roleRes.data?.data?.role || roleRes.data?.role || roleRes.data?.data || roleRes.data;
          setExistingRole(role);
          setName(role.name || '');
          setDescription(role.description || '');
          setLevel(role.level != null ? String(role.level) : '');
          setSelectedPermissions(role.permissions || []);
        } else {
          // New role: start at the most junior position. It is the safest
          // default and the person can move it up.
          const options = seniorityOptions(roles, { userRoleLevel, isOwner });
          if (options.length > 0) setLevel(String(options[options.length - 1].value));
        }
      } catch (err) {
        if (!cancelled) {
          enqueueSnackbar('We could not open this role. Check your internet and try again.', { variant: 'error' });
          navigate('/roles');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchData();
    return () => { cancelled = true; };
  }, [isEditMode, roleId, enqueueSnackbar, navigate, userRoleLevel, isOwner]);

  // ------------------------------------------------------------------
  // Derived: areas, summary sentence, seniority choices
  // ------------------------------------------------------------------
  const areas = useMemo(() => buildAreas(catalog), [catalog]);

  const summary = useMemo(
    () => summarizeAccess(areas, selectedPermissions),
    [areas, selectedPermissions],
  );

  const levelOptions = useMemo(
    () => seniorityOptions(allRoles, {
      userRoleLevel,
      isOwner,
      excludeRoleId: isEditMode ? roleId : undefined,
      currentLevel: isEditMode ? existingRole?.level : undefined,
    }),
    [allRoles, userRoleLevel, isOwner, isEditMode, roleId, existingRole],
  );

  // ------------------------------------------------------------------
  // "Start from" (create mode only): copy what an existing role can do
  // ------------------------------------------------------------------
  const handleTemplateChange = (e) => {
    const selectedId = e.target.value;
    setTemplateRoleId(selectedId);
    if (errors.permissions) setErrors((prev) => ({ ...prev, permissions: '' }));

    if (!selectedId) {
      setSelectedPermissions([]);
      return;
    }

    const templateRole = allRoles.find((r) => roleIdOf(r) === String(selectedId));
    if (!templateRole) return;

    // Copy what the server's own list contains. A new role cannot be saved
    // with a permission outside that list (the server refuses it).
    const known = new Set(areas.flatMap((a) => a.permissions));
    const copied = (templateRole.permissions || []).filter((p) => known.size === 0 || known.has(p));
    setSelectedPermissions(copied);
    // Sit at the same seniority as the copied role when that is allowed.
    if (canUseLevel(templateRole.level, { userRoleLevel, isOwner })) {
      setLevel(String(templateRole.level));
      if (errors.level) setErrors((prev) => ({ ...prev, level: '' }));
    }
  };

  // ------------------------------------------------------------------
  // Checks before saving
  // ------------------------------------------------------------------
  const validate = () => {
    const next = {};

    if (!name.trim()) {
      next.name = 'Enter a name for the role';
    } else if (name.trim().length > MAX_NAME_LENGTH) {
      next.name = `Keep the name to ${MAX_NAME_LENGTH} letters or fewer`;
    }

    // The owner role's seniority cannot be changed, so it is not checked.
    if (!isOwnerRole) {
      if (level === '' || Number.isNaN(Number(level))) {
        next.level = 'Choose how senior this role is';
      } else if (!canUseLevel(level, { userRoleLevel, isOwner })) {
        next.level = 'Choose a position junior to your own role';
      }
    }

    if (!isOwnerRole && selectedPermissions.length === 0) {
      next.permissions = 'Give this role access to at least one area';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  // ------------------------------------------------------------------
  // Save
  // ------------------------------------------------------------------
  const handleSubmit = async () => {
    setApiError('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      // Same shape the server has always taken. selectedPermissions still
      // holds any permission this screen has no row for.
      const payload = {
        name: name.trim(),
        description: description.trim(),
        level: Number(level),
        permissions: selectedPermissions,
      };

      if (isEditMode) {
        // For owner role, only description is editable
        if (isOwnerRole) {
          await rolesAPI.updateRole(roleId, { description: payload.description });
        } else {
          await rolesAPI.updateRole(roleId, payload);
        }
        enqueueSnackbar('Role saved', { variant: 'success' });
      } else {
        await rolesAPI.createRole(payload);
        enqueueSnackbar('Role created', { variant: 'success' });
      }

      navigate('/roles');
    } catch (err) {
      // The server refuses a save that carries a permission outside its own
      // list. We keep such permissions rather than drop them quietly, so say
      // what happened in plain words instead of showing the raw names.
      const refused = /^Invalid permissions:/i.test(err?.response?.data?.message || '');
      const msg = refused
        ? 'This role has an old permission the server no longer accepts, so it was not saved. Please contact support to tidy up this role.'
        : serverReason(err, 'We could not save this role. Check the details and try again.');
      setApiError(msg);
      enqueueSnackbar(msg, { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  // ------------------------------------------------------------------
  // Derived helpers
  // ------------------------------------------------------------------
  const pageTitle = isEditMode
    ? isOwnerRole
      ? 'Owner role'
      : 'Edit role'
    : 'New role';

  const pageSubtitle = isEditMode
    ? isOwnerRole
      ? 'The owner can do everything'
      : 'Change the name, seniority and what this role can do'
    : 'Name the role and choose what it can do';

  const sectionSx = {
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: 2,
    p: 3,
    mb: 3,
  };

  // ------------------------------------------------------------------
  // Loading state
  // ------------------------------------------------------------------
  if (loading) {
    return (
      <Box>
        <PageHeader
          title={pageTitle}
          subtitle={pageSubtitle}
          actions={
            <Button
              startIcon={<ArrowBack />}
              onClick={() => navigate('/roles')}
              sx={{ textTransform: 'none' }}
            >
              Back to roles
            </Button>
          }
          loading
        />
        <DetailPageSkeleton />
      </Box>
    );
  }

  // ------------------------------------------------------------------
  // Render
  // ------------------------------------------------------------------
  return (
    <Box>
      {/* ---- Header ---- */}
      <PageHeader
        title={pageTitle}
        subtitle={pageSubtitle}
        actions={
          <Button
            startIcon={<ArrowBack />}
            onClick={() => navigate('/roles')}
            sx={{ textTransform: 'none' }}
          >
            Back to roles
          </Button>
        }
      />

      {/* ---- Owner role alert ---- */}
      {isOwnerRole && (
        <Alert severity="info" sx={{ mb: 3 }}>
          The owner role can do everything. Only its description can be changed.
        </Alert>
      )}

      {/* ---- API error ---- */}
      {apiError && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setApiError('')}>
          {apiError}
        </Alert>
      )}

      {/* ---- Start from (new role only) ---- */}
      {!isEditMode && allRoles.length > 0 && (
        <Paper elevation={0} sx={sectionSx}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            Start from
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Pick the role closest to what you need. Its access is copied here and you can change
            anything before you save. The role you copy from stays as it is.
          </Typography>
          <TextField
            select
            label="Copy access from"
            value={templateRoleId}
            onChange={handleTemplateChange}
            disabled={submitting}
            size="small"
            sx={{ width: { xs: '100%', sm: 360 } }}
          >
            <MenuItem value="">
              <em>No role (start with no access)</em>
            </MenuItem>
            {allRoles.map((role) => (
              <MenuItem key={roleIdOf(role)} value={roleIdOf(role)}>
                {role.name}
              </MenuItem>
            ))}
          </TextField>
        </Paper>
      )}

      {/* ---- Role details ---- */}
      <Paper elevation={0} sx={sectionSx}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2.5 }}>
          Role details
        </Typography>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, maxWidth: 640 }}>
          <TextField
            label="Role name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
            }}
            required
            fullWidth
            disabled={isOwnerRole || submitting}
            error={Boolean(errors.name)}
            helperText={errors.name || `${name.length}/${MAX_NAME_LENGTH}`}
            inputProps={{ maxLength: MAX_NAME_LENGTH }}
            size="small"
          />

          <TextField
            label="What this role is for"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            fullWidth
            multiline
            rows={2}
            disabled={submitting}
            helperText={`${description.length}/${MAX_DESC_LENGTH}`}
            inputProps={{ maxLength: MAX_DESC_LENGTH }}
            size="small"
          />

          {/* Seniority. The server keeps this as a number; nobody has to type it. */}
          {!isOwnerRole && (
            <TextField
              select
              label="How senior is this role?"
              value={levelOptions.some((o) => String(o.value) === String(level)) ? String(level) : ''}
              onChange={(e) => {
                setLevel(e.target.value);
                if (errors.level) setErrors((prev) => ({ ...prev, level: '' }));
              }}
              required
              fullWidth
              disabled={submitting || levelOptions.length === 0}
              error={Boolean(errors.level)}
              helperText={
                errors.level ||
                (levelOptions.length === 0
                  ? 'Your own role is the most junior one, so you cannot add roles below it.'
                  : ROLE_LEVEL_HELP)
              }
              size="small"
            >
              {levelOptions.map((option) => (
                <MenuItem key={option.value} value={String(option.value)}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
          )}
        </Box>
      </Paper>

      {/* ---- What this role can do ---- */}
      <Paper elevation={0} sx={sectionSx}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1.5 }}>
          What this role can do
        </Typography>

        {isOwnerRole ? (
          <Typography variant="body2" color="text.secondary">
            Full control of everything.
          </Typography>
        ) : (
          <>
            {summary && (
              <Box
                aria-live="polite"
                sx={{
                  p: 1.5,
                  mb: 2,
                  borderRadius: 1.5,
                  backgroundColor: alpha(theme.palette.primary.main, 0.04),
                  border: `1px solid ${alpha(theme.palette.primary.main, 0.12)}`,
                }}
              >
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 600 }}>
                  In short
                </Typography>
                <Typography variant="body2">{summary}</Typography>
              </Box>
            )}

            {errors.permissions && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                {errors.permissions}
              </Alert>
            )}

            <PermissionCatalogGrid
              catalog={catalog}
              selectedPermissions={selectedPermissions}
              onChange={(next) => {
                setSelectedPermissions(next);
                if (errors.permissions) setErrors((prev) => ({ ...prev, permissions: '' }));
              }}
              disabled={submitting}
            />
          </>
        )}
      </Paper>

      {/* ---- Actions ---- */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 2,
          pb: 4,
        }}
      >
        <Button
          variant="outlined"
          onClick={() => navigate('/roles')}
          disabled={submitting}
          sx={{ textTransform: 'none' }}
        >
          Cancel
        </Button>

        {!isOwnerRole ? (
          <Button
            variant="contained"
            startIcon={<Save />}
            onClick={handleSubmit}
            disabled={submitting}
            sx={{ textTransform: 'none', minWidth: 140 }}
          >
            {submitting
              ? 'Saving...'
              : isEditMode
                ? 'Save changes'
                : 'Create role'}
          </Button>
        ) : (
          <Button
            variant="contained"
            startIcon={<Save />}
            onClick={handleSubmit}
            disabled={submitting}
            sx={{ textTransform: 'none', minWidth: 140 }}
          >
            {submitting ? 'Saving...' : 'Save'}
          </Button>
        )}
      </Box>
    </Box>
  );
};

export default CreateEditRolePage;
