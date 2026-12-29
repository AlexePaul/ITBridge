import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import { Profile, type SmartBillClient } from 'src/entities/profile.entity';
import { Enrollment } from 'src/entities/enrollment.entity';
import { Invoice, InvoiceFiscalStatus } from 'src/entities/invoice.entity';
import { EnrollmentStatus } from 'src/enum/enrollment-status.enum';
import { AuditAction } from 'src/enum/audit-action.enum';
import { AuditService, type Actor } from 'src/modules/audit/audit.service';
import { SmartBillService } from 'src/modules/smartbill/smartbill.service';
import { SmartBillError } from 'src/modules/smartbill/smartbill.rules';
import { assertNotErased } from 'src/modules/privacy/erasure.rules';
import { schoolDay } from 'src/common/school-clock';
import { parseIsoDate, toIsoDate } from 'src/modules/class-session/class-session.dates';
import { issuingNow } from './issuing-clock';
import { canListClients, smartBillMode } from 'src/modules/smartbill/smartbill.config';
import {
    byInvoiceParent,
    clientKey,
    correctedClients,
    incompleteClients,
    listedClient,
    matchClients,
    normalizePlace,
    placeProblem,
    readPastedClients,
    suggestedClient,
    type FamilyForMatching,
} from './smartbill-client.rules';

export interface FamilyWithoutClient {
    parentId: number;
    name: string;
    suggested: SmartBillClient;
}

export interface PastedClientsResult {
    read: number;
    linked: number;
    /** Clients no family took, to choose from by hand. */
    left: SmartBillClient[];
}

/** What reading the client list from SmartBill did. */
export interface ClientRefreshResult {
    /** Whether the platform can read the list at all: `SMARTBILL_V3_TOKEN` is set. */
    automatic: boolean;
    /** Why the list could not be read: the token or its rights, or SmartBill not answering. */
    problem: 'access' | 'unreachable' | null;
    linked: number;
    /** Linked families whose client was corrected in SmartBill, and now is here too. */
    updated: number;
    /** Families whose client is in SmartBill without an address, or without its sector. */
    incomplete: number[];
    /** Clients no family took, to choose from by hand. */
    left: SmartBillClient[];
}

/**
 * Which SmartBill client each family is invoiced as. The platform never creates one: an invoice for
 * a family without a client waits until the office says the client is in SmartBill.
 */
@Injectable()
export class SmartBillClientService {
    private readonly logger = new Logger('SmartBillClients');

    constructor(
        @InjectRepository(Profile) private readonly profiles: Repository<Profile>,
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly audit: AuditService,
        private readonly smartBill: SmartBillService,
    ) {}

    /** The families that will be invoiced, or already are, and have no client. Empty while SmartBill is off. */
    async missing(): Promise<FamilyWithoutClient[]> {
        if (smartBillMode() === 'off') return [];
        const enrolled = this.dataSource
            .createQueryBuilder(Enrollment, 'enrollment')
            .select('1')
            .innerJoin('enrollment.child', 'child')
            .andWhere('child.parent_id = profile.id')
            .andWhere('enrollment.status = :active');
        const waiting = this.dataSource
            .createQueryBuilder(Invoice, 'invoice')
            .select('1')
            .andWhere('invoice.parent_id = profile.id')
            .andWhere('invoice.fiscalStatus = :pending');
        const families = await this.profiles
            .createQueryBuilder('profile')
            .andWhere('profile.smartBillClient IS NULL')
            .andWhere('profile.erasedAt IS NULL')
            .andWhere(`(EXISTS (${enrolled.getQuery()}) OR EXISTS (${waiting.getQuery()}))`, {
                active: EnrollmentStatus.ACTIVE,
                pending: InvoiceFiscalStatus.PENDING,
            })
            .orderBy('profile.lastName', 'ASC')
            .addOrderBy('profile.firstName', 'ASC')
            .getMany();
        return families.map((family) => ({ parentId: family.id, name: `${family.lastName} ${family.firstName}`.trim(), suggested: suggestedClient(family) }));
    }

    async link(parentId: number, typed: SmartBillClient, actor: Actor): Promise<SmartBillClient> {
        const client = this.checked(typed);
        await this.write(parentId, client, actor);
        return client;
    }

    private checked(typed: SmartBillClient): SmartBillClient {
        const client = { name: typed.name, address: typed.address, ...normalizePlace(typed.city, typed.county) };
        if (placeProblem(client) !== null) {
            throw new BadRequestException({
                message: 'An address in Bucharest needs its sector (1 to 6); e-Factura refuses the invoice without it.',
                error: 'SMARTBILL_CLIENT_NEEDS_SECTOR',
            });
        }
        return client;
    }

    /**
     * `expected`: the client the family had when the list was read, `null` for none. One chosen by
     * hand in the meantime stays. False when nothing was written.
     */
    private async write(parentId: number, client: SmartBillClient, actor: Actor, expected?: SmartBillClient | null): Promise<boolean> {
        return this.dataSource.transaction(async (manager) => {
            const profile = await manager.findOne(Profile, { where: { id: parentId }, lock: { mode: 'pessimistic_write' } });
            if (!profile) throw new NotFoundException('Profile not found');
            assertNotErased(profile);
            const current = profile.smartBillClient ? clientKey(profile.smartBillClient) : null;
            if (expected !== undefined && current !== (expected ? clientKey(expected) : null)) return false;
            await manager.update(Profile, parentId, { smartBillClient: client });
            await this.audit.recordPersonalDataChange(
                { actor, action: AuditAction.UPDATED, entityType: 'Profile', entityId: parentId, fields: ['smartBillClient'] },
                manager,
            );
            // A corrected address held no invoice back, so it moves no date.
            if (!expected) await this.redateWaiting(parentId, actor, manager);
            return true;
        });
    }

    /**
     * An invoice that waited for its client leaves today, so it carries today's date: the seven days
     * to pay it run from when the family gets it. Only in `live`; a draft or the platform's own PDF
     * was there from the first day.
     */
    private async redateWaiting(parentId: number, actor: Actor, manager: EntityManager): Promise<void> {
        if (smartBillMode() !== 'live') return;
        const today = schoolDay(issuingNow());
        const waiting = await manager.find(Invoice, {
            where: { parent: { id: parentId }, fiscalStatus: InvoiceFiscalStatus.PENDING, fiscalAttempts: 0 },
            lock: { mode: 'pessimistic_write' },
            loadEagerRelations: false,
        });
        for (const invoice of waiting) {
            const from = toIsoDate(invoice.dateIssued);
            if (from >= today) continue;
            await manager.update(Invoice, invoice.id, { dateIssued: parseIsoDate(today) });
            await this.audit.record(
                { actor, action: AuditAction.UPDATED, entityType: 'Invoice', entityId: invoice.id, changes: { dateIssued: { from, to: today } } },
                manager,
            );
        }
    }

    /** Links every family the pasted list leaves no doubt about, and gives back the clients nobody took. */
    async paste(text: string, actor: Actor): Promise<PastedClientsResult> {
        const clients = readPastedClients(text);
        if (!clients || clients.length === 0) {
            throw new BadRequestException({
                message: 'No clients found: the pasted text needs the heading row, with „Client" and „Adresa".',
                error: 'SMARTBILL_CLIENTS_NOT_READ',
            });
        }
        const { linked, left } = await this.linkByName(clients, await this.openFamilies(), actor);
        return { read: clients.length, linked, left };
    }

    /**
     * Reads the client list from SmartBill and brings the platform up to it: links the families the
     * names leave no doubt about, and copies over a client corrected there. Reads only: nothing is
     * ever written in SmartBill. A list that cannot be read is an answer, not an error — the office
     * can still link by hand.
     */
    async refresh(actor: Actor): Promise<ClientRefreshResult> {
        const nothing: ClientRefreshResult = { automatic: false, problem: null, linked: 0, updated: 0, incomplete: [], left: [] };
        if (smartBillMode() === 'off' || !canListClients()) return nothing;
        let clients: SmartBillClient[];
        try {
            clients = uniqueClients((await this.smartBill.clients()).map(listedClient));
        } catch (error: unknown) {
            if (!(error instanceof SmartBillError)) throw error;
            this.logger.warn(`The client list could not be read from SmartBill: ${error.message}`);
            const access = error.kind === 'configuration' || error.kind === 'refused';
            return { ...nothing, automatic: true, problem: access ? 'access' : 'unreachable' };
        }

        const holders = await this.linkedFamilies();
        let updated = 0;
        for (const [parentId, client] of correctedClients(holders, await this.openFamilies(), clients)) {
            const before = holders.find((family) => family.id === parentId)?.client;
            if (before && (await this.writeOpenRow(parentId, client, actor, before))) updated++;
        }
        return { automatic: true, problem: null, updated, ...(await this.linkByName(clients, byInvoiceParent(await this.openFamilies()), actor)) };
    }

    private async linkedFamilies(): Promise<{ id: number; client: SmartBillClient }[]> {
        const linked = await this.profiles
            .createQueryBuilder('profile')
            .andWhere('profile.smartBillClient IS NOT NULL')
            .andWhere('profile.erasedAt IS NULL')
            .getMany();
        return linked.flatMap((profile) => (profile.smartBillClient ? [{ id: profile.id, client: profile.smartBillClient }] : []));
    }

    private async openFamilies(): Promise<FamilyForMatching[]> {
        return this.profiles.find({ where: { smartBillClient: IsNull(), erasedAt: IsNull() } });
    }

    private async linkByName(
        clients: SmartBillClient[],
        families: FamilyForMatching[],
        actor: Actor,
    ): Promise<Pick<ClientRefreshResult, 'linked' | 'incomplete' | 'left'>> {
        const taken = new Set((await this.linkedFamilies()).map(({ client }) => clientKey(client)));
        const free = clients.filter((client) => !taken.has(clientKey(client)));
        const matched = matchClients(families, free);
        let linked = 0;
        for (const [parentId, client] of matched) if (await this.writeOpenRow(parentId, client, actor, null)) linked++;
        const used = new Set([...matched.values()].map(clientKey));
        return { linked, incomplete: incompleteClients(families, free), left: free.filter((client) => !used.has(clientKey(client))) };
    }

    private async writeOpenRow(parentId: number, client: SmartBillClient, actor: Actor, expected: SmartBillClient | null): Promise<boolean> {
        try {
            return await this.write(parentId, client, actor, expected);
        } catch (error: unknown) {
            // Erased or deleted while the list was being read.
            if (error instanceof ConflictException || error instanceof NotFoundException) return false;
            throw error;
        }
    }
}

function uniqueClients(clients: SmartBillClient[]): SmartBillClient[] {
    return [...new Map(clients.map((client) => [clientKey(client), client])).values()];
}
