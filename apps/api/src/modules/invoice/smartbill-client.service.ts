import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, Repository } from 'typeorm';
import { Profile, type SmartBillClient } from 'src/entities/profile.entity';
import { Enrollment } from 'src/entities/enrollment.entity';
import { Invoice, InvoiceFiscalStatus } from 'src/entities/invoice.entity';
import { EnrollmentStatus } from 'src/enum/enrollment-status.enum';
import { AuditAction } from 'src/enum/audit-action.enum';
import { AuditService, type Actor } from 'src/modules/audit/audit.service';
import { assertNotErased } from 'src/modules/privacy/erasure.rules';
import { schoolDay } from 'src/common/school-clock';
import { parseIsoDate, toIsoDate } from 'src/modules/class-session/class-session.dates';
import { issuingNow } from './issuing-clock';
import { smartBillMode } from 'src/modules/smartbill/smartbill.config';
import { clientKey, matchClients, normalizePlace, placeProblem, readPastedClients, suggestedClient } from './smartbill-client.rules';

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

/**
 * Which SmartBill client each family is invoiced as. The platform never creates one: an invoice for
 * a family without a client waits until the office says the client is in SmartBill.
 */
@Injectable()
export class SmartBillClientService {
    constructor(
        @InjectRepository(Profile) private readonly profiles: Repository<Profile>,
        @InjectDataSource() private readonly dataSource: DataSource,
        private readonly audit: AuditService,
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
        await this.write(parentId, client, actor, false);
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

    /** `onlyIfEmpty`: a client chosen by hand while the list was being read stays. False when nothing was written. */
    private async write(parentId: number, client: SmartBillClient, actor: Actor, onlyIfEmpty: boolean): Promise<boolean> {
        return this.dataSource.transaction(async (manager) => {
            const profile = await manager.findOne(Profile, { where: { id: parentId }, lock: { mode: 'pessimistic_write' } });
            if (!profile) throw new NotFoundException('Profile not found');
            assertNotErased(profile);
            if (onlyIfEmpty && profile.smartBillClient) return false;
            await manager.update(Profile, parentId, { smartBillClient: client });
            await this.audit.recordPersonalDataChange(
                { actor, action: AuditAction.UPDATED, entityType: 'Profile', entityId: parentId, fields: ['smartBillClient'] },
                manager,
            );
            await this.redateWaiting(parentId, actor, manager);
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
        const linked = await this.profiles.createQueryBuilder('profile').andWhere('profile.smartBillClient IS NOT NULL').getMany();
        const taken = new Set(linked.flatMap((profile) => (profile.smartBillClient ? [clientKey(profile.smartBillClient)] : [])));
        const free = clients.filter((client) => !taken.has(clientKey(client)));
        const families = await this.profiles.find({ where: { smartBillClient: IsNull(), erasedAt: IsNull() } });
        const matched = matchClients(families, free);
        let count = 0;
        for (const [parentId, client] of matched) if (await this.linkOpenRow(parentId, client, actor)) count++;
        const used = new Set([...matched.values()].map(clientKey));
        return { read: clients.length, linked: count, left: free.filter((client) => !used.has(clientKey(client))) };
    }

    private async linkOpenRow(parentId: number, client: SmartBillClient, actor: Actor): Promise<boolean> {
        try {
            return await this.write(parentId, client, actor, true);
        } catch (error: unknown) {
            // Erased while the list was being read: a closed row is left as it is.
            if (error instanceof ConflictException) return false;
            throw error;
        }
    }
}
