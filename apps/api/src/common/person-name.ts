import { foldDiacritics } from './fold-diacritics';

/** „Dl.", „Dna": written by the bank and by people, part of nobody's name. */
const TITLES = new Set(['dl', 'dna', 'dra', 'domnul', 'doamna', 'domnisoara']);

export function nameWords(name: string): string[] {
    const words = foldDiacritics(name)
        .split(/[^a-z0-9]+/)
        .filter((word) => word.length > 1 && !TITLES.has(word));
    return [...new Set(words)];
}

/**
 * Whether two spellings are the same person: order, case, diacritics and a second first name do not
 * matter. At least two words have to agree, so a first name alone never makes a match, and one name
 * has to hold the whole of the other, so two brothers are not one person.
 */
export function samePerson(a: string, b: string): boolean {
    const [short, long] = [nameWords(a), nameWords(b)].sort((x, y) => x.length - y.length);
    return short.length >= 2 && short.every((word) => long.includes(word));
}
