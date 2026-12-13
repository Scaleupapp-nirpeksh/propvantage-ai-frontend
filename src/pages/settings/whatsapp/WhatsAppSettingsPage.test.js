// src/pages/settings/whatsapp/WhatsAppSettingsPage.test.js
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import WhatsAppSettingsPage from './WhatsAppSettingsPage';
import { whatsappAPI } from '../../../services/whatsappApi';

const mockEnqueue = jest.fn();
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mockEnqueue }) }));

let mockAllowed = true;
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({
    isOwner: false,
    permissions: mockAllowed ? ['messages:manage_templates'] : ['leads:view'],
    checkPerm: (p) => (mockAllowed ? p === 'messages:manage_templates' : false),
  }),
}));

jest.mock('../../../services/whatsappApi', () => ({
  whatsappAPI: {
    getTemplates: jest.fn(),
    getSettings: jest.fn(),
    updateTemplate: jest.fn(),
    resetTemplate: jest.fn(),
    createTemplate: jest.fn(),
    deleteTemplate: jest.fn(),
    saveSettings: jest.fn(),
  },
}));

const paymentReminder = {
  key: 'payment_reminder',
  title: 'Payment reminder',
  description: 'Reminds a buyer about an instalment that is coming up',
  contexts: ['installment'],
  linkDocument: null,
  isCustom: false,
  placeholders: ['buyer_name', 'instalment', 'amount', 'due_date'],
  en: { body: 'Dear {buyer_name}, {instalment} is due.', defaultBody: 'Dear {buyer_name}, {instalment} is due.', isEdited: false },
  hi: { body: 'प्रिय {buyer_name}', defaultBody: 'प्रिय {buyer_name}', isEdited: false, enabled: true },
  updatedAt: null,
};

const firstReply = {
  key: 'lead_first_reply',
  title: 'First reply to a new lead',
  description: 'The first hello to a new lead',
  contexts: ['lead'],
  linkDocument: null,
  isCustom: false,
  placeholders: ['buyer_name', 'project', 'salesperson'],
  en: { body: 'Hi {buyer_name}, thanks for asking about {project}.', defaultBody: 'Hi {buyer_name}, thanks for asking about {project}.', isEdited: false },
  hi: { body: 'नमस्ते {buyer_name}', defaultBody: 'नमस्ते {buyer_name}', isEdited: false, enabled: true },
  updatedAt: null,
};

const templatesAnswer = (canManage = true) => ({
  data: {
    success: true,
    data: {
      canManage,
      placeholders: [
        { key: 'buyer_name', label: "Buyer's name" },
        { key: 'instalment', label: 'Instalment' },
        { key: 'amount', label: 'Amount' },
        { key: 'due_date', label: 'Due date' },
        { key: 'project', label: 'Project' },
        { key: 'salesperson', label: 'Salesperson' },
      ],
      contexts: [{ key: 'lead', label: 'Lead' }, { key: 'sale', label: 'Booking' }, { key: 'installment', label: 'Instalment' }],
      sampleValues: { buyer_name: 'Rahul Sharma', instalment: 'On completion of 5th slab', amount: '₹2,50,000', due_date: '20 Dec 2026', project: 'Skyline Heights' },
      templates: [paymentReminder, firstReply],
    },
  },
});

const settingsAnswer = (canManage = true) => ({
  data: {
    success: true,
    data: {
      linkValidityDays: 30,
      defaultLanguage: 'en',
      projectLocations: [{ project: { _id: 'p1', name: 'Skyline Heights' }, link: 'https://maps.app.goo.gl/sky' }],
      projects: [
        { _id: 'p1', name: 'Skyline Heights', suggestedLink: 'https://www.google.com/maps/search/?api=1&query=Skyline' },
        { _id: 'p2', name: 'Green Valley', suggestedLink: 'https://www.google.com/maps/search/?api=1&query=Green+Valley' },
      ],
      canManage,
    },
  },
});

// Role queries are slow on big MUI trees; find buttons by their words instead.
jest.setTimeout(30000);
const button = (text, root = screen) => root.getByText(text).closest('button');
const queryButton = (text, root = screen) => {
  const node = root.queryByText(text);
  return node ? node.closest('button') : null;
};
const dialogOf = async (title) => (await screen.findByText(title)).closest('[role="dialog"]');

describe('WhatsAppSettingsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAllowed = true;
    whatsappAPI.getTemplates.mockResolvedValue(templatesAnswer(true));
    whatsappAPI.getSettings.mockResolvedValue(settingsAnswer(true));
  });

  it('shows the messages grouped by where they are used, and saves an edited text', async () => {
    render(<WhatsAppSettingsPage />);

    expect(await screen.findByText('Payment reminder')).toBeInTheDocument();
    expect(screen.getByLabelText('Leads')).toHaveTextContent('First reply to a new lead');
    expect(screen.getByLabelText('Payments')).toHaveTextContent('Payment reminder');
    expect(screen.queryByLabelText('Bookings')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Payment reminder'));
    const box = await screen.findByLabelText('English message for Payment reminder');
    expect(box).toHaveValue('Dear {buyer_name}, {instalment} is due.');

    // Type, then tap a fill-in word: it goes in where the cursor is.
    fireEvent.change(box, { target: { value: 'Dear , your instalment is due.' } });
    box.setSelectionRange(5, 5);
    fireEvent.click(screen.getByLabelText("Add Buyer's name"));
    expect(box).toHaveValue('Dear {buyer_name}, your instalment is due.');

    // The preview uses the sample details.
    expect(screen.getByTestId('wa-preview')).toHaveTextContent('Dear Rahul Sharma, your instalment is due.');

    const saved = { ...paymentReminder, en: { ...paymentReminder.en, body: 'Dear {buyer_name}, your instalment is due.', isEdited: true } };
    whatsappAPI.updateTemplate.mockResolvedValue({ data: { success: true, data: saved } });
    fireEvent.click(button('Save'));

    await waitFor(() => expect(whatsappAPI.updateTemplate).toHaveBeenCalledWith('payment_reminder', {
      en: { body: 'Dear {buyer_name}, your instalment is due.' },
    }));
    await waitFor(() => expect(mockEnqueue).toHaveBeenCalledWith('Saved "Payment reminder".', { variant: 'success' }));
    expect(await screen.findByText('Changed')).toBeInTheDocument();
  });

  it('switches the Hindi version off and puts the starting text back', async () => {
    render(<WhatsAppSettingsPage />);
    fireEvent.click(await screen.findByText('Payment reminder'));

    fireEvent.click(button('Hindi'));
    expect(screen.getByLabelText('Hindi message for Payment reminder')).toHaveValue('प्रिय {buyer_name}');
    fireEvent.click(screen.getByLabelText('Hindi version on'));
    expect(screen.getByText(/The Hindi version is off/)).toBeInTheDocument();

    whatsappAPI.updateTemplate.mockResolvedValue({ data: { success: true, data: { ...paymentReminder, hi: { ...paymentReminder.hi, enabled: false } } } });
    fireEvent.click(button('Save'));
    await waitFor(() => expect(whatsappAPI.updateTemplate).toHaveBeenCalledWith('payment_reminder', {
      hi: { body: 'प्रिय {buyer_name}', enabled: false },
    }));
    await waitFor(() => expect(mockEnqueue).toHaveBeenCalledWith('Saved "Payment reminder".', { variant: 'success' }));
    expect(await screen.findByText('English only')).toBeInTheDocument();

    // Back to starting text (English) after an edit.
    fireEvent.click(button('English'));
    fireEvent.change(screen.getByLabelText('English message for Payment reminder'), { target: { value: 'Something else' } });
    fireEvent.click(button('Back to starting text'));
    whatsappAPI.resetTemplate.mockResolvedValue({ data: { success: true, data: paymentReminder } });
    const confirm = await dialogOf('Put back the starting text?');
    fireEvent.click(button('Back to starting text', within(confirm)));
    await waitFor(() => expect(whatsappAPI.resetTemplate).toHaveBeenCalledWith('payment_reminder', 'en'));
  });

  it('is read only without the permission to change message texts', async () => {
    mockAllowed = false;
    whatsappAPI.getTemplates.mockResolvedValue(templatesAnswer(false));
    whatsappAPI.getSettings.mockResolvedValue(settingsAnswer(false));
    render(<WhatsAppSettingsPage />);

    expect(await screen.findByText(/You can read these messages/)).toBeInTheDocument();
    expect(queryButton('Add your own message')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Payment reminder'));
    const box = await screen.findByLabelText('English message for Payment reminder');
    expect(box).toHaveAttribute('readonly');
    expect(queryButton('Save')).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Add Buyer's name")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Links and site location'));
    expect(screen.getByLabelText('Share links stop working after (days)')).toHaveAttribute('readonly');
    expect(queryButton('Save settings')).not.toBeInTheDocument();
  });

  it('adds your own message', async () => {
    render(<WhatsAppSettingsPage />);
    fireEvent.click((await screen.findByText('Add your own message')).closest('button'));

    const dialog = await dialogOf('Add message');
    fireEvent.change(within(dialog).getByLabelText(/Title/), { target: { value: 'Diwali greetings' } });
    fireEvent.change(within(dialog).getByLabelText('English message'), { target: { value: 'Happy Diwali {buyer_name}!' } });

    const created = {
      ...firstReply, key: 'custom_ab12', title: 'Diwali greetings', isCustom: true, description: '',
      en: { body: 'Happy Diwali {buyer_name}!', defaultBody: '', isEdited: false }, hi: { body: '', defaultBody: '', isEdited: false, enabled: false },
    };
    whatsappAPI.createTemplate.mockResolvedValue({ data: { success: true, data: created } });
    fireEvent.click(button('Add message', within(dialog)));

    await waitFor(() => expect(whatsappAPI.createTemplate).toHaveBeenCalledWith({
      title: 'Diwali greetings', contexts: ['lead'], en: { body: 'Happy Diwali {buyer_name}!' },
    }));
    expect(await screen.findByText(/"Diwali greetings" is added/)).toBeInTheDocument();
    expect(screen.getByText('Your own')).toBeInTheDocument();
  });

  it('saves the link days, language and each project site location (prefilled with the suggestion)', async () => {
    render(<WhatsAppSettingsPage />);
    fireEvent.click(await screen.findByText('Links and site location'));

    const days = screen.getByLabelText('Share links stop working after (days)');
    expect(days).toHaveValue(30);
    expect(screen.getByLabelText('Site location link for Skyline Heights')).toHaveValue('https://maps.app.goo.gl/sky');
    expect(screen.getByLabelText('Site location link for Green Valley')).toHaveValue('https://www.google.com/maps/search/?api=1&query=Green+Valley');
    expect(screen.getByText(/Suggested from the project address/)).toBeInTheDocument();

    fireEvent.change(days, { target: { value: '45' } });
    whatsappAPI.saveSettings.mockResolvedValue({ data: { success: true, data: { linkValidityDays: 45 } } });
    fireEvent.click(button('Save settings'));

    await waitFor(() => expect(whatsappAPI.saveSettings).toHaveBeenCalledWith({
      linkValidityDays: 45,
      defaultLanguage: 'en',
      projectLocations: [
        { project: 'p1', link: 'https://maps.app.goo.gl/sky' },
        { project: 'p2', link: 'https://www.google.com/maps/search/?api=1&query=Green+Valley' },
      ],
    }));
    await waitFor(() => expect(mockEnqueue).toHaveBeenCalledWith('WhatsApp settings saved.', { variant: 'success' }));
  });

  it('refuses a number of days outside 1 to 365', async () => {
    render(<WhatsAppSettingsPage />);
    fireEvent.click(await screen.findByText('Links and site location'));
    fireEvent.change(screen.getByLabelText('Share links stop working after (days)'), { target: { value: '400' } });
    fireEvent.click(button('Save settings'));
    expect(await screen.findByText('Choose a number of days from 1 to 365.')).toBeInTheDocument();
    expect(whatsappAPI.saveSettings).not.toHaveBeenCalled();
  });
});
