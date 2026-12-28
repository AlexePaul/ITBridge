import { familyContact } from './family-contact';

const main = { firstName: 'Dan', email: 'dan@example.com', phone: '+40722000001' };
const second = { secondFirstName: 'Ana', secondEmail: 'ana@example.com', secondPhone: '+40722000002' };

describe('familyContact', () => {
    it('is the parent on the invoice unless the family asked otherwise', () => {
        expect(familyContact({ ...main, ...second, messagesToSecond: false })).toEqual(main);
        expect(familyContact(main)).toEqual(main);
    });

    it('is the other parent when the family asked for that', () => {
        expect(familyContact({ ...main, ...second, messagesToSecond: true })).toEqual({
            firstName: 'Ana',
            email: 'ana@example.com',
            phone: '+40722000002',
        });
    });

    it('falls back to the main parent for what the other one did not leave', () => {
        expect(familyContact({ ...main, ...second, secondEmail: null, messagesToSecond: true })).toEqual({
            firstName: 'Dan',
            email: 'dan@example.com',
            phone: '+40722000002',
        });
        expect(familyContact({ ...main, messagesToSecond: true })).toEqual(main);
    });
});
