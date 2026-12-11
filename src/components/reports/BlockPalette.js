// File: src/components/reports/BlockPalette.js
import React from 'react';
import { Box, Typography, List, ListItemButton, ListItemText } from '@mui/material';
import { AddCircleOutline } from '@mui/icons-material';
import { groupCatalogByCategory } from '../../utils/reportCatalog';
import { sectionName, sectionHelp, groupName } from './reportWords';

/**
 * Left side of "Build it yourself": everything that can be added to the report, in groups.
 * Clicking one calls onAdd(blockDef).
 * @param {{ catalog: Array, onAdd: (block) => void, loading?: boolean }} props
 */
const BlockPalette = ({ catalog = [], onAdd, loading = false }) => {
  const groups = groupCatalogByCategory(catalog);

  if (loading) return <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Loading…</Typography>;

  if (groups.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
        We could not get the list of things to add. Check your internet and open this page again.
      </Typography>
    );
  }

  return (
    <Box sx={{ p: 1.5 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Add to the report</Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
        Click one to add it at the bottom.
      </Typography>
      {groups.map((group) => (
        <Box key={group.category} sx={{ mb: 1.5 }}>
          <Typography variant="overline" color="text.secondary" sx={{ px: 0.5 }}>{groupName(group.category)}</Typography>
          <List dense disablePadding sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
            {group.blocks.map((block) => (
              <ListItemButton key={block.type} onClick={() => onAdd(block)}>
                <AddCircleOutline fontSize="small" sx={{ mr: 1, color: 'primary.main', flexShrink: 0 }} />
                <ListItemText primary={sectionName(block)} secondary={sectionHelp(block)} />
              </ListItemButton>
            ))}
          </List>
        </Box>
      ))}
    </Box>
  );
};

export default BlockPalette;
