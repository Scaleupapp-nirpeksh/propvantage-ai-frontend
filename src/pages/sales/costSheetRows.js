// File: src/pages/sales/costSheetRows.js
// Read the cost sheet saved on a booking into one plain list of charges.
// Bookings carry different shapes depending on how they were made:
//   - a `components` list (name, amount, gstAmount)   — bookings made in the app now
//   - a `costBreakdown` list (item, amount)           — older bookings and the server's own sheet
//   - plain price fields (basePrice, gst, ...)        — imported and sample data
// Nothing is worked out here that the booking does not already hold.

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const FLAT_FIELDS = [
  ['basePrice', 'Flat price'],
  ['floorPremium', 'Floor rise charges'],
  ['floorRiseCharges', 'Floor rise charges'],
  ['floorRise', 'Floor rise charges'],
  ['plcCharges', 'Location charges'],
  ['plc', 'Location charges'],
  ['parkingCharges', 'Parking'],
  ['amenityCharges', 'Amenities'],
  ['clubCharges', 'Club'],
  ['additionalCharges', 'Other charges'],
];

const isGstRow = (row) => row?.id === 'gst' || /^gst\b/i.test(String(row?.item || row?.name || ''));
const isSubTotalRow = (row) => row?.isBold || /^sub-?total$/i.test(String(row?.item || ''));
const isDiscountRow = (row) => /^discount\b/i.test(String(row?.item || row?.name || ''));

/**
 * @param {object} sale  a booking as the server returns it
 * @returns {{ rows: {label: string, amount: number}[], gst: number, discount: number, total: number }}
 */
export const readCostSheet = (sale) => {
  const cs = sale?.costSheetSnapshot || {};
  const rows = [];
  let gst = 0;

  if (Array.isArray(cs.components) && cs.components.length > 0) {
    cs.components.forEach((c) => {
      if (isGstRow(c)) {
        gst += num(c.amount);
        return;
      }
      rows.push({ label: c.name || c.label || c.description || 'Charge', amount: num(c.amount) });
      gst += num(c.gstAmount);
    });
    if (!gst) gst = num(cs.gst);
  } else if (Array.isArray(cs.costBreakdown) && cs.costBreakdown.length > 0) {
    cs.costBreakdown.forEach((row) => {
      if (isSubTotalRow(row) || isDiscountRow(row)) return;
      if (isGstRow(row)) {
        gst += num(row.amount);
        return;
      }
      if (num(row.amount) !== 0) rows.push({ label: row.item || 'Charge', amount: num(row.amount) });
    });
  } else {
    const seen = new Set();
    FLAT_FIELDS.forEach(([field, label]) => {
      const amount = num(cs[field]);
      if (amount !== 0 && !seen.has(label)) {
        seen.add(label);
        rows.push({ label, amount });
      }
    });
    gst = num(cs.gst ?? cs.gstAmount);
  }

  return {
    rows,
    gst,
    discount: num(sale?.discountAmount),
    total: num(sale?.salePrice),
  };
};

export default readCostSheet;
