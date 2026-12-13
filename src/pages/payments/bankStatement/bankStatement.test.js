// src/pages/payments/bankStatement/bankStatement.test.js
import React from 'react';
import { act, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { bankStatementAPI } from '../../../services/api';
import BankStatementsPage from './BankStatementsPage';
import BankStatementReviewPage from './BankStatementReviewPage';
import {
  NO_RECORD_WORDS, allocationText, buildMapping, dayText, fileProblem, initialColumns, mappingProblem, rupees,
} from './bankStatementHelpers';
import { splitProblem } from './LineDialogs';

// The machine running these may be busy; allow for the 300 ms search pause and slow renders.
configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(30000);

jest.mock('../../../services/api', () => ({
  bankStatementAPI: {
    banks: jest.fn(),
    forgetLayout: jest.fn(),
    upload: jest.fn(),
    list: jest.fn(),
    get: jest.fn(),
    confirmLine: jest.fn(),
    changeMatch: jest.fn(),
    notBuyer: jest.fn(),
    reopen: jest.fn(),
    confirmSure: jest.fn(),
    searchBookings: jest.fn(),
  },
}));

let mockAuth;
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => mockAuth }));

const mockSnack = jest.fn();
jest.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: mockSnack }) }));

const authWith = (perms, isOwner = false) => ({ isOwner, checkPerm: (p) => perms.includes(p) });
const BOTH = ['payments:bank_statement', 'payments:record'];

const PDF_NOTE = 'PDF statements cannot be read. In your net banking, download the statement as Excel (XLS or XLSX) or CSV and upload that.';
const UNDO = 'Recorded payments cannot be undone from here. To correct one, open it in Payments — payments have their own rules for changes and reversals.';

const summary = {
  rows: 214,
  debitsSkipped: 180,
  credits: { count: 34, total: 9850000 },
  matched: { count: 28, total: 9100000 },
  recorded: { count: 10, total: 4200000 },
  alreadyRecorded: { count: 3, total: 900000 },
  notBuyer: { count: 2, total: 40000 },
  leftOver: { count: 19, total: 4710000 },
  sure: { count: 8, total: 3500000 },
  likely: { count: 4, total: 600000 },
  possible: { count: 2, total: 100000 },
  noMatch: { count: 5, total: 510000 },
};

const statement = {
  _id: 's1',
  fileName: 'HDFC-Dec.xls',
  bankCode: 'hdfc',
  bankName: 'HDFC Bank',
  accountLast4: '4821',
  periodFrom: '2026-12-01T00:00:00.000Z',
  periodTo: '2026-12-31T00:00:00.000Z',
  format: 'xls',
  layout: 'HDFC Bank',
  uploadedAt: '2026-12-10T10:00:00.000Z',
  uploadedBy: { _id: 'u1', name: 'Priya Mehta' },
  projectName: null,
  summary,
};

const sureLine = {
  _id: 'l1',
  rowNumber: 42,
  date: '2026-12-03T00:00:00.000Z',
  valueDate: '2026-12-03T00:00:00.000Z',
  amount: 500000,
  narration: 'NEFT CR-ICIC0000123-R SHAH-HDFC BANK-ICICN52026120312345',
  reference: 'ICICN52026120312345',
  state: 'to_review',
  confidence: 'sure',
  message: "Amount matches instalment 3 of B-602; name 'R SHAH' looks like Rohan Shah.",
  match: {
    saleId: 'sale1',
    paymentPlanId: 'pp1',
    leadId: 'lead1',
    buyerName: 'Rohan Shah',
    unit: 'B-602',
    projectName: 'Skyline Towers',
    reasons: ['Amount matches instalment 3 of B-602 (₹5,00,000, due 1 Dec 2026)', "Name 'R SHAH' looks like Rohan Shah"],
    warnings: ['Rohan Shah already has a payment of ₹5,00,000 on 2 Dec 2026 — check this is not the same money.'],
    allocation: [{ installmentId: 'i3', installmentNumber: 3, description: 'On slab', amount: 500000 }],
    outstanding: 1500000,
    hidden: false,
  },
  alternatives: [],
};

const hiddenLine = {
  ...sureLine,
  _id: 'l2',
  amount: 250000,
  narration: 'IMPS-OTHER PROJECT BUYER',
  confidence: 'likely',
  match: { saleId: 'sale9', paymentPlanId: 'pp9', buyerName: '', unit: '', projectName: '', reasons: [], warnings: [], allocation: null, hidden: true },
};

const ok = (data) => Promise.resolve({ data: { success: true, data } });

const banksAnswer = {
  banks: [
    { code: 'hdfc', name: 'HDFC Bank' },
    { code: 'icici', name: 'ICICI Bank' },
    { code: 'other', name: 'Another bank' },
  ],
  savedLayouts: [{ _id: 'lay1', bankCode: 'other', bankName: 'Another bank', label: 'Date, Particulars, Deposit…', updatedAt: '2026-12-01T00:00:00.000Z' }],
  maxFileMB: 10,
  fileTypes: ['csv', 'xls', 'xlsx'],
  pdfNote: PDF_NOTE,
};

const askAnswer = {
  needsMapping: true,
  message: 'We could not tell which column is which in this file. Choose them below.',
  fileName: 'statement.xls',
  bankCode: 'other',
  headerRow: 5,
  headers: ['Date', 'Particulars', 'Ref', 'Withdrawals', 'Deposits', 'Balance'],
  sampleRows: [['01/12/2026', 'NEFT CR-R SHAH', 'UTR1', '', '500000.00', '900000.00']],
  suggested: { date: 0, valueDate: null, narration: 1, reference: 2, credit: 4, debit: 3, amount: null, type: null },
  fields: [
    { key: 'date', label: 'Date', required: true },
    { key: 'valueDate', label: 'Value date' },
    { key: 'narration', label: 'Narration / description', required: true },
    { key: 'reference', label: 'Cheque or reference number' },
    { key: 'credit', label: 'Money in (deposit / credit)' },
    { key: 'debit', label: 'Money out (withdrawal / debit)' },
    { key: 'amount', label: 'Amount (one column for both)' },
    { key: 'type', label: 'Cr / Dr column' },
  ],
};

const ShowNotice = () => {
  const location = useLocation();
  return <div>Opened statement. {location.state?.notice}</div>;
};

const renderListPage = () =>
  render(
    <MemoryRouter initialEntries={['/payments/bank-statements']}>
      <Routes>
        <Route path="/payments/bank-statements" element={<BankStatementsPage />} />
        <Route path="/payments/bank-statements/:id" element={<ShowNotice />} />
      </Routes>
    </MemoryRouter>,
  );

const renderReviewPage = () =>
  render(
    <MemoryRouter initialEntries={['/payments/bank-statements/s1']}>
      <Routes>
        <Route path="/payments/bank-statements/:id" element={<BankStatementReviewPage />} />
      </Routes>
    </MemoryRouter>,
  );

// Let a reload that was started by the last action finish inside act().
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

const chooseFile = (file) => {
  fireEvent.change(screen.getByLabelText('Statement file'), { target: { files: [file] } });
};

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth = authWith(BOTH);
  bankStatementAPI.banks.mockImplementation(() => ok(banksAnswer));
  bankStatementAPI.list.mockImplementation(() => ok({ statements: [statement], page: 1, pages: 1, total: 1, undoNote: UNDO }));
});

// ---- Words and checks -------------------------------------------------------------------

describe('bank statement words', () => {
  test('money in the Indian way and bank days without time-zone shifts', () => {
    expect(rupees(1234567)).toBe('₹12,34,567');
    expect(rupees(500000.5)).toBe('₹5,00,000.50');
    expect(dayText('2026-12-01T00:00:00.000Z')).toBe('1 Dec 2026');
    expect(dayText('2026-12-31T00:00:00.000Z')).toBe('31 Dec 2026');
  });

  test('says where the money goes', () => {
    expect(allocationText(null)).toBe('Oldest unpaid instalments first');
    expect(allocationText([{ installmentNumber: 3, amount: 500000 }])).toBe('Goes to instalment 3 — ₹5,00,000');
  });

  test('column choices: required ones and either money-in or amount with Cr / Dr', () => {
    const cols = initialColumns(askAnswer);
    expect(mappingProblem(cols)).toBe('');
    expect(mappingProblem({ ...cols, date: '' })).toMatch(/date/);
    expect(mappingProblem({ ...cols, credit: '' })).toMatch(/money-in/);
    expect(mappingProblem({ ...cols, credit: '', amount: '4', type: '3' })).toBe('');
    expect(buildMapping(askAnswer, cols)).toEqual({
      headerRow: 5,
      columns: { date: 0, valueDate: null, narration: 1, reference: 2, credit: 4, debit: 3, amount: null, type: null },
    });
  });

  test('refuses a PDF, other file types and big files before sending', () => {
    expect(fileProblem({ name: 'dec.PDF', type: 'application/pdf', size: 10 }, banksAnswer)).toBe(PDF_NOTE);
    expect(fileProblem({ name: 'dec.txt', type: 'text/plain', size: 10 }, banksAnswer)).toMatch(/cannot be read/);
    expect(fileProblem({ name: 'dec.xlsx', type: '', size: 11 * 1024 * 1024 }, banksAnswer)).toMatch(/bigger than 10 MB/);
    expect(fileProblem({ name: 'dec.csv', type: 'text/csv', size: 10 }, banksAnswer)).toBe('');
  });

  test('a split can never be more than the deposit or than what an instalment owes', () => {
    const insts = [
      { installmentId: 'a', installmentNumber: 3, pending: 300000 },
      { installmentId: 'b', installmentNumber: 4, pending: 400000 },
    ];
    expect(splitProblem(insts, { a: '300000', b: '300000' }, 500000)).toMatch(/more than this deposit/);
    expect(splitProblem(insts, { a: '350000' }, 500000)).toMatch(/only ₹3,00,000 due/);
    expect(splitProblem(insts, {}, 500000)).toMatch(/at least one/);
    expect(splitProblem(insts, { a: '300000', b: '200000' }, 500000)).toBe('');
  });
});

// ---- The statements page --------------------------------------------------------------------

describe('BankStatementsPage', () => {
  test('history shows each statement with its totals and the undo note', async () => {
    renderListPage();
    expect(screen.getByText('Match a bank statement')).toBeInTheDocument();
    expect(await screen.findByText('HDFC-Dec.xls')).toBeInTheDocument();
    const row = screen.getByText('HDFC-Dec.xls').closest('tr');
    expect(within(row).getByText('HDFC Bank')).toBeInTheDocument();
    expect(within(row).getByText('4821')).toBeInTheDocument();
    expect(within(row).getByText('1 Dec 2026 to 31 Dec 2026')).toBeInTheDocument();
    expect(within(row).getByText('Priya Mehta')).toBeInTheDocument();
    expect(within(row).getByText('34 · ₹98,50,000')).toBeInTheDocument();
    expect(within(row).getByText('28 · ₹91,00,000')).toBeInTheDocument();
    expect(within(row).getByText('10 · ₹42,00,000')).toBeInTheDocument();
    expect(within(row).getByText('19 · ₹47,10,000')).toBeInTheDocument();
    expect(screen.getByText('Credits found')).toBeInTheDocument();
    expect(screen.getByText('Left over')).toBeInTheDocument();
    expect(screen.getByText(UNDO)).toBeInTheDocument();
    expect(bankStatementAPI.list).toHaveBeenCalledWith({ page: 1, limit: 20 });
  });

  test('a PDF is refused on the spot with the plain words and is never sent', async () => {
    renderListPage();
    await screen.findByText('HDFC-Dec.xls');
    chooseFile(new File(['%PDF-1.4'], 'statement.pdf', { type: 'application/pdf' }));
    expect(await screen.findByText(PDF_NOTE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Upload and match/ })).toBeDisabled();
    expect(bankStatementAPI.upload).not.toHaveBeenCalled();
  });

  test('when the columns are not recognised it asks which is which and resends the same file with them', async () => {
    const file = new File(['Date,Particulars'], 'statement.xls', { type: 'application/vnd.ms-excel' });
    bankStatementAPI.upload
      .mockImplementationOnce(() => ok(askAnswer))
      .mockImplementationOnce(() => ok({ needsMapping: false, alreadyUploaded: false, statement }));

    renderListPage();
    await screen.findByText('HDFC-Dec.xls');
    chooseFile(file);
    fireEvent.click(screen.getByRole('button', { name: /Upload and match/ }));

    expect(await screen.findByText('Which column is which?')).toBeInTheDocument();
    expect(bankStatementAPI.upload).toHaveBeenNthCalledWith(1, file, { bank: undefined, mapping: undefined, remember: undefined });
    expect(screen.getByText(askAnswer.message)).toBeInTheDocument();
    expect(screen.getByText('500000.00')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Money in/)).toHaveValue('4');
    expect(screen.getByLabelText(/^Value date/)).toHaveValue('');
    expect(screen.getByLabelText('Remember these columns for this bank')).toBeChecked();

    // The person picks the value date column too.
    fireEvent.change(screen.getByLabelText(/^Value date/), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Read the file with these columns' }));

    await waitFor(() => expect(bankStatementAPI.upload).toHaveBeenCalledTimes(2));
    expect(bankStatementAPI.upload).toHaveBeenNthCalledWith(2, file, {
      bank: 'other',
      mapping: {
        headerRow: 5,
        columns: { date: 0, valueDate: 0, narration: 1, reference: 2, credit: 4, debit: 3, amount: null, type: null },
      },
      remember: true,
    });
    expect(await screen.findByText(/Opened statement\. Your statement is read\. We found 34 deposits and matched 28/)).toBeInTheDocument();
  });

  test('the column step will not send until the money-in column is known', async () => {
    bankStatementAPI.upload.mockImplementationOnce(() => ok({ ...askAnswer, suggested: { ...askAnswer.suggested, credit: null } }));
    renderListPage();
    await screen.findByText('HDFC-Dec.xls');
    chooseFile(new File(['x'], 'statement.csv', { type: 'text/csv' }));
    fireEvent.click(screen.getByRole('button', { name: /Upload and match/ }));
    await screen.findByText('Which column is which?');
    expect(screen.getByText(/Choose the money-in column/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Read the file with these columns' })).toBeDisabled();
  });

  test('the same file again opens the earlier upload and says so', async () => {
    bankStatementAPI.upload.mockImplementationOnce(() => ok({ needsMapping: false, alreadyUploaded: true, statement }));
    renderListPage();
    await screen.findByText('HDFC-Dec.xls');
    chooseFile(new File(['x'], 'HDFC-Dec.xls', { type: 'application/vnd.ms-excel' }));
    fireEvent.click(screen.getByRole('button', { name: /Upload and match/ }));
    expect(await screen.findByText(/You uploaded this same file on 10 Dec 2026\. Here it is\./)).toBeInTheDocument();
  });

  test('the server\'s own words are shown when it refuses a file', async () => {
    bankStatementAPI.upload.mockImplementationOnce(() =>
      Promise.reject({ response: { status: 400, data: { message: 'We found no money-in lines in this file.' } } }));
    renderListPage();
    await screen.findByText('HDFC-Dec.xls');
    chooseFile(new File(['x'], 'empty.csv', { type: 'text/csv' }));
    fireEvent.click(screen.getByRole('button', { name: /Upload and match/ }));
    expect(await screen.findByText('We found no money-in lines in this file.')).toBeInTheDocument();
  });

  test('a saved column layout can be forgotten', async () => {
    bankStatementAPI.forgetLayout.mockImplementation(() => ok({ removed: true }));
    renderListPage();
    expect(await screen.findByText('Date, Particulars, Deposit…', { exact: false })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Forget' }));
    await waitFor(() => expect(bankStatementAPI.forgetLayout).toHaveBeenCalledWith('lay1'));
    await waitFor(() => expect(screen.queryByText('Date, Particulars, Deposit…', { exact: false })).not.toBeInTheDocument());
  });

  test('a person without the bank statement permission is turned away', () => {
    mockAuth = authWith(['payments:record']);
    renderListPage();
    expect(screen.getByText(/not allowed to match bank statements/)).toBeInTheDocument();
    expect(bankStatementAPI.list).not.toHaveBeenCalled();
  });
});

// ---- One statement ---------------------------------------------------------------------------

describe('BankStatementReviewPage', () => {
  beforeEach(() => {
    bankStatementAPI.get.mockImplementation(() => ok({ statement, lines: [sureLine, hiddenLine], undoNote: UNDO }));
  });

  test('shows the totals, a Sure line with its reasons, and Confirm records it after the question', async () => {
    const recordedLine = {
      ...sureLine,
      state: 'recorded',
      recorded: { transactionId: 't1', transactionNumber: 'BS-0001', recordedAt: '2026-12-13T09:00:00.000Z', recordedBy: 'Priya Mehta' },
    };
    bankStatementAPI.confirmLine.mockImplementation(() => ok({ line: recordedLine, statement }));

    renderReviewPage();
    expect(await screen.findByText('Rohan Shah')).toBeInTheDocument();
    expect(bankStatementAPI.get).toHaveBeenCalledWith('s1', { show: 'to_review' });

    // Totals row
    expect(within(screen.getByTestId('total-credits')).getByText('₹98,50,000')).toBeInTheDocument();
    expect(within(screen.getByTestId('total-credits')).getByText('34 deposits')).toBeInTheDocument();
    expect(within(screen.getByTestId('total-leftOver')).getByText('₹47,10,000')).toBeInTheDocument();
    expect(screen.getByText(UNDO)).toBeInTheDocument();

    const line = screen.getByTestId('line-l1');
    expect(within(line).getByText('Sure')).toBeInTheDocument();
    expect(within(line).getByText('₹5,00,000')).toBeInTheDocument();
    expect(within(line).getByText('3 Dec 2026')).toBeInTheDocument();
    expect(within(line).getByText(sureLine.narration)).toBeInTheDocument();
    expect(within(line).getByText('B-602 · Skyline Towers · ₹15,00,000 still to pay')).toBeInTheDocument();
    expect(within(line).getByText(sureLine.match.reasons[0])).toBeInTheDocument();
    expect(within(line).getByText(sureLine.match.reasons[1])).toBeInTheDocument();
    expect(within(line).getByText(sureLine.match.warnings[0])).toBeInTheDocument();
    expect(within(line).getByText('Goes to instalment 3 — ₹5,00,000')).toBeInTheDocument();

    fireEvent.click(within(line).getByRole('button', { name: 'Confirm' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Record ₹5,00,000 from Rohan Shah for B-602, Skyline Towers, received on 3 Dec 2026?')).toBeInTheDocument();
    expect(bankStatementAPI.confirmLine).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Record payment' }));
    await waitFor(() => expect(bankStatementAPI.confirmLine).toHaveBeenCalledWith('s1', 'l1'));
    expect(await screen.findByText(/receipt BS-0001/)).toBeInTheDocument();
    expect(mockSnack).toHaveBeenCalledWith('Recorded. Receipt BS-0001.', { variant: 'success' });
  });

  test('a booking in a project the person cannot see has no Confirm', async () => {
    renderReviewPage();
    await screen.findByText('Rohan Shah');
    const line = screen.getByTestId('line-l2');
    expect(within(line).getByText('A booking in a project you do not have access to')).toBeInTheDocument();
    expect(within(line).queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
    expect(within(line).getByRole('button', { name: 'Change' })).toBeInTheDocument();
  });

  test('"Confirm all Sure ones" asks with the count and ₹ total and sends exactly those', async () => {
    const afterwards = { ...statement, summary: { ...summary, sure: { count: 0, total: 0 } } };
    bankStatementAPI.confirmSure.mockImplementation(() => ok({ recorded: 8, failed: [], statement: afterwards, lines: [] }));
    renderReviewPage();
    await screen.findByText('Rohan Shah');
    bankStatementAPI.get.mockImplementation(() => ok({ statement: afterwards, lines: [], undoNote: UNDO }));

    fireEvent.click(screen.getByRole('button', { name: /Confirm all Sure ones/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(
      'Record 8 payments totalling ₹35,00,000? Each is recorded as a bank transfer on its value date.',
    )).toBeInTheDocument();
    expect(bankStatementAPI.confirmSure).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Record 8 payments' }));
    expect(bankStatementAPI.confirmSure).toHaveBeenCalledWith('s1', { count: 8, total: 3500000 });
    // The statement is loaded again afterwards, and nothing Sure is left to confirm.
    expect(await screen.findByText('Nothing is waiting for you on this statement.')).toBeInTheDocument();
    expect(mockSnack).toHaveBeenCalledWith('Recorded 8 payments.', { variant: 'success' });
    expect(screen.queryByRole('button', { name: /Confirm all Sure ones/ })).not.toBeInTheDocument();
  });

  test('if the list changed, the server\'s words are shown and the statement is loaded again', async () => {
    bankStatementAPI.confirmSure.mockImplementation(() =>
      Promise.reject({ response: { status: 409, data: { message: 'The list changed since you looked. Please check it again.' } } }));
    renderReviewPage();
    await screen.findByText('Rohan Shah');
    expect(bankStatementAPI.get).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Confirm all Sure ones/ }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Record 8 payments' }));

    expect(await screen.findByText('The list changed since you looked. Please check it again.')).toBeInTheDocument();
    await waitFor(() => expect(bankStatementAPI.get).toHaveBeenCalledTimes(2));
    await settle();
  });

  test('"Confirm all Sure ones" is not offered when nothing is Sure', async () => {
    bankStatementAPI.get.mockImplementation(() =>
      ok({ statement: { ...statement, summary: { ...summary, sure: { count: 0, total: 0 } } }, lines: [sureLine], undoNote: UNDO }));
    renderReviewPage();
    await screen.findByText('Rohan Shah');
    expect(screen.queryByRole('button', { name: /Confirm all Sure ones/ })).not.toBeInTheDocument();
  });

  test('without the Record payments permission the person can review but sees no Confirm', async () => {
    mockAuth = authWith(['payments:bank_statement']);
    renderReviewPage();
    await screen.findByText('Rohan Shah');
    expect(screen.getByText(NO_RECORD_WORDS)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirm all Sure ones/ })).not.toBeInTheDocument();
    expect(within(screen.getByTestId('line-l1')).getByRole('button', { name: 'Change' })).toBeInTheDocument();
    expect(within(screen.getByTestId('line-l1')).getByRole('button', { name: 'Not a buyer payment' })).toBeInTheDocument();
  });

  test('the company owner can do everything', async () => {
    mockAuth = authWith([], true);
    renderReviewPage();
    await screen.findByText('Rohan Shah');
    expect(within(screen.getByTestId('line-l1')).getByRole('button', { name: 'Confirm' })).toBeInTheDocument();
    expect(screen.queryByText(NO_RECORD_WORDS)).not.toBeInTheDocument();
  });

  test('Change: find another booking, split the money across its instalments, then record after the question', async () => {
    bankStatementAPI.searchBookings.mockImplementation(() => ok({
      bookings: [{
        saleId: 'sale2',
        paymentPlanId: 'pp2',
        buyerName: 'Ritu Shah',
        unit: 'A-101',
        projectName: 'Skyline Towers',
        outstanding: 900000,
        installments: [
          { installmentId: 'i7', installmentNumber: 7, description: 'Plinth', pending: 300000, dueDate: '2026-11-01T00:00:00.000Z', status: 'overdue' },
          { installmentId: 'i8', installmentNumber: 8, description: 'First slab', pending: 600000, dueDate: '2027-01-01T00:00:00.000Z', status: 'pending' },
        ],
      }],
    }));
    bankStatementAPI.confirmLine.mockImplementation(() =>
      ok({ line: { ...sureLine, state: 'recorded', recorded: { transactionNumber: 'BS-0002' } }, statement }));

    renderReviewPage();
    await screen.findByText('Rohan Shah');
    fireEvent.click(within(screen.getByTestId('line-l1')).getByRole('button', { name: 'Change' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Find a booking'), { target: { value: 'ritu' } });
    fireEvent.click(await within(dialog).findByText('Ritu Shah — A-101, Skyline Towers'));
    await waitFor(() => expect(bankStatementAPI.searchBookings).toHaveBeenCalledWith('ritu'));

    fireEvent.click(within(dialog).getByLabelText('Split it across instalments myself'));
    fireEvent.change(within(dialog).getByLabelText('Amount for instalment 7'), { target: { value: '300000' } });
    fireEvent.change(within(dialog).getByLabelText('Amount for instalment 8'), { target: { value: '300000' } });
    expect(within(dialog).getByText('The split adds up to more than this deposit (₹5,00,000).')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Record now' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Save this buyer' })).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText('Amount for instalment 8'), { target: { value: '200000' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Record now' }));
    expect(within(dialog).getByText('Record ₹5,00,000 from Ritu Shah for A-101, Skyline Towers, received on 3 Dec 2026?')).toBeInTheDocument();
    expect(bankStatementAPI.confirmLine).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Record payment' }));
    await waitFor(() => expect(bankStatementAPI.confirmLine).toHaveBeenCalledWith('s1', 'l1', {
      paymentPlanId: 'pp2',
      allocation: { i7: 300000, i8: 200000 },
    }));
  });

  test('Change: save another buyer without recording', async () => {
    bankStatementAPI.searchBookings.mockImplementation(() => ok({
      bookings: [{ saleId: 'sale2', paymentPlanId: 'pp2', buyerName: 'Ritu Shah', unit: 'A-101', projectName: 'Skyline Towers', outstanding: 900000, installments: [] }],
    }));
    bankStatementAPI.changeMatch.mockImplementation(() =>
      ok({ line: { ...sureLine, confidence: 'chosen', match: { ...sureLine.match, buyerName: 'Ritu Shah', unit: 'A-101' } }, statement }));

    renderReviewPage();
    await screen.findByText('Rohan Shah');
    fireEvent.click(within(screen.getByTestId('line-l1')).getByRole('button', { name: 'Change' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Find a booking'), { target: { value: 'A-101' } });
    fireEvent.click(await within(dialog).findByText('Ritu Shah — A-101, Skyline Towers'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save this buyer' }));

    await waitFor(() => expect(bankStatementAPI.changeMatch).toHaveBeenCalledWith('s1', 'l1', { saleId: 'sale2', paymentPlanId: 'pp2' }));
    expect(bankStatementAPI.confirmLine).not.toHaveBeenCalled();
    expect(await screen.findByText('Chosen by you')).toBeInTheDocument();
    expect(screen.getByText('Ritu Shah')).toBeInTheDocument();
  });

  test('Not a buyer payment with a note, then Put back', async () => {
    const setAsideLine = { ...sureLine, state: 'not_buyer', note: 'Rent from shop 3', handledBy: 'Priya Mehta' };
    bankStatementAPI.notBuyer.mockImplementation(() => ok({ line: setAsideLine, statement }));
    bankStatementAPI.reopen.mockImplementation(() => ok({ line: sureLine, statement }));

    renderReviewPage();
    await screen.findByText('Rohan Shah');
    fireEvent.click(within(screen.getByTestId('line-l1')).getByRole('button', { name: 'Not a buyer payment' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('What is this money? (optional)'), { target: { value: 'Rent from shop 3' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Not a buyer payment' }));
    await waitFor(() => expect(bankStatementAPI.notBuyer).toHaveBeenCalledWith('s1', 'l1', { note: 'Rent from shop 3' }));

    const line = screen.getByTestId('line-l1');
    expect(await within(line).findByText(/Rent from shop 3/)).toBeInTheDocument();
    fireEvent.click(within(line).getByRole('button', { name: 'Put back' }));
    await waitFor(() => expect(bankStatementAPI.reopen).toHaveBeenCalledWith('s1', 'l1'));
  });

  test('already recorded lines say why; recorded lines show the receipt', async () => {
    bankStatementAPI.get.mockImplementation(() => ok({
      statement,
      undoNote: UNDO,
      lines: [
        { ...sureLine, _id: 'l5', state: 'already_recorded', alreadyRecorded: { transactionNumber: 'TXN-77', buyerName: 'Rohan Shah', amount: 500000, paymentDate: '2026-12-02T00:00:00.000Z', why: 'Same reference ICICN52026120312345' } },
        { ...sureLine, _id: 'l6', state: 'recorded', recorded: { transactionNumber: 'BS-0009', recordedBy: 'Priya Mehta' } },
      ],
    }));
    renderReviewPage();
    const done = await screen.findByTestId('line-l5');
    expect(within(done).getByText('Already recorded')).toBeInTheDocument();
    expect(within(done).getByText('Same reference ICICN52026120312345')).toBeInTheDocument();
    expect(within(done).queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
    const rec = screen.getByTestId('line-l6');
    expect(within(rec).getByText(/receipt BS-0009/)).toBeInTheDocument();
    expect(within(rec).queryByRole('button')).not.toBeInTheDocument();
  });

  test('the notice from the upload is shown, and the tabs ask the server for that group', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/payments/bank-statements/s1', state: { notice: 'You uploaded this same file on 10 Dec 2026. Here it is.' } }]}>
        <Routes>
          <Route path="/payments/bank-statements/:id" element={<BankStatementReviewPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('You uploaded this same file on 10 Dec 2026. Here it is.')).toBeInTheDocument();
    await screen.findByText('Rohan Shah');
    fireEvent.click(screen.getByRole('tab', { name: 'Left over' }));
    await waitFor(() => expect(bankStatementAPI.get).toHaveBeenLastCalledWith('s1', { show: 'left_over' }));
    await settle();
  });
});
