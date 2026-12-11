// File: src/pages/leads/CreateLeadPage.js
// Add lead: one short screen. The form itself lives in LeadForm.js and is
// shared with Edit lead.

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Card, CardContent } from '@mui/material';
import { ArrowBack, PersonAdd } from '@mui/icons-material';

import { PageHeader } from '../../components/common';
import LeadForm from './LeadForm';

const CreateLeadPage = () => {
  const navigate = useNavigate();

  return (
    <Box sx={{ p: { xs: 2, sm: 3 }, maxWidth: 720, mx: 'auto' }}>
      <Button startIcon={<ArrowBack />} onClick={() => navigate('/leads')} sx={{ mb: 1 }}>
        Back to leads
      </Button>
      <PageHeader title="Add lead" icon={PersonAdd} />
      <Card>
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <LeadForm onSaved={(id) => navigate(id ? `/leads/${id}` : '/leads')} />
        </CardContent>
      </Card>
    </Box>
  );
};

export default CreateLeadPage;
