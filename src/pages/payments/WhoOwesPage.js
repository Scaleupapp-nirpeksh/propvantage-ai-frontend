/**
 * File: src/pages/payments/WhoOwesPage.js
 * "Outstanding dues": one screen for overdue instalments and instalments due today.
 * Rendered by /payments/overdue (Overdue tab) and /payments/due-today (Due today tab).
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import {
  Box,
  Card,
  Typography,
  Button,
  TextField,
  InputAdornment,
  Tabs,
  Tab,
  Alert,
  CircularProgress,
  Divider,
  Link,
  Snackbar,
} from '@mui/material';
import { Phone, Download, Add, Search, CheckCircleOutline, WhatsApp } from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { PageHeader, EmptyState } from '../../components/common';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { downloadCsv } from '../../utils/exportCsv';
import { loadWhoOwes, clearWhoOwes, amountLeft, daysLate, totalOf } from './whoOwesData';
import WhatsAppButton from '../../components/whatsapp/WhatsAppButton';
import WhatsAppRemindersDialog from '../../components/whatsapp/WhatsAppRemindersDialog';
import { useCanMessage, WHATSAPP_GREEN } from '../../components/whatsapp/whatsappHelpers';

const PAGE_SIZE = 50;

const TAB_PATHS = {
  late: '/payments/overdue',
  today: '/payments/due-today',
};

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

const telHref = (phone) => {
  const digits = phone ? String(phone).replace(/[^\d+]/g, '') : '';
  return digits ? `tel:${digits}` : '';
};

const fileStamp = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
};

// The instalment a WhatsApp reminder is about: the oldest one still owed.
const oldestInstalment = (row) =>
  [...(row.installments || [])]
    .filter((inst) => inst && inst._id)
    .sort((a, b) => new Date(a.currentDueDate || 0) - new Date(b.currentDueDate || 0))[0] || null;

const OwedRow = ({ row, tab, canEnterPayment }) => {
  const tel = telHref(row.phone);
  const remindAbout = oldestInstalment(row);
  const count = row.installments.length;
  const where = [row.project, row.flat ? `Unit ${row.flat}` : ''].filter(Boolean).join(' · ');
  const single = count === 1 ? row.installments[0] : null;
  const what = single
    ? [single.installmentNumber ? `Instalment ${single.installmentNumber}` : '', single.description].filter(Boolean).join(': ')
    : `${count} instalments`;

  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 2,
        px: 2,
        py: 1.5,
      }}
    >
      <Box sx={{ flex: '1 1 220px', minWidth: 0 }}>
        {row.saleId ? (
          <Link
            component={RouterLink}
            to={`/payments/plans/${row.saleId}`}
            underline="hover"
            color="text.primary"
            variant="subtitle1"
            sx={{ fontWeight: 600 }}
          >
            {row.name}
          </Link>
        ) : (
          <Typography variant="subtitle1" fontWeight={600}>{row.name}</Typography>
        )}
        <Typography variant="body2" color="text.secondary">
          {[where, what].filter(Boolean).join(' · ')}
        </Typography>
      </Box>

      <Box sx={{ flex: '0 0 auto', minWidth: 130, textAlign: { xs: 'left', sm: 'right' } }}>
        <Typography variant="subtitle1" fontWeight={700}>{formatCurrency(row.amount)}</Typography>
        {tab === 'late' ? (
          <Typography variant="body2" color="error.main">
            {row.daysLate > 0 ? `${plural(row.daysLate, 'day', 'days')} overdue` : 'Overdue'}
          </Typography>
        ) : (
          <Typography variant="body2" color="text.secondary">Due today</Typography>
        )}
      </Box>

      <Box sx={{ flex: '0 0 auto', display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        {tel && (
          <Button
            component="a"
            href={tel}
            variant="outlined"
            size="small"
            startIcon={<Phone />}
            aria-label={`Call ${row.name}`}
          >
            Call
          </Button>
        )}
        {remindAbout && (
          <WhatsAppButton type="installment" id={remindAbout._id} size="small" />
        )}
        {canEnterPayment && row.saleId && (
          <Button
            component={RouterLink}
            to={`/payments/record?saleId=${row.saleId}`}
            variant="outlined"
            size="small"
          >
            Record payment
          </Button>
        )}
      </Box>
    </Box>
  );
};

/**
 * @param {{ tab?: 'late' | 'today' }} props - the tab the address asks for.
 */
const WhoOwesPage = ({ tab: wantedTab }) => {
  const navigate = useNavigate();
  const { canAccess } = useAuth();
  const canView = canAccess && canAccess.salesPipeline ? canAccess.salesPipeline() : true;

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [chosenTab, setChosenTab] = useState(wantedTab || null);
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE_SIZE);
  const [message, setMessage] = useState('');
  const [reminding, setReminding] = useState(false);
  const canMessage = useCanMessage();

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    loadWhoOwes().then((answer) => {
      if (cancelled) return;
      setData(answer);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => (canView ? load() : undefined), [canView, load]);

  useEffect(() => {
    if (wantedTab) setChosenTab(wantedTab);
  }, [wantedTab]);

  const lateCount = data?.late.rows.length || 0;
  const todayCount = data?.today.rows.length || 0;
  const lateFirst = lateCount > 0 || todayCount === 0;
  const tabOrder = lateFirst ? ['late', 'today'] : ['today', 'late'];
  const tab = chosenTab || tabOrder[0];
  const section = data ? data[tab] : null;

  const rows = useMemo(() => {
    const all = section?.rows || [];
    const text = search.trim().toLowerCase();
    if (!text) return all;
    return all.filter((row) =>
      [row.name, row.project, row.flat, row.phone].some((value) => String(value || '').toLowerCase().includes(text))
    );
  }, [section, search]);

  const handleTabChange = (event, next) => {
    setChosenTab(next);
    setShown(PAGE_SIZE);
    if (wantedTab && TAB_PATHS[next]) navigate(TAB_PATHS[next]);
  };

  const handleRetry = () => {
    clearWhoOwes();
    load();
  };

  const handleDownload = () => {
    if (!rows.length) return;
    const lines = rows.flatMap((row) => row.installments.map((inst) => ({ row, inst })));
    const columns = [
      { header: 'Customer', value: (line) => line.row.name },
      { header: 'Phone', value: (line) => line.row.phone },
      { header: 'Email', value: (line) => line.row.email },
      { header: 'Project', value: (line) => line.row.project },
      { header: 'Instalment no.', value: (line) => line.inst.installmentNumber ?? '' },
      { header: 'Instalment', value: (line) => line.inst.description || '' },
      { header: tab === 'late' ? 'Amount overdue (Rs)' : 'Amount due (Rs)', value: (line) => amountLeft(line.inst) },
      { header: 'Due date', value: (line) => (line.inst.currentDueDate ? formatDate(line.inst.currentDueDate) : '') },
    ];
    if (tab === 'late') columns.push({ header: 'Days overdue', value: (line) => daysLate(line.inst.currentDueDate) });
    try {
      downloadCsv(`${tab === 'late' ? 'overdue-payments' : 'payments-due-today'}-${fileStamp()}.csv`, columns, lines);
      setMessage(`Saved ${plural(lines.length, 'instalment', 'instalments')} to a file. Check your Downloads folder.`);
    } catch (err) {
      console.error('Error saving the file:', err);
      setMessage('We could not save the file. Try again.');
    }
  };

  if (!canView) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">You are not allowed to see payments. Ask your admin.</Alert>
      </Box>
    );
  }

  const tabLabel = (id) =>
    id === 'late' ? `Overdue${data ? ` (${lateCount})` : ''}` : `Due today${data ? ` (${todayCount})` : ''}`;

  return (
    <Box sx={{ width: '100%', p: { xs: 2, md: 3 } }}>
      <PageHeader
        title="Outstanding dues"
        subtitle="Overdue instalments and instalments due today"
        actions={
          <>
            <Button
              variant="outlined"
              startIcon={<Download />}
              onClick={handleDownload}
              disabled={loading || rows.length === 0}
            >
              Download
            </Button>
            <Button variant="contained" startIcon={<Add />} onClick={() => navigate('/payments/record')}>
              Record payment
            </Button>
          </>
        }
      />

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress size={36} />
        </Box>
      ) : (
        <Card>
          <Tabs value={tab} onChange={handleTabChange}>
            {tabOrder.map((id) => (
              <Tab key={id} value={id} label={tabLabel(id)} />
            ))}
          </Tabs>
          <Divider />

          {!section.ok ? (
            <Box sx={{ p: 2 }}>
              <Alert
                severity={section.denied ? 'info' : 'error'}
                action={
                  section.denied ? undefined : (
                    <Button color="inherit" size="small" onClick={handleRetry}>Try again</Button>
                  )
                }
              >
                {section.denied
                  ? `You are not allowed to see ${tab === 'late' ? 'overdue payments' : 'payments due today'}. Ask your admin.`
                  : `We could not load ${tab === 'late' ? 'the overdue payments' : 'the payments due today'}. Check your internet and try again.`}
              </Alert>
            </Box>
          ) : section.rows.length === 0 ? (
            <EmptyState
              icon={CheckCircleOutline}
              title={tab === 'late' ? 'No overdue payments' : 'Nothing is due today'}
              description={tab === 'late' ? 'Every customer has paid what was due.' : 'No instalment falls due today.'}
            />
          ) : (
            <>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, px: 2, py: 1.5 }}>
                <Typography variant="body1" sx={{ flex: '1 1 240px' }}>
                  <strong>{formatCurrency(totalOf(section.rows))}</strong>
                  {tab === 'late' ? ' overdue from ' : ' due today from '}
                  {plural(section.rows.length, 'customer', 'customers')}.
                </Typography>
                {canMessage('installment') && (
                  <Button
                    variant="outlined"
                    startIcon={<WhatsApp sx={{ color: WHATSAPP_GREEN }} />}
                    onClick={() => setReminding(true)}
                    sx={{ textTransform: 'none', flex: '0 0 auto' }}
                  >
                    Remind each on WhatsApp
                  </Button>
                )}
                <TextField
                  size="small"
                  placeholder="Find a customer or project"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setShown(PAGE_SIZE);
                  }}
                  inputProps={{ 'aria-label': 'Find a customer or project' }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Search fontSize="small" />
                      </InputAdornment>
                    ),
                  }}
                  sx={{ flex: '0 1 280px' }}
                />
              </Box>
              <Divider />

              {rows.length === 0 ? (
                <Box sx={{ p: 3 }}>
                  <Typography color="text.secondary">No customer matches. Check the spelling.</Typography>
                </Box>
              ) : (
                rows.slice(0, shown).map((row, index) => (
                  <React.Fragment key={row.key}>
                    {index > 0 && <Divider />}
                    <OwedRow row={row} tab={tab} canEnterPayment />
                  </React.Fragment>
                ))
              )}

              {rows.length > shown && (
                <>
                  <Divider />
                  <Box sx={{ p: 1.5, textAlign: 'center' }}>
                    <Button onClick={() => setShown((count) => count + PAGE_SIZE)}>
                      {`Show more (${rows.length - shown} more)`}
                    </Button>
                  </Box>
                </>
              )}
            </>
          )}
        </Card>
      )}

      <WhatsAppRemindersDialog
        open={reminding}
        kind={tab === 'late' ? 'overdue' : 'due'}
        onClose={() => setReminding(false)}
      />

      <Snackbar
        open={Boolean(message)}
        autoHideDuration={6000}
        onClose={() => setMessage('')}
        message={message}
      />
    </Box>
  );
};

export default WhoOwesPage;
