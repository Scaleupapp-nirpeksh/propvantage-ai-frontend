// File: src/pages/settings/tally/TallyNamesPanel.js
// "Your Tally names": how this company's Tally names its ledgers and voucher
// types, and what to send. Filled in once; every file uses it.
import React, { useEffect, useState } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, FormControlLabel, Grid, MenuItem, Paper,
  Stack, Switch, TextField, Typography,
} from '@mui/material';
import { ExpandMore, Save } from '@mui/icons-material';
import { useSnackbar } from 'notistack';
import { tallyAPI } from '../../../services/api';
import { errorMessage, setIn, projectBankMap, withProjectBank } from './tallyHelpers';

const Section = ({ title, help, children }) => (
  <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
    <Typography variant="subtitle1" fontWeight={700}>{title}</Typography>
    {help && <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{help}</Typography>}
    <Grid container spacing={2}>{children}</Grid>
  </Paper>
);

const NameField = ({ label, value, onChange, required, helperText, placeholder }) => (
  <Grid item xs={12} sm={6}>
    <TextField
      fullWidth
      size="small"
      label={label}
      value={value || ''}
      required={required}
      placeholder={placeholder}
      helperText={helperText}
      inputProps={{ maxLength: 99 }}
      onChange={(e) => onChange(e.target.value)}
    />
  </Grid>
);

const TallyNamesPanel = ({ data, onSaved }) => {
  const { enqueueSnackbar } = useSnackbar();
  const [form, setForm] = useState(data.settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { setForm(data.settings); }, [data.settings]);

  const set = (path) => (value) => setForm((f) => setIn(f, path, value));
  const banks = projectBankMap(form);
  const inc = form.include || {};

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const res = await tallyAPI.saveSettings(form);
      enqueueSnackbar(res.data.message || 'Saved.', { variant: 'success' });
      onSaved(res.data.data);
    } catch (err) {
      setError(errorMessage(err, 'We could not save your Tally names. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const toggle = (key, label, help) => (
    <Grid item xs={12} sm={6}>
      <FormControlLabel
        control={<Switch checked={Boolean(inc[key])} onChange={(e) => set(['include', key])(e.target.checked)} />}
        label={<Box><Typography fontWeight={600}>{label}</Typography><Typography variant="body2" color="text.secondary">{help}</Typography></Box>}
        sx={{ alignItems: 'flex-start', '& .MuiSwitch-root': { mt: -0.5 } }}
      />
    </Grid>
  );

  return (
    <Stack spacing={2}>
      <Alert severity="info">
        Type each name exactly as it is in your Tally, including capitals and spaces. Tally only accepts an entry when every ledger name matches.
      </Alert>

      <Section title="What to send to Tally">
        {toggle('buyers', 'Buyers', 'A ledger for each buyer, under Sundry Debtors, with PAN and address.')}
        {toggle('sales', 'Invoices', 'Invoices raised in PropVantage, with GST as PropVantage has it.')}
        {toggle('receipts', 'Payments received', 'Each buyer payment, with the UTR or cheque number.')}
        {toggle('commission', 'Channel partner commission', 'Commission owed (with TDS) and commission paid.')}
      </Section>

      {inc.buyers && (
        <Section title="Buyers">
          <NameField label="Group for buyers" value={form.buyerGroup} onChange={set(['buyerGroup'])} helperText="Usually Sundry Debtors" />
        </Section>
      )}

      {inc.sales && (
        <Section title="Invoices" help="If you raise invoices in Tally itself, switch Invoices off above and send only buyers and payments.">
          <NameField label="Sales ledger" required value={form.salesLedger} onChange={set(['salesLedger'])} placeholder="For example: Sales - Flats" />
          <Grid item xs={12} sm={6}>
            <TextField
              select fullWidth size="small" label="Enter each invoice in Tally as"
              value={form.bookingVoucher || 'sales'} onChange={(e) => set(['bookingVoucher'])(e.target.value)}
            >
              <MenuItem value="sales">A sales voucher</MenuItem>
              <MenuItem value="journal">A journal voucher</MenuItem>
            </TextField>
          </Grid>
          <NameField label="CGST ledger" value={form.cgstLedger} onChange={set(['cgstLedger'])} placeholder="For example: Output CGST" />
          <NameField label="SGST ledger" value={form.sgstLedger} onChange={set(['sgstLedger'])} placeholder="For example: Output SGST" />
          <NameField label="IGST ledger" value={form.igstLedger} onChange={set(['igstLedger'])} helperText="Only needed if any invoice has IGST" />
          <NameField label="Round off ledger (if you have one)" value={form.roundOffLedger} onChange={set(['roundOffLedger'])} helperText="Takes differences of a few paise" />
        </Section>
      )}

      {inc.receipts && (
        <Section title="Payments received">
          <NameField label="Bank ledger for buyer payments" required value={form.bankLedger} onChange={set(['bankLedger'])} placeholder="For example: HDFC Bank" />
          <NameField label="Cash ledger" value={form.cashLedger} onChange={set(['cashLedger'])} helperText="Only needed for cash payments" />
          {(data.projects || []).length > 0 && (
            <Grid item xs={12}>
              <Typography variant="body2" fontWeight={600} sx={{ mt: 1 }}>A different bank for a project (for example its RERA collection account)</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Leave empty to use the bank ledger above.</Typography>
              <Grid container spacing={2}>
                {data.projects.map((p) => (
                  <Grid item xs={12} sm={6} key={p.id}>
                    <TextField
                      fullWidth size="small" label={p.name} value={banks[p.id] || ''} inputProps={{ maxLength: 99 }}
                      onChange={(e) => setForm((f) => withProjectBank(f, p.id, e.target.value))}
                    />
                  </Grid>
                ))}
              </Grid>
            </Grid>
          )}
        </Section>
      )}

      {inc.commission && (
        <Section title="Channel partner commission">
          <NameField label="Group for channel partners" value={form.partnerGroup} onChange={set(['partnerGroup'])} helperText="Usually Sundry Creditors" />
          <NameField label="Commission (brokerage) expense ledger" required value={form.commissionExpenseLedger} onChange={set(['commissionExpenseLedger'])} />
          <NameField label="TDS ledger" value={form.tdsLedger} onChange={set(['tdsLedger'])} placeholder="For example: TDS Payable 194H" />
          <NameField label="GST on commission ledger" value={form.commissionGstLedger} onChange={set(['commissionGstLedger'])} helperText="Only needed when partners charge GST" />
          <NameField label="Bank ledger commission is paid from" value={form.commissionBankLedger} onChange={set(['commissionBankLedger'])} helperText="Leave empty to use the buyer payments bank" />
        </Section>
      )}

      <Accordion variant="outlined" disableGutters sx={{ borderRadius: 2, '&:before': { display: 'none' } }}>
        <AccordionSummary expandIcon={<ExpandMore />}>
          <Typography fontWeight={600}>Voucher type names and more choices</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Grid container spacing={2}>
            <NameField label="Sales voucher type" value={form.voucherTypes?.sales} onChange={set(['voucherTypes', 'sales'])} />
            <NameField label="Journal voucher type" value={form.voucherTypes?.journal} onChange={set(['voucherTypes', 'journal'])} />
            <NameField label="Receipt voucher type" value={form.voucherTypes?.receipt} onChange={set(['voucherTypes', 'receipt'])} />
            <NameField label="Payment voucher type" value={form.voucherTypes?.payment} onChange={set(['voucherTypes', 'payment'])} />
            <Grid item xs={12}>
              <FormControlLabel
                control={<Switch checked={Boolean(form.billWise)} onChange={(e) => set(['billWise'])(e.target.checked)} />}
                label="Keep buyer and partner balances bill by bill (invoice numbers as bills, payments on account)"
              />
            </Grid>
            <Grid item xs={12}>
              <FormControlLabel
                control={<Switch checked={Boolean(form.bankDetails)} onChange={(e) => set(['bankDetails'])(e.target.checked)} />}
                label="Fill the cheque or UTR number in Tally's bank details (for bank reconciliation)"
              />
            </Grid>
          </Grid>
        </AccordionDetails>
      </Accordion>

      {error && <Alert severity="error">{error}</Alert>}
      <Box>
        <Button variant="contained" startIcon={<Save />} onClick={save} disabled={saving}>
          {saving ? 'Saving…' : 'Save my Tally names'}
        </Button>
      </Box>
    </Stack>
  );
};

export default TallyNamesPanel;
