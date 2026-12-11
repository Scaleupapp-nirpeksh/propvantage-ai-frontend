// File: src/components/reports/BlockConfigPanel.js
import React, { useState } from 'react';
import { Box, Button, Collapse, TextField, Typography, MenuItem } from '@mui/material';
import { ExpandMore, ExpandLess } from '@mui/icons-material';

/**
 * Right side of "Build it yourself": change the section that is picked.
 * Everyday fields show straight away; the rest sit behind "More options".
 * @param {{ block, imageSlots, onChange }} props  onChange({ title?, config? })
 */
const BlockConfigPanel = ({ block, imageSlots = [], onChange }) => {
  const [moreOpen, setMoreOpen] = useState(false);

  if (!block) {
    return (
      <Box sx={{ p: 2 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Change a section</Typography>
        <Typography variant="body2" color="text.secondary">Click a section in the report to rename or change it.</Typography>
      </Box>
    );
  }
  const cfg = block.config || {};
  const setConfig = (patch) => onChange({ config: { ...cfg, ...patch } });
  const noPictures = imageSlots.length === 0;
  const isDivider = block.type === 'layout.divider';
  const isOwnText = block.type === 'text.note';

  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Change this section</Typography>

      {isDivider && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          A dividing line has nothing to change. Drag it to where you want it.
        </Typography>
      )}

      {!isDivider && !isOwnText && (
        <TextField
          fullWidth size="small" margin="normal" label={block.type === 'layout.hero' ? 'Report title on the cover' : 'Heading'}
          value={block.title || ''} onChange={(e) => onChange({ title: e.target.value })}
        />
      )}

      {isOwnText && (
        <TextField
          fullWidth multiline minRows={4} size="small" margin="normal" label="Your text"
          value={cfg.text || ''} onChange={(e) => setConfig({ text: e.target.value })}
        />
      )}

      {block.type === 'layout.hero' && (
        <>
          <TextField fullWidth size="small" margin="normal" label="Line under the title"
            value={cfg.subtitle || ''} onChange={(e) => setConfig({ subtitle: e.target.value })} />
          <TextField select fullWidth size="small" margin="normal" label="Cover picture"
            helperText={noPictures ? 'To use a picture, first add one under “More options: look and pictures” below.' : ' '}
            value={cfg.imageSlotId || ''} onChange={(e) => setConfig({ imageSlotId: e.target.value })}>
            <MenuItem value="">No picture</MenuItem>
            {imageSlots.map((s) => <MenuItem key={s.id} value={s.id}>{s.label || 'Picture'}</MenuItem>)}
          </TextField>
        </>
      )}

      {block.type === 'media.gallery' && (
        <TextField select fullWidth size="small" margin="normal" label="Pictures to show" SelectProps={{ multiple: true }}
          helperText={noPictures ? 'First add pictures under “More options: look and pictures” below.' : 'Pick one or more.'}
          value={Array.isArray(cfg.imageSlotIds) ? cfg.imageSlotIds : []}
          onChange={(e) => setConfig({ imageSlotIds: e.target.value })}>
          {imageSlots.map((s) => <MenuItem key={s.id} value={s.id}>{s.label || 'Picture'}</MenuItem>)}
        </TextField>
      )}

      {block.type === 'ai.narrative' && (
        <>
          <Button size="small" color="inherit" onClick={() => setMoreOpen((v) => !v)}
            endIcon={moreOpen ? <ExpandLess /> : <ExpandMore />} sx={{ mt: 0.5, color: 'text.secondary' }}>
            More options
          </Button>
          <Collapse in={moreOpen} unmountOnExit>
            <TextField fullWidth multiline minRows={2} size="small" margin="normal" label="What should the summary talk about most?"
              placeholder="For example: collections and overdue"
              helperText="Leave empty for a summary of everything in the report."
              value={cfg.focus || ''} onChange={(e) => setConfig({ focus: e.target.value })} />
          </Collapse>
        </>
      )}
    </Box>
  );
};

export default BlockConfigPanel;
