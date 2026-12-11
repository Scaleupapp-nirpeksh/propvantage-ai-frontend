// File: src/components/reports/scheduleWords.test.js
import {
  scheduleToWords, toServerSchedule, timeLabel, timeOptions, ordinal, zoneLabel, zoneOptions,
  normalizeZone, isEmail, addRecipients, DAY_OPTIONS, DATE_OPTIONS, FREQUENCIES,
} from './scheduleWords';

describe('schedule in words', () => {
  it('says nothing when the report is not sent regularly', () => {
    expect(scheduleToWords(null)).toBeNull();
    expect(scheduleToWords({ enabled: false, frequency: 'weekly' })).toBeNull();
  });

  it('describes a weekly schedule by day name (server dayOfWeek: Sunday = 0)', () => {
    expect(scheduleToWords({ enabled: true, frequency: 'weekly', dayOfWeek: 1, time: '09:00' })).toBe('Every Monday at 9:00 am');
    expect(scheduleToWords({ enabled: true, frequency: 'weekly', dayOfWeek: 0, time: '18:00' })).toBe('Every Sunday at 6:00 pm');
  });

  it('describes monthly and three-monthly schedules', () => {
    expect(scheduleToWords({ enabled: true, frequency: 'monthly', dayOfMonth: 1, time: '08:00' })).toBe('Every month on the 1st at 8:00 am');
    expect(scheduleToWords({ enabled: true, frequency: 'monthly', dayOfMonth: 22, time: '13:00' })).toBe('Every month on the 22nd at 1:00 pm');
    expect(scheduleToWords({ enabled: true, frequency: 'quarterly', time: '09:00' }))
      .toBe('Every 3 months, on 1 Jan, 1 Apr, 1 Jul and 1 Oct, at 9:00 am');
  });

  it('adds the time zone in words when asked', () => {
    expect(scheduleToWords({ enabled: true, frequency: 'weekly', dayOfWeek: 1, time: '09:00', timezone: 'Asia/Kolkata' }, { withZone: true }))
      .toBe('Every Monday at 9:00 am, India time (IST)');
  });

  it('does not invent words for a frequency the server cannot run', () => {
    expect(scheduleToWords({ enabled: true, frequency: 'daily', time: '09:00' })).toBeNull();
  });
});

describe('what is sent to the server', () => {
  it('offers only the frequencies the server accepts', () => {
    expect(FREQUENCIES).toEqual(['weekly', 'monthly', 'quarterly']);
  });

  it('keeps a good schedule exactly as it is', () => {
    const s = { enabled: true, frequency: 'weekly', dayOfWeek: 5, dayOfMonth: 12, time: '17:00', timezone: 'Asia/Dubai' };
    expect(toServerSchedule(s)).toEqual(s);
  });

  it('never sends nextRunAt or other extra fields', () => {
    const out = toServerSchedule({ enabled: true, frequency: 'monthly', dayOfMonth: 3, time: '09:00', timezone: 'Asia/Kolkata', nextRunAt: '2026-12-14T03:30:00.000Z', _key: 'x' });
    expect(Object.keys(out).sort()).toEqual(['dayOfMonth', 'dayOfWeek', 'enabled', 'frequency', 'time', 'timezone']);
  });

  it('repairs values the server would reject or change', () => {
    const out = toServerSchedule({ enabled: 1, frequency: 'daily', dayOfWeek: 9, dayOfMonth: 31, time: '9am', timezone: '' });
    expect(out).toEqual({ enabled: true, frequency: 'weekly', dayOfWeek: 6, dayOfMonth: 28, time: '09:00', timezone: 'Asia/Kolkata' });
  });

  it('uses the current name for India time', () => {
    expect(normalizeZone('Asia/Calcutta')).toBe('Asia/Kolkata');
    expect(toServerSchedule({ timezone: 'Asia/Calcutta' }).timezone).toBe('Asia/Kolkata');
  });
});

describe('pick lists', () => {
  it('shows times as whole hours in 12-hour words, with 24-hour values', () => {
    const options = timeOptions();
    expect(options[0]).toEqual({ value: '06:00', label: '6:00 am' });
    expect(options[options.length - 1]).toEqual({ value: '22:00', label: '10:00 pm' });
    expect(options.every((o) => /^\d\d:00$/.test(o.value))).toBe(true);
  });

  it('keeps an already saved time that is not on the list', () => {
    expect(timeOptions('07:30').map((o) => o.value)).toContain('07:30');
    expect(timeLabel('07:30')).toBe('7:30 am');
    expect(timeLabel('00:00')).toBe('12:00 am');
    expect(timeLabel('12:00')).toBe('12:00 pm');
  });

  it('lists days Monday first with the server numbers', () => {
    expect(DAY_OPTIONS[0]).toEqual({ value: 1, label: 'Monday' });
    expect(DAY_OPTIONS[6]).toEqual({ value: 0, label: 'Sunday' });
  });

  it('lists dates 1st to 28th only', () => {
    expect(DATE_OPTIONS).toHaveLength(28);
    expect(DATE_OPTIONS[27]).toEqual({ value: 28, label: '28th' });
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd']);
  });

  it('names time zones in words and always includes the browser and saved zone', () => {
    expect(zoneLabel('Asia/Kolkata')).toBe('India time (IST)');
    expect(zoneLabel('Asia/Calcutta')).toBe('India time (IST)');
    expect(zoneLabel('Asia/Hong_Kong')).toBe('Hong Kong time');
    const options = zoneOptions('Asia/Hong_Kong', 'Australia/Sydney');
    expect(options[0]).toEqual({ value: 'Asia/Kolkata', label: 'India time (IST)' });
    expect(options.map((o) => o.value)).toEqual(expect.arrayContaining(['Asia/Hong_Kong', 'Australia/Sydney']));
    expect(zoneOptions('Asia/Kolkata', 'Asia/Calcutta').filter((o) => o.value === 'Asia/Kolkata')).toHaveLength(1);
  });
});

describe('people who get the report', () => {
  it('checks an email address', () => {
    expect(isEmail('asha@company.com')).toBe(true);
    expect(isEmail(' asha@company.co.in ')).toBe(true);
    expect(isEmail('asha@company')).toBe(false);
    expect(isEmail('asha')).toBe(false);
    expect(isEmail('')).toBe(false);
  });

  it('adds several emails at once and skips repeats', () => {
    const { recipients, error } = addRecipients([{ email: 'a@b.com', name: 'Asha' }], 'c@d.com, A@B.com; e@f.in');
    expect(error).toBeNull();
    expect(recipients).toEqual([{ email: 'a@b.com', name: 'Asha' }, { email: 'c@d.com' }, { email: 'e@f.in' }]);
  });

  it('adds nobody and says what is wrong when an email is not complete', () => {
    const start = [{ email: 'a@b.com' }];
    const { recipients, error } = addRecipients(start, 'c@d.com, rahul@');
    expect(recipients).toBe(start);
    expect(error).toMatch(/"rahul@" is not a full email address/);
  });
});
