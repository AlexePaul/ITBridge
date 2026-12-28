import { matchClients, normalizePlace, placeProblem, readPastedClients, suggestedClient } from './smartbill-client.rules';

const client = (name: string) => ({ name, address: 'Str. Exemplu 1', city: 'Sector 6', county: 'Bucuresti' });
const family = (id: number, lastName: string, firstName: string, second: { secondFirstName?: string; secondLastName?: string } = {}) => ({
    id,
    lastName,
    firstName,
    ...second,
});

describe('the place on an invoice', () => {
    it.each([
        ['sector 6', 'Bucuresti'],
        ['Sectorul 6', 'București'],
        ['Bucuresti', 'Sector 6'],
    ])('reads „%s", „%s" as sector 6 of Bucharest', (city, county) => {
        expect(normalizePlace(city, county)).toEqual({ city: 'Sector 6', county: 'Bucuresti' });
    });

    it('refuses Bucharest without its sector, and a place half filled in', () => {
        expect(placeProblem(normalizePlace('Bucuresti', 'București'))).toBe('sector');
        expect(placeProblem({ city: 'Chitila', county: '' })).toBe('missing');
        expect(placeProblem({ city: 'Chitila', county: 'Ilfov' })).toBeNull();
    });
});

describe('a list pasted from SmartBill', () => {
    it('reads the invoice report, one client however many invoices, and splits the address', () => {
        const text = [
            'Raport facturi',
            '',
            'Nr. crt.\tClient\tCIF\tAdresa\tFactura',
            '1\tPop Ana\t-\tStr. Exemplu 1, bl A, Loc.sector 6, Jud. Bucuresti, Tara Romania\tX0001',
            '2\tPop Ana\t-\tStr. Exemplu 1, bl A, Loc.sector 6, Jud. Bucuresti, Tara Romania\tX0002',
            '3\tIonescu Dan\t-\t"Str. Alta 2, Loc.Chitila, Jud. Ilfov, Tara Romania"\tX0003',
            '\t\t\t\tTotal',
        ].join('\r\n');
        expect(readPastedClients(text)).toEqual([
            { name: 'Pop Ana', address: 'Str. Exemplu 1, bl A', city: 'Sector 6', county: 'Bucuresti' },
            { name: 'Ionescu Dan', address: 'Str. Alta 2', city: 'Chitila', county: 'Ilfov' },
        ]);
    });

    it('reads the client list, with the place in its own columns', () => {
        expect(readPastedClients('Denumire*\tCIF\tAdresă\tLocalitate\tJudeț\nPop Ana\t-\tStr. X 1\tSector 2\tBucurești')).toEqual([
            { name: 'Pop Ana', address: 'Str. X 1', city: 'Sector 2', county: 'Bucuresti' },
        ]);
    });

    it('says when there is no heading to read by', () => {
        expect(readPastedClients('Pop Ana\tStr. X 1')).toBeNull();
    });
});

describe('matching families to clients', () => {
    it('takes the parent on the invoice, then the other one', () => {
        const matched = matchClients(
            [family(1, 'Pop', 'Ana'), family(2, 'Ionescu', 'Maria', { secondFirstName: 'Dan', secondLastName: 'Ionescu' })],
            [client('POP ANA-MARIA'), client('Dan Ionescu')],
        );
        expect(matched.get(1)?.name).toBe('POP ANA-MARIA');
        expect(matched.get(2)?.name).toBe('Dan Ionescu');
    });

    it('leaves two clients for a family, two families for a client and a client without a sector to a person', () => {
        expect(matchClients([family(1, 'Pop', 'Ana Maria')], [client('Pop Ana'), client('Pop Maria')]).size).toBe(0);
        expect(matchClients([family(1, 'Pop', 'Ana'), family(2, 'Pop', 'Ana Maria')], [client('Pop Ana Maria')]).size).toBe(0);
        expect(matchClients([family(1, 'Pop', 'Ana')], [{ ...client('Pop Ana'), city: 'Bucuresti' }]).size).toBe(0);
    });
});

it('opens the form with the sector already read from the address', () => {
    expect(suggestedClient({ firstName: 'Ana', lastName: 'Pop', address: 'Str. X 1, sector 3' })).toMatchObject({
        name: 'Pop Ana',
        city: 'Sector 3',
        county: 'Bucuresti',
    });
    expect(suggestedClient({ firstName: 'Ana', lastName: 'Pop', address: 'Str. X 1, București' })).toMatchObject({ city: '', county: 'Bucuresti' });
    expect(suggestedClient({ firstName: 'Ana', lastName: 'Pop', address: null })).toMatchObject({ address: '', city: '', county: '' });
});
