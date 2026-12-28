import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * The seed writes rows the application would otherwise write through its services, so what a service
 * would have filled in has to be filled in by hand here — and a missing column shows up as a bug in a
 * screen, on a seeded database, rather than as a missing line in a fixture.
 *
 * A source sweep rather than a database test, so it fails on the pull request that deletes the line.
 */
const SEED = readFileSync(join(__dirname, 'seed.ts'), 'utf8');

describe('the seed', () => {
    it('writes the slot every class was generated for, as the generator does', () => {
        // Without it every seeded class reads as one the office placed by hand: `followGroup` leaves
        // it behind when its group moves to another day, and the generator writes a second class
        // beside it — which is what the end-to-end testing of 25 September 2026 found on a seeded
        // database, and stage is one.
        expect(SEED).toMatch(/scheduledFor: date,/);
    });
});
