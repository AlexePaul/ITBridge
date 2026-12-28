import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { ProfileService } from './profile.service';
import { Profile } from 'src/entities/profile.entity';
import { Child } from 'src/entities/child.entity';
import { Invoice } from 'src/entities/invoice.entity';
import { AuditService } from 'src/modules/audit/audit.service';
import {
    createMockEntityManager,
    createMockQueryBuilder,
    createMockRepository,
    MockRepository,
    provideMockDataSource,
    provideMockRepository,
} from 'src/testing/repository.mock';

describe('ProfileService', () => {
    /** E07/S3. Field names reach the trail; values never do. */
    let audit: { recordPersonalDataChange: jest.Mock };

    /** Whoever pressed the button, in the shape `actorFrom` hands over. */
    const ACTOR = { userId: 5, username: 'ana' };
    let service: ProfileService;
    let profileRepo: MockRepository;
    let childRepo: MockRepository;
    let invoiceRepo: MockRepository;
    let manager: ReturnType<typeof createMockEntityManager>;

    beforeEach(async () => {
        profileRepo = createMockRepository();
        childRepo = createMockRepository();
        invoiceRepo = createMockRepository();
        // Nothing hanging off the family unless a test says so: `deleteProfile` looks before it
        // deletes, and a bare mock returning `undefined` would read as "there are invoices".
        childRepo.exists!.mockResolvedValue(false);
        invoiceRepo.exists!.mockResolvedValue(false);
        // Nobody else holds the address unless a test says so — the lookup `emailTakenByAnother` asks.
        profileRepo.createQueryBuilder!.mockReturnValue(createMockQueryBuilder({ exists: false }));

        audit = { recordPersonalDataChange: jest.fn(() => Promise.resolve()) };
        manager = createMockEntityManager();

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ProfileService,
                provideMockRepository(Profile, profileRepo),
                provideMockRepository(Child, childRepo),
                provideMockRepository(Invoice, invoiceRepo),
                { provide: AuditService, useValue: audit },
                provideMockDataSource(manager),
            ],
        }).compile();

        service = module.get(ProfileService);
    });

    describe('createProfile', () => {
        it('creates a family with a name and nothing else', async () => {
            // The flow from CLAUDE.md: an admin creates a Profile without a User, linking comes later.
            profileRepo.findOne!.mockResolvedValue(null);
            profileRepo.create!.mockImplementation((d: { user: unknown }) => d);
            profileRepo.save!.mockImplementation((p: unknown) => Promise.resolve(p));

            await service.createProfile({ firstName: 'Ana', lastName: 'Pop' }, ACTOR);

            expect(profileRepo.create!.mock.calls[0][0]).toEqual({ firstName: 'Ana', lastName: 'Pop' });
        });

        it('records the act and the id, never what was typed into it', async () => {
            profileRepo.findOne!.mockResolvedValue(null);
            profileRepo.create!.mockImplementation((d: unknown) => d);
            manager.save.mockImplementation((_entity: unknown, p: object) => Promise.resolve({ ...p, id: 77 }));

            await service.createProfile({ firstName: 'Ana', lastName: 'Pop', email: 'ana@pop.ro' }, ACTOR);

            // With the transaction's manager: the row and the account of it are one unit of work.
            expect(audit.recordPersonalDataChange).toHaveBeenCalledWith(
                expect.objectContaining({ actor: ACTOR, entityType: 'Profile', entityId: 77, fields: ['profile'] }),
                manager,
            );
            expect(JSON.stringify(audit.recordPersonalDataChange.mock.calls[0][0])).not.toContain('ana@pop.ro');
        });

        it('rejects an email that is already taken', async () => {
            profileRepo.findOne!.mockResolvedValue(null); // no profile on the account
            profileRepo.createQueryBuilder!.mockReturnValue(createMockQueryBuilder({ exists: true })); // email taken

            await expect(service.createProfile({ firstName: 'A', lastName: 'B', email: 'a@b.c' }, ACTOR)).rejects.toThrow(ConflictException);
        });

        /** The same mailbox in other capitals — what `forgot-password` and registration read. */
        it('compares the address the way every lookup reads it, ignoring capitals', async () => {
            const qb = createMockQueryBuilder({ exists: false });
            profileRepo.createQueryBuilder!.mockReturnValue(qb);
            profileRepo.findOne!.mockResolvedValue(null);
            profileRepo.create!.mockImplementation((d: unknown) => d);

            await service.createProfile({ firstName: 'A', lastName: 'B', email: 'Ana@Example.com' }, ACTOR);

            expect(qb.andWhereCalls).toContainEqual(['lower(profile.email) = lower(:email)', { email: 'Ana@Example.com' }]);
        });
    });

    describe('findProfiles', () => {});

    describe('updateProfile', () => {
        it('saves the edit', async () => {
            profileRepo.findOne!.mockResolvedValue({ erasedAt: null, id: 1 });
            profileRepo.save!.mockImplementation((p: unknown) => Promise.resolve(p));

            await expect(service.updateProfile({ firstName: 'Ana' }, 1, ACTOR)).resolves.toMatchObject({
                firstName: 'Ana',
            });
        });

        it('rejects a profile that does not exist', async () => {
            profileRepo.findOne!.mockResolvedValue(null);
            await expect(service.updateProfile({}, 99, ACTOR)).rejects.toThrow(NotFoundException);
        });
    });

    /**
     * E11/S2's first gate, closing behind a moved address.
     *
     * `AuthService.resendConfirmation` refuses to take an address, so that nobody holding a session
     * can point a confirmation at a mailbox of their choosing — and it says, in as many words, that
     * reopening the gate belongs to the edit that moved the address. This is that edit; it did not
     * do it, so `emailConfirmedAt` went on standing for an address the family had stopped using.
     */
    describe('an address that moves', () => {
        const withAccount = (email: string) => ({
            id: 1,
            erasedAt: null,
            firstName: 'Ana',
            lastName: 'Pop',
            email,
            user: { id: 42 },
        });

        beforeEach(() => {
            // Not a duplicate of itself: the uniqueness check looks for another row with the new
            // address, and this suite is about what happens once it finds none.
            profileRepo.findOne!.mockImplementation((options: { where: Record<string, unknown> }) =>
                Promise.resolve('id' in options.where ? withAccount('ana@example.com') : null),
            );
        });

        /**
         * Ignoring capitals makes the family's own row a match, so it is left out by id — changing
         * `ana@example.com` to `Ana@Example.com` is not a conflict with oneself.
         */
        it('looks for the address on another family, ignoring capitals and leaving its own row out', async () => {
            const qb = createMockQueryBuilder({ exists: false });
            profileRepo.createQueryBuilder!.mockReturnValue(qb);

            await service.updateProfile({ email: 'Ana@Example.com' }, 1, ACTOR);

            expect(qb.andWhereCalls).toContainEqual(['lower(profile.email) = lower(:email)', { email: 'Ana@Example.com' }]);
            expect(qb.andWhereCalls).toContainEqual(['profile.id <> :ownProfileId', { ownProfileId: 1 }]);
        });

        it('refuses an address another family holds in different capitals', async () => {
            profileRepo.createQueryBuilder!.mockReturnValue(createMockQueryBuilder({ exists: true }));

            await expect(service.updateProfile({ email: 'Bogdan@Example.com' }, 1, ACTOR)).rejects.toThrow(ConflictException);
            expect(manager.save).not.toHaveBeenCalled();
        });
    });

    describe('deleteProfile', () => {
        it('lets an admin delete a profile with nothing hanging off it', async () => {
            profileRepo.findOne!.mockResolvedValue({ erasedAt: null, id: 1 });

            await service.deleteProfile(1, ACTOR);

            expect(manager.delete).toHaveBeenCalledWith(Profile, 1);
        });

        /**
         * `invoices.parent_id` is CASCADE and `payments.invoice_id` is CASCADE after it, so this
         * one statement used to take the school's whole record of what a family paid. Keeping it is
         * E04/S5's decision and the reason E07/S4 leaves an emptied shell row behind instead of
         * deleting one.
         */
        it('refuses when the family has invoices, and deletes nothing', async () => {
            profileRepo.findOne!.mockResolvedValue({ erasedAt: null, id: 1 });
            invoiceRepo.exists!.mockResolvedValue(true);

            await expect(service.deleteProfile(1, ACTOR)).rejects.toMatchObject({
                response: { error: 'PROFILE_HAS_INVOICES' },
            });
            expect(manager.delete).not.toHaveBeenCalled();
        });

        it('refuses when the family has children, and deletes nothing', async () => {
            profileRepo.findOne!.mockResolvedValue({ erasedAt: null, id: 1 });
            childRepo.exists!.mockResolvedValue(true);

            await expect(service.deleteProfile(1, ACTOR)).rejects.toMatchObject({
                response: { error: 'PROFILE_HAS_CHILDREN' },
            });
            expect(manager.delete).not.toHaveBeenCalled();
        });

        /** The money is named first: it is the one thing the platform promised to keep. */
        it('names the invoices when the family has both', async () => {
            profileRepo.findOne!.mockResolvedValue({ erasedAt: null, id: 1 });
            invoiceRepo.exists!.mockResolvedValue(true);
            childRepo.exists!.mockResolvedValue(true);

            await expect(service.deleteProfile(1, ACTOR)).rejects.toMatchObject({
                response: { error: 'PROFILE_HAS_INVOICES' },
            });
        });
    });
    /**
     * E07/S3, the personal-data half. What reaches the trail is *which* fields moved, never what
     * they became: `Profile`'s fields are held under the `account` retention rule and go when the
     * family goes, while the log is held under `audit` and outlives what it describes. Values
     * crossing that line would sit here after the family was erased, with nothing left to walk to
     * find them.
     */
    describe('audit trail', () => {
        /**
         * Rebuilt per test, not shared. `applyDefined` mutates the row the repository handed back,
         * so one object across the describe would carry the first test's edit into the second — and
         * the second is precisely the one asserting that nothing changed.
         */
        let stored: Record<string, unknown>;

        beforeEach(() => {
            stored = { id: 1, erasedAt: null, firstName: 'Ana', lastName: 'Pop', phone: '+40712345678' };
            // The service looks the row up by id and then, for a changed phone, asks whether anybody
            // else already has that number. One blanket answer makes the second lookup find *this*
            // profile and refuse the edit as a duplicate of itself.
            profileRepo.findOne!.mockImplementation((options: { where?: Record<string, unknown> }) =>
                Promise.resolve(options?.where && 'id' in options.where ? stored : null),
            );
            profileRepo.save!.mockImplementation((p: unknown) => Promise.resolve(p));
        });

        it('names the fields that moved, and passes no values at all', async () => {
            await service.updateProfile({ phone: '+40799999999' }, 1, ACTOR);

            expect(audit.recordPersonalDataChange).toHaveBeenCalledWith(
                expect.objectContaining({ actor: ACTOR, entityType: 'Profile', entityId: 1, fields: ['phone'] }),
                manager,
            );
            const [[call]] = audit.recordPersonalDataChange.mock.calls as [{ fields: string[] }][];
            expect(JSON.stringify(call)).not.toContain('+40799999999');
            expect(JSON.stringify(call)).not.toContain('+40712345678');
        });

        it('writes nothing when a form round-trips without changing anything', async () => {
            await service.updateProfile({ firstName: 'Ana', phone: '+40712345678' }, 1, ACTOR);

            // `recordPersonalDataChange` returns early on an empty list, but the service should not
            // have found anything to give it either.
            expect(audit.recordPersonalDataChange).toHaveBeenCalledWith(expect.objectContaining({ fields: [] }), manager);
        });

        it('records a deletion as the act, not as a copy of what was deleted', async () => {
            await service.deleteProfile(1, ACTOR);

            const [[call]] = audit.recordPersonalDataChange.mock.calls as [{ fields: string[] }][];
            expect(JSON.stringify(call)).not.toContain('Ana');
            expect(JSON.stringify(call)).not.toContain('+40712345678');
        });
    });
});
