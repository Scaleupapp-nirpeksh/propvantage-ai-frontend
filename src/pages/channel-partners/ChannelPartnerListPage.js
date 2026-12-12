// File: src/pages/channel-partners/ChannelPartnerListPage.js
// Description: Brokers — the one home for brokers. Each row shows the broker,
//   phone, leads sent, bookings and commission due. Broker requests, leads
//   from brokers and commission are one click away.
//   Server: GET /api/channel-partners (names, phone, status) and
//   GET /api/channel-partners/dashboard (one call with the numbers for every
//   broker).

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, Button, TextField, MenuItem, Table, TableBody, TableCell,
  TableHead, TableRow, Chip, CircularProgress, Alert, Stack, Link, TableContainer,
} from '@mui/material';
import { Add } from '@mui/icons-material';
import { channelPartnerAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import PageHeader from '../../components/common/PageHeader';
import { inr } from './commissionText';

const STATUS_COLOR = { active: 'success', suspended: 'warning', blacklisted: 'error' };
const STATUS_LABEL = { active: 'Active', suspended: 'Suspended', blacklisted: 'Blacklisted' };

const SORTS = [
  { value: 'name', label: 'Name' },
  { value: 'bookings', label: 'Most bookings' },
  { value: 'leads', label: 'Most leads' },
  { value: 'due', label: 'Most commission due' },
];

const ChannelPartnerListPage = ({ initialSort = 'name' }) => {
  const navigate = useNavigate();
  const { checkPerm } = useAuth();
  const [partners, setPartners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState(initialSort);
  // Numbers for every broker, from one call. null = not available.
  const [numbers, setNumbers] = useState(null);

  const fetchPartners = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.search = search.trim();
      const res = await channelPartnerAPI.getChannelPartners(params);
      setPartners(res.data.data || []);
    } catch (e) {
      setError('We could not load channel partners. Check your internet and try again.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    fetchPartners();
  }, [fetchPartners]);

  useEffect(() => {
    let live = true;
    channelPartnerAPI.getDashboard()
      .then((res) => {
        if (!live) return;
        const data = res.data?.data || {};
        const byId = {};
        (data.leaderboard || []).forEach((row) => { byId[String(row.channelPartnerId)] = row; });
        setNumbers({ byId, totals: data.funnel || null });
      })
      .catch(() => { if (live) setNumbers(null); });
    return () => { live = false; };
  }, []);

  const rows = useMemo(() => {
    const list = partners.map((p) => ({ ...p, n: numbers?.byId?.[String(p._id)] || null }));
    const num = (r, key) => Number(r.n?.[key]) || 0;
    if (sortBy === 'bookings') list.sort((a, b) => num(b, 'bookings') - num(a, 'bookings') || num(b, 'bookingValue') - num(a, 'bookingValue'));
    else if (sortBy === 'leads') list.sort((a, b) => num(b, 'leadsTagged') - num(a, 'leadsTagged'));
    else if (sortBy === 'due') list.sort((a, b) => num(b, 'commissionPending') - num(a, 'commissionPending'));
    return list;
  }, [partners, numbers, sortBy]);

  const totals = numbers?.totals;
  const figure = (row, key) => (row.n ? row.n[key] ?? 0 : '—');

  return (
    <Box sx={{ p: 3 }}>
      <PageHeader
        title="Channel partners"
        subtitle="Everyone who brings you leads and bookings."
        actions={
          <Button variant="contained" startIcon={<Add />} onClick={() => navigate('/channel-partners/create')}>
            Add channel partner
          </Button>
        }
      />

      <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: 'wrap' }} useFlexGap>
        <Button size="small" variant="outlined" onClick={() => navigate('/channel-partners/requests')}>
          Channel partner requests and invites
        </Button>
        {checkPerm('leads:view') && (
          <Button size="small" variant="outlined" onClick={() => navigate('/leads/registrations')}>
            Leads from channel partners
          </Button>
        )}
        <Button size="small" variant="outlined" onClick={() => navigate('/channel-partners/commission-records')}>
          Commission
        </Button>
      </Stack>

      {totals && (
        <Typography variant="body2" sx={{ mb: 2 }}>
          All channel partners together: <strong>{totals.leadsTagged ?? 0}</strong> leads sent ·{' '}
          <strong>{totals.bookings ?? 0}</strong> bookings ·{' '}
          <strong>{inr(totals.commissionPending)}</strong> commission due.
        </Typography>
      )}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }}>
        <TextField
          size="small"
          label="Search by firm name"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <TextField
          size="small"
          select
          label="Show"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          sx={{ minWidth: 160 }}
        >
          <MenuItem value="">All channel partners</MenuItem>
          <MenuItem value="active">Active</MenuItem>
          <MenuItem value="suspended">Suspended</MenuItem>
          <MenuItem value="blacklisted">Blacklisted</MenuItem>
        </TextField>
        <TextField
          size="small"
          select
          label="Order by"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          sx={{ minWidth: 200 }}
        >
          {SORTS.map((s) => (
            <MenuItem key={s.value} value={s.value}>{s.label}</MenuItem>
          ))}
        </TextField>
      </Stack>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : error ? null : rows.length === 0 ? (
        <Alert severity="info">
          {search.trim() || statusFilter
            ? 'No channel partners match. Change the search or show all channel partners.'
            : 'No channel partners yet. Add your first channel partner.'}
        </Alert>
      ) : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Channel partner</TableCell>
                <TableCell>Phone</TableCell>
                <TableCell align="right">Leads sent</TableCell>
                <TableCell align="right">Bookings</TableCell>
                <TableCell align="right">Commission due</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((p) => {
                const due = Number(p.n?.commissionPending) || 0;
                return (
                  <TableRow
                    key={p._id}
                    hover
                    sx={{ cursor: 'pointer' }}
                    onClick={() => navigate(`/channel-partners/${p._id}`)}
                  >
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{p.firmName}</Typography>
                      {p.primaryContact?.name && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          {p.primaryContact.name}
                        </Typography>
                      )}
                      <Typography
                        variant="caption"
                        color={p.reraRegistrationNumber ? 'text.secondary' : 'warning.main'}
                        sx={{ display: 'block' }}
                      >
                        {p.reraRegistrationNumber ? `RERA no. ${p.reraRegistrationNumber}` : 'RERA no. not added'}
                      </Typography>
                    </TableCell>
                    <TableCell>{p.primaryContact?.phone || '—'}</TableCell>
                    <TableCell align="right">{figure(p, 'leadsTagged')}</TableCell>
                    <TableCell align="right">
                      {figure(p, 'bookings')}
                      {Number(p.n?.bookingValue) > 0 && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          {inr(p.n.bookingValue)}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">
                      {!p.n ? '—' : due > 0 ? (
                        <Link
                          component="button"
                          variant="body2"
                          underline="hover"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/channel-partners/commission-records?broker=${p._id}`);
                          }}
                        >
                          {inr(due)}
                        </Link>
                      ) : inr(due)}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={STATUS_LABEL[p.status] || 'Not set'}
                        color={STATUS_COLOR[p.status] || 'default'}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
};

export default ChannelPartnerListPage;
