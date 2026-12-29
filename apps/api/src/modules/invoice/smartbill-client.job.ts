import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { SYSTEM_ACTOR } from 'src/modules/audit/actor';
import { SmartBillClientService } from './smartbill-client.service';

/** Ten minutes: a parent added in SmartBill is linked before anybody comes back to look. */
export const CLIENT_REFRESH_INTERVAL_MS = 10 * 60_000;

/** The clock behind `SmartBillClientService.refresh`; without `SMARTBILL_V3_TOKEN` it asks nothing. */
@Injectable()
export class SmartBillClientJob {
    private readonly logger = new Logger('SmartBillClients');

    constructor(private readonly clients: SmartBillClientService) {}

    @Interval('smartbill-clients', CLIENT_REFRESH_INTERVAL_MS)
    async scheduledTick(): Promise<void> {
        if (process.env.NODE_ENV === 'test') return;
        try {
            const { linked, updated } = await this.clients.refresh(SYSTEM_ACTOR);
            if (linked > 0 || updated > 0) this.logger.log(`${linked} families linked to their SmartBill client, ${updated} brought up to date.`);
        } catch (error: unknown) {
            this.logger.error(`Reading the SmartBill clients failed: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}
