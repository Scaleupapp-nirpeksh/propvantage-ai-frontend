// File: src/pages/leads/EditLeadPage.js
// Edit lead: the same form as Add lead (LeadForm.js), filled with the saved
// lead. The stage is not a field here; it is changed with the same
// "Change stage" dialog used on the lead page and the stages board.

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Button, Card, CardContent, Typography, Alert, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import { ArrowBack, Edit, Delete, SwapHoriz } from '@mui/icons-material';
import { useSnackbar } from 'notistack';

import { useAuth } from '../../context/AuthContext';
import { leadAPI } from '../../services/api';
import { PageHeader, StatusChip } from '../../components/common';
import { joinName } from '../../utils/leadForm';
import { serverReason } from '../../utils/plainError';
import LeadForm from './LeadForm';
import ChangeStageDialog from './ChangeStageDialog';

const EditLeadPage = () => {
  const { leadId } = useParams();
  const navigate = useNavigate();
  const { canAccess } = useAuth();
  const { enqueueSnackbar } = useSnackbar();

  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [stageDialogOpen, setStageDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadLead = useCallback(async () => {
    try {
      setLoading(true);
      setLoadFailed(false);
      const response = await leadAPI.getLead(leadId);
      setLead(response.data?.data || response.data);
    } catch (error) {
      console.error('Error loading lead:', error);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    loadLead();
  }, [loadLead]);

  const handleDelete = async () => {
    try {
      setDeleting(true);
      await leadAPI.deleteLead(leadId);
      enqueueSnackbar('Lead deleted', { variant: 'success' });
      navigate('/leads');
    } catch (error) {
      console.error('Error deleting lead:', error);
      enqueueSnackbar(serverReason(error, 'We could not delete this lead. Try again.'), { variant: 'error' });
      setDeleteDialogOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <CircularProgress size={50} />
        <Typography variant="h6" sx={{ ml: 2 }}>Loading...</Typography>
      </Box>
    );
  }

  if (loadFailed || !lead) {
    return (
      <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 720, mx: 'auto' }}>
        <Alert
          severity="error"
          action={<Button color="inherit" size="small" onClick={loadLead}>Try again</Button>}
        >
          We could not load this lead. Check your internet and try again.
        </Alert>
        <Button startIcon={<ArrowBack />} onClick={() => navigate('/leads')} sx={{ mt: 2 }}>
          Back to leads
        </Button>
      </Box>
    );
  }

  const leadName = joinName(lead.firstName, lead.lastName);

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 720, mx: 'auto' }}>
      <Button startIcon={<ArrowBack />} onClick={() => navigate(`/leads/${leadId}`)} sx={{ mb: 1 }}>
        Back to lead
      </Button>
      <PageHeader title="Edit lead" subtitle={leadName} icon={Edit} />

      {/* Stage: shown here, changed with the shared dialog */}
      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', '&:last-child': { pb: 2 } }}>
          <Typography variant="body2" color="text.secondary">Stage</Typography>
          <StatusChip status={lead.status} type="lead" />
          {canAccess.leadManagement() && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<SwapHoriz />}
              onClick={() => setStageDialogOpen(true)}
              sx={{ ml: 'auto' }}
            >
              Change stage
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          {/* key: a stage change reloads the lead but must not wipe what was typed */}
          <LeadForm key={lead._id} lead={lead} onSaved={() => navigate(`/leads/${leadId}`)} />
        </CardContent>
      </Card>

      {canAccess.leadManagement() && (
        <Box sx={{ mt: 3 }}>
          <Button color="error" startIcon={<Delete />} onClick={() => setDeleteDialogOpen(true)}>
            Delete lead
          </Button>
        </Box>
      )}

      <ChangeStageDialog
        open={stageDialogOpen}
        lead={lead}
        onClose={() => setStageDialogOpen(false)}
        onRefresh={(newStatus) => setLead((prev) => (prev ? { ...prev, status: newStatus } : prev))}
      />

      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Delete this lead?</DialogTitle>
        <DialogContent>
          <Typography>
            This removes the lead for good. You cannot get it back.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Lead: <strong>{leadName}</strong>
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)} disabled={deleting}>Keep lead</Button>
          <Button onClick={handleDelete} color="error" variant="contained" disabled={deleting}>
            Delete lead
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default EditLeadPage;
