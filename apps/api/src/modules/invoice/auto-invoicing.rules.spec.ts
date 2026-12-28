import { earliestIssueDay, lastTaughtMonth, monthsToCheck, previousMonth, stepFor } from './auto-invoicing.rules';

describe('which month is due', () => {
    // December 2026's last Monday is the 28th, so its last week ends on Sunday 3 January.
    it('is the last month whose weeks are all behind us', () => {
        expect(lastTaughtMonth('2027-01-03')).toBe('2026-11');
        expect(lastTaughtMonth('2027-01-04')).toBe('2026-12');
    });

    it('leaves two mornings after the last week: one to say so, one to issue', () => {
        expect(earliestIssueDay('2026-12')).toBe('2027-01-05');
    });

    it('crosses the year', () => {
        expect(previousMonth('2027-01')).toBe('2026-12');
    });

    it('never reaches a month from before it was turned on', () => {
        expect(monthsToCheck('2027-03-10', '2027-01')).toEqual(['2027-01', '2027-02']);
        expect(monthsToCheck('2027-01-02', '2026-12')).toEqual([]);
    });

    // Issued by hand in SmartBill: a second invoice for the same classes is the worst it could do.
    it('never reaches December 2026 or earlier, whatever it was turned on from', () => {
        expect(monthsToCheck('2027-01-10', '2026-10')).toEqual([]);
        expect(monthsToCheck('2027-02-05', '2026-10')).toEqual(['2027-01']);
    });

    it('stops looking back after three months', () => {
        expect(monthsToCheck('2027-06-10', '2026-12')).toEqual(['2027-03', '2027-04', '2027-05']);
    });
});

describe('what happens to a month this morning', () => {
    const month = '2026-12';

    it('waits while a register is missing, even if it was announced', () => {
        expect(stepFor({ month, unmarked: 1, drafts: 0, previewMonth: month, previewDay: '2027-01-04', today: '2027-01-05' })).toBe('hold');
    });

    it('waits while the rehearsal’s drafts still stand in it, whatever was announced', () => {
        expect(stepFor({ month, unmarked: 0, drafts: 2, previewMonth: month, previewDay: '2027-01-04', today: '2027-01-05' })).toBe('hold');
    });

    it('is announced first, and never issued the same day', () => {
        expect(stepFor({ month, unmarked: 0, drafts: 0, previewMonth: null, previewDay: null, today: '2027-01-04' })).toBe('announce');
        expect(stepFor({ month, unmarked: 0, drafts: 0, previewMonth: month, previewDay: '2027-01-04', today: '2027-01-04' })).toBe('announce');
    });

    it('is issued the morning after', () => {
        expect(stepFor({ month, unmarked: 0, drafts: 0, previewMonth: month, previewDay: '2027-01-04', today: '2027-01-05' })).toBe('issue');
    });

    it('is announced on its own, not on another month’s announcement', () => {
        expect(stepFor({ month, unmarked: 0, drafts: 0, previewMonth: '2026-11', previewDay: '2026-12-01', today: '2027-01-05' })).toBe('announce');
    });
});
