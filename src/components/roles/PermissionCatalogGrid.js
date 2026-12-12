import React, { useMemo, useState } from 'react';
import {
  Box,
  Typography,
  Checkbox,
  FormControlLabel,
  Button,
  Collapse,
  MenuItem,
  Select,
  Grid,
  alpha,
  useTheme,
} from '@mui/material';
import { ExpandMore, ExpandLess, Check } from '@mui/icons-material';
import { permissionAreaLabel, permissionLabel } from '../../utils/permissions';
import {
  LEVELS,
  LEVEL_LABELS,
  buildAreas,
  areaLevel,
  applyLevel,
  levelsForArea,
  levelText,
  levelNote,
  togglePermission,
  unknownPermissions,
} from './roleAccess';

/**
 * What a role can do, one row per area of work.
 *
 * Each row has one access choice (No access / Can view / Can view and change /
 * Full control). Opening a row shows the single permissions behind it for
 * fine-tuning. With `readOnly` the rows only show what the role has.
 *
 * @param {object} props
 * @param {{ module: string, label: string, permissions: { key: string }[] }[]} props.catalog - from the server
 * @param {string[]} props.selectedPermissions - the role's permission strings
 * @param {(newPermissions: string[]) => void} [props.onChange]
 * @param {boolean} [props.disabled]
 * @param {boolean} [props.readOnly]
 */
const PermissionCatalogGrid = ({
  catalog = [],
  selectedPermissions = [],
  onChange,
  disabled = false,
  readOnly = false,
}) => {
  const theme = useTheme();
  const [openAreas, setOpenAreas] = useState({});

  const areas = useMemo(() => buildAreas(catalog), [catalog]);
  const selectedSet = useMemo(() => new Set(selectedPermissions), [selectedPermissions]);
  const unknown = useMemo(
    () => unknownPermissions(areas, selectedPermissions),
    [areas, selectedPermissions],
  );

  const canEdit = !readOnly && !disabled && typeof onChange === 'function';

  const toggleOpen = (id) => setOpenAreas((prev) => ({ ...prev, [id]: !prev[id] }));

  const handleLevel = (area, level) => {
    if (!canEdit || level === LEVELS.CUSTOM || level === LEVELS.ALMOST) return;
    onChange(applyLevel(area, level, selectedPermissions));
  };

  const handleTick = (key) => {
    if (!canEdit) return;
    onChange(togglePermission(key, selectedPermissions));
  };

  return (
    <Box>
      {!readOnly && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Choose one level for each area. "Can view" is looking only. "Can view and change" adds
          the everyday work in that area. "Full control" gives everything in the area, including
          deleting, cancelling, set-up and its reports. Open "Fine-tune" to see exactly what a
          level gives, or to tick single permissions.
        </Typography>
      )}

      <Box
        sx={{
          border: `1px solid ${theme.palette.divider}`,
          borderRadius: 2,
          overflow: 'hidden',
        }}
      >
        {areas.map((area, index) => {
          const state = areaLevel(area, selectedSet);
          // "Plus: ...", "Everything except: ..." or "Only: ..." when the level is not the whole story.
          const note = levelNote(state, permissionLabel);
          const describesOnly = state.level === LEVELS.CUSTOM || state.level === LEVELS.ALMOST;
          const isOpen = Boolean(openAreas[area.id]);
          const hasAccess = state.level !== LEVELS.NONE;
          const covers = area.groups.map((g) => permissionAreaLabel(g.module)).join(', ');
          const showCovers = area.groups.length > 1;
          const panelId = `role-area-${area.id}`;

          return (
            <Box
              key={area.id}
              sx={{ borderTop: index === 0 ? 'none' : `1px solid ${theme.palette.divider}` }}
            >
              {/* Row: area name, level, open/close */}
              <Box
                sx={{
                  display: 'flex',
                  alignItems: { xs: 'stretch', sm: 'center' },
                  flexDirection: { xs: 'column', sm: 'row' },
                  gap: { xs: 1, sm: 2 },
                  px: 2,
                  py: 1.25,
                  backgroundColor: isOpen ? alpha(theme.palette.primary.main, 0.04) : 'transparent',
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                    {area.label}
                  </Typography>
                  {showCovers && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {covers}
                    </Typography>
                  )}
                  {note && (
                    <Typography
                      variant="caption"
                      color="text.primary"
                      sx={{ display: 'block', mt: 0.25 }}
                      data-testid={`role-area-note-${area.id}`}
                    >
                      {note}
                    </Typography>
                  )}
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
                  {readOnly ? (
                    <Typography
                      variant="body2"
                      sx={{
                        fontWeight: 600,
                        minWidth: { sm: 170 },
                        textAlign: { sm: 'right' },
                        color: hasAccess ? 'text.primary' : 'text.disabled',
                      }}
                    >
                      {levelText(state)}
                    </Typography>
                  ) : (
                    <Select
                      size="small"
                      value={state.level}
                      onChange={(e) => handleLevel(area, e.target.value)}
                      disabled={!canEdit}
                      inputProps={{ 'aria-label': `Access to ${area.label}` }}
                      sx={{ width: { xs: '100%', sm: 220 }, fontSize: '0.875rem' }}
                    >
                      {levelsForArea(area).map((level) => (
                        <MenuItem key={level} value={level}>
                          {LEVEL_LABELS[level]}
                        </MenuItem>
                      ))}
                      {describesOnly && (
                        <MenuItem value={state.level} disabled>
                          {levelText(state)}
                        </MenuItem>
                      )}
                    </Select>
                  )}

                  {(!readOnly || hasAccess) && (
                    <Button
                      size="small"
                      onClick={() => toggleOpen(area.id)}
                      endIcon={isOpen ? <ExpandLess /> : <ExpandMore />}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      sx={{ textTransform: 'none', whiteSpace: 'nowrap', flexShrink: 0 }}
                    >
                      {isOpen ? 'Hide details' : readOnly ? 'Show details' : 'Fine-tune'}
                    </Button>
                  )}
                </Box>
              </Box>

              {/* Single permissions */}
              <Collapse in={isOpen} unmountOnExit>
                <Box id={panelId} sx={{ px: 2, pt: 0.5, pb: 2 }}>
                  {area.groups.map((group) => {
                    const shown = readOnly
                      ? group.permissions.filter((key) => selectedSet.has(key))
                      : group.permissions;
                    if (shown.length === 0) return null;
                    return (
                      <Box key={group.module} sx={{ mt: 1 }}>
                        {showCovers && (
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ fontWeight: 600, display: 'block', mb: 0.25 }}
                          >
                            {permissionAreaLabel(group.module)}
                          </Typography>
                        )}
                        <Grid container columnSpacing={2}>
                          {shown.map((key) => (
                            <Grid item xs={12} sm={6} md={4} key={key}>
                              {readOnly ? (
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, py: 0.25 }}>
                                  <Check sx={{ fontSize: 16, color: 'primary.main', flexShrink: 0 }} />
                                  <Typography variant="body2" sx={{ fontSize: '0.813rem' }}>
                                    {permissionLabel(key)}
                                  </Typography>
                                </Box>
                              ) : (
                                <FormControlLabel
                                  control={
                                    <Checkbox
                                      size="small"
                                      checked={selectedSet.has(key)}
                                      disabled={!canEdit}
                                      onChange={() => handleTick(key)}
                                      sx={{ p: 0.5 }}
                                    />
                                  }
                                  label={
                                    <Typography variant="body2" sx={{ fontSize: '0.813rem' }}>
                                      {permissionLabel(key)}
                                    </Typography>
                                  }
                                  sx={{ ml: 0, mr: 0, '& .MuiFormControlLabel-label': { userSelect: 'none' } }}
                                />
                              )}
                            </Grid>
                          ))}
                        </Grid>
                      </Box>
                    );
                  })}
                </Box>
              </Collapse>
            </Box>
          );
        })}
      </Box>

      {unknown.length > 0 && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
          {unknown.length === 1
            ? 'This role also has 1 permission that is not on this list. '
            : `This role also has ${unknown.length} permissions that are not on this list. `}
          {readOnly ? '' : 'Nothing on this screen changes or removes them.'}
        </Typography>
      )}
    </Box>
  );
};

export default PermissionCatalogGrid;
