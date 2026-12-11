// The weekly note: the questions people see, and the server field each answer
// is saved under. The `key` values are the server's field names — do not rename.

// The server accepts a weekly note only when each of the five answers has at
// least this many letters (spaces at the start and end are not counted).
// Server rule: MIN_ANSWER_LENGTH in models/weeklyReflectionModel.js.
export const MIN_LETTERS = 500;

// Roughly how many letters fit on one written line. Used only to say
// "about 3 more lines" instead of a raw letter count.
const LETTERS_PER_LINE = 50;
export const linesFor = (letters) => Math.max(1, Math.ceil(letters / LETTERS_PER_LINE));

export const QUESTIONS = [
  {
    key: 'wins',
    question: 'What went well this week?',
    hint: 'A booking, a good site visit, a customer who came back, a payment collected.',
    short: 'What went well',
  },
  {
    key: 'areasToImprove',
    question: 'What could you have done better?',
    hint: 'A follow-up you missed, a lead you lost, something you would do differently.',
    short: 'What could have been better',
  },
  {
    key: 'dislikes',
    question: 'What got stuck or slowed you down?',
    hint: 'Anything that wasted your time or stopped your work. Say it openly.',
    short: 'What got stuck',
  },
  {
    key: 'achievements',
    question: 'What did you finish this week?',
    hint: 'Bookings, site visits, follow-ups, collections, documents completed.',
    short: 'What was finished',
  },
  {
    key: 'plansNextWeek',
    question: 'What will you do next week?',
    hint: 'Leads to follow up, site visits planned, bookings you expect to close.',
    short: 'Plan for next week',
  },
];

// The one answer the server does not require.
export const OPTIONAL_QUESTION = {
  key: 'other',
  question: 'Anything else your manager should know?',
  hint: 'You can leave this empty.',
  short: 'Anything else',
};

export const SHORT_LABELS = Object.fromEntries(
  [...QUESTIONS, OPTIONAL_QUESTION].map((q) => [q.key, q.short])
);

export const EMPTY_ANSWERS = {
  wins: '', areasToImprove: '', dislikes: '', achievements: '', plansNextWeek: '', other: '',
};

// Counted the way the server counts.
export const lettersIn = (text) => (text || '').trim().length;
export const isEnough = (text) => lettersIn(text) >= MIN_LETTERS;
