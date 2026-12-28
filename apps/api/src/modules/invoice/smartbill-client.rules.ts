import { foldDiacritics } from 'src/common/fold-diacritics';
import { samePerson } from 'src/common/person-name';
import type { SmartBillClient } from 'src/entities/profile.entity';

/**
 * The client an invoice is written to is the one the school already has in SmartBill, copied to the
 * letter. SmartBill's API has no way to point at a client: an invoice carries the name and address
 * it is given, so the platform keeps those of the real client and never its own version of them.
 */

const SECTOR = /\bsector(?:ul)?\s*([1-6])\b/;

/**
 * The place as e-Factura wants it: in Bucharest the city is `Sector 1`…`Sector 6` and the county
 * `Bucuresti`, or ANAF refuses the invoice. The two are often typed the other way round.
 */
export function normalizePlace(city: string, county: string): { city: string; county: string } {
    const plain = (text: string) => foldDiacritics(text).replace(/\s+/g, ' ').trim();
    const sector = SECTOR.exec(plain(city)) ?? SECTOR.exec(plain(county));
    if (sector) return { city: `Sector ${sector[1]}`, county: 'Bucuresti' };
    return { city: city.trim(), county: plain(county) === 'bucuresti' ? 'Bucuresti' : county.trim() };
}

/** What stops the place from being accepted, or `null`. */
export function placeProblem(place: { city: string; county: string }): 'missing' | 'sector' | null {
    if (!place.city || !place.county) return 'missing';
    const inBucharest = [place.city, place.county].some((text) => /\b(bucuresti|sector)/.test(foldDiacritics(text)));
    return inBucharest && !/^Sector [1-6]$/.test(place.city) ? 'sector' : null;
}

/** `Str. X 1, Loc.Sector 6, Jud. Bucuresti, Tara Romania`: how SmartBill's reports write an address. */
const FULL_ADDRESS = /^(?:(.*?),)?\s*Loc\.\s*(.*?),\s*Jud\.\s*(.*?)(?:,\s*[TȚŢ]ara\b.*)?$/i;

const HEADERS = {
    name: ['client', 'denumire', 'nume', 'denumire client', 'nume client'],
    address: ['adresa'],
    city: ['localitate', 'oras'],
    county: ['judet'],
};

/**
 * The clients in a table copied from a SmartBill Excel: the client list or a report of invoices.
 * Columns are found by their heading. `null` when the text has no heading to read it by.
 */
export function readPastedClients(text: string): SmartBillClient[] | null {
    const rows = text.split(/\r?\n/).map((line) =>
        line.split('\t').map((cell) =>
            cell
                .trim()
                .replace(/^"(.*)"$/, '$1')
                .replace(/""/g, '"')
                .trim(),
        ),
    );
    const titles = (row: string[]) => row.map((cell) => foldDiacritics(cell).replace(/[*.:]/g, '').trim());
    const at = rows.findIndex((row) => titles(row).some((cell) => HEADERS.name.includes(cell)) && titles(row).some((cell) => HEADERS.address.includes(cell)));
    if (at === -1) return null;

    const heading = titles(rows[at]);
    const column = (names: string[]) => heading.findIndex((cell) => names.includes(cell));
    const columns = { name: column(HEADERS.name), address: column(HEADERS.address), city: column(HEADERS.city), county: column(HEADERS.county) };

    const clients = new Map<string, SmartBillClient>();
    for (const row of rows.slice(at + 1)) {
        const cell = (index: number) => (index === -1 ? '' : (row[index] ?? ''));
        const name = cell(columns.name);
        const written = cell(columns.address);
        if (!name || !written) continue;
        const parts = FULL_ADDRESS.exec(written);
        const place = normalizePlace(cell(columns.city) || (parts?.[2] ?? ''), cell(columns.county) || (parts?.[3] ?? ''));
        const client = { name, address: parts ? (parts[1] ?? '').trim() : written, ...place };
        clients.set(clientKey(client), client);
    }
    return [...clients.values()];
}

/** Two people may share a name in SmartBill; the address tells them apart. */
export function clientKey(client: SmartBillClient): string {
    return JSON.stringify([client.name, client.address, client.city, client.county]);
}

interface Parents {
    firstName: string;
    lastName: string;
    secondFirstName?: string | null;
    secondLastName?: string | null;
}

/**
 * Whether the family is still invoiced as this client once its parents' names were edited. A typo
 * corrected keeps it; the invoice moved to the other parent, or to somebody new, does not.
 */
export function keepsClient(clientName: string, before: Parents, after: Parents): boolean {
    const main = (family: Parents) => `${family.lastName} ${family.firstName}`;
    const second = (family: Parents) => `${family.secondLastName ?? ''} ${family.secondFirstName ?? ''}`;
    if (samePerson(clientName, main(after))) return true;
    if (!samePerson(clientName, main(before)) && samePerson(clientName, second(before))) return samePerson(clientName, second(after));
    return samePerson(main(before), main(after)) || main(before) === main(after);
}

export interface FamilyForMatching extends Parents {
    id: number;
}

/**
 * Which client each family is, when the names leave no doubt: one client for the family and one
 * family for the client. The parent on the invoice is asked first, the other one only when no client
 * carries the first one's name. Everything else is left for a person.
 */
export function matchClients(families: FamilyForMatching[], clients: SmartBillClient[]): Map<number, SmartBillClient> {
    const usable = clients.filter((client) => client.address !== '' && placeProblem(client) === null);
    const candidates = families.map((family) => {
        const main = clients.filter((client) => samePerson(client.name, `${family.lastName} ${family.firstName}`));
        const other = clients.filter((client) => samePerson(client.name, `${family.secondLastName ?? ''} ${family.secondFirstName ?? ''}`));
        return { id: family.id, found: main.length > 0 ? main : other };
    });
    const matched = new Map<number, SmartBillClient>();
    for (const { id, found } of candidates) {
        if (found.length !== 1 || !usable.includes(found[0])) continue;
        if (candidates.filter((other) => other.found.includes(found[0])).length > 1) continue;
        matched.set(id, found[0]);
    }
    return matched;
}

/** What the form opens with for a family that has no client yet; the sector is read off the address when it is there. */
export function suggestedClient(family: { firstName: string; lastName: string; address?: string | null }): SmartBillClient {
    const address = family.address?.trim() ?? '';
    const sector = /\bsector(?:ul)?\s*([1-6])\b/.exec(foldDiacritics(address));
    return {
        name: `${family.lastName} ${family.firstName}`.trim(),
        address,
        city: sector ? `Sector ${sector[1]}` : '',
        county: sector || foldDiacritics(address).includes('bucuresti') ? 'Bucuresti' : '',
    };
}
