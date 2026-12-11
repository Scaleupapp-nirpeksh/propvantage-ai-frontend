// File: src/pages/settings/accounting/BalancesPanel.js
// Buyers whose balance in the accounting system is not what PropVantage
// expects from everything it has sent and received. A difference means
// something was recorded in one system that the other does not know about.
import React, { useEffect, useState } from 'react';
import {
  Box, Typography, Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
} from '@mui/material';
import { accountingAPI } from '../../../services/api';
import { formatCurrency, formatDateTime } from '../../../utils/formatters';

const BalancesPanel = ({ connection, refreshKey }) => {
  const [data, setData] = useState({ rows: [], checked: 0, loaded: false });

  useEffect(() => {
    let cancelled = false;
    accountingAPI.getBalances()
      .then((res) => { if (!cancelled) setData({ rows: res.data.data || [], checked: res.data.checked || 0, loaded: true }); })
      .catch(() => { if (!cancelled) setData((prev) => ({ ...prev, loaded: true })); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ px: 3, py: 2 }}>
        After every update, PropVantage asks {connection.providerName} what a few buyers owe and compares it with what it expects:
        invoices sent, less receipts sent, less payments found there. {data.checked} buyer{data.checked === 1 ? ' has' : 's have'} been checked so far.
        A difference usually means an invoice, credit or payment was entered in {connection.providerName} by hand, or GST was calculated differently.
      </Typography>
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Buyer</TableCell>
              <TableCell align="right">Owes, per {connection.providerName}</TableCell>
              <TableCell align="right">PropVantage expects</TableCell>
              <TableCell align="right">Difference</TableCell>
              <TableCell>Checked</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data.loaded && data.rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                  {data.checked ? 'Every buyer checked so far agrees.' : 'No balances have been checked yet. They are checked after each update.'}
                </TableCell>
              </TableRow>
            )}
            {data.rows.map((row) => (
              <TableRow key={row.id} hover>
                <TableCell>{row.buyer}</TableCell>
                <TableCell align="right">{formatCurrency(row.inAccounting)}</TableCell>
                <TableCell align="right">{formatCurrency(row.expected)}</TableCell>
                <TableCell align="right" sx={{ color: 'error.main', fontWeight: 600 }}>
                  {row.difference > 0 ? '+' : '−'}{formatCurrency(Math.abs(row.difference))}
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(row.checkedAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default BalancesPanel;
