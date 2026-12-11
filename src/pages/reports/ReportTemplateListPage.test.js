// File: src/pages/reports/ReportTemplateListPage.test.js
// "Create report now" must call the server's create endpoint and open the finished report.
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import theme from '../../theme';
import { reportAPI, api } from '../../services/api';
import ReportTemplateListPage from './ReportTemplateListPage';

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({ useNavigate: () => mockNavigate }));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ checkPerm: () => true }) }));
jest.mock('../../services/api', () => ({
  reportAPI: { listTemplates: jest.fn(), listInstances: jest.fn(), deleteTemplate: jest.fn() },
  api: { post: jest.fn() },
}));

const renderPage = () => render(<ThemeProvider theme={theme}><ReportTemplateListPage /></ThemeProvider>);

describe('ReportTemplateListPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    reportAPI.listTemplates.mockResolvedValue({ data: { data: { templates: [
      { _id: 't1', name: 'Weekly MIS', blocks: [{}, {}], status: 'active', scope: { period: { preset: 'last_30d' } } },
    ] } } });
    reportAPI.listInstances.mockResolvedValue({ data: { data: {
      instances: [{ _id: 'i0', template: 't1', createdAt: '2026-12-07T12:00:00.000Z' }],
      pagination: { total: 1 },
    } } });
  });

  it('lists reports with what they cover and when they were last created', async () => {
    renderPage();
    expect(await screen.findByText('Weekly MIS')).toBeInTheDocument();
    expect(screen.getByText('Last 30 days · All projects')).toBeInTheDocument();
    expect(await screen.findByText('7 Dec 2026')).toBeInTheDocument();
    expect(screen.getByText('Only when asked')).toBeInTheDocument();
  });

  it('creates a report now and opens it when it is ready', async () => {
    api.post.mockResolvedValue({ data: { data: { _id: 'i9' } } });
    renderPage();
    fireEvent.click(await screen.findByText('Create report now'));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/reports/generated/i9/review', { state: { justCreated: true } }));
    expect(api.post).toHaveBeenCalledWith('/reports/templates/t1/generate', undefined, { timeout: 120000 });
  });

  it('says so plainly when the report could not be created', async () => {
    api.post.mockRejectedValue({ response: { status: 500, data: { message: 'TypeError: x is undefined' } } });
    renderPage();
    fireEvent.click(await screen.findByText('Create report now'));
    expect(await screen.findByText('We could not create this report. Check your internet and try again.')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
