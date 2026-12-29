import { claimsLead, leadsOfFamily, messagesOfFamily } from './family-rows';

/**
 * The address clause: one mailbox whatever its capitals, like `sameAddress` and the unique index on
 * profiles — an exact comparison missed the lead typed `ana@…` for the family on file as `Ana@…`.
 */
const mailbox = (email: string) => expect.objectContaining({ type: 'raw', objectLiteralParameters: { mailbox: email } });

describe('leadsOfFamily', () => {
    const family = { id: 7, email: 'ana@example.com', phone: '+40712345678' };

    it('matches the link first, because that is the one that cannot be wrong', () => {
        expect(leadsOfFamily(family)[0]).toEqual({ profile: { id: 7 } });
    });

    it('also matches its addresses, so a lead an admin typed in is found', () => {
        expect(leadsOfFamily(family)).toEqual([{ profile: { id: 7 } }, { parentEmail: mailbox('ana@example.com') }, { parentPhone: '+40712345678' }]);
    });

    /**
     * The guard that matters: `findOne({ where: { email: undefined } })` drops the condition rather
     * than matching null, so a clause built from a missing address would read as "every lead" — and
     * an erasure would take the whole table with it.
     */
    it('leaves out an address the family does not have', () => {
        expect(leadsOfFamily({ id: 7, email: null, phone: null })).toEqual([{ profile: { id: 7 } }]);
        expect(leadsOfFamily({ id: 7, email: 'ana@example.com', phone: null })).toEqual([{ profile: { id: 7 } }, { parentEmail: mailbox('ana@example.com') }]);
    });

    it('never returns an empty list, so the caller always has the link to fall back on', () => {
        expect(leadsOfFamily({ id: 7, email: null, phone: null })).toHaveLength(1);
    });
});

describe('messagesOfFamily', () => {
    it('finds the messages written to the family, and those sent to its address', () => {
        expect(messagesOfFamily({ id: 7, email: 'ana@example.com' })).toEqual([{ profile: { id: 7 } }, { to: mailbox('ana@example.com') }]);
    });

    /** Never an empty list: `where: []` is no condition at all, and an erasure would take the queue. */
    it('keeps only the link when the family has no address', () => {
        expect(messagesOfFamily({ id: 7, email: null })).toEqual([{ profile: { id: 7 } }]);
    });
});

describe('claimsLead', () => {
    const lead = { parentEmail: 'ana@example.com', parentPhone: '+40712345678' };

    it('claims a lead at the family address, whatever its capitals, or at its number', () => {
        expect(claimsLead({ id: 7, email: 'Ana@Example.com' }, lead)).toBe(true);
        expect(claimsLead({ id: 7, phone: '+40712345678' }, lead)).toBe(true);
    });

    it('does not claim a lead with no address by a family with none', () => {
        expect(claimsLead({ id: 7, email: null, phone: null }, { parentEmail: null, parentPhone: null })).toBe(false);
    });
});
