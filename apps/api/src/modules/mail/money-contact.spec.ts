import { moneyContact } from './money-contact';

const main = { firstName: 'Dan', email: 'dan@example.com', phone: '+40722000001' };
const second = { secondFirstName: 'Ana', secondEmail: 'ana@example.com', secondPhone: '+40722000002' };

describe('moneyContact', () => {
    it('is the parent on the invoice unless the family asked otherwise', () => {
        expect(moneyContact({ ...main, ...second, messagesToSecond: false })).toEqual(main);
        expect(moneyContact(main)).toEqual(main);
    });

    it('is the other parent when the family asked for that', () => {
        expect(moneyContact({ ...main, ...second, messagesToSecond: true })).toEqual({
            firstName: 'Ana',
            email: 'ana@example.com',
            phone: '+40722000002',
        });
    });

    it('falls back to the main parent for what the other one did not leave', () => {
        expect(moneyContact({ ...main, ...second, secondEmail: null, messagesToSecond: true })).toEqual({
            firstName: 'Dan',
            email: 'dan@example.com',
            phone: '+40722000002',
        });
        expect(moneyContact({ ...main, messagesToSecond: true })).toEqual(main);
    });
});
