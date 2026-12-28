import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { Profile, type SmartBillClient } from 'src/entities/profile.entity';
import { Enrollment } from 'src/entities/enrollment.entity';
import { Invoice, InvoiceFiscalStatus } from 'src/entities/invoice.entity';
import { EnrollmentStatus } from 'src/enum/enrollment-status.enum';
import { AuditAction } from 'src/enum/audit-action.enum';
import { AuditService, type Actor } from 'src/modules/audit/audit.service';
import { assertNotErased } from 'src/modules/privacy/erasure.rules';
import { smartBillMode } from 'src/modules/smartbill/smartbill.config';
import { matchClients, normalizePlace, placeProblem, readPastedClients, suggestedClient } from './smartbill-client.rules';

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
        const client = { name: typed.name, address: typed.address, ...normalizePlace(typed.city, typed.county) };
        if (placeProblem(client) !== null) {
            throw new BadRequestException({
                message: 'An address in Bucharest needs its sector (1 to 6); e-Factura refuses the invoice without it.',
                error: 'SMARTBILL_CLIENT_NEEDS_SECTOR',
            });
        }
        await this.dataSource.transaction(async (manager) => {
            const profile = await manager.findOne(Profile, { where: { id: parentId }, lock: { mode: 'pessimistic_write' } });
            if (!profile) throw new NotFoundException('Profile not found');
            assertNotErased(profile);
            await manager.update(Profile, parentId, { smartBillClient: client });
            await this.audit.recordPersonalDataChange(
                { actor, action: AuditAction.UPDATED, entityType: 'Profile', entityId: parentId, fields: ['smartBillClient'] },
                manager,
            );
        });
        return client;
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
        const taken = new Set(
            (await this.profiles.createQueryBuilder('profile').andWhere('profile.smartBillClient IS NOT NULL').getMany()).map(
                (profile) => profile.smartBillClient?.name,
            ),
        );
        const free = clients.filter((client) => !taken.has(client.name));
        const families = await this.profiles.find({ where: { smartBillClient: IsNull(), erasedAt: IsNull() } });
        const matched = matchClients(families, free);
        let linked = 0;
        for (const [parentId, client] of matched) if (await this.linkOpenRow(parentId, client, actor)) linked++;
        const used = new Set([...matched.values()].map((client) => client.name));
        return { read: clients.length, linked, left: free.filter((client) => !used.has(client.name)) };
    }

    private async linkOpenRow(parentId: number, client: SmartBillClient, actor: Actor): Promise<boolean> {
        try {
            await this.link(parentId, client, actor);
            return true;
        } catch (error: unknown) {
            // Erased while the list was being read: a closed row is left as it is.
            if (error instanceof ConflictException) return false;
            throw error;
        }
    }
}
