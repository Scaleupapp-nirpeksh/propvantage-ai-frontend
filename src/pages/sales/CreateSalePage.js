/**
 * File: src/pages/sales/CreateSalePage.js
 * Description: CORRECTED Enhanced sale creation page with comprehensive cost sheet and payment plan integration
 * Version: 3.1 - Fixed project resolution and payment template loading
 * Location: src/pages/sales/CreateSalePage.js
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Box,
  Grid,
  Card,
  CardContent,
  CardHeader,
  Typography,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Divider,
  Alert,
  CircularProgress,
  LinearProgress,
  IconButton,
  Tooltip,
  Stack,
  useTheme,
  useMediaQuery,
  InputAdornment,
  Badge,
  Avatar,
  List,
  ListItem,
  ListItemText,
  ListItemAvatar,
  ListItemSecondaryAction,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  FormControlLabel,
  Switch,
  Tabs,
  Tab,
  alpha,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import {
  ArrowBack,
  Save,
  Receipt,
  Search,
  Clear,
  Add,
  Calculate,
  Person,
  Home,
  Check,
  Warning,
  Info,
  Print,
  Email,
  Refresh,
  ViewModule,
  ViewList,
  Phone,
  CheckCircle,
  Cancel,
  Star,
  ExpandMore,
  Assessment,
  Payment,
  DeleteOutline,
} from '@mui/icons-material';

import { useAuth } from '../../context/AuthContext';
import { projectAPI, unitAPI, leadAPI, salesAPI, projectPaymentAPI } from '../../services/api';
import { formatCurrency, formatDate, formatPhoneNumber, formatPercentage } from '../../utils/formatters';
import ChannelPartnerAttributionFields from '../../components/channel-partners/ChannelPartnerAttributionFields';
import { serverReason } from '../../utils/plainError';

// ============================================================================
// CONSTANTS AND CONFIGURATION
// ============================================================================

const SALE_STEPS = [
  {
    id: 'unit',
    label: 'Choose flat',
    description: 'Pick the flat to book',
    icon: Home,
    required: true,
  },
  {
    id: 'customer',
    label: 'Choose buyer',
    description: 'Pick the lead who is booking',
    icon: Person,
    required: true,
  },
  {
    id: 'pricing',
    label: 'Cost sheet',
    description: 'Work out the price',
    icon: Calculate,
    required: true,
  },
  {
    id: 'payment',
    label: 'Payment plan',
    description: 'Choose how the buyer pays',
    icon: Payment,
    required: true,
  },
  {
    id: 'review',
    label: 'Check and book',
    description: 'Check details and save the booking',
    icon: CheckCircle,
    required: true,
  },
];

const UNIT_STATUSES = {
  available: { label: 'Available', color: 'success', icon: CheckCircle },
  blocked: { label: 'Blocked', color: 'warning', icon: Warning },
  sold: { label: 'Sold', color: 'error', icon: Cancel },
  reserved: { label: 'Reserved', color: 'info', icon: Info },
};

const COST_COMPONENTS = [
  {
    id: 'basePrice',
    label: 'Base flat price',
    description: 'Flat price as per rate card',
    category: 'primary',
    included: true,
    editable: false,
  },
  {
    id: 'premiumCharges',
    label: 'Premium charges',
    description: 'Floor premium, corner premium, park facing, etc.',
    category: 'primary',
    included: true,
    editable: true,
  },
  {
    id: 'parkingCharges',
    label: 'Parking charges',
    description: 'Covered or open parking',
    category: 'primary',
    included: true,
    editable: true,
  },
  {
    id: 'clubMembership',
    label: 'Club membership',
    description: 'Use of the clubhouse',
    category: 'amenities',
    included: true,
    editable: true,
  },
  {
    id: 'infrastructureDevelopment',
    label: 'Infrastructure charges',
    description: 'For shared roads, water and power lines',
    category: 'development',
    included: true,
    editable: false,
  },
  {
    id: 'powerBackup',
    label: 'Power backup charges',
    description: 'Generator and UPS',
    category: 'utilities',
    included: true,
    editable: true,
  },
  {
    id: 'maintenanceDeposit',
    label: 'Maintenance deposit',
    description: 'Returned to the buyer later',
    category: 'deposits',
    included: true,
    editable: true,
  },
  {
    id: 'legalCharges',
    label: 'Legal and paperwork',
    description: 'Registration, stamp duty, legal fees',
    category: 'legal',
    included: true,
    editable: false,
  },
  {
    id: 'gst',
    label: 'GST',
    description: 'Goods and Services Tax',
    category: 'taxes',
    included: true,
    editable: false,
  },
  {
    id: 'registrationCharges',
    label: 'Registration charges',
    description: 'Fees to register the flat',
    category: 'legal',
    included: true,
    editable: false,
  },
];

const PREMIUM_FACTORS = {
  floor: {
    'ground': 0,
    'first': 2,
    'second': 4,
    'third': 6,
    'fourth': 8,
    'fifth': 10,
    'above_fifth': 12,
  },
  facing: {
    'east': 5,
    'west': 3,
    'north': 8,
    'south': 2,
    'northeast': 10,
    'northwest': 7,
    'southeast': 6,
    'southwest': 4,
  },
  features: {
    'park_facing': 15,
    'corner_unit': 10,
    'end_unit': 8,
    'terrace_access': 20,
    'garden_access': 12,
  }
};

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

const getSafeDisplayValue = (value, fallback = '-') => {
  if (!value) return fallback;
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return value.toString();
  if (typeof value === 'object') {
    if (value.city || value.state || value.addressLine1) {
      const parts = [];
      if (value.addressLine1) parts.push(value.addressLine1);
      if (value.addressLine2) parts.push(value.addressLine2);
      if (value.city) parts.push(value.city);
      if (value.state) parts.push(value.state);
      if (value.pincode) parts.push(value.pincode);
      return parts.filter(Boolean).join(', ') || fallback;
    }
    return value.name || value.title || value.value || fallback;
  }
  return fallback;
};

const getCustomerDisplayName = (customer) => {
  if (!customer) return 'Unknown buyer';
  const fullName = `${customer.firstName || ''} ${customer.lastName || ''}`.trim();
  return fullName || customer.email || customer.phone || 'Unknown buyer';
};


// FIXED: Enhanced project resolution function
const getProjectInfo = (projectId, projects) => {
  if (!projectId || !projects || !Array.isArray(projects)) return null;
  
  // Handle both string ID and object with _id
  let targetId;
  if (typeof projectId === 'string') {
    targetId = projectId;
  } else if (typeof projectId === 'object' && projectId._id) {
    targetId = projectId._id;
  } else if (typeof projectId === 'object' && projectId.id) {
    targetId = projectId.id;
  } else {
    console.warn('Invalid project identifier:', projectId);
    return null;
  }
  
  const foundProject = projects.find(p => p._id === targetId || p.id === targetId);
  if (!foundProject) {
    console.warn('Project not found for ID:', targetId, 'Available projects:', projects.map(p => ({ id: p._id, name: p.name })));
  }
  
  return foundProject || null;
};

// FIXED: Enhanced unit project resolution
const getUnitProject = (unit, projects) => {
  if (!unit || !projects) return null;
  
  // First try to get from unit.project object (if it's populated)
  if (unit.project && typeof unit.project === 'object' && unit.project.name) {
    // This is already a populated project object
    return unit.project;
  }
  
  // Then try to find by project ID
  const projectId = unit.project || unit.projectId;
  if (!projectId) {
    console.warn('No project ID found in unit:', unit);
    return null;
  }
  
  return getProjectInfo(projectId, projects);
};

// ============================================================================
// UNIT SELECTION COMPONENT
// ============================================================================

const UnitSelection = ({ 
  selectedUnit, 
  onUnitSelect, 
  projects, 
  units, 
  loading,
  onRefresh,
  filters,
  onFilterChange 
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('table');

  // FIXED: Enhanced filtering with proper project resolution and debugging
  const filteredUnits = useMemo(() => {
    let filtered = units.filter(unit => unit.status === 'available');
    
    console.log('🔍 Filtering units:', {
      totalUnits: units.length,
      availableUnits: filtered.length,
      projectFilter: filters.project,
      unitTypeFilter: filters.unitType,
      towerFilter: filters.tower
    });
    
    // Apply search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(unit => {
        const project = getUnitProject(unit, projects);
        return (
          unit.unitNumber?.toLowerCase().includes(query) ||
          unit.unitType?.toLowerCase().includes(query) ||
          unit.type?.toLowerCase().includes(query) ||
          unit.tower?.towerName?.toLowerCase().includes(query) ||
          unit.fullAddress?.toLowerCase().includes(query) ||
          project?.name?.toLowerCase().includes(query)
        );
      });
    }

    // Apply project filter
    if (filters.project && filters.project !== 'all') {
      const beforeFilter = filtered.length;
      filtered = filtered.filter(unit => {
        const projectId = unit.project?._id || unit.project || unit.projectId;
        return projectId === filters.project;
      });
      console.log(`📊 Project filter applied: ${beforeFilter} -> ${filtered.length} units`);
    }

    // Apply unit type filter
    if (filters.unitType && filters.unitType !== 'all') {
      filtered = filtered.filter(unit => {
        const unitType = unit.unitType || unit.type;
        return unitType === filters.unitType;
      });
    }

    // Apply tower filter
    if (filters.tower && filters.tower !== 'all') {
      filtered = filtered.filter(unit => unit.tower?._id === filters.tower);
    }

    console.log('🎯 Final filtered units:', filtered.length);
    return filtered;
  }, [units, searchQuery, filters, projects]);

  const uniqueUnitTypes = useMemo(() => {
    const types = new Set();
    units.forEach(unit => {
      const unitType = unit.unitType || unit.type;
      if (unitType) types.add(unitType);
    });
    return Array.from(types);
  }, [units]);

  const uniqueTowers = useMemo(() => {
    const towersMap = new Map();
    units.forEach(unit => {
      if (unit.tower && unit.tower._id) {
        towersMap.set(unit.tower._id, unit.tower);
      }
    });
    return Array.from(towersMap.values());
  }, [units]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress size={60} />
        <Box sx={{ ml: 2 }}>
          <Typography variant="h6">Loading flats...</Typography>
          <Typography variant="body2" color="textSecondary">
            Getting the flats that are free to book
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box>
      {/* Search and Filters */}
      <Card sx={{ mb: 3 }}>
        <CardHeader
          title="Choose a flat"
          subheader="Search or filter to find the flat"
          action={
            <Badge badgeContent={filteredUnits.length} color="primary">
              <Home />
            </Badge>
          }
        />
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={4}>
              <TextField
                fullWidth
                placeholder="Search by flat no., type or address"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                InputProps={{
                  startAdornment: <Search sx={{ mr: 1, color: 'text.secondary' }} />,
                  endAdornment: searchQuery && (
                    <IconButton onClick={() => setSearchQuery('')} size="small">
                      <Clear />
                    </IconButton>
                  ),
                }}
              />
            </Grid>
            
            <Grid item xs={12} md={2}>
              <FormControl fullWidth>
                <InputLabel>Project</InputLabel>
                <Select
                  value={filters.project || 'all'}
                  label="Project"
                  onChange={(e) => onFilterChange('project', e.target.value)}
                >
                  <MenuItem value="all">All projects</MenuItem>
                  {projects.map(project => (
                    <MenuItem key={project._id} value={project._id}>
                      {project.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12} md={2}>
              <FormControl fullWidth>
                <InputLabel>Flat type</InputLabel>
                <Select
                  value={filters.unitType || 'all'}
                  label="Flat type"
                  onChange={(e) => onFilterChange('unitType', e.target.value)}
                >
                  <MenuItem value="all">All types</MenuItem>
                  {uniqueUnitTypes.map(type => (
                    <MenuItem key={type} value={type}>{type}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12} md={2}>
              <FormControl fullWidth>
                <InputLabel>Tower</InputLabel>
                <Select
                  value={filters.tower || 'all'}
                  label="Tower"
                  onChange={(e) => onFilterChange('tower', e.target.value)}
                >
                  <MenuItem value="all">All towers</MenuItem>
                  {uniqueTowers.map(tower => (
                    <MenuItem key={tower._id} value={tower._id}>
                      {getSafeDisplayValue(tower.towerName)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12} md={2}>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  variant="outlined"
                  startIcon={<Refresh />}
                  onClick={onRefresh}
                  fullWidth
                >
                  Refresh
                </Button>
              </Box>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Units Display */}
      {filteredUnits.length === 0 ? (
        <Alert severity="info" sx={{ mb: 3 }}>
          <Typography variant="h6">No flats found</Typography>
          <Typography variant="body2">
            No free flats match your search. Try changing the search or filters.
          </Typography>
        </Alert>
      ) : (
        <Card>
          <CardHeader
            title={`Flats free to book (${filteredUnits.length})`}
            action={
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Tooltip title="Show as list">
                  <IconButton 
                    onClick={() => setViewMode('table')}
                    color={viewMode === 'table' ? 'primary' : 'default'}
                  >
                    <ViewList />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Show as cards">
                  <IconButton 
                    onClick={() => setViewMode('grid')}
                    color={viewMode === 'grid' ? 'primary' : 'default'}
                  >
                    <ViewModule />
                  </IconButton>
                </Tooltip>
              </Box>
            }
          />
          <CardContent sx={{ p: 0 }}>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Flat</TableCell>
                    <TableCell>Project</TableCell>
                    <TableCell>Size</TableCell>
                    <TableCell>Price</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredUnits.map((unit) => {
                    // FIXED: Proper project resolution
                    const project = getUnitProject(unit, projects);
                    const isSelected = selectedUnit?._id === unit._id;
                    
                    return (
                      <TableRow
                        key={unit._id}
                        hover
                        selected={isSelected}
                        sx={{ 
                          cursor: 'pointer',
                          '&.Mui-selected': {
                            backgroundColor: 'primary.50',
                          }
                        }}
                        onClick={() => onUnitSelect(unit)}
                      >
                        <TableCell>
                          <Box>
                            <Typography variant="body1" fontWeight="medium">
                              {unit.unitNumber}
                            </Typography>
                            <Typography variant="body2" color="textSecondary">
                              {getSafeDisplayValue(unit.tower?.towerName)} • Floor {unit.floor}
                            </Typography>
                            {unit.features?.isParkFacing && (
                              <Chip label="Park facing" size="small" color="success" sx={{ mt: 0.5, mr: 0.5 }} />
                            )}
                            {unit.features?.isCornerUnit && (
                              <Chip label="Corner flat" size="small" color="info" sx={{ mt: 0.5, mr: 0.5 }} />
                            )}
                            {unit.features?.hasBalcony && (
                              <Chip label="Balcony" size="small" color="primary" sx={{ mt: 0.5, mr: 0.5 }} />
                            )}
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Box>
                            <Typography variant="body2" fontWeight="medium">
                              {project?.name || 'Project not set'}
                            </Typography>
                            <Typography variant="caption" color="textSecondary">
                              {project?.location?.city || project?.location || 'Location not set'}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Box>
                            <Typography variant="body2" fontWeight="medium">
                              {unit.unitType || unit.type || '-'}
                            </Typography>
                            <Typography variant="caption" color="textSecondary" display="block">
                              {unit.areaSqft || unit.builtupArea || unit.area || '-'} sq ft
                            </Typography>
                            <Typography variant="caption" color="textSecondary">
                              {unit.specifications?.bedrooms || '-'} bed • {unit.specifications?.bathrooms || '-'} bath
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body1" fontWeight="medium" color="primary">
                            {formatCurrency(unit.currentPrice || unit.basePrice || 0)}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={UNIT_STATUSES[unit.status]?.label || unit.status}
                            color={UNIT_STATUSES[unit.status]?.color || 'default'}
                            size="small"
                            icon={React.createElement(UNIT_STATUSES[unit.status]?.icon || Info, { sx: { fontSize: 16 } })}
                          />
                        </TableCell>
                        <TableCell>
                          <Button
                            variant={isSelected ? 'contained' : 'outlined'}
                            size="small"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUnitSelect(unit);
                            }}
                            startIcon={isSelected ? <Check /> : <Add />}
                          >
                            {isSelected ? 'Selected' : 'Select'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {/* Selected Unit Summary (collapsible) */}
      {selectedUnit && (
        <Accordion defaultExpanded={false} sx={{ mt: 2, border: '1px solid', borderColor: 'primary.main' }}>
          <AccordionSummary expandIcon={<ExpandMore />}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1 }}>
              <CheckCircle color="primary" sx={{ fontSize: 20 }} />
              <Typography variant="subtitle2" fontWeight={600}>
                {selectedUnit.unitNumber} &mdash; {getUnitProject(selectedUnit, projects)?.name} &mdash; {formatCurrency(selectedUnit.currentPrice || selectedUnit.basePrice)}
              </Typography>
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            <Grid container spacing={3}>
              <Grid item xs={12} sm={6} md={3}>
                <Typography variant="body2" color="textSecondary" gutterBottom>
                  Flat no.
                </Typography>
                <Typography variant="h6" fontWeight="medium">
                  {selectedUnit.unitNumber}
                </Typography>
                <Typography variant="caption" color="textSecondary">
                  {getSafeDisplayValue(selectedUnit.tower?.towerName)}
                </Typography>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Typography variant="body2" color="textSecondary" gutterBottom>
                  Project
                </Typography>
                <Typography variant="h6" fontWeight="medium">
                  {getUnitProject(selectedUnit, projects)?.name || 'Project not set'}
                </Typography>
                <Typography variant="caption" color="textSecondary">
                  {getUnitProject(selectedUnit, projects)?.location?.city || 'Location not set'}
                </Typography>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Typography variant="body2" color="textSecondary" gutterBottom>
                  Type
                </Typography>
                <Typography variant="h6" fontWeight="medium">
                  {selectedUnit.unitType || selectedUnit.type}
                </Typography>
                <Typography variant="caption" color="textSecondary">
                  {selectedUnit.areaSqft || selectedUnit.builtupArea || selectedUnit.area} sq ft • Floor {selectedUnit.floor} • {selectedUnit.facing}
                </Typography>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Typography variant="body2" color="textSecondary" gutterBottom>
                  Base price
                </Typography>
                <Typography variant="h6" fontWeight="medium" color="primary">
                  {formatCurrency(selectedUnit.currentPrice || selectedUnit.basePrice)}
                </Typography>
              </Grid>
              
              {/* Additional Details Row */}
              {selectedUnit.specifications && (
                <Grid item xs={12} sm={6} md={3}>
                  <Typography variant="body2" color="textSecondary" gutterBottom>
                    Rooms
                  </Typography>
                  <Typography variant="body1" fontWeight="medium">
                    {selectedUnit.specifications.bedrooms}BR • {selectedUnit.specifications.bathrooms}BA • {selectedUnit.specifications.livingRooms}LR
                  </Typography>
                </Grid>
              )}
              
              {selectedUnit.features && Object.values(selectedUnit.features).some(Boolean) && (
                <Grid item xs={12} sm={6} md={9}>
                  <Typography variant="body2" color="textSecondary" gutterBottom>
                    Features
                  </Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                    {selectedUnit.features.isParkFacing && (
                      <Chip label="Park facing" size="small" color="success" />
                    )}
                    {selectedUnit.features.isCornerUnit && (
                      <Chip label="Corner flat" size="small" color="info" />
                    )}
                    {selectedUnit.features.hasBalcony && (
                      <Chip label="Balcony" size="small" color="primary" />
                    )}
                    {selectedUnit.features.hasServantRoom && (
                      <Chip label="Servant room" size="small" color="secondary" />
                    )}
                    {selectedUnit.features.hasStudyRoom && (
                      <Chip label="Study room" size="small" color="warning" />
                    )}
                    {selectedUnit.features.hasUtilityArea && (
                      <Chip label="Utility area" size="small" color="default" />
                    )}
                    {selectedUnit.features.hasParkingSlot && (
                      <Chip label="Parking included" size="small" color="success" />
                    )}
                  </Box>
                </Grid>
              )}
            </Grid>
          </AccordionDetails>
        </Accordion>
      )}
    </Box>
  );
};

// ============================================================================
// CUSTOMER SELECTION COMPONENT
// ============================================================================

const CustomerSelection = ({ 
  selectedCustomer, 
  onCustomerSelect, 
  leads, 
  loading,
  onRefresh,
  projects
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  // Filter leads based on search
  const filteredLeads = useMemo(() => {
    if (!searchQuery) return leads;
    
    const query = searchQuery.toLowerCase();
    return leads.filter(lead => 
      lead.firstName?.toLowerCase().includes(query) ||
      lead.lastName?.toLowerCase().includes(query) ||
      lead.email?.toLowerCase().includes(query) ||
      lead.phone?.includes(searchQuery)
    );
  }, [leads, searchQuery]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress size={60} />
        <Box sx={{ ml: 2 }}>
          <Typography variant="h6">Loading leads...</Typography>
          <Typography variant="body2" color="textSecondary">
            Getting your leads
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box>
      {/* Search and Actions */}
      <Card sx={{ mb: 3 }}>
        <CardHeader
          title="Choose the buyer"
          subheader="Pick the lead who is booking, or add a new lead"
          action={
            <Badge badgeContent={filteredLeads.length} color="primary">
              <Person />
            </Badge>
          }
        />
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                placeholder="Search by name, email or phone"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                InputProps={{
                  startAdornment: <Search sx={{ mr: 1, color: 'text.secondary' }} />,
                  endAdornment: searchQuery && (
                    <IconButton onClick={() => setSearchQuery('')} size="small">
                      <Clear />
                    </IconButton>
                  ),
                }}
              />
            </Grid>
            
            <Grid item xs={12} md={3}>
              <Button
                variant="contained"
                startIcon={<Add />}
                onClick={() => window.open('/leads/create', '_blank')}
                fullWidth
              >
                Add lead
              </Button>
            </Grid>

            <Grid item xs={12} md={3}>
              <Button
                variant="outlined"
                startIcon={<Refresh />}
                onClick={onRefresh}
                fullWidth
              >
                Refresh list
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Customers Display */}
      {filteredLeads.length === 0 ? (
        <Alert severity="info" sx={{ mb: 3 }}>
          <Typography variant="h6">No leads found</Typography>
          <Typography variant="body2">
            {searchQuery ? 
              'No leads match your search. Try another name or number.' :
              'No leads yet. Add your first lead.'
            }
          </Typography>
          <Button 
            variant="contained" 
            sx={{ mt: 2 }}
            startIcon={<Add />}
            onClick={() => window.open('/leads/create', '_blank')}
          >
            Add lead
          </Button>
        </Alert>
      ) : (
        <Card>
          <CardHeader
            title={`Leads (${filteredLeads.length})`}
            action={
              <Typography variant="body2" color="textSecondary">
                Tap a lead to choose them
              </Typography>
            }
          />
          <CardContent sx={{ p: 0 }}>
            <List>
              {filteredLeads.map((lead, index) => {
                const isSelected = selectedCustomer?._id === lead._id;
                const customerName = getCustomerDisplayName(lead);
                // FIXED: Proper project resolution for leads
                const leadProject = getProjectInfo(lead.project?._id || lead.project, projects);
                
                return (
                  <React.Fragment key={lead._id}>
                    <ListItem
                      button
                      selected={isSelected}
                      onClick={() => onCustomerSelect(lead)}
                      sx={{
                        '&.Mui-selected': {
                          backgroundColor: 'primary.50',
                        }
                      }}
                    >
                      <ListItemAvatar>
                        <Avatar sx={{ bgcolor: isSelected ? 'primary.main' : 'grey.400' }}>
                          {customerName[0] || 'C'}
                        </Avatar>
                      </ListItemAvatar>
                      <ListItemText
                        primary={
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                            <Typography variant="body1" fontWeight="medium">
                              {customerName}
                            </Typography>
                            {lead.priority === 'Critical' && (
                              <Chip label="Critical" color="error" size="small" />
                            )}
                            {lead.priority === 'High' && (
                              <Chip label="High priority" color="warning" size="small" />
                            )}
                            {lead.score && lead.score >= 90 && (
                              <Chip label={`Score: ${lead.score} (${lead.scoreGrade})`} color="success" size="small" />
                            )}
                            {lead.qualificationStatus === 'Pre-Approved' && (
                              <Chip label="Loan pre-approved" color="info" size="small" />
                            )}
                          </Box>
                        }
                        secondary={
                          <Box>
                            <Typography variant="body2" color="textSecondary">
                              {lead.email && (
                                <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                                  <Email sx={{ fontSize: 14 }} />
                                  {lead.email}
                                </Box>
                              )}
                              {lead.phone && (
                                <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                                  <Phone sx={{ fontSize: 14 }} />
                                  {formatPhoneNumber(lead.phone)}
                                </Box>
                              )}
                            </Typography>
                            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1 }}>
                              {lead.source && (
                                <Chip 
                                  label={lead.source} 
                                  size="small" 
                                  variant="outlined" 
                                />
                              )}
                              {lead.status && (
                                <Chip 
                                  label={lead.status} 
                                  size="small" 
                                  color={lead.status === 'Booked' ? 'success' : 'default'}
                                  variant="outlined" 
                                />
                              )}
                              {leadProject?.name && (
                                <Chip 
                                  label={leadProject.name} 
                                  size="small" 
                                  color="primary"
                                  variant="outlined" 
                                />
                              )}
                              {lead.followUpSchedule?.isOverdue && (
                                <Chip 
                                  label={`Follow-up late by ${lead.followUpSchedule.overdueBy} days`} 
                                  size="small" 
                                  color="error"
                                />
                              )}
                            </Box>
                          </Box>
                        }
                      />
                      <ListItemSecondaryAction>
                        <Box sx={{ display: 'flex', gap: 1 }}>
                          {lead.phone && (
                            <Tooltip title="Call">
                              <IconButton size="small" href={`tel:${lead.phone}`}>
                                <Phone fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {lead.email && (
                            <Tooltip title="Send email">
                              <IconButton size="small" href={`mailto:${lead.email}`}>
                                <Email fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Button
                            variant={isSelected ? 'contained' : 'outlined'}
                            size="small"
                            onClick={(e) => {
                              e.stopPropagation();
                              onCustomerSelect(lead);
                            }}
                            startIcon={isSelected ? <Check /> : <Add />}
                          >
                            {isSelected ? 'Selected' : 'Select'}
                          </Button>
                        </Box>
                      </ListItemSecondaryAction>
                    </ListItem>
                    {index < filteredLeads.length - 1 && <Divider />}
                  </React.Fragment>
                );
              })}
            </List>
          </CardContent>
        </Card>
      )}

      {/* Selected Customer Summary (collapsible) */}
      {selectedCustomer && (
        <Accordion defaultExpanded={false} sx={{ mt: 2, border: '1px solid', borderColor: 'primary.main' }}>
          <AccordionSummary expandIcon={<ExpandMore />}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1 }}>
              <CheckCircle color="primary" sx={{ fontSize: 20 }} />
              <Typography variant="subtitle2" fontWeight={600}>
                {getCustomerDisplayName(selectedCustomer)} &mdash; {selectedCustomer.email || selectedCustomer.phone || ''}
              </Typography>
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            <Grid container spacing={3}>
              <Grid item xs={12} sm={6} md={3}>
                <Typography variant="body2" color="textSecondary" gutterBottom>
                  Name
                </Typography>
                <Typography variant="h6" fontWeight="medium">
                  {getCustomerDisplayName(selectedCustomer)}
                </Typography>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Typography variant="body2" color="textSecondary" gutterBottom>
                  Email
                </Typography>
                <Typography variant="h6" fontWeight="medium">
                  {selectedCustomer.email || '-'}
                </Typography>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Typography variant="body2" color="textSecondary" gutterBottom>
                  Phone
                </Typography>
                <Typography variant="h6" fontWeight="medium">
                  {formatPhoneNumber(selectedCustomer.phone) || '-'}
                </Typography>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Typography variant="body2" color="textSecondary" gutterBottom>
                  Lead came from
                </Typography>
                <Typography variant="h6" fontWeight="medium">
                  {selectedCustomer.source || selectedCustomer.leadSource || '-'}
                </Typography>
              </Grid>
              
              {/* Additional Customer Details */}
              {(selectedCustomer.score || selectedCustomer.priority || selectedCustomer.qualificationStatus || selectedCustomer.status) && (
                <>
                  {selectedCustomer.score && (
                    <Grid item xs={12} sm={6} md={3}>
                      <Typography variant="body2" color="textSecondary" gutterBottom>
                        Lead score
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography variant="h6" fontWeight="medium" color="success.main">
                          {selectedCustomer.score}
                        </Typography>
                        {selectedCustomer.scoreGrade && (
                          <Chip label={selectedCustomer.scoreGrade} size="small" color="success" />
                        )}
                      </Box>
                    </Grid>
                  )}
                  
                  {selectedCustomer.priority && (
                    <Grid item xs={12} sm={6} md={3}>
                      <Typography variant="body2" color="textSecondary" gutterBottom>
                        Priority
                      </Typography>
                      <Chip 
                        label={selectedCustomer.priority} 
                        color={
                          selectedCustomer.priority === 'Critical' ? 'error' : 
                          selectedCustomer.priority === 'High' ? 'warning' : 'default'
                        }
                        icon={<Star />}
                      />
                    </Grid>
                  )}
                  
                  {selectedCustomer.status && (
                    <Grid item xs={12} sm={6} md={3}>
                      <Typography variant="body2" color="textSecondary" gutterBottom>
                        Lead status
                      </Typography>
                      <Chip 
                        label={selectedCustomer.status} 
                        color={selectedCustomer.status === 'Booked' ? 'success' : 'primary'}
                        variant="outlined"
                      />
                    </Grid>
                  )}
                  
                  {selectedCustomer.project && (
                    <Grid item xs={12} sm={6} md={3}>
                      <Typography variant="body2" color="textSecondary" gutterBottom>
                        Interested in
                      </Typography>
                      <Typography variant="body1" fontWeight="medium">
                        {getProjectInfo(selectedCustomer.project._id || selectedCustomer.project, projects)?.name || 'Project not set'}
                      </Typography>
                      <Typography variant="caption" color="textSecondary">
                        {getProjectInfo(selectedCustomer.project._id || selectedCustomer.project, projects)?.location?.city || 'Location not set'}
                      </Typography>
                    </Grid>
                  )}
                  
                  {selectedCustomer.engagementMetrics && (
                    <Grid item xs={12}>
                      <Typography variant="body2" color="textSecondary" gutterBottom>
                        Contact
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                        <Chip 
                          label={`Replies to ${selectedCustomer.engagementMetrics.responseRate}% of messages`} 
                          size="small" 
                          color="info" 
                          variant="outlined"
                        />
                        <Chip 
                          label={`Prefers ${selectedCustomer.engagementMetrics.preferredContactMethod}`} 
                          size="small" 
                          color="primary" 
                          variant="outlined"
                        />
                        {selectedCustomer.followUpSchedule?.isOverdue && (
                          <Chip 
                            label={`Follow-up late by ${selectedCustomer.followUpSchedule.overdueBy} days`} 
                            size="small" 
                            color="error"
                          />
                        )}
                      </Box>
                    </Grid>
                  )}
                </>
              )}
            </Grid>
          </AccordionDetails>
        </Accordion>
      )}
    </Box>
  );
};

// ============================================================================
// ENHANCED COST SHEET COMPONENT
// ============================================================================

const EnhancedCostSheet = ({ 
  selectedUnit, 
  selectedCustomer, 
  costSheet,
  onGenerateCostSheet,
  discount,
  onDiscountChange,
  loading,
  projects 
}) => {
  const [activeTab, setActiveTab] = useState(0);
  const [costComponents, setCostComponents] = useState({});
  const [showAdvanced, setShowAdvanced] = useState(false);

  // FIXED: Get project using proper resolution
  const project = getUnitProject(selectedUnit, projects);

  // Initialize cost components
  useEffect(() => {
    if (selectedUnit && project) {
      initializeCostComponents();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUnit, project]);

  const initializeCostComponents = () => {
    const basePrice = selectedUnit.currentPrice || selectedUnit.basePrice || 0;
    const unitArea = selectedUnit.areaSqft || selectedUnit.builtupArea || selectedUnit.area || 1000;
    
    const components = {
      basePrice: {
        amount: basePrice,
        calculation: `${formatCurrency(basePrice / unitArea)}/sq ft × ${unitArea} sq ft`,
        editable: false,
      },
      premiumCharges: {
        amount: calculatePremiumCharges(selectedUnit, basePrice),
        calculation: 'Floor + Facing + Feature premiums',
        editable: true,
      },
      parkingCharges: {
        amount: selectedUnit.features?.hasParkingSlot ? 200000 : 0,
        calculation: selectedUnit.features?.hasParkingSlot ? '1 covered parking slot' : 'No parking included',
        editable: true,
      },
      clubMembership: {
        amount: 150000,
        calculation: 'One-time club membership fee',
        editable: true,
      },
      infrastructureDevelopment: {
        amount: Math.round(basePrice * 0.02),
        calculation: '2% of base price',
        editable: false,
      },
      powerBackup: {
        amount: unitArea * 50,
        calculation: `₹50/sq ft × ${unitArea} sq ft`,
        editable: true,
      },
      maintenanceDeposit: {
        amount: unitArea * 25,
        calculation: `₹25/sq ft × ${unitArea} sq ft (Refundable)`,
        editable: true,
      },
      legalCharges: {
        amount: Math.round(basePrice * 0.01),
        calculation: '1% of base price',
        editable: false,
      },
      registrationCharges: {
        amount: Math.round(basePrice * 0.01),
        calculation: '1% of base price (approx)',
        editable: false,
      },
    };

    // Calculate GST on applicable components
    const gstApplicableAmount = components.basePrice.amount + 
                               components.premiumCharges.amount + 
                               components.parkingCharges.amount;
    components.gst = {
      amount: Math.round(gstApplicableAmount * 0.05),
      calculation: `5% GST on applicable components (${formatCurrency(gstApplicableAmount)})`,
      editable: false,
    };

    setCostComponents(components);
  };

  const calculatePremiumCharges = (unit, basePrice) => {
    let premium = 0;
    const premiumBase = basePrice * 0.01; // 1% base for premium calculations

    // Floor premium
    const floorKey = unit.floor <= 1 ? 'ground' : 
                     unit.floor === 2 ? 'first' :
                     unit.floor === 3 ? 'second' :
                     unit.floor === 4 ? 'third' :
                     unit.floor === 5 ? 'fourth' :
                     unit.floor === 6 ? 'fifth' : 'above_fifth';
    premium += premiumBase * (PREMIUM_FACTORS.floor[floorKey] || 0);

    // Facing premium
    const facingKey = unit.facing?.toLowerCase() || 'east';
    premium += premiumBase * (PREMIUM_FACTORS.facing[facingKey] || 0);

    // Feature premiums
    if (unit.features?.isParkFacing) premium += premiumBase * PREMIUM_FACTORS.features.park_facing;
    if (unit.features?.isCornerUnit) premium += premiumBase * PREMIUM_FACTORS.features.corner_unit;

    return Math.round(premium);
  };

  const handleComponentChange = (componentId, newAmount) => {
    setCostComponents(prev => ({
      ...prev,
      [componentId]: {
        ...prev[componentId],
        amount: parseFloat(newAmount) || 0,
      }
    }));
  };

  const calculateTotals = () => {
    const subtotal = Object.values(costComponents).reduce((sum, comp) => sum + (comp.amount || 0), 0);
    
    let discountAmount = 0;
    if (discount.type === 'percentage') {
      discountAmount = subtotal * (discount.value / 100);
    } else {
      discountAmount = discount.value;
    }

    const total = subtotal - discountAmount;

    return {
      subtotal,
      discountAmount,
      total,
      components: costComponents,
    };
  };

  const totals = calculateTotals();

  const generateDetailedCostSheet = async () => {
    try {
      
      const costSheetData = {
        unitDetails: {
          unitId: selectedUnit._id,
          unitNumber: selectedUnit.unitNumber,
          project: project?.name || 'Project not set',
          area: selectedUnit.areaSqft || selectedUnit.builtupArea || selectedUnit.area,
          type: selectedUnit.unitType || selectedUnit.type,
          floor: selectedUnit.floor,
          facing: selectedUnit.facing,
        },
        costBreakdown: Object.entries(costComponents).map(([key, component]) => {
          const componentDef = COST_COMPONENTS.find(c => c.id === key);
          return {
            id: key,
            item: componentDef?.label || key,
            description: componentDef?.description,
            category: componentDef?.category,
            amount: component.amount,
            calculation: component.calculation,
            editable: component.editable,
          };
        }),
        discountDetails: {
          type: discount.type,
          value: discount.value,
          amount: totals.discountAmount,
        },
        totals: {
          subtotal: totals.subtotal,
          discountAmount: totals.discountAmount,
          finalAmount: totals.total,
        },
        generatedAt: new Date().toISOString(),
        generatedBy: selectedCustomer._id,
      };

      onGenerateCostSheet(costSheetData);
      
    } catch (error) {
      console.error('Error generating cost sheet:', error);
    }
  };

  if (!selectedUnit || !selectedCustomer) {
    return (
      <Alert severity="info" sx={{ mb: 3 }}>
        <Typography variant="h6">Finish the earlier steps first</Typography>
        <Typography variant="body2">
          Choose a flat and a buyer before making the cost sheet.
        </Typography>
      </Alert>
    );
  }

  return (
    <Box>
      {/* Cost Sheet Header */}
      <Card sx={{ mb: 3 }}>
        <CardHeader
          title="Cost sheet"
          subheader="Check each charge, then make the cost sheet"
          action={
            <Box sx={{ display: 'flex', gap: 1 }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={showAdvanced}
                    onChange={(e) => setShowAdvanced(e.target.checked)}
                  />
                }
                label="Edit amounts"
              />
              <Button
                variant="contained"
                startIcon={<Calculate />}
                onClick={generateDetailedCostSheet}
                disabled={loading}
                size="large"
              >
                {loading ? 'Making cost sheet...' : 'Make cost sheet'}
              </Button>
            </Box>
          }
        />
      </Card>

      {/* Cost Components Configuration */}
      <Grid container spacing={3}>
        {/* Unit & Customer Summary */}
        <Grid item xs={12} md={4}>
          <Card>
            <CardHeader title="Flat and buyer" />
            <CardContent>
              <Stack spacing={2}>
                <Box>
                  <Typography variant="body2" color="textSecondary">Flat</Typography>
                  <Typography variant="h6">{selectedUnit.unitNumber}</Typography>
                  <Typography variant="caption">{project?.name || 'Project not set'}</Typography>
                </Box>
                <Box>
                  <Typography variant="body2" color="textSecondary">Type</Typography>
                  <Typography variant="body1">{selectedUnit.unitType || selectedUnit.type}</Typography>
                  <Typography variant="caption">
                    {selectedUnit.areaSqft || selectedUnit.area} sq ft • Floor {selectedUnit.floor} • {selectedUnit.facing}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="body2" color="textSecondary">Buyer</Typography>
                  <Typography variant="body1">
                    {`${selectedCustomer.firstName || ''} ${selectedCustomer.lastName || ''}`.trim()}
                  </Typography>
                  <Typography variant="caption">{selectedCustomer.email}</Typography>
                </Box>
                <Divider />
                <Box sx={{ bgcolor: 'primary.50', p: 2, borderRadius: 1 }}>
                  <Typography variant="body2" color="textSecondary">Total amount</Typography>
                  <Typography variant="h5" color="primary" fontWeight="bold">
                    {formatCurrency(totals.total)}
                  </Typography>
                  {totals.discountAmount > 0 && (
                    <Typography variant="caption" color="success.main">
                      Discount: {formatCurrency(totals.discountAmount)}
                    </Typography>
                  )}
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        {/* Cost Components */}
        <Grid item xs={12} md={8}>
          <Card>
            <CardHeader 
              title="Charges" 
              action={
                <Tabs value={activeTab} onChange={(e, v) => setActiveTab(v)}>
                  <Tab label="By group" />
                  <Tab label="All charges" />
                </Tabs>
              }
            />
            <CardContent>
              {/* Component Categories */}
              {activeTab === 0 && (
                <Box>
                  {['primary', 'amenities', 'development', 'utilities', 'deposits', 'legal', 'taxes'].map(category => (
                    <Accordion key={category}>
                      <AccordionSummary expandIcon={<ExpandMore />}>
                        <Typography variant="subtitle1" sx={{ textTransform: 'capitalize' }}>
                          {category.replace(/([A-Z])/g, ' $1')} Components
                        </Typography>
                        <Typography variant="body2" color="textSecondary" sx={{ ml: 2 }}>
                          {formatCurrency(
                            Object.entries(costComponents)
                              .filter(([key]) => COST_COMPONENTS.find(c => c.id === key)?.category === category)
                              .reduce((sum, [, comp]) => sum + (comp.amount || 0), 0)
                          )}
                        </Typography>
                      </AccordionSummary>
                      <AccordionDetails>
                        <Stack spacing={2}>
                          {COST_COMPONENTS
                            .filter(comp => comp.category === category)
                            .map(componentDef => {
                              const component = costComponents[componentDef.id];
                              if (!component) return null;

                              return (
                                <Box key={componentDef.id}>
                                  <Grid container spacing={2} alignItems="center">
                                    <Grid item xs={12} sm={6}>
                                      <Typography variant="body2" fontWeight="medium">
                                        {componentDef.label}
                                      </Typography>
                                      <Typography variant="caption" color="textSecondary">
                                        {componentDef.description}
                                      </Typography>
                                    </Grid>
                                    <Grid item xs={12} sm={3}>
                                      <TextField
                                        fullWidth
                                        size="small"
                                        type="number"
                                        value={component.amount}
                                        onChange={(e) => handleComponentChange(componentDef.id, e.target.value)}
                                        disabled={!component.editable || !showAdvanced}
                                        InputProps={{
                                          startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                                        }}
                                      />
                                    </Grid>
                                    <Grid item xs={12} sm={3}>
                                      <Typography variant="caption" color="textSecondary">
                                        {component.calculation}
                                      </Typography>
                                    </Grid>
                                  </Grid>
                                  <Divider sx={{ mt: 1 }} />
                                </Box>
                              );
                            })}
                        </Stack>
                      </AccordionDetails>
                    </Accordion>
                  ))}
                </Box>
              )}

              {/* All Components List */}
              {activeTab === 1 && (
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>Charge</TableCell>
                        <TableCell>Amount</TableCell>
                        <TableCell>How it is worked out</TableCell>
                        <TableCell>Group</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {Object.entries(costComponents).map(([key, component]) => {
                        const componentDef = COST_COMPONENTS.find(c => c.id === key);
                        return (
                          <TableRow key={key}>
                            <TableCell>
                              <Typography variant="body2" fontWeight="medium">
                                {componentDef?.label}
                              </Typography>
                              <Typography variant="caption" color="textSecondary">
                                {componentDef?.description}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              <TextField
                                size="small"
                                type="number"
                                value={component.amount}
                                onChange={(e) => handleComponentChange(key, e.target.value)}
                                disabled={!component.editable || !showAdvanced}
                                InputProps={{
                                  startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                                }}
                              />
                            </TableCell>
                            <TableCell>
                              <Typography variant="caption" color="textSecondary">
                                {component.calculation}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              <Chip 
                                label={componentDef?.category} 
                                size="small" 
                                variant="outlined"
                                sx={{ textTransform: 'capitalize' }}
                              />
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Discount Configuration */}
        <Grid item xs={12}>
          <Card>
            <CardHeader title="Discount" />
            <CardContent>
              <Grid container spacing={3}>
                <Grid item xs={12} md={3}>
                  <FormControl fullWidth>
                    <InputLabel>Discount type</InputLabel>
                    <Select
                      value={discount.type}
                      label="Discount type"
                      onChange={(e) => onDiscountChange(e.target.value, discount.value)}
                    >
                      <MenuItem value="percentage">Percentage (%)</MenuItem>
                      <MenuItem value="amount">Fixed amount (₹)</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} md={3}>
                  <TextField
                    fullWidth
                    label="Discount"
                    type="number"
                    value={discount.value}
                    onChange={(e) => onDiscountChange(discount.type, e.target.value)}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          {discount.type === 'percentage' ? '%' : '₹'}
                        </InputAdornment>
                      ),
                    }}
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Box sx={{ bgcolor: 'success.50', p: 2, borderRadius: 1 }}>
                    <Typography variant="body2" color="textSecondary">Discount amount</Typography>
                    <Typography variant="h6" color="success.main" fontWeight="bold">
                      {formatCurrency(totals.discountAmount)}
                    </Typography>
                    <Typography variant="caption">
                      Buyer saves {formatPercentage((totals.discountAmount / totals.subtotal) * 100)} on total
                    </Typography>
                  </Box>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Generated Cost Sheet Display */}
      {costSheet && (
        <Card sx={{ mt: 3 }}>
          <CardHeader
            title="Cost sheet"
            subheader={`Made on ${formatDate(new Date())}`}
          />
          <CardContent>
            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Charge</TableCell>
                    <TableCell>Description</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell align="center">Group</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {costSheet.costBreakdown?.map((item, index) => (
                    <TableRow key={index}>
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium">
                          {item.item}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="textSecondary">
                          {item.description}
                        </Typography>
                        {item.calculation && (
                          <Typography variant="caption" display="block" color="textSecondary">
                            {item.calculation}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" fontWeight="medium">
                          {formatCurrency(item.amount)}
                        </Typography>
                      </TableCell>
                      <TableCell align="center">
                        <Chip 
                          label={item.category} 
                          size="small" 
                          variant="outlined"
                          sx={{ textTransform: 'capitalize' }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                  
                  {/* Subtotal */}
                  <TableRow sx={{ bgcolor: 'grey.50' }}>
                    <TableCell colSpan={2}>
                      <Typography variant="body1" fontWeight="bold">Subtotal</Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body1" fontWeight="bold">
                        {formatCurrency(costSheet.totals?.subtotal)}
                      </Typography>
                    </TableCell>
                    <TableCell />
                  </TableRow>

                  {/* Discount */}
                  {costSheet.discountDetails?.amount > 0 && (
                    <TableRow>
                      <TableCell colSpan={2}>
                        <Typography variant="body1" fontWeight="medium" color="success.main">
                          Discount ({costSheet.discountDetails.type === 'percentage' ? 
                            `${costSheet.discountDetails.value}%` : 
                            'fixed amount'})
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body1" fontWeight="medium" color="success.main">
                          -{formatCurrency(costSheet.discountDetails.amount)}
                        </Typography>
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  )}

                  {/* Final Total */}
                  <TableRow sx={{ bgcolor: 'primary.50' }}>
                    <TableCell colSpan={2}>
                      <Typography variant="h6" fontWeight="bold">Total to pay</Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="h6" fontWeight="bold" color="primary">
                        {formatCurrency(costSheet.totals?.finalAmount)}
                      </Typography>
                    </TableCell>
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}
    </Box>
  );
};

// ============================================================================
// FIXED PAYMENT PLAN SELECTION COMPONENT
// ============================================================================

const PaymentPlanSelection = ({ 
  selectedUnit, 
  selectedCustomer, 
  costSheet,
  selectedPaymentPlan,
  onPaymentPlanSelect,
  paymentSchedule,
  onGenerateSchedule,
  loading,
  projects 
}) => {
  const [paymentTemplates, setPaymentTemplates] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [showCustomPlan, setShowCustomPlan] = useState(false);
  const [savingCustomPlan, setSavingCustomPlan] = useState(false);
  const [customPlanError, setCustomPlanError] = useState('');
  const [customForm, setCustomForm] = useState(() => ({
    name: 'Construction-Linked Plan (10-20-70)',
    description: '10% booking · 20% within 60 days · 70% across construction milestones',
    planType: 'construction_linked',
    gracePeriodDays: 7,
    lateFeeRate: 0,
    // Note: backend installmentSchema requires `description` (not `name`).
    installments: [
      { installmentNumber: 1, description: 'Booking',           percentage: 10, dueAfterDays: 0,   milestoneType: 'booking',      milestoneDescription: 'On booking' },
      { installmentNumber: 2, description: 'Within 60 days',    percentage: 20, dueAfterDays: 60,  milestoneType: 'time_based',   milestoneDescription: '60 days from booking' },
      { installmentNumber: 3, description: 'Slab — Floor 10',   percentage: 25, dueAfterDays: 180, milestoneType: 'construction', milestoneDescription: 'Slab casting — floor 10' },
      { installmentNumber: 4, description: 'Slab — Floor 20',   percentage: 25, dueAfterDays: 360, milestoneType: 'construction', milestoneDescription: 'Slab casting — floor 20' },
      { installmentNumber: 5, description: 'On Possession',     percentage: 20, dueAfterDays: 720, milestoneType: 'possession',   milestoneDescription: 'On possession' },
    ],
  }));

  const totalCustomPct = customForm.installments.reduce((s, i) => s + (parseFloat(i.percentage) || 0), 0);
  const canSaveCustom = customForm.name.trim() && Math.abs(totalCustomPct - 100) < 0.01 && !savingCustomPlan;

  const updateInstallment = (idx, field, value) => {
    setCustomForm((f) => ({
      ...f,
      installments: f.installments.map((inst, i) => (i === idx ? { ...inst, [field]: value } : inst)),
    }));
  };

  const addInstallment = () => {
    setCustomForm((f) => ({
      ...f,
      installments: [
        ...f.installments,
        {
          installmentNumber: f.installments.length + 1,
          description: `Instalment ${f.installments.length + 1}`,
          percentage: 0,
          dueAfterDays: 0,
          milestoneType: 'time_based',
          milestoneDescription: '',
        },
      ],
    }));
  };

  const removeInstallment = (idx) => {
    setCustomForm((f) => ({
      ...f,
      installments: f.installments
        .filter((_, i) => i !== idx)
        .map((inst, i) => ({ ...inst, installmentNumber: i + 1 })),
    }));
  };

  const handleSaveCustomPlan = async () => {
    setCustomPlanError('');
    const projectId = project?._id;
    if (!projectId) {
      setCustomPlanError('We could not find the project. Choose the flat again.');
      return;
    }
    try {
      setSavingCustomPlan(true);
      await projectPaymentAPI.createPaymentPlanTemplate(projectId, customForm);
      // Refresh templates from API
      const resp = await projectPaymentAPI.getPaymentPlanTemplates(projectId);
      const templates = (resp.data?.data || resp.data || []).filter((t) => t.isActive);
      setPaymentTemplates(templates);
      // Auto-select the newly created template (it'll be the most recently added active one)
      const newest = templates.find((t) => t.name === customForm.name) || templates[templates.length - 1];
      if (newest) onPaymentPlanSelect(newest);
      setShowCustomPlan(false);
    } catch (err) {
      console.error('Failed to create custom payment plan:', err);
      setCustomPlanError(serverReason(err, 'We could not save this payment plan. Check the details and try again.'));
    } finally {
      setSavingCustomPlan(false);
    }
  };

  // FIXED: Get project using proper resolution
  const project = getUnitProject(selectedUnit, projects);

  // FIXED: Use activePaymentTemplates from project data instead of API call
  useEffect(() => {
    if (selectedUnit && project) {
      console.log('🔄 Loading payment templates for project:', project.name, 'ID:', project._id);
      loadPaymentTemplates();
    } else {
      console.log('⚠️ Cannot load payment templates - missing unit or project:', {
        hasUnit: !!selectedUnit,
        hasProject: !!project,
        unitProject: selectedUnit?.project,
        resolvedProject: project?.name
      });
      setPaymentTemplates([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUnit, project]);

  const loadPaymentTemplates = async () => {
    try {
      setTemplatesLoading(true);
      
      console.log('🔄 Loading payment templates for:', {
        unitId: selectedUnit._id,
        unitNumber: selectedUnit.unitNumber,
        projectId: project?._id,
        projectName: project?.name,
        projectHasTemplates: project?.activePaymentTemplates?.length > 0
      });
      
      // FIXED: Use activePaymentTemplates from project data
      if (project && project.activePaymentTemplates && project.activePaymentTemplates.length > 0) {
        console.log('✅ Using activePaymentTemplates from project:', project.activePaymentTemplates);
        const activeTemplates = project.activePaymentTemplates.filter(t => t.isActive !== false);
        setPaymentTemplates(activeTemplates);
      } else {
        console.log('⚠️ No activePaymentTemplates in project data, trying API fallback...');
        // Fallback: Try to fetch from API if not available in project data
        try {
          // FIXED: Extract proper project ID string
          const projectId = selectedUnit.project?._id || selectedUnit.project;
          if (!projectId) {
            console.error('❌ No project ID found for unit:', selectedUnit);
            setPaymentTemplates([]);
            return;
          }
          
          console.log('🌐 Fetching payment templates via API for project ID:', projectId);
          const response = await projectPaymentAPI.getPaymentPlanTemplates(projectId);
          const templates = response.data?.data || response.data || [];
          const activeTemplates = templates.filter(t => t.isActive);
          console.log('📦 API returned templates:', activeTemplates);
          setPaymentTemplates(activeTemplates);
        } catch (apiError) {
          console.error('❌ API fetch failed:', apiError);
          setPaymentTemplates([]);
        }
      }
    } catch (error) {
      console.error('❌ Error loading payment templates:', error);
      setPaymentTemplates([]);
    } finally {
      setTemplatesLoading(false);
    }
  };

  const handleTemplateSelect = async (template) => {
    try {
      onPaymentPlanSelect(template);
      
      // Generate payment schedule based on template and cost sheet
      const schedule = generatePaymentSchedule(template, costSheet);
      onGenerateSchedule(schedule);
      
    } catch (error) {
      console.error('Error selecting payment template:', error);
    }
  };

  const generatePaymentSchedule = (template, costSheet) => {
    if (!template || !costSheet) return [];

    const totalAmount = costSheet.totals?.finalAmount || costSheet.finalPayableAmount || 0;
    const startDate = new Date();

    return template.installments.map((installment, index) => {
      const amount = Math.round((totalAmount * installment.percentage) / 100);
      const dueDate = new Date(startDate);
      dueDate.setDate(dueDate.getDate() + (installment.dueAfterDays || 0));

      return {
        installmentNumber: installment.installmentNumber,
        description: installment.description,
        percentage: installment.percentage,
        amount: amount,
        dueDate: dueDate,
        milestoneType: installment.milestoneType,
        status: 'pending',
        isOptional: installment.isOptional || false,
      };
    });
  };

  if (!selectedUnit || !selectedCustomer || !costSheet) {
    return (
      <Alert severity="info" sx={{ mb: 3 }}>
        <Typography variant="h6">Finish the earlier steps first</Typography>
        <Typography variant="body2">
          Choose a flat and a buyer, and make the cost sheet, before choosing a payment plan.
        </Typography>
      </Alert>
    );
  }

  if (templatesLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress size={60} />
        <Box sx={{ ml: 2 }}>
          <Typography variant="h6">Loading payment plans...</Typography>
          <Typography variant="body2" color="textSecondary">
            Getting the payment plans for this project
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box>
      {/* Payment Plan Header */}
      <Card sx={{ mb: 3 }}>
        <CardHeader
          title="Choose a payment plan"
          subheader={`Pick how the buyer will pay for ${project?.name || 'this project'}`}
          action={
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <Typography variant="body2" color="textSecondary">
                Project: {project?.name || 'Project not set'}
              </Typography>
              <Typography variant="h6" color="primary">
                Total: {formatCurrency(costSheet.totals?.finalAmount || costSheet.finalPayableAmount)}
              </Typography>
            </Box>
          }
        />
      </Card>

      <Grid container spacing={3}>
        {/* Available Payment Templates */}
        <Grid item xs={12} md={8}>
          <Card>
            <CardHeader 
              title={`Payment plans (${paymentTemplates.length})`}
              subheader={`For ${project?.name || 'this project'}`}
              action={
                <Button
                  variant="outlined"
                  startIcon={<Add />}
                  onClick={() => setShowCustomPlan(true)}
                >
                  New payment plan
                </Button>
              }
            />
            <CardContent>
              {paymentTemplates.length === 0 ? (
                <Alert severity="warning">
                  <Typography variant="h6">No payment plan set up yet</Typography>
                  <Typography variant="body2" sx={{ mb: 2 }}>
                    {project?.name || 'This project'} has no payment plan yet. You need one to
                    finish this booking. Add one on the Payment plans screen, or make a plan
                    here.
                  </Typography>

                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    <Button
                      variant="contained"
                      component="a"
                      href="/sales/payment-plans"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open Payment plans
                    </Button>
                    <Button
                      variant="outlined"
                      startIcon={<Add />}
                      onClick={() => setShowCustomPlan(true)}
                    >
                      New payment plan
                    </Button>
                  </Box>
                </Alert>
              ) : (
                <Grid container spacing={2}>
                  {paymentTemplates.map((template) => {
                    const isSelected = selectedPaymentPlan?._id === template._id;
                    
                    return (
                      <Grid item xs={12} sm={6} md={4} key={template._id}>
                        <Card 
                          variant="outlined"
                          sx={{ 
                            cursor: 'pointer',
                            border: isSelected ? '2px solid' : '1px solid',
                            borderColor: isSelected ? 'primary.main' : 'divider',
                            '&:hover': { borderColor: 'primary.main' }
                          }}
                          onClick={() => handleTemplateSelect(template)}
                        >
                          <CardHeader
                            title={template.name}
                            subheader={template.planType?.replace('_', ' ')}
                            avatar={
                              <Avatar sx={{ bgcolor: isSelected ? 'primary.main' : 'grey.400' }}>
                                {isSelected ? <Check /> : <Payment />}
                              </Avatar>
                            }
                          />
                          <CardContent>
                            <Typography variant="body2" color="textSecondary" gutterBottom>
                              {template.description || 'Payment in instalments'}
                            </Typography>
                            
                            <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
                              <Chip 
                                label={`${template.installments?.length || 0} instalments`} 
                                size="small" 
                                variant="outlined"
                              />
                              <Chip 
                                label={`${template.gracePeriodDays || 0} extra days allowed`} 
                                size="small" 
                                variant="outlined"
                              />
                            </Stack>

                            <Typography variant="caption" color="textSecondary" gutterBottom>
                              First instalments:
                            </Typography>
                            {template.installments?.slice(0, 3).map((installment, index) => (
                              <Box key={index} sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                                <Typography variant="caption" noWrap sx={{ maxWidth: '60%' }}>
                                  {installment.description}
                                </Typography>
                                <Typography variant="caption" fontWeight="medium">
                                  {formatPercentage(installment.percentage)}
                                </Typography>
                              </Box>
                            ))}
                            {(template.installments?.length || 0) > 3 && (
                              <Typography variant="caption" color="textSecondary">
                                +{(template.installments?.length || 0) - 3} more
                              </Typography>
                            )}

                            <Button
                              variant={isSelected ? 'contained' : 'outlined'}
                              fullWidth
                              sx={{ mt: 2 }}
                              startIcon={isSelected ? <Check /> : <Add />}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTemplateSelect(template);
                              }}
                            >
                              {isSelected ? 'Selected' : 'Use this plan'}
                            </Button>
                          </CardContent>
                        </Card>
                      </Grid>
                    );
                  })}
                </Grid>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Payment Plan Summary */}
        <Grid item xs={12} md={4}>
          <Card>
            <CardHeader 
              title="Payment summary"
              avatar={
                <Avatar sx={{ bgcolor: 'success.main' }}>
                  <Assessment />
                </Avatar>
              }
            />
            <CardContent>
              {selectedPaymentPlan ? (
                <Stack spacing={2}>
                  <Box>
                    <Typography variant="body2" color="textSecondary">Chosen plan</Typography>
                    <Typography variant="h6" fontWeight="bold">
                      {selectedPaymentPlan.name}
                    </Typography>
                    <Typography variant="caption" color="textSecondary">
                      {selectedPaymentPlan.planType?.replace('_', ' ')}
                    </Typography>
                  </Box>

                  <Divider />

                  <Box>
                    <Typography variant="body2" color="textSecondary">Plan details</Typography>
                    <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                      <Chip 
                        label={`${selectedPaymentPlan.installments?.length} instalments`} 
                        size="small" 
                        color="primary"
                      />
                      <Chip 
                        label={`${selectedPaymentPlan.gracePeriodDays} extra days allowed`} 
                        size="small" 
                        color="info"
                      />
                    </Stack>
                    {selectedPaymentPlan.lateFeeRate > 0 && (
                      <Typography variant="caption" color="warning.main" display="block" sx={{ mt: 1 }}>
                        Late fee: {formatPercentage(selectedPaymentPlan.lateFeeRate)} per month
                      </Typography>
                    )}
                  </Box>

                  <Divider />

                  <Box>
                    <Typography variant="body2" color="textSecondary" gutterBottom>Total amount</Typography>
                    <Typography variant="h5" color="primary" fontWeight="bold">
                      {formatCurrency(costSheet.totals?.finalAmount || costSheet.finalPayableAmount)}
                    </Typography>
                  </Box>

                  {paymentSchedule && paymentSchedule.length > 0 && (
                    <>
                      <Divider />
                      <Box>
                        <Typography variant="body2" color="textSecondary" gutterBottom>
                          First payment due
                        </Typography>
                        <Typography variant="h6" color="warning.main" fontWeight="bold">
                          {formatCurrency(paymentSchedule[0]?.amount)}
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          {paymentSchedule[0]?.description} - {formatDate(paymentSchedule[0]?.dueDate)}
                        </Typography>
                      </Box>
                    </>
                  )}
                </Stack>
              ) : (
                <Box sx={{ textAlign: 'center', py: 3 }}>
                  <Payment sx={{ fontSize: 48, color: 'grey.400', mb: 2 }} />
                  <Typography variant="body1" color="textSecondary">
                    Choose a payment plan to see the details
                  </Typography>
                  {paymentTemplates.length === 0 && (
                    <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
                      No payment plans yet for {project?.name || 'this project'}
                    </Typography>
                  )}
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Payment Schedule */}
        {paymentSchedule && paymentSchedule.length > 0 && (
          <Grid item xs={12}>
            <Card>
              <CardHeader 
                title="Payment schedule"
                subheader="Each instalment and when it is due"
              />
              <CardContent>
                <TableContainer component={Paper} variant="outlined">
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>#</TableCell>
                        <TableCell>Description</TableCell>
                        <TableCell>Due on</TableCell>
                        <TableCell align="right">Share</TableCell>
                        <TableCell align="right">Amount</TableCell>
                        <TableCell>Due date</TableCell>
                        <TableCell>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {paymentSchedule.map((installment, index) => (
                        <TableRow key={index}>
                          <TableCell>
                            <Typography variant="body2" fontWeight="medium">
                              #{installment.installmentNumber}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">
                              {installment.description}
                            </Typography>
                            {installment.isOptional && (
                              <Chip label="Optional" size="small" color="info" sx={{ mt: 0.5 }} />
                            )}
                          </TableCell>
                          <TableCell>
                            <Chip 
                              label={installment.milestoneType?.replace('_', ' ')} 
                              size="small" 
                              variant="outlined"
                              sx={{ textTransform: 'capitalize' }}
                            />
                          </TableCell>
                          <TableCell align="right">
                            <Typography variant="body2" fontWeight="medium">
                              {formatPercentage(installment.percentage)}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">
                            <Typography variant="body2" fontWeight="bold" color="primary">
                              {formatCurrency(installment.amount)}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">
                              {formatDate(installment.dueDate)}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip 
                              label={installment.status} 
                              size="small" 
                              color="default"
                              sx={{ textTransform: 'capitalize' }}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                      
                      {/* Total Row */}
                      <TableRow sx={{ bgcolor: 'primary.50' }}>
                        <TableCell colSpan={3} align="right">
                          <Typography variant="h6" fontWeight="bold">Total</Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="h6" fontWeight="bold">100%</Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="h6" fontWeight="bold" color="primary">
                            {formatCurrency(paymentSchedule.reduce((sum, inst) => sum + inst.amount, 0))}
                          </Typography>
                        </TableCell>
                        <TableCell colSpan={2}></TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          </Grid>
        )}
      </Grid>

      {/* ────────────────────────────────────────────────────────────────
          Custom Payment Plan dialog — wired to the previously dead
          "Create Custom Plan" button. POSTs to
          /api/projects/:id/payment-templates, refreshes the list,
          auto-selects the new template.
      ──────────────────────────────────────────────────────────────── */}
      <Dialog open={showCustomPlan} onClose={() => setShowCustomPlan(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ pb: 1 }}>
          New payment plan
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            For {project?.name || 'this project'}. You can use it again and edit it later on the Payment plans screen.
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          {customPlanError && (
            <Alert severity="error" sx={{ mb: 2 }}>{customPlanError}</Alert>
          )}

          <Grid container spacing={2}>
            <Grid item xs={12} md={7}>
              <TextField
                label="Plan name"
                fullWidth
                size="small"
                value={customForm.name}
                onChange={(e) => setCustomForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </Grid>
            <Grid item xs={12} md={5}>
              <FormControl fullWidth size="small">
                <InputLabel>Plan type</InputLabel>
                <Select
                  label="Plan type"
                  value={customForm.planType}
                  onChange={(e) => setCustomForm((f) => ({ ...f, planType: e.target.value }))}
                >
                  <MenuItem value="construction_linked">Linked to construction</MenuItem>
                  <MenuItem value="time_based">By date</MenuItem>
                  <MenuItem value="milestone_based">By stage of work</MenuItem>
                  <MenuItem value="custom">Custom</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Description (optional)"
                fullWidth
                size="small"
                value={customForm.description}
                onChange={(e) => setCustomForm((f) => ({ ...f, description: e.target.value }))}
              />
            </Grid>
            <Grid item xs={6} md={3}>
              <TextField
                label="Extra days allowed"
                type="number"
                fullWidth
                size="small"
                value={customForm.gracePeriodDays}
                onChange={(e) =>
                  setCustomForm((f) => ({ ...f, gracePeriodDays: parseInt(e.target.value, 10) || 0 }))
                }
              />
            </Grid>
            <Grid item xs={6} md={3}>
              <TextField
                label="Late fee (% per month)"
                type="number"
                fullWidth
                size="small"
                value={customForm.lateFeeRate}
                onChange={(e) =>
                  setCustomForm((f) => ({ ...f, lateFeeRate: parseFloat(e.target.value) || 0 }))
                }
              />
            </Grid>

            <Grid item xs={12}>
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  mt: 1,
                  mb: 1.5,
                }}
              >
                <Typography variant="subtitle1" fontWeight={600}>
                  Instalments
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Chip
                    label={`Total: ${totalCustomPct.toFixed(1)}%`}
                    color={Math.abs(totalCustomPct - 100) < 0.01 ? 'success' : 'error'}
                    size="small"
                    variant={Math.abs(totalCustomPct - 100) < 0.01 ? 'filled' : 'outlined'}
                  />
                  <Button size="small" variant="outlined" startIcon={<Add />} onClick={addInstallment}>
                    Add instalment
                  </Button>
                </Box>
              </Box>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell width={40}>#</TableCell>
                      <TableCell>Name</TableCell>
                      <TableCell width={90}>%</TableCell>
                      <TableCell width={110}>Days after booking</TableCell>
                      <TableCell width={170}>Type</TableCell>
                      <TableCell width={40} />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {customForm.installments.map((inst, idx) => (
                      <TableRow key={idx}>
                        <TableCell>{inst.installmentNumber}</TableCell>
                        <TableCell>
                          <TextField
                            size="small"
                            fullWidth
                            value={inst.description}
                            onChange={(e) => updateInstallment(idx, 'description', e.target.value)}
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            size="small"
                            type="number"
                            value={inst.percentage}
                            onChange={(e) =>
                              updateInstallment(idx, 'percentage', parseFloat(e.target.value) || 0)
                            }
                            inputProps={{ step: 0.5, min: 0, max: 100 }}
                          />
                        </TableCell>
                        <TableCell>
                          <TextField
                            size="small"
                            type="number"
                            value={inst.dueAfterDays}
                            onChange={(e) =>
                              updateInstallment(idx, 'dueAfterDays', parseInt(e.target.value, 10) || 0)
                            }
                            inputProps={{ step: 30, min: 0 }}
                          />
                        </TableCell>
                        <TableCell>
                          <FormControl size="small" fullWidth>
                            <Select
                              value={inst.milestoneType}
                              onChange={(e) => updateInstallment(idx, 'milestoneType', e.target.value)}
                            >
                              <MenuItem value="booking">Booking</MenuItem>
                              <MenuItem value="time_based">By date</MenuItem>
                              <MenuItem value="construction">Construction</MenuItem>
                              <MenuItem value="possession">Possession</MenuItem>
                              <MenuItem value="custom">Custom</MenuItem>
                            </Select>
                          </FormControl>
                        </TableCell>
                        <TableCell>
                          <Tooltip title="Remove">
                            <span>
                              <IconButton
                                size="small"
                                onClick={() => removeInstallment(idx)}
                                disabled={customForm.installments.length <= 1}
                              >
                                <DeleteOutline fontSize="small" />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              {Math.abs(totalCustomPct - 100) >= 0.01 && (
                <Typography variant="caption" color="error" sx={{ mt: 1, display: 'block' }}>
                  The percentages must add up to exactly 100%.
                </Typography>
              )}
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setShowCustomPlan(false)} disabled={savingCustomPlan}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleSaveCustomPlan}
            disabled={!canSaveCustom}
            startIcon={savingCustomPlan ? <CircularProgress size={16} color="inherit" /> : <Save />}
          >
            {savingCustomPlan ? 'Saving…' : 'Save and use this plan'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

// ============================================================================
// ENHANCED REVIEW AND BOOK COMPONENT
// ============================================================================

const EnhancedReviewAndBook = ({ 
  selectedUnit, 
  selectedCustomer, 
  costSheet,
  selectedPaymentPlan,
  paymentSchedule,
  onCreateSale,
  loading,
  projects 
}) => {
  const [activeTab, setActiveTab] = useState(0);

  if (!selectedUnit || !selectedCustomer || !costSheet || !selectedPaymentPlan) {
    return (
      <Alert severity="warning" sx={{ mb: 3 }}>
        <Typography variant="h6">Finish the earlier steps first</Typography>
        <Typography variant="body2">
          Before you check the booking, do these:
        </Typography>
        <Box component="ul" sx={{ mt: 1, mb: 0 }}>
          <li>Choose a flat</li>
          <li>Choose a buyer</li>
          <li>Make the cost sheet</li>
          <li>Choose a payment plan</li>
        </Box>
      </Alert>
    );
  }

  // FIXED: Get project using proper resolution
  const project = getUnitProject(selectedUnit, projects);
  const customerName = `${selectedCustomer.firstName || ''} ${selectedCustomer.lastName || ''}`.trim();

  const TabPanel = ({ children, value, index }) => (
    <div hidden={value !== index}>
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );

  return (
    <Box>
      {/* Sale Summary Header */}
      <Card sx={{ mb: 3, background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', color: 'white' }}>
        <CardContent sx={{ p: 4 }}>
          <Box sx={{ textAlign: 'center' }}>
            <Typography variant="h4" fontWeight="bold" gutterBottom>
              Booking summary
            </Typography>
            <Typography variant="h5" sx={{ mb: 2 }}>
              {formatCurrency(costSheet.totals?.finalAmount || costSheet.finalPayableAmount)}
            </Typography>
            <Typography variant="body1" sx={{ opacity: 0.9 }}>
              {customerName} • {selectedUnit.unitNumber} • {project?.name || 'Project not set'}
            </Typography>
            <Typography variant="body2" sx={{ opacity: 0.8, mt: 1 }}>
              Payment plan: {selectedPaymentPlan.name} • {paymentSchedule?.length} instalments
            </Typography>
          </Box>
        </CardContent>
      </Card>

      {/* Tabbed Review Content */}
      <Card>
        <CardHeader
          title="Check the booking"
          subheader="Check every detail before you save"
        />
        <CardContent>
          <Tabs value={activeTab} onChange={(e, v) => setActiveTab(v)} variant="fullWidth">
            <Tab label="Flat" icon={<Home />} />
            <Tab label="Buyer" icon={<Person />} />
            <Tab label="Cost sheet" icon={<Receipt />} />
            <Tab label="Payment schedule" icon={<Payment />} />
          </Tabs>

          {/* Property Details Tab */}
          <TabPanel value={activeTab} index={0}>
            <Grid container spacing={3}>
              <Grid item xs={12} md={6}>
                <Paper sx={{ p: 3 }}>
                  <Typography variant="h6" gutterBottom>Project</Typography>
                  <Stack spacing={2}>
                    <Box>
                      <Typography variant="body2" color="textSecondary">Project name</Typography>
                      <Typography variant="h6">{project?.name || 'Project not set'}</Typography>
                    </Box>
                    <Box>
                      <Typography variant="body2" color="textSecondary">Location</Typography>
                      <Typography variant="body1">
                        {project?.location?.city || 'City not set'}, {project?.location?.state || project?.location?.area || 'Location not set'}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="body2" color="textSecondary">Project type</Typography>
                      <Chip label={project?.type || 'Type not set'} color="primary" />
                    </Box>
                  </Stack>
                </Paper>
              </Grid>
              
              <Grid item xs={12} md={6}>
                <Paper sx={{ p: 3 }}>
                  <Typography variant="h6" gutterBottom>Flat</Typography>
                  <Stack spacing={2}>
                    <Box>
                      <Typography variant="body2" color="textSecondary">Flat no.</Typography>
                      <Typography variant="h6">{selectedUnit.unitNumber}</Typography>
                    </Box>
                    <Box>
                      <Typography variant="body2" color="textSecondary">Type</Typography>
                      <Typography variant="body1">{selectedUnit.unitType || selectedUnit.type}</Typography>
                      <Typography variant="caption">
                        {selectedUnit.specifications?.bedrooms || '-'} bed • {selectedUnit.specifications?.bathrooms || '-'} bath
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="body2" color="textSecondary">Area and floor</Typography>
                      <Typography variant="body1">
                        {selectedUnit.areaSqft || selectedUnit.area || '-'} sq ft • Floor {selectedUnit.floor}
                      </Typography>
                      <Typography variant="caption">{selectedUnit.facing} facing</Typography>
                    </Box>
                    {selectedUnit.features && Object.values(selectedUnit.features).some(Boolean) && (
                      <Box>
                        <Typography variant="body2" color="textSecondary">Features</Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
                          {selectedUnit.features.isParkFacing && <Chip label="Park facing" size="small" color="success" />}
                          {selectedUnit.features.isCornerUnit && <Chip label="Corner flat" size="small" color="info" />}
                          {selectedUnit.features.hasBalcony && <Chip label="Balcony" size="small" color="primary" />}
                          {selectedUnit.features.hasParkingSlot && <Chip label="Parking" size="small" color="success" />}
                        </Box>
                      </Box>
                    )}
                  </Stack>
                </Paper>
              </Grid>
            </Grid>
          </TabPanel>

          {/* Customer Details Tab */}
          <TabPanel value={activeTab} index={1}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>Buyer</Typography>
              <Grid container spacing={3}>
                <Grid item xs={12} md={6}>
                  <Stack spacing={2}>
                    <Box>
                      <Typography variant="body2" color="textSecondary">Full name</Typography>
                      <Typography variant="h6">{customerName}</Typography>
                    </Box>
                    <Box>
                      <Typography variant="body2" color="textSecondary">Email</Typography>
                      <Typography variant="body1">{selectedCustomer.email || '-'}</Typography>
                    </Box>
                    <Box>
                      <Typography variant="body2" color="textSecondary">Phone</Typography>
                      <Typography variant="body1">{formatPhoneNumber(selectedCustomer.phone) || '-'}</Typography>
                    </Box>
                  </Stack>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Stack spacing={2}>
                    <Box>
                      <Typography variant="body2" color="textSecondary">Lead came from</Typography>
                      <Typography variant="body1">{selectedCustomer.source || selectedCustomer.leadSource || '-'}</Typography>
                    </Box>
                    <Box>
                      <Typography variant="body2" color="textSecondary">Lead status</Typography>
                      <Chip label={selectedCustomer.status || 'Active'} color="primary" />
                    </Box>
                    {selectedCustomer.score && (
                      <Box>
                        <Typography variant="body2" color="textSecondary">Lead score</Typography>
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                          <Chip label={`${selectedCustomer.score} (${selectedCustomer.scoreGrade})`} color="success" />
                          {selectedCustomer.priority && (
                            <Chip label={selectedCustomer.priority} color="warning" />
                          )}
                        </Box>
                      </Box>
                    )}
                  </Stack>
                </Grid>
              </Grid>
            </Paper>
          </TabPanel>

          {/* Cost Breakdown Tab */}
          <TabPanel value={activeTab} index={2}>
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Charge</TableCell>
                    <TableCell>Description</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell align="center">Group</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {costSheet.costBreakdown?.map((item, index) => (
                    <TableRow key={index}>
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium">
                          {item.item}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="textSecondary">
                          {item.description}
                        </Typography>
                        {item.calculation && (
                          <Typography variant="caption" display="block" color="textSecondary">
                            {item.calculation}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" fontWeight="medium">
                          {formatCurrency(item.amount)}
                        </Typography>
                      </TableCell>
                      <TableCell align="center">
                        <Chip 
                          label={item.category} 
                          size="small" 
                          variant="outlined"
                          sx={{ textTransform: 'capitalize' }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                  
                  {/* Subtotal, Discount, Total */}
                  <TableRow sx={{ bgcolor: 'grey.50' }}>
                    <TableCell colSpan={2}><Typography fontWeight="bold">Subtotal</Typography></TableCell>
                    <TableCell align="right">
                      <Typography fontWeight="bold">{formatCurrency(costSheet.totals?.subtotal)}</Typography>
                    </TableCell>
                    <TableCell />
                  </TableRow>
                  
                  {costSheet.discountDetails?.amount > 0 && (
                    <TableRow>
                      <TableCell colSpan={2}>
                        <Typography color="success.main" fontWeight="medium">
                          Discount ({costSheet.discountDetails.type === 'percentage' ? 
                            `${costSheet.discountDetails.value}%` : 'fixed amount'})
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography color="success.main" fontWeight="medium">
                          -{formatCurrency(costSheet.discountDetails.amount)}
                        </Typography>
                      </TableCell>
                      <TableCell />
                    </TableRow>
                  )}
                  
                  <TableRow sx={{ bgcolor: 'primary.50' }}>
                    <TableCell colSpan={2}>
                      <Typography variant="h6" fontWeight="bold">Total to pay</Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="h6" fontWeight="bold" color="primary">
                        {formatCurrency(costSheet.totals?.finalAmount)}
                      </Typography>
                    </TableCell>
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>

          {/* Payment Schedule Tab */}
          <TabPanel value={activeTab} index={3}>
            <Box sx={{ mb: 3 }}>
              <Alert severity="info">
                <Typography variant="body2">
                  <strong>Payment plan:</strong> {selectedPaymentPlan.name} • 
                  <strong> Extra days allowed:</strong> {selectedPaymentPlan.gracePeriodDays} days • 
                  {selectedPaymentPlan.lateFeeRate > 0 && (
                    <><strong> Late fee:</strong> {formatPercentage(selectedPaymentPlan.lateFeeRate)}/month</>
                  )}
                </Typography>
              </Alert>
            </Box>
            
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Instalment</TableCell>
                    <TableCell>Description</TableCell>
                    <TableCell>Due on</TableCell>
                    <TableCell align="right">Share</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell>Due date</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {paymentSchedule?.map((installment, index) => (
                    <TableRow key={index}>
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium">
                          #{installment.installmentNumber}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{installment.description}</Typography>
                        {installment.isOptional && (
                          <Chip label="Optional" size="small" color="info" sx={{ mt: 0.5 }} />
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip 
                          label={installment.milestoneType?.replace('_', ' ')} 
                          size="small" 
                          variant="outlined"
                          sx={{ textTransform: 'capitalize' }}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" fontWeight="medium">
                          {formatPercentage(installment.percentage)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" fontWeight="bold" color="primary">
                          {formatCurrency(installment.amount)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{formatDate(installment.dueDate)}</Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>
        </CardContent>
      </Card>

      {/* Final Confirmation */}
      <Card sx={{ mt: 3 }}>
        <CardContent>
          <Box sx={{ textAlign: 'center', py: 3 }}>
            <CheckCircle sx={{ fontSize: 64, color: 'success.main', mb: 2 }} />
            <Typography variant="h5" gutterBottom fontWeight="bold">
              Ready to save this booking?
            </Typography>
            <Typography variant="body1" color="textSecondary" sx={{ mb: 4, maxWidth: 600, mx: 'auto' }}>
              Check the details above. When you save, the flat is marked as sold and the
              payment plan starts for this buyer.
            </Typography>
            
            <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', alignItems: 'center' }}>
              <Button
                variant="outlined"
                size="large"
                startIcon={<Print />}
                onClick={() => window.print()}
              >
                Print summary
              </Button>
              
              <Button
                variant="contained"
                size="large"
                startIcon={<Save />}
                onClick={onCreateSale}
                disabled={loading}
                sx={{ 
                  minWidth: 220,
                  py: 1.5,
                  fontSize: '1.1rem'
                }}
              >
                {loading ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CircularProgress size={20} color="inherit" />
                    Saving booking...
                  </Box>
                ) : (
                  'Save booking'
                )}
              </Button>
            </Box>

            <Typography variant="caption" color="textSecondary" sx={{ mt: 2, display: 'block' }}>
              By saving, you confirm these details are correct.
            </Typography>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
};

// ============================================================================
// COMPACT STEPPER COMPONENT
// ============================================================================

const CompactStepper = ({ steps, activeStep, isStepCompleted, onStepClick, isMobile }) => {
  const theme = useTheme();

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: isMobile ? 0.5 : 1, py: 1.5, px: 1 }}>
      {steps.map((step, index) => {
        const completed = isStepCompleted(index);
        const active = index === activeStep;
        const isClickable = index <= activeStep || completed;

        return (
          <React.Fragment key={step.id}>
            <Box
              onClick={() => isClickable && onStepClick(index)}
              sx={{ display: 'flex', alignItems: 'center', gap: 1, cursor: isClickable ? 'pointer' : 'default', opacity: !isClickable ? 0.4 : 1, transition: 'all 200ms ease' }}
            >
              <Avatar
                sx={{
                  width: isMobile ? 28 : 32,
                  height: isMobile ? 28 : 32,
                  fontSize: isMobile ? '0.7rem' : '0.8rem',
                  bgcolor: completed ? 'success.main' : active ? 'primary.main' : alpha(theme.palette.grey[500], 0.15),
                  color: completed || active ? '#fff' : 'text.secondary',
                  transition: 'all 200ms ease',
                  ...(active && { boxShadow: `0 0 0 3px ${alpha(theme.palette.primary.main, 0.2)}` }),
                }}
              >
                {completed ? <Check sx={{ fontSize: 16 }} /> : (index + 1)}
              </Avatar>
              {!isMobile && active && (
                <Typography variant="subtitle2" fontWeight={600} color="primary" sx={{ whiteSpace: 'nowrap' }}>
                  {step.label}
                </Typography>
              )}
            </Box>
            {index < steps.length - 1 && (
              <Box sx={{ flex: isMobile ? '0 0 16px' : '0 0 40px', height: 2, bgcolor: completed ? 'success.main' : 'grey.300', borderRadius: 1, transition: 'background-color 300ms ease' }} />
            )}
          </React.Fragment>
        );
      })}
    </Box>
  );
};

// ============================================================================
// STICKY NAV BAR COMPONENT
// ============================================================================

const StickyNavBar = ({ activeStep, totalSteps, canProceed, onBack, onNext, onSubmit, submitting, stepLabel }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const isLastStep = activeStep === totalSteps - 1;
  const progressPercent = ((activeStep + 1) / totalSteps) * 100;

  return (
    <Box sx={{ position: 'sticky', bottom: 0, zIndex: 10, bgcolor: 'background.paper', borderTop: '1px solid', borderColor: 'divider', px: { xs: 2, sm: 3 }, py: 1.5, boxShadow: '0 -4px 12px rgba(0,0,0,0.05)' }}>
      <LinearProgress
        variant="determinate"
        value={progressPercent}
        sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, borderRadius: 0, bgcolor: 'grey.200', '& .MuiLinearProgress-bar': { bgcolor: 'primary.main', transition: 'transform 400ms ease' } }}
      />
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: 1400, mx: 'auto' }}>
        <Button disabled={activeStep === 0} onClick={onBack} variant="outlined" startIcon={<ArrowBack />} size={isMobile ? 'medium' : 'large'} sx={{ minWidth: isMobile ? 'auto' : 100 }}>
          {isMobile ? '' : 'Back'}
        </Button>
        {!isMobile && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Typography variant="body2" color="text.secondary" fontWeight={500}>Step {activeStep + 1} of {totalSteps}</Typography>
            <Typography variant="body2" color="text.secondary">&mdash;</Typography>
            <Typography variant="body2" color="primary" fontWeight={600}>{stepLabel}</Typography>
          </Box>
        )}
        {isMobile && (
          <Typography variant="caption" color="text.secondary" fontWeight={500}>{activeStep + 1} / {totalSteps}</Typography>
        )}
        {!isLastStep ? (
          <Button variant="contained" onClick={onNext} disabled={!canProceed} endIcon={<ArrowBack sx={{ transform: 'rotate(180deg)' }} />} size={isMobile ? 'medium' : 'large'} sx={{ minWidth: isMobile ? 'auto' : 140 }}>
            {isMobile ? 'Next' : 'Next step'}
          </Button>
        ) : (
          <Button variant="contained" onClick={onSubmit} disabled={!canProceed || submitting} startIcon={submitting ? <CircularProgress size={20} color="inherit" /> : <Save />} size={isMobile ? 'medium' : 'large'} sx={{ minWidth: isMobile ? 'auto' : 160, bgcolor: 'success.main', '&:hover': { bgcolor: 'success.dark' } }}>
            {submitting ? 'Saving...' : (isMobile ? 'Save' : 'Save booking')}
          </Button>
        )}
      </Box>
    </Box>
  );
};

// ============================================================================
// SELECTION SUMMARY CARD COMPONENT
// ============================================================================

const SelectionSummaryCard = ({ activeStep, selectedUnit, selectedCustomer, projects, onClearUnit, onClearCustomer }) => {
  const theme = useTheme();

  const showUnitSummary = selectedUnit && activeStep === 0;
  const showCustomerSummary = selectedCustomer && activeStep === 1;

  if (!showUnitSummary && !showCustomerSummary) return null;

  return (
    <Box sx={{ mb: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
      {showUnitSummary && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 1.5, borderRadius: 2, bgcolor: alpha(theme.palette.success.main, 0.06), border: '1px solid', borderColor: alpha(theme.palette.success.main, 0.2) }}>
          <Avatar sx={{ bgcolor: 'success.main', width: 36, height: 36 }}>
            <CheckCircle sx={{ fontSize: 20 }} />
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle2" fontWeight={600}>{selectedUnit.unitNumber} selected</Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {getUnitProject(selectedUnit, projects)?.name} &bull; {selectedUnit.unitType || selectedUnit.type} &bull; {formatCurrency(selectedUnit.currentPrice || selectedUnit.basePrice)}
            </Typography>
          </Box>
          <Button size="small" variant="text" onClick={onClearUnit} startIcon={<Clear sx={{ fontSize: 16 }} />} sx={{ color: 'text.secondary', flexShrink: 0 }}>
            Clear
          </Button>
        </Box>
      )}
      {showCustomerSummary && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 1.5, borderRadius: 2, bgcolor: alpha(theme.palette.success.main, 0.06), border: '1px solid', borderColor: alpha(theme.palette.success.main, 0.2) }}>
          <Avatar sx={{ bgcolor: 'success.main', width: 36, height: 36 }}>
            <CheckCircle sx={{ fontSize: 20 }} />
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle2" fontWeight={600}>{getCustomerDisplayName(selectedCustomer)} selected</Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {selectedCustomer.email || ''} {selectedCustomer.phone ? `\u2022 ${formatPhoneNumber(selectedCustomer.phone)}` : ''}
            </Typography>
          </Box>
          <Button size="small" variant="text" onClick={onClearCustomer} startIcon={<Clear sx={{ fontSize: 16 }} />} sx={{ color: 'text.secondary', flexShrink: 0 }}>
            Clear
          </Button>
        </Box>
      )}
    </Box>
  );
};

// ============================================================================
// MAIN CREATE SALE PAGE COMPONENT
// ============================================================================

const CreateSalePage = () => {
  const navigate = useNavigate();
  const { canAccess } = useAuth();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [searchParams] = useSearchParams();

  // All hooks must be at the top level - no conditional returns before all hooks
  const [activeStep, setActiveStep] = useState(0);
  const [selectedUnit, setSelectedUnit] = useState(null);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [costSheet, setCostSheet] = useState(null);
  const [selectedPaymentPlan, setSelectedPaymentPlan] = useState(null);
  const [paymentSchedule, setPaymentSchedule] = useState([]);
  const [discount, setDiscount] = useState({ type: 'percentage', value: 0 });
  const [channelPartnerAttribution, setChannelPartnerAttribution] = useState({
    viaChannelPartner: false,
    partners: [],
  });
  
  // Data states
  const [projects, setProjects] = useState([]);
  const [units, setUnits] = useState([]);
  const [leads, setLeads] = useState([]);
  
  // UI states
  const [loading, setLoading] = useState({ 
    projects: false, 
    units: false, 
    leads: false, 
    costSheet: false 
  });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const stepContentRef = useRef(null);

  // Filter states
  const [filters, setFilters] = useState({
    project: searchParams.get('project') || 'all',
    unitType: 'all',
    tower: 'all',
  });

  // Handle step navigation
  const scrollToTop = useCallback(() => {
    if (stepContentRef.current) {
      stepContentRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleNext = useCallback(() => {
    setActiveStep((prevStep) => Math.min(prevStep + 1, SALE_STEPS.length - 1));
    setTimeout(scrollToTop, 50);
  }, [scrollToTop]);

  const handleBack = useCallback(() => {
    setActiveStep((prevStep) => Math.max(prevStep - 1, 0));
    setTimeout(scrollToTop, 50);
  }, [scrollToTop]);

  const handleStepClick = useCallback((step) => {
    if (step <= activeStep || isStepCompleted(step)) {
      setActiveStep(step);
      setTimeout(scrollToTop, 50);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStep, scrollToTop]);

  const isStepCompleted = (step) => {
    switch (step) {
      case 0: return !!selectedUnit;
      case 1: return !!selectedCustomer;
      case 2: return !!costSheet;
      case 3: return !!selectedPaymentPlan && !!paymentSchedule?.length;
      case 4: return !!selectedUnit && !!selectedCustomer && !!costSheet && !!selectedPaymentPlan;
      default: return false;
    }
  };

  const canProceedToNext = () => {
    return isStepCompleted(activeStep);
  };

  const handleUnitSelect = useCallback((unit) => {
    setSelectedUnit(unit);
    setCostSheet(null);
    setSelectedPaymentPlan(null);
    setPaymentSchedule([]);
    if (unit) setTimeout(scrollToTop, 50);
  }, [scrollToTop]);

  const handleCustomerSelect = useCallback((customer) => {
    setSelectedCustomer(customer);
    setCostSheet(null);
    setSelectedPaymentPlan(null);
    setPaymentSchedule([]);
    if (customer) setTimeout(scrollToTop, 50);
  }, [scrollToTop]);

  // Check permissions - this can be done after hooks
  const canCreateSales = canAccess?.salesPipeline ? canAccess.salesPipeline() : true;

  // Fetch initial data
  useEffect(() => {
    fetchAllData();
  }, []);

  // 2026-05-24 lifecycle-repair (F2 + F3): when navigated here from
  // LeadDetailPage's "Convert to Booking" CTA, pre-fill customer + hydrate
  // the channelPartnerAttribution form state from the upstream Lead so the
  // dev does NOT need to manually re-tag the CP. The backend has the same
  // safety net (services/salesAttributionHelper.js) — this just makes the
  // UI honest by showing the inherited attribution explicitly.
  // hydratedRef is never rendered, so a ref (not state) avoids a gratuitous
  // full-wizard re-render and the dep-driven re-run of this effect.
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (hydratedRef.current) return;
    const leadIdParam = searchParams.get('leadId');
    if (!leadIdParam) return;
    // Wait for the preloaded list to finish loading before deciding the lead is
    // "not in the list" — otherwise we'd fire the direct-fetch fallback (or
    // no-op) prematurely on first render.
    if (loading.leads) return;

    // Pre-fill the customer step + hydrate CP attribution from the source lead.
    const applyLead = (sourceLead) => {
      if (!sourceLead) return;
      setSelectedCustomer(sourceLead);
      if (sourceLead.channelPartnerAttribution?.viaChannelPartner === true) {
        const cleanPartners = (sourceLead.channelPartnerAttribution.partners || [])
          .filter((p) => p && p.channelPartner)
          .map((p) => ({
            channelPartner: p.channelPartner?._id || p.channelPartner,
            agent: p.agent?._id || p.agent || null,
            // Preserve the User ref so the backend's agentUser path works.
            agentUser: p.agentUser?._id || p.agentUser || null,
            sharePct: Number(p.sharePct) || 0,
          }));
        setChannelPartnerAttribution({
          viaChannelPartner: true,
          partners: cleanPartners,
        });
      }
      hydratedRef.current = true;
    };

    const sourceLead = (leads || []).find((l) => String(l._id) === String(leadIdParam));
    if (sourceLead) {
      applyLead(sourceLead);
      return;
    }

    // Not in the preloaded list (e.g. filtered out of getLeads({limit:1000}),
    // or assigned to another user) — fetch it directly so the "Convert to
    // Booking" handoff can't land on an empty customer step. Attempt once;
    // failures are non-fatal but still mark hydration done to avoid looping.
    let cancelled = false;
    (async () => {
      try {
        const res = await leadAPI.getLead(leadIdParam);
        if (cancelled) return;
        // Validate before using: an error envelope ({success:false}), an empty
        // {} body, or a missing record would otherwise be applied as the
        // customer / advance the stepper. Require a real lead with an id.
        const lead = res?.data?.data || res?.data?.lead || res?.data;
        if (lead && (lead._id || lead.id)) applyLead(lead);
        else hydratedRef.current = true; // invalid/empty body → stop, don't hydrate garbage
      } catch (e) {
        console.warn('[CreateSale] could not load source lead', leadIdParam, e?.message);
        if (!cancelled) hydratedRef.current = true; // stop retrying
      }
    })();
    return () => { cancelled = true; };
  }, [leads, searchParams, loading.leads]);

  const fetchAllData = async () => {
    try {
      setError(null);
      setLoading({ projects: true, units: true, leads: true, costSheet: false });
      
      // Fetch all data in parallel
      const [projectsResult, unitsResult, leadsResult] = await Promise.allSettled([
        projectAPI.getProjects(),
        // FIXED: Ensure we fetch ALL units across all projects
        unitAPI.getUnits({ limit: 1000, status: 'available' }), // Increase limit and filter
        leadAPI.getLeads({ limit: 1000 }), // Increase limit to get all leads
      ]);

      // FIXED: Declare validProjects in broader scope
      let validProjects = [];

      // Process projects
      if (projectsResult.status === 'fulfilled') {
        const projectsData = projectsResult.value.data.data || projectsResult.value.data || [];
        validProjects = Array.isArray(projectsData) ? projectsData : [];
        console.log('✅ Loaded projects:', validProjects.length, 'projects');
        console.log('Projects data sample:', validProjects.map(p => ({ 
          id: p._id, 
          name: p.name, 
          hasActiveTemplates: p.activePaymentTemplates?.length > 0,
          templateCount: p.activePaymentTemplates?.length || 0
        })));
        setProjects(validProjects);
      } else {
        console.error('❌ Failed to fetch projects:', projectsResult.reason);
        setProjects([]);
      }

      // Process units
      if (unitsResult.status === 'fulfilled') {
        const unitsData = unitsResult.value.data.data || unitsResult.value.data || [];
        const validUnits = Array.isArray(unitsData) ? unitsData : [];
        
        // FIXED: Log detailed unit distribution by project
        const unitsByProject = validUnits.reduce((acc, unit) => {
          const projectId = unit.project?._id || unit.project;
          const projectName = unit.project?.name || 'Unknown';
          if (!acc[projectId]) {
            acc[projectId] = { name: projectName, count: 0, units: [] };
          }
          acc[projectId].count++;
          acc[projectId].units.push(unit.unitNumber);
          return acc;
        }, {});
        
        console.log('✅ Loaded units:', validUnits.length, 'total units');
        console.log('📊 Units by project:', Object.entries(unitsByProject).map(([id, data]) => ({
          projectId: id,
          projectName: data.name,
          unitCount: data.count,
          sampleUnits: data.units.slice(0, 3)
        })));
        
        // FIXED: Merge project data with unit data to ensure payment templates are available
        const unitsWithEnhancedProjects = validUnits.map(unit => {
          const projectId = unit.project?._id || unit.project;
          const fullProject = validProjects.find(p => p._id === projectId);
          
          if (fullProject && unit.project) {
            // Merge full project data into unit's project reference
            unit.project = {
              ...unit.project,
              activePaymentTemplates: fullProject.activePaymentTemplates || [],
              paymentConfiguration: fullProject.paymentConfiguration
            };
          }
          
          return unit;
        });
        
        setUnits(unitsWithEnhancedProjects);
      } else {
        console.error('❌ Failed to fetch units:', unitsResult.reason);
        setUnits([]);
      }

      // Process leads
      if (leadsResult.status === 'fulfilled') {
        const leadsData = leadsResult.value.data.data?.leads || leadsResult.value.data.leads || leadsResult.value.data || [];
        const validLeads = Array.isArray(leadsData) ? leadsData : [];
        
        // FIXED: Enhance leads with full project data
        const leadsWithEnhancedProjects = validLeads.map(lead => {
          const projectId = lead.project?._id || lead.project;
          const fullProject = validProjects.find(p => p._id === projectId);
          
          if (fullProject && lead.project) {
            lead.project = {
              ...lead.project,
              activePaymentTemplates: fullProject.activePaymentTemplates || [],
              paymentConfiguration: fullProject.paymentConfiguration
            };
          }
          
          return lead;
        });
        
        console.log('✅ Loaded leads:', validLeads.length, 'leads');
        setLeads(leadsWithEnhancedProjects);
      } else {
        console.error('❌ Failed to fetch leads:', leadsResult.reason);
        setLeads([]);
      }

    } catch (error) {
      console.error('❌ Error fetching data:', error);
      setError('We could not load flats and leads. Check your internet and try again.');
    } finally {
      setLoading({ projects: false, units: false, leads: false, costSheet: false });
    }
  };

  // Permission check after hooks
  if (!canCreateSales) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">
          <Typography variant="h6">You cannot add bookings</Typography>
          <Typography variant="body2">
            Your login is not allowed to add bookings. Ask your admin.
          </Typography>
        </Alert>
        <Button
          variant="contained"
          startIcon={<ArrowBack />}
          onClick={() => navigate('/sales')}
          sx={{ mt: 2 }}
        >
          Back to bookings
        </Button>
      </Box>
    );
  }

  // Handle cost sheet generation
  const handleGenerateCostSheet = (costSheetData) => {
    setCostSheet(costSheetData);
    setSelectedPaymentPlan(null); // Reset payment plan when cost sheet changes
    setPaymentSchedule([]); // Reset payment schedule when cost sheet changes
  };

  // Handle discount change
  const handleDiscountChange = (type, value) => {
    setDiscount({ type, value });
    setCostSheet(null); // Reset cost sheet when discount changes
    setSelectedPaymentPlan(null); // Reset payment plan when discount changes
    setPaymentSchedule([]); // Reset payment schedule when discount changes
  };

  // Handle payment plan selection
  const handlePaymentPlanSelect = (plan) => {
    setSelectedPaymentPlan(plan);
  };

  // Handle payment schedule generation
  const handleGenerateSchedule = (schedule) => {
    setPaymentSchedule(schedule);
  };

  // Handle filter change
  const handleFilterChange = (field, value) => {
    setFilters(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  // Handle create sale
  const handleCreateSale = async () => {
    if (!selectedUnit || !selectedCustomer || !costSheet || !selectedPaymentPlan) return;

    // Validate the channel-partner commission split before submitting.
    if (channelPartnerAttribution.viaChannelPartner) {
      const cpaValidPartners = (channelPartnerAttribution.partners || []).filter(
        (p) => p.channelPartner && Number(p.sharePct) > 0
      );
      const cpaShareSum = cpaValidPartners.reduce((a, p) => a + Number(p.sharePct), 0);
      if (cpaValidPartners.length === 0 || Math.abs(cpaShareSum - 100) > 0.01) {
        setError('The broker commission shares must add up to 100%.');
        return;
      }
    }

    try {
      setSubmitting(true);
      
      const saleData = {
        unitId: selectedUnit._id,
        leadId: selectedCustomer._id,
        costSheetSnapshot: costSheet,
        paymentPlanSnapshot: {
          templateId: selectedPaymentPlan._id,
          templateName: selectedPaymentPlan.name,
          schedule: paymentSchedule,
        },
      };

      if (discount.type === 'percentage') {
        saleData.discountPercentage = discount.value;
      } else {
        saleData.discountAmount = discount.value;
      }

      const cpaPartners = (channelPartnerAttribution.partners || []).filter(
        (p) => p.channelPartner && Number(p.sharePct) > 0
      );
      if (channelPartnerAttribution.viaChannelPartner && cpaPartners.length > 0) {
        saleData.channelPartnerAttribution = {
          viaChannelPartner: true,
          partners: cpaPartners.map((p) => ({
            channelPartner: p.channelPartner,
            agent: p.agent || null,
            sharePct: Number(p.sharePct) || 0,
          })),
        };
      }

      const response = await salesAPI.createSale(saleData);
      const responseData = response.data;
      const createdSale = responseData.data || responseData;

      // Check if sale requires approval (e.g., discount exceeds user's limit)
      if (responseData.pendingApproval) {
        navigate('/sales', {
          state: { message: 'Booking sent for approval' }
        });
        return;
      }

      // Navigate to sale detail page
      navigate(`/sales/${createdSale._id}`, {
        state: { message: 'Booking saved' }
      });
      
    } catch (error) {
      console.error('Error creating sale:', error);
      setError(serverReason(error, 'We could not save this booking. Check your internet and try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  // Get step content
  const getStepContent = (step) => {
    switch (step) {
      case 0:
        return (
          <UnitSelection
            selectedUnit={selectedUnit}
            onUnitSelect={handleUnitSelect}
            projects={projects}
            units={units}
            loading={loading.units}
            onRefresh={fetchAllData}
            filters={filters}
            onFilterChange={handleFilterChange}
          />
        );
      case 1:
        return (
          <>
            <CustomerSelection
              selectedCustomer={selectedCustomer}
              onCustomerSelect={handleCustomerSelect}
              leads={leads}
              loading={loading.leads}
              onRefresh={fetchAllData}
              projects={projects}
            />
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
                Broker
              </Typography>
              {/* 2026-05-24 lifecycle-repair (F3): when the source lead was
                  CP-attributed, surface a clear banner so the dev knows the
                  attribution is pre-filled from the lead — they should not
                  manually re-tag, and they should not silently untick. */}
              {selectedCustomer?.channelPartnerAttribution?.viaChannelPartner === true && (
                <Alert severity="info" sx={{ mb: 2 }}>
                  The broker is filled in from the lead.
                  Untick only if this booking did not come through a broker.
                </Alert>
              )}
              <ChannelPartnerAttributionFields
                value={channelPartnerAttribution}
                onChange={setChannelPartnerAttribution}
              />
            </Box>
          </>
        );
      case 2:
        return (
          <EnhancedCostSheet
            selectedUnit={selectedUnit}
            selectedCustomer={selectedCustomer}
            costSheet={costSheet}
            onGenerateCostSheet={handleGenerateCostSheet}
            discount={discount}
            onDiscountChange={handleDiscountChange}
            loading={loading.costSheet}
            projects={projects}
          />
        );
      case 3:
        return (
          <PaymentPlanSelection
            selectedUnit={selectedUnit}
            selectedCustomer={selectedCustomer}
            costSheet={costSheet}
            selectedPaymentPlan={selectedPaymentPlan}
            onPaymentPlanSelect={handlePaymentPlanSelect}
            paymentSchedule={paymentSchedule}
            onGenerateSchedule={handleGenerateSchedule}
            loading={loading.paymentPlan}
            projects={projects}
          />
        );
      case 4:
        return (
          <EnhancedReviewAndBook
            selectedUnit={selectedUnit}
            selectedCustomer={selectedCustomer}
            costSheet={costSheet}
            selectedPaymentPlan={selectedPaymentPlan}
            paymentSchedule={paymentSchedule}
            onCreateSale={handleCreateSale}
            loading={submitting}
            projects={projects}
          />
        );
      default:
        return null;
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100vh - 64px)', m: { xs: -2, sm: -3 } }}>
      {/* Sticky Header */}
      <Box sx={{ position: 'sticky', top: 0, zIndex: 10, bgcolor: 'background.default', px: { xs: 2, sm: 3 }, pt: { xs: 2, sm: 3 }, pb: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
          <IconButton onClick={() => navigate('/sales')} size="small">
            <ArrowBack />
          </IconButton>
          <Typography variant="h5" component="h1" fontWeight="bold">
            New booking
          </Typography>
        </Box>
        <CompactStepper
          steps={SALE_STEPS}
          activeStep={activeStep}
          isStepCompleted={isStepCompleted}
          onStepClick={handleStepClick}
          isMobile={isMobile}
        />
      </Box>

      {/* Scrollable Step Content */}
      <Box ref={stepContentRef} sx={{ flex: 1, px: { xs: 2, sm: 3 }, py: 2, pb: '100px' }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <SelectionSummaryCard
          activeStep={activeStep}
          selectedUnit={selectedUnit}
          selectedCustomer={selectedCustomer}
          projects={projects}
          onClearUnit={() => handleUnitSelect(null)}
          onClearCustomer={() => handleCustomerSelect(null)}
        />

        {getStepContent(activeStep)}
      </Box>

      {/* Sticky Bottom Navigation */}
      <StickyNavBar
        activeStep={activeStep}
        totalSteps={SALE_STEPS.length}
        canProceed={canProceedToNext()}
        onBack={handleBack}
        onNext={handleNext}
        onSubmit={handleCreateSale}
        submitting={submitting}
        stepLabel={SALE_STEPS[activeStep].label}
      />
    </Box>
  );
};

export default CreateSalePage;