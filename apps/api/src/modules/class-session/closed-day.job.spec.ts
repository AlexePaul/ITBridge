import { composeClosedDayNotice, dayAfter } from './closed-day.job';

describe('the notice about a closed day', () => {
    const scratch = { groupId: 1, groupName: 'Scratch', startTime: '16:00', period: 'Boboteaza' };
    const python = { groupId: 2, groupName: 'Python', startTime: '18:00', period: 'Boboteaza' };

    it('names the group, the reason and the hour when there is one class', () => {
        const notice = composeClosedDayNotice('2027-01-06', [scratch]);
        expect(notice.title).toBe('Scratch: mâine nu se ține ora');
        expect(notice.body).toBe('Boboteaza (miercuri, 6 ianuarie): 16:00. Părinții nu sunt anunțați automat. Apasă dacă vrei s-o muți.');
    });

    it('is one message for several classes, with the reason said once', () => {
        const notice = composeClosedDayNotice('2027-01-06', [scratch, python]);
        expect(notice.title).toBe('Mâine nu se țin 2 ore');
        expect(notice.body).toContain('Boboteaza (miercuri, 6 ianuarie): Scratch 16:00, Python 18:00.');
        expect(notice.bodyText).toContain('- Python, 18:00');
    });

    it('reads tomorrow on the school’s calendar, across a year', () => {
        // 22:30Z is already half past midnight on the 1st in Bucharest.
        expect(dayAfter(new Date('2026-12-31T22:30:00Z'))).toBe('2027-01-02');
        expect(dayAfter(new Date('2026-12-31T08:00:00Z'))).toBe('2027-01-01');
    });
});
