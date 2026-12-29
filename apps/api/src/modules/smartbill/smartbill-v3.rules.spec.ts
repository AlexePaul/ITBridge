import { classifyV3Failure, describeV3Failure, readClientPage } from './smartbill-v3.rules';

describe('a page of V3 clients', () => {
    it('keeps the name and the place, and the cursor of the next page', () => {
        const page = readClientPage({
            items: [
                { id: 'cus_1', name: 'Pop Ana', address: 'Str. X 1', city: 'Sector 1', county: 'Bucuresti', phone: '0700' },
                { id: 'cus_2', name: '', address: 'Str. Y 2' },
            ],
            pagination: { next: 'https://example.com/?after=cus_2', previous: null },
        });
        expect(page).toEqual({ clients: [{ name: 'Pop Ana', address: 'Str. X 1', city: 'Sector 1', county: 'Bucuresti' }], hasNext: true, lastId: 'cus_2' });
        expect(readClientPage({ items: [], pagination: { next: null } })).toEqual({ clients: [], hasNext: false, lastId: null });
    });

    it('is not a page without its items', () => {
        expect(readClientPage(null)).toBeNull();
        expect(readClientPage({ errorText: '' })).toBeNull();
        expect(readClientPage({ items: [] })).toBeNull();
    });
});

it('tells what a person has to fix from what passes by itself', () => {
    expect([401, 403, 404, 429, 500, 503].map(classifyV3Failure)).toEqual(['configuration', 'configuration', 'refused', 'throttled', 'ambiguous', 'ambiguous']);
    expect(describeV3Failure(403, { errors: [{ code: 'subscription_not_valid' }] })).toBe('HTTP 403 (subscription_not_valid)');
    expect(describeV3Failure(502, null)).toBe('HTTP 502');
});
