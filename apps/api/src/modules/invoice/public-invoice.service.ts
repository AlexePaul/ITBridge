import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { Invoice, InvoiceStatus } from 'src/entities/invoice.entity';
import { Role } from 'src/enum/role.enum';
import { toIsoDate } from 'src/modules/class-session/class-session.dates';
import { smartBillMode } from 'src/modules/smartbill/smartbill.config';
import { dueDateFor } from './arrears.rules';
import { ArrearsService } from './arrears.service';
import { isTestDocument } from './fiscal-issuing.rules';
import { InvoiceService } from './invoice.service';
import { paymentReference } from './payment-reference';
import { transferDetails, type TransferDetails } from './school-identity';

/** One invoice as its link shows it — `Wire.PublicInvoice`. */
export interface PublicInvoice {
    billedTo: string;
    monthIssued: string;
    dateIssued: string;
    dueOn: string;
    amount: number;
    paid: number;
    outstanding: number;
    /** What to write in the transfer's details. `null` while SmartBill's document is on its way, and then there is no PDF either. */
    paymentReference: string | null;
    transfer: TransferDetails | null;
    /** Sent to SmartBill as a draft: the page and its PDF are a test, not an invoice. */
    isTest: boolean;
}

/**
 * An invoice, for whoever holds its link. The office sends the link on WhatsApp to a family with no
 * account, so the random address is the whole credential and the answer is this one invoice: no
 * children, no contact details, no other month. A month without charge has no document and an erased
 * family has no page; both answer as an address that never existed.
 */
@Injectable()
export class PublicInvoiceService {
    constructor(
        @InjectRepository(Invoice) private readonly invoices: Repository<Invoice>,
        private readonly arrears: ArrearsService,
        private readonly invoiceService: InvoiceService,
    ) {}

    async read(publicId: string): Promise<PublicInvoice> {
        const [invoice] = await this.arrears.withBalances([await this.find(publicId)]);
        return {
            billedTo: `${invoice.parent.firstName} ${invoice.parent.lastName}`.trim(),
            monthIssued: invoice.monthIssued,
            dateIssued: toIsoDate(invoice.dateIssued),
            dueOn: toIsoDate(dueDateFor(invoice.dateIssued)),
            amount: invoice.amount,
            paid: invoice.paid,
            outstanding: invoice.outstanding,
            paymentReference: paymentReference(invoice, smartBillMode())?.text ?? null,
            transfer: transferDetails(),
            isTest: isTestDocument(invoice.fiscalStatus, smartBillMode()),
        };
    }

    async pdf(publicId: string): Promise<{ body: Buffer; filename: string }> {
        const invoice = await this.find(publicId);
        // The office's reading of the row: the link has already said which one.
        const body = await this.invoiceService.getInvoicePdf(invoice.id, Role.ADMIN, 0);
        return { body, filename: `Factura IT Bridge School ${invoice.monthIssued}.pdf` };
    }

    private async find(publicId: string): Promise<Invoice> {
        const invoice = await this.invoices.findOne({
            where: { publicId, status: Not(InvoiceStatus.WAIVED), parent: { erasedAt: IsNull() } },
            relations: { parent: true },
        });
        if (!invoice) throw new NotFoundException({ message: 'No invoice at this address', error: 'PUBLIC_INVOICE_NOT_FOUND' });
        return invoice;
    }
}
