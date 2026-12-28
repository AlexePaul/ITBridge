import { vacationTick } from './vacation-tick';

describe('the vacation tick of a class that changes day', () => {
    const tick = (over: Partial<Parameters<typeof vacationTick>[0]>) =>
        vacationTick({ isVacation: false, sameDay: false, isOptional: false, wasOptional: false, ...over });

    it('is on for any class held in a holiday with optional classes', () => {
        expect(tick({ isOptional: true })).toBe(true);
        expect(tick({ isOptional: true, sameDay: true })).toBe(true);
    });

    it('comes off a class that leaves the holiday that gave it', () => {
        expect(tick({ isVacation: true, wasOptional: true })).toBe(false);
    });

    it('stays where somebody put it by hand', () => {
        expect(tick({ isVacation: true })).toBe(true);
        expect(tick({ isVacation: true, sameDay: true })).toBe(true);
    });
});
