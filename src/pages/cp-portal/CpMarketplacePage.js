// File: src/pages/cp-portal/CpMarketplacePage.js
// /partner/marketplace — developers on PropVantage and their projects.
//
// What a project shows depends on what the server sends (utils/cpProjectAccess.js):
//   • a developer you have an active partnership with (access 'partner'): the
//     projects opened to your firm, with available units per configuration
//   • any other developer (access 'summary'): name, area, configurations and
//     price range only — no availability — and the way to apply for a partnership

import React, { useCallback, useEffect, useState } from 'react';
import {
  Box, Typography, Card, CardContent, CardActionArea, Grid, Avatar, Chip, Alert,
  CircularProgress, TextField, MenuItem, Button, Dialog, DialogTitle, DialogContent,
  DialogActions, Divider, InputAdornment, Pagination,
} from '@mui/material';
import { Search } from '@mui/icons-material';
import { marketplaceAPI, partnershipAPI, portfolioAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { serverReason } from '../../utils/plainError';
import { useIsPhone, fmtMoneyIN, fmtDate } from '../../components/cp-portal/cpFormat';
import { cpCan, CP_PERMS } from '../../components/cp-portal/cpAccess';

// The project type and status values the server stores (models/projectModel.js).
const PROJECT_TYPE_OPTIONS = ['apartment', 'villa', 'plot', 'commercial'];
const PROJECT_STATUS_OPTIONS = ['pre-launch', 'launched', 'under-construction', 'completed'];
const PAGE_LIMIT = 12;
// Names shown for project type and status (the values sent to the server stay).
const PROJECT_WORDS = {
  apartment: 'Apartment', villa: 'Villa', plot: 'Plot', commercial: 'Commercial',
  planning: 'Planning', 'pre-launch': 'Pre-launch', launched: 'Launched',
  'under-construction': 'Under construction', completed: 'Completed', 'on-hold': 'On hold',
};
const projectWord = (v) => PROJECT_WORDS[v] || v;

// "₹1.20 Cr – ₹2.40 Cr", or one figure when both ends are the same. Empty when
// the server sent no usable price.
const priceText = (range) => {
  const min = Number(range?.min);
  const max = Number(range?.max);
  const hasMin = range?.min != null && Number.isFinite(min) && min > 0;
  const hasMax = range?.max != null && Number.isFinite(max) && max > 0;
  if (hasMin && hasMax) return min === max ? fmtMoneyIN(min) : `${fmtMoneyIN(min)} – ${fmtMoneyIN(max)}`;
  if (hasMin) return `From ${fmtMoneyIN(min)}`;
  if (hasMax) return `Up to ${fmtMoneyIN(max)}`;
  return '';
};
const sizeText = (range) => {
  const min = Number(range?.min);
  const max = Number(range?.max);
  if (!(min > 0) && !(max > 0)) return '';
  if (min > 0 && max > 0) {
    return min === max ? `${Math.round(min).toLocaleString('en-IN')} sq ft`
      : `${Math.round(min).toLocaleString('en-IN')} – ${Math.round(max).toLocaleString('en-IN')} sq ft`;
  }
  return `${Math.round(min > 0 ? min : max).toLocaleString('en-IN')} sq ft`;
};

const STATUS_CHIP = {
  none: { label: 'Not connected', color: 'default' },
  pending: { label: 'Application pending', color: 'warning' },
  active: { label: 'Active partner', color: 'success' },
  rejected: { label: 'Rejected', color: 'error' },
  suspended: { label: 'Suspended', color: 'warning' },
  terminated: { label: 'Terminated', color: 'default' },
};

const StatusBadge = ({ status }) => {
  const cfg = STATUS_CHIP[status] || STATUS_CHIP.none;
  return <Chip size="small" label={cfg.label} color={cfg.color} />;
};

const CpMarketplacePage = () => {
  const isPhone = useIsPhone();
  // Applying for a partnership needs cp_partnerships:manage (owners and managers).
  const canApply = cpCan(useAuth())(CP_PERMS.PARTNERSHIPS_MANAGE);
  const [filters, setFilters] = useState({
    q: '', city: '', projectType: '', projectStatus: '', priceMin: '', priceMax: '',
  });
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ developers: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Detail dialog state
  const [selected, setSelected] = useState(null); // developer card object
  const [portfolio, setPortfolio] = useState(null);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [portfolioError, setPortfolioError] = useState('');

  // Apply dialog state
  const [applyOpen, setApplyOpen] = useState(false);
  const [applyMessage, setApplyMessage] = useState('');
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState('');
  const [applyOk, setApplyOk] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    const params = { page, limit: PAGE_LIMIT };
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== '' && v != null) params[k] = v;
    });
    marketplaceAPI.browseDevelopers(params)
      .then((res) => {
        const d = res.data?.data || {};
        setData({ developers: d.developers || [], total: d.total || 0 });
      })
      .catch((err) => setError(serverReason(err, 'We could not show the developers. Check your internet and try again.')))
      .finally(() => setLoading(false));
  }, [filters, page]);

  useEffect(() => { load(); }, [load]);

  const setFilter = (k) => (e) => {
    setFilters((f) => ({ ...f, [k]: e.target.value }));
    setPage(1);
  };

  const openDetail = (dev) => {
    setSelected(dev);
    setPortfolio(null);
    setPortfolioError('');
    setPortfolioLoading(true);
    setApplyOk('');
    portfolioAPI.getPortfolio(dev.organizationId)
      .then((res) => setPortfolio(res.data?.data || null))
      .catch((err) => setPortfolioError(serverReason(err, 'We could not show this developer’s projects. Try again.')))
      .finally(() => setPortfolioLoading(false));
  };

  const closeDetail = () => {
    setSelected(null);
    setPortfolio(null);
  };

  const openApply = () => {
    setApplyMessage('');
    setApplyError('');
    setApplyOpen(true);
  };

  const submitApply = async () => {
    if (!selected) return;
    setApplying(true);
    setApplyError('');
    try {
      await partnershipAPI.create({
        counterpartyOrgId: selected.organizationId,
        message: applyMessage,
      });
      setApplyOpen(false);
      setApplyOk('Application sent. The developer will review it.');
      // Update card + selected status locally.
      setData((d) => ({
        ...d,
        developers: d.developers.map((x) =>
          x.organizationId === selected.organizationId ? { ...x, partnershipStatus: 'pending' } : x),
      }));
      setSelected((s) => (s ? { ...s, partnershipStatus: 'pending' } : s));
    } catch (err) {
      setApplyError(serverReason(err, 'We could not send your application. Try again.'));
    } finally {
      setApplying(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_LIMIT));

  return (
    <Box>
      <Typography variant="h5" sx={{ fontWeight: 700 }}>Marketplace</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Find developers and their projects, and apply to become their channel partner.
      </Typography>

      {/* Filters */}
      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} md={4}>
              <TextField fullWidth size="small" label="Developer name" value={filters.q}
                onChange={setFilter('q')}
                InputProps={{ startAdornment: (
                  <InputAdornment position="start"><Search fontSize="small" /></InputAdornment>
                ) }} />
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField fullWidth size="small" label="City" value={filters.city}
                onChange={setFilter('city')} />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField fullWidth size="small" select label="Project type" value={filters.projectType}
                onChange={setFilter('projectType')}>
                <MenuItem value="">Any</MenuItem>
                {PROJECT_TYPE_OPTIONS.map((t) => <MenuItem key={t} value={t}>{projectWord(t)}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField fullWidth size="small" select label="Project status" value={filters.projectStatus}
                onChange={setFilter('projectStatus')}>
                <MenuItem value="">Any</MenuItem>
                {PROJECT_STATUS_OPTIONS.map((s) => <MenuItem key={s} value={s}>{projectWord(s)}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={3} md={3}>
              <TextField fullWidth size="small" type="number" label="Min price (₹)" value={filters.priceMin}
                onChange={setFilter('priceMin')} />
            </Grid>
            <Grid item xs={6} sm={3} md={3}>
              <TextField fullWidth size="small" type="number" label="Max price (₹)" value={filters.priceMax}
                onChange={setFilter('priceMax')} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {applyOk && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setApplyOk('')}>{applyOk}</Alert>}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
      ) : data.developers.length === 0 ? (
        <Alert severity="info">No developers match. Change the city, type or price and try again.</Alert>
      ) : (
        <>
          <Grid container spacing={2}>
            {data.developers.map((dev) => (
              <Grid item xs={12} sm={6} md={4} key={dev.organizationId}>
                <Card variant="outlined" sx={{ height: '100%' }}>
                  <CardActionArea onClick={() => openDetail(dev)} sx={{ height: '100%' }}>
                    <CardContent>
                      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', mb: 1 }}>
                        <Avatar src={dev.logoUrl || undefined} sx={{ width: 48, height: 48 }}>
                          {dev.name?.[0]}
                        </Avatar>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="subtitle1" sx={{ fontWeight: 600 }} noWrap>
                            {dev.name}
                          </Typography>
                          <Typography variant="body2" color="text.secondary" noWrap>
                            {dev.city || '—'}
                          </Typography>
                        </Box>
                      </Box>
                      {dev.about && (
                        <Typography variant="body2" color="text.secondary" sx={{
                          mb: 1, display: '-webkit-box', WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical', overflow: 'hidden',
                        }}>
                          {dev.about}
                        </Typography>
                      )}
                      <Typography variant="caption" color="text.secondary">
                        {dev.publishedProjectCount ?? 0} project
                        {dev.publishedProjectCount === 1 ? '' : 's'}
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 1 }}>
                        {(dev.projectTypes || []).slice(0, 4).map((t) => (
                          <Chip key={t} size="small" variant="outlined" label={projectWord(t)} />
                        ))}
                      </Box>
                      <Box sx={{ mt: 1.5 }}>
                        <StatusBadge status={dev.partnershipStatus} />
                      </Box>
                    </CardContent>
                  </CardActionArea>
                </Card>
              </Grid>
            ))}
          </Grid>
          {totalPages > 1 && (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
              <Pagination count={totalPages} page={page} onChange={(e, v) => setPage(v)} />
            </Box>
          )}
        </>
      )}

      {/* Developer detail dialog */}
      <Dialog open={!!selected} onClose={closeDetail} maxWidth="md" fullWidth fullScreen={isPhone}>
        {selected && (
          <>
            <DialogTitle>{selected.name}</DialogTitle>
            <DialogContent dividers>
              {portfolioLoading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
              ) : portfolioError ? (
                <Alert severity="error">{portfolioError}</Alert>
              ) : portfolio ? (
                <Box>
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', mb: 2 }}>
                    <Avatar src={portfolio.profile?.logoUrl || undefined} sx={{ width: 64, height: 64 }}>
                      {portfolio.profile?.name?.[0]}
                    </Avatar>
                    <Box>
                      <Typography variant="h6" sx={{ fontWeight: 700 }}>
                        {portfolio.profile?.name}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {portfolio.profile?.city}
                      </Typography>
                      {portfolio.profile?.about && (
                        <Typography variant="body2" sx={{ mt: 1 }}>{portfolio.profile.about}</Typography>
                      )}
                    </Box>
                  </Box>
                  <Divider sx={{ mb: 2 }} />
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>Projects</Typography>
                  {portfolio.access === 'summary' && (
                    <Alert severity="info" sx={{ mb: 2 }}>
                      Partner with this developer to see availability.
                      {selected.partnershipStatus === 'pending' && ' Your application is with the developer.'}
                      {selected.partnershipStatus === 'none' && !canApply
                        && ' Ask your firm’s owner or manager to apply for a partnership.'}
                    </Alert>
                  )}
                  {(portfolio.projects || []).length === 0 ? (
                    <Alert severity="info">
                      {portfolio.access === 'partner'
                        ? 'No projects are open to you with this developer yet.'
                        : 'This developer has not published any projects yet.'}
                    </Alert>
                  ) : (
                    <Grid container spacing={2}>
                      {portfolio.projects.map((p) => {
                        const summaryOnly = portfolio.access === 'summary';
                        // Partner view: one row per configuration with available units.
                        const configs = Array.isArray(p.configurationSummary) ? p.configurationSummary : [];
                        // Summary view: configuration names only.
                        const configNames = Array.isArray(p.configurations) ? p.configurations : [];
                        const price = priceText(p.priceRange);
                        const amenities = Array.isArray(p.amenities) ? p.amenities.filter(Boolean) : [];
                        return (
                          <Grid item xs={12} sm={summaryOnly ? 6 : 12} md={6} key={p.id}>
                            <Card variant="outlined" sx={{ height: '100%' }}>
                              {p.coverImageUrl ? (
                                <Box component="img" src={p.coverImageUrl} alt={p.name}
                                  sx={{ width: '100%', height: 140, objectFit: 'cover' }}
                                  onError={(e) => { e.target.style.display = 'none'; }} />
                              ) : null}
                              <CardContent>
                                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{p.name}</Typography>
                                <Box sx={{ display: 'flex', gap: 0.5, my: 1, flexWrap: 'wrap' }}>
                                  {p.type && <Chip size="small" label={projectWord(p.type)} />}
                                  {p.status && <Chip size="small" label={projectWord(p.status)} />}
                                </Box>
                                <Typography variant="body2" color="text.secondary">
                                  {[p.location?.area, p.location?.city].filter(Boolean).join(', ')}
                                </Typography>
                                {p.description && (
                                  <Typography variant="body2" sx={{ mt: 1 }}>{p.description}</Typography>
                                )}
                                {price && (
                                  <Typography variant="body2" sx={{ mt: 1 }}>
                                    Price range: <strong>{price}</strong>
                                  </Typography>
                                )}

                                {summaryOnly && configNames.length > 0 && (
                                  <Box sx={{ mt: 1 }}>
                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                      Configurations
                                    </Typography>
                                    <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
                                      {configNames.map((c) => <Chip key={c} size="small" variant="outlined" label={c} />)}
                                    </Box>
                                  </Box>
                                )}

                                {!summaryOnly && Array.isArray(p.configurationSummary) && (
                                  <Box sx={{ mt: 1.5 }}>
                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                      Available units now
                                    </Typography>
                                    {configs.length === 0 ? (
                                      <Typography variant="body2">No units are available right now.</Typography>
                                    ) : (
                                      <Box sx={{ mt: 0.5 }}>
                                        {configs.map((c) => (
                                          <Box key={c.type} sx={{ py: 0.75, borderTop: 1, borderColor: 'divider' }}>
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                                              <Typography variant="body2" sx={{ fontWeight: 600 }}>{c.type}</Typography>
                                              <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                                                {c.availableCount} available
                                              </Typography>
                                            </Box>
                                            <Typography variant="caption" color="text.secondary">
                                              {[sizeText(c.sizeRange), priceText(c.priceRange)].filter(Boolean).join(' · ')}
                                            </Typography>
                                          </Box>
                                        ))}
                                      </Box>
                                    )}
                                  </Box>
                                )}

                                {!summaryOnly && (p.reraNumber || p.expectedCompletionDate || p.totalUnits > 0) && (
                                  <Box sx={{ mt: 1.5 }}>
                                    {p.reraNumber && (
                                      <Typography variant="body2">RERA number: {p.reraNumber}</Typography>
                                    )}
                                    {p.expectedCompletionDate && (
                                      <Typography variant="body2">Expected completion: {fmtDate(p.expectedCompletionDate)}</Typography>
                                    )}
                                    {p.totalUnits > 0 && (
                                      <Typography variant="body2">Total units in the project: {p.totalUnits}</Typography>
                                    )}
                                  </Box>
                                )}
                                {!summaryOnly && amenities.length > 0 && (
                                  <Box sx={{ mt: 1.5 }}>
                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                      Amenities
                                    </Typography>
                                    <Typography variant="body2">{amenities.join(', ')}</Typography>
                                  </Box>
                                )}
                              </CardContent>
                            </Card>
                          </Grid>
                        );
                      })}
                    </Grid>
                  )}
                </Box>
              ) : (
                <Alert severity="info">Nothing to show for this developer yet.</Alert>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 2 }}>
              <Box sx={{ flexGrow: 1 }}>
                <StatusBadge status={selected.partnershipStatus} />
              </Box>
              <Button onClick={closeDetail}>Close</Button>
              {selected.partnershipStatus === 'none' && canApply && (
                <Button variant="contained" onClick={openApply}>Apply for partnership</Button>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Apply dialog */}
      <Dialog open={applyOpen} onClose={() => !applying && setApplyOpen(false)} maxWidth="sm" fullWidth fullScreen={isPhone}>
        <DialogTitle>Apply to work with {selected?.name}</DialogTitle>
        <DialogContent dividers>
          {applyError && <Alert severity="error" sx={{ mb: 2 }}>{applyError}</Alert>}
          <TextField fullWidth multiline minRows={4} label="Message to the developer"
            placeholder="Say who you are and which areas you cover."
            value={applyMessage} onChange={(e) => setApplyMessage(e.target.value)}
            disabled={applying} />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setApplyOpen(false)} disabled={applying}>Cancel</Button>
          <Button variant="contained" onClick={submitApply} disabled={applying}>
            {applying ? 'Sending…' : 'Send application'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default CpMarketplacePage;
