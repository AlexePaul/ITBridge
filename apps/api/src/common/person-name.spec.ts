import { samePerson } from './person-name';

describe('samePerson', () => {
    it.each([
        ['Pop Ana', 'ANA POP'],
        ['Ștefănescu Ioana', 'Stefanescu  Ioana'],
        ['Ana Pop', 'POP ANA-MARIA'],
        ['Pop Ana', 'Dna Pop Ana-Maria'],
    ])('reads „%s" and „%s" as one person', (a, b) => {
        expect(samePerson(a, b)).toBe(true);
        expect(samePerson(b, a)).toBe(true);
    });

    it.each([
        ['Ana', 'Ana Pop'],
        ['Pop Ana', 'Pop Mihai'],
        ['Alex Ionescu', 'Alex Popescu'],
        ['', ''],
    ])('keeps „%s" and „%s" apart', (a, b) => {
        expect(samePerson(a, b)).toBe(false);
    });
});
