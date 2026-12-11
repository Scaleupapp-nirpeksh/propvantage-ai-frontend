import { LEAD_STATUSES, allowedNextStatuses, statusLabel, canMoveLeadStage, stageMoveRefusal } from './leadStatusMachine';

describe('frontend lead status machine (mirror of backend)', () => {
  it('lists the 7 funnel statuses (excludes the pending intake state)', () => {
    expect(LEAD_STATUSES).toEqual(['New', 'Qualified', 'Site Visit Completed', 'Negotiating', 'Booked', 'Lost', 'Revived']);
  });
  it('allowedNextStatuses matches the backend transitions', () => {
    expect(allowedNextStatuses('New')).toEqual(['Qualified', 'Lost']);
    expect(allowedNextStatuses('Qualified')).toEqual(['Site Visit Completed', 'Lost']);
    expect(allowedNextStatuses('Site Visit Completed')).toEqual(['Negotiating', 'Booked', 'Lost']);
    expect(allowedNextStatuses('Negotiating')).toEqual(['Booked', 'Lost']);
    expect(allowedNextStatuses('Lost')).toEqual(['Revived']);
    expect(allowedNextStatuses('Revived')).toEqual(['Site Visit Completed', 'Negotiating']);
    expect(allowedNextStatuses('Booked')).toEqual(['Lost']);
  });
  it('statusLabel gives the default stage name; the value itself is untouched', () => {
    expect(statusLabel('Booked')).toBe('Booked');
    expect(statusLabel('Site Visit Completed')).toBe('Site Visit Completed');
    expect(statusLabel('Revived')).toBe('Revived');
    expect(statusLabel(undefined)).toBe(undefined);
  });
  it('canMoveLeadStage allows only the moves the server allows', () => {
    expect(canMoveLeadStage('New', 'Qualified')).toBe(true);
    expect(canMoveLeadStage('New', 'Booked')).toBe(false);
    expect(canMoveLeadStage('Lost', 'Revived')).toBe(true);
    expect(canMoveLeadStage('Lost', 'New')).toBe(false);
    expect(canMoveLeadStage('pending', 'New')).toBe(false);
  });
  it('stageMoveRefusal says where the lead can go, by stage name', () => {
    expect(stageMoveRefusal('New', 'Qualified')).toBe('');
    expect(stageMoveRefusal('New', 'Booked')).toBe('A lead in "New" can only move to Qualified or Lost.');
    expect(stageMoveRefusal('Lost', 'New')).toBe('A lead in "Lost" can only move to Revived.');
    expect(stageMoveRefusal('Site Visit Completed', 'New')).toBe('A lead in "Site Visit Completed" can only move to Negotiating, Booked or Lost.');
  });
});
