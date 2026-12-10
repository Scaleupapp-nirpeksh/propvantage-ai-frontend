// File: src/utils/exportCsv.js
// Build a CSV in the browser and save it. Opens cleanly in Excel.

// Excel runs a cell that starts with = + - @ as a formula. Data typed by
// users (names, notes) must never be executed, so such cells are prefixed.
const neutralise = (text) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);

const toCell = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  const text = neutralise(String(value));
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * @param {Array<{ header: string, value: (row: object) => any }>} columns
 * @param {object[]} rows
 * @returns {string}
 */
export const buildCsv = (columns, rows) => {
  const lines = [columns.map((c) => toCell(c.header)).join(',')];
  rows.forEach((row) => lines.push(columns.map((c) => toCell(c.value(row))).join(',')));
  return lines.join('\r\n');
};

export const downloadCsv = (fileName, columns, rows) => {
  // The BOM makes Excel read the file as UTF-8 (names in Indian scripts).
  const blob = new Blob(['\uFEFF', buildCsv(columns, rows)], { type: 'text/csv;charset=utf-8;' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};
