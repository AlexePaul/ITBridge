import { randomUUID } from 'crypto';
import { EntitySubscriberInterface, EventSubscriber, InsertEvent } from 'typeorm';
import { Invoice } from './invoice.entity';

/**
 * Gives every invoice its public address, whichever door wrote it. A subscriber for the reason
 * `ProfileTokenSubscriber` gives: an entity hook does not run on a plain object.
 */
@EventSubscriber()
export class InvoicePublicIdSubscriber implements EntitySubscriberInterface<Invoice> {
    listenTo() {
        return Invoice;
    }

    beforeInsert(event: InsertEvent<Invoice>): void {
        if (!event.entity.publicId) event.entity.publicId = randomUUID();
    }
}
