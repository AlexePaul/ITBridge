import type { Profile } from 'src/entities/profile.entity';

type Parents = Pick<Profile, 'firstName' | 'email'> & Partial<Pick<Profile, 'phone' | 'secondFirstName' | 'secondPhone' | 'secondEmail' | 'messagesToSecond'>>;

/**
 * Who the school writes to. The invoice is always on the main parent's name; a family may ask that
 * every message, about classes and money alike, goes to the other one.
 *
 * Whatever the chosen parent did not leave falls back to the main one: a message to the wrong parent
 * of the right family is better than one nobody reads.
 */
export function familyContact(family: Parents): { firstName: string; email: string | null; phone: string | null } {
    const main = { firstName: family.firstName ?? '', email: family.email || null, phone: family.phone || null };
    if (!family.messagesToSecond || !family.secondFirstName) return main;
    const byEmail = family.secondEmail || null;
    return {
        // The greeting follows the address: a letter that lands with the main parent names them.
        firstName: byEmail || !main.email ? family.secondFirstName : main.firstName,
        email: byEmail ?? main.email,
        phone: family.secondPhone || main.phone,
    };
}
