import {
    byInvoiceParent,
    correctedClients,
    incompleteClients,
    keepsClient,
    listedClient,
    matchClients,
    normalizePlace,
    placeProblem,
    readPastedClients,
    suggestedClient,
} from './smartbill-client.rules';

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
        ['Sector 6, Bucuresti', 'Municipiul București'],
    ])('reads „%s", „%s" as sector 6 of Bucharest', (city, county) => {
        expect(normalizePlace(city, county)).toEqual({ city: 'Sector 6', county: 'Bucuresti' });
    });

    it('refuses Bucharest without its sector, and a place half filled in', () => {
        expect(placeProblem(normalizePlace('Bucuresti', 'București'))).toBe('sector');
        expect(placeProblem(normalizePlace('Municipiul București', 'Municipiul București'))).toBe('sector');
        expect(placeProblem(normalizePlace('Sector 7', 'Bucuresti'))).toBe('sector');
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

    it('is not misled by „Bloc." and keeps two clients of one name apart', () => {
        const clients = readPastedClients(
            [
                'Client\tAdresa',
                'Pop Ana\tStr. A 1, Bloc. 3, Loc.Chitila, Jud. Ilfov, Tara Romania',
                'Pop Ana\tStr. B 2, Loc.Sector 2, Jud. Bucuresti, Tara Romania',
                'Radu Ion\tLoc.Sector 6, Jud. Bucuresti, Tara Romania',
            ].join('\n'),
        );
        expect(clients).toHaveLength(3);
        expect(clients?.[0]).toEqual({ name: 'Pop Ana', address: 'Str. A 1, Bloc. 3', city: 'Chitila', county: 'Ilfov' });
        expect(matchClients([family(1, 'Pop', 'Ana'), family(2, 'Radu', 'Ion')], clients ?? []).size).toBe(0);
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

describe('the client once the parents are edited', () => {
    const maria = { firstName: 'Maria', lastName: 'Pop', secondFirstName: 'Dan', secondLastName: 'Pop' };
    const dan = { firstName: 'Dan', lastName: 'Pop', secondFirstName: 'Maria', secondLastName: 'Pop' };

    it('goes when the invoice moves to the other parent or to somebody new', () => {
        expect(keepsClient('Pop Maria', maria, dan)).toBe(false);
        expect(keepsClient('Pop Maria', maria, { ...maria, firstName: 'Ioana' })).toBe(false);
        expect(keepsClient('Pop Dan', maria, { ...maria, secondFirstName: 'Mihai' })).toBe(false);
    });

    it('stays through a corrected name and an edit of anything else', () => {
        expect(keepsClient('Pop Dan', maria, { ...maria, firstName: 'Mariana' })).toBe(true);
        expect(keepsClient('Pop Maria', { ...maria, firstName: 'Mria' }, maria)).toBe(true);
        expect(keepsClient('Bunica Elena', maria, { ...maria })).toBe(true);
    });
});

describe('the client list read from SmartBill', () => {
    it('finds the sector in the address when the city only says Bucharest', () => {
        expect(listedClient({ name: ' Pop Ana ', address: 'Str. X 1, Sector 3', city: 'Bucuresti', county: 'Bucuresti' })).toEqual({
            name: 'Pop Ana',
            address: 'Str. X 1, Sector 3',
            city: 'Sector 3',
            county: 'Bucuresti',
        });
        expect(listedClient({ name: 'Pop Ana', address: 'Str. X 1', city: 'Bucuresti', county: '' }).city).toBe('Bucuresti');
        expect(listedClient({ name: 'Pop Ana', address: 'Str. Sector 3', city: 'Chitila', county: 'Ilfov' }).city).toBe('Chitila');
    });

    it('names the families whose client has no address or no sector', () => {
        const families = [family(1, 'Pop', 'Ana'), family(2, 'Radu', 'Ion'), family(3, 'Stan', 'Eva')];
        const clients = [{ ...client('Pop Ana'), address: '' }, { ...client('Radu Ion'), city: 'Bucuresti' }, client('Stan Eva')];
        expect(incompleteClients(families, clients)).toEqual([1, 2]);
        expect([...matchClients(families, clients).keys()]).toEqual([3]);
    });

    it('follows a client corrected there, and only when it is certain which one it is', () => {
        const old = client('Pop Ana');
        const corrected = { ...old, address: 'Str. Noua 9' };
        expect(correctedClients([{ id: 1, client: old }], [], [corrected]).get(1)).toEqual(corrected);
        expect(correctedClients([{ id: 1, client: old }], [], [old, corrected]).size).toBe(0);
        expect(correctedClients([{ id: 1, client: old }], [], [corrected, { ...old, address: 'Str. Alta 2' }]).size).toBe(0);
        expect(correctedClients([{ id: 1, client: old }], [], [{ ...corrected, address: '' }]).size).toBe(0);
        expect(
            correctedClients(
                [
                    { id: 1, client: old },
                    { id: 2, client: corrected },
                ],
                [],
                [corrected],
            ).size,
        ).toBe(0);
        expect(correctedClients([{ id: 1, client: old }], [], []).size).toBe(0);
        expect(correctedClients([{ id: 1, client: old }], [family(2, 'Pop', 'Ana')], [corrected]).size).toBe(0);
        expect(correctedClients([{ id: 1, client: old }], [], [client('Pop Ana Maria')]).size).toBe(0);
    });

    it('does not send an invoice back to the parent it was moved away from', () => {
        const moved = [family(1, 'Pop', 'Ana', { secondFirstName: 'Ion', secondLastName: 'Pop' })];
        expect(matchClients(byInvoiceParent(moved), [client('Pop Ion')]).size).toBe(0);
    });
});
