import { Controller, Get, Header, NotFoundException, Param, ParseUUIDPipe, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { attachmentDisposition } from 'src/modules/storage/s3.service';
import { PublicInvoiceService } from './public-invoice.service';

/** A mangled link is a missing page, not a validation error. */
const PUBLIC_ID = new ParseUUIDPipe({
    exceptionFactory: () => new NotFoundException({ message: 'No invoice at this address', error: 'PUBLIC_INVOICE_NOT_FOUND' }),
});

/**
 * The two reads behind `/invoices/<uuid>` on the public site. No account: the families have none.
 * Under a path of its own, so nothing here shares a route with the office's `invoices/:id`.
 */
@Controller('public-invoices')
export class PublicInvoiceController {
    constructor(private readonly publicInvoices: PublicInvoiceService) {}

    @Get(':publicId')
    @ApiOperation({ summary: 'One invoice, for whoever holds its link' })
    @ApiResponse({ status: 404, description: 'PUBLIC_INVOICE_NOT_FOUND' })
    async read(@Param('publicId', PUBLIC_ID) publicId: string) {
        return this.publicInvoices.read(publicId);
    }

    @Get(':publicId/pdf')
    @Header('X-Robots-Tag', 'noindex')
    @ApiOperation({ summary: 'The PDF of the invoice behind the link' })
    @ApiResponse({ status: 404, description: 'PUBLIC_INVOICE_NOT_FOUND or FISCAL_INVOICE_NOT_ISSUED_YET' })
    async pdf(@Param('publicId', PUBLIC_ID) publicId: string) {
        const { body, filename } = await this.publicInvoices.pdf(publicId);
        return new StreamableFile(body, { type: 'application/pdf', disposition: attachmentDisposition(filename) });
    }
}
