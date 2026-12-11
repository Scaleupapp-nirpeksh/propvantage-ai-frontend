// src/pages/workspace/FilterBuilder.js
import React from 'react';
import {
  Box, Button, IconButton, FormControl, InputLabel, Select, MenuItem,
  TextField, Typography, Stack,
} from '@mui/material';
import { Add, DeleteOutline } from '@mui/icons-material';
import { leadStageLabel } from '../../constants/statusConfig';

// Human labels for the canonical operator keys (workspace spec §3.2).
export const OP_LABELS = {
  is: 'is',
  in: 'is any of',
  notIn: 'is none of',
  gt: 'is more than',
  lt: 'is less than',
  gte: 'is at least',
  lte: 'is at most',
  between: 'between',
  lastNDays: 'in the last (days)',
  isEmpty: 'is empty',
  isNotEmpty: 'is not empty',
  contains: 'contains',
};

// Lead stage values that have a plain name. Other choices are shown as plain
// words (no underscores). The value sent to the server is never changed.
const LEAD_STAGE_VALUES = ['New', 'Qualified', 'Site Visit Completed', 'Negotiating', 'Booked', 'Lost', 'Revived'];
const optionLabel = (field, opt) => {
  if (typeof opt !== 'string') return String(opt);
  if (field?.key === 'status' && LEAD_STAGE_VALUES.includes(opt)) return leadStageLabel(opt);
  const text = opt.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

// Operators that don't need a value input.
export const opNeedsValue = (op) => op !== 'isEmpty' && op !== 'isNotEmpty';

// Sensible default value when a field/operator is first chosen.
export const defaultValueForField = (field, op) => {
  if (!opNeedsValue(op)) return null;
  if (op === 'lastNDays') return 7;
  if (op === 'between') return [null, null];
  if (op === 'in' || op === 'notIn') return [];
  switch (field?.type) {
    case 'number': return 0;
    case 'boolean': return true;
    case 'date': return '';
    default: return '';
  }
};

const FilterBuilder = ({ catalog, plan, onChange }) => {
  const fields = catalog?.fields || [];

  const updateFilters = (filters) => onChange({ ...plan, logic: 'AND', filters });

  const addRow = () => {
    const first = fields[0];
    if (!first) return;
    const op = (first.operators || [])[0] || 'is';
    updateFilters([
      ...(plan.filters || []),
      { field: first.key, op, value: defaultValueForField(first, op) },
    ]);
  };

  const removeRow = (idx) =>
    updateFilters((plan.filters || []).filter((_, i) => i !== idx));

  const patchRow = (idx, patch) =>
    updateFilters((plan.filters || []).map((row, i) => (i === idx ? { ...row, ...patch } : row)));

  const fieldFor = (key) => fields.find((f) => f.key === key);

  const onFieldChange = (idx, key) => {
    const f = fieldFor(key);
    const op = (f?.operators || [])[0] || 'is';
    patchRow(idx, { field: key, op, value: defaultValueForField(f, op) });
  };

  const onOpChange = (idx, op) => {
    const row = plan.filters[idx];
    const f = fieldFor(row.field);
    patchRow(idx, { op, value: defaultValueForField(f, op) });
  };

  const renderValueInput = (row, idx) => {
    const f = fieldFor(row.field);
    if (!opNeedsValue(row.op)) return null;

    // enum / ref → dropdown(s) from enumValues
    if ((f?.type === 'enum' || f?.type === 'ref') && Array.isArray(f.enumValues)) {
      const multi = row.op === 'in' || row.op === 'notIn';
      return (
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel>Value</InputLabel>
          <Select
            multiple={multi}
            value={multi ? (row.value || []) : (row.value ?? '')}
            label="Value"
            onChange={(e) => patchRow(idx, { value: e.target.value })}
            renderValue={(v) => (Array.isArray(v) ? v.map((x) => optionLabel(f, x)).join(', ') : optionLabel(f, v))}
          >
            {f.enumValues.map((opt) => (
              <MenuItem key={opt} value={opt}>{optionLabel(f, opt)}</MenuItem>
            ))}
          </Select>
        </FormControl>
      );
    }

    if (row.op === 'between' && f?.type === 'number') {
      const val = Array.isArray(row.value) ? row.value : [null, null];
      return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <TextField
            size="small"
            type="number"
            label="From"
            value={val[0] ?? ''}
            onChange={(e) => patchRow(idx, { value: [e.target.value === '' ? null : Number(e.target.value), val[1]] })}
            sx={{ width: 120 }}
          />
          <TextField
            size="small"
            type="number"
            label="To"
            value={val[1] ?? ''}
            onChange={(e) => patchRow(idx, { value: [val[0], e.target.value === '' ? null : Number(e.target.value)] })}
            sx={{ width: 120 }}
          />
        </Box>
      );
    }

    if (row.op === 'between' && f?.type === 'date') {
      const val = Array.isArray(row.value) ? row.value : ['', ''];
      return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <TextField
            size="small"
            type="date"
            label="From"
            InputLabelProps={{ shrink: true }}
            value={val[0] || ''}
            onChange={(e) => patchRow(idx, { value: [e.target.value, val[1]] })}
            sx={{ width: 180 }}
          />
          <TextField
            size="small"
            type="date"
            label="To"
            InputLabelProps={{ shrink: true }}
            value={val[1] || ''}
            onChange={(e) => patchRow(idx, { value: [val[0], e.target.value] })}
            sx={{ width: 180 }}
          />
        </Box>
      );
    }

    if (row.op === 'lastNDays' || f?.type === 'number') {
      return (
        <TextField
          size="small"
          type="number"
          label={row.op === 'lastNDays' ? 'Days' : 'Value'}
          value={row.value ?? ''}
          onChange={(e) => patchRow(idx, { value: e.target.value === '' ? '' : Number(e.target.value) })}
          sx={{ width: 140 }}
        />
      );
    }

    if (f?.type === 'date') {
      return (
        <TextField
          size="small"
          type="date"
          label="Date"
          InputLabelProps={{ shrink: true }}
          value={row.value || ''}
          onChange={(e) => patchRow(idx, { value: e.target.value })}
          sx={{ width: 180 }}
        />
      );
    }

    if (f?.type === 'boolean') {
      return (
        <FormControl size="small" sx={{ minWidth: 120 }}>
          <InputLabel>Value</InputLabel>
          <Select
            value={row.value === undefined ? true : row.value}
            label="Value"
            onChange={(e) => patchRow(idx, { value: e.target.value })}
          >
            <MenuItem value={true}>Yes</MenuItem>
            <MenuItem value={false}>No</MenuItem>
          </Select>
        </FormControl>
      );
    }

    // string default
    return (
      <TextField
        size="small"
        label="Value"
        value={row.value ?? ''}
        onChange={(e) => patchRow(idx, { value: e.target.value })}
        sx={{ minWidth: 180 }}
      />
    );
  };

  if (!catalog) {
    return <Typography variant="body2" color="text.secondary">Pick what the card is about first.</Typography>;
  }

  return (
    <Box>
      <Stack direction="row" alignItems="center" sx={{ mb: 1 }} spacing={1}>
        <Typography variant="caption" color="text.secondary">
          Shows only what matches every line below
        </Typography>
      </Stack>

      <Stack spacing={1.5}>
        {(plan.filters || []).map((row, idx) => (
          <Box key={idx} sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel>Detail</InputLabel>
              <Select
                value={row.field}
                label="Detail"
                onChange={(e) => onFieldChange(idx, e.target.value)}
              >
                {fields.map((f) => (
                  <MenuItem key={f.key} value={f.key}>
                    {f.label}{f.derived ? ' ·' : ''}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel>Condition</InputLabel>
              <Select
                value={row.op}
                label="Condition"
                onChange={(e) => onOpChange(idx, e.target.value)}
              >
                {(fieldFor(row.field)?.operators || []).map((op) => (
                  <MenuItem key={op} value={op}>{OP_LABELS[op] || op}</MenuItem>
                ))}
              </Select>
            </FormControl>

            {renderValueInput(row, idx)}

            <IconButton size="small" aria-label="Remove this line" onClick={() => removeRow(idx)} sx={{ ml: 'auto' }}>
              <DeleteOutline fontSize="small" />
            </IconButton>
          </Box>
        ))}
      </Stack>

      <Button
        size="small"
        startIcon={<Add />}
        onClick={addRow}
        disabled={fields.length === 0}
        sx={{ mt: 1.5, textTransform: 'none' }}
      >
        Add condition
      </Button>
    </Box>
  );
};

export default FilterBuilder;
