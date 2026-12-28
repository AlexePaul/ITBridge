import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SCHOOL_TIME_ZONE } from 'src/common/school-clock';
import { AutoInvoicingService } from './auto-invoicing.service';

/** Ten in the morning, school time: somebody is awake to read what it says. The work is `runFor`. */
@Injectable()
export class AutoInvoicingJob {
    private readonly logger = new Logger('AutoInvoicing');

    constructor(private readonly automation: AutoInvoicingService) {}

    @Cron('0 10 * * *', { name: 'auto-invoicing', timeZone: SCHOOL_TIME_ZONE, disabled: process.env.NODE_ENV === 'test' })
    async run(): Promise<void> {
        const done = await this.automation.runFor(new Date());
        if (done) this.logger.log(`${done.month}: ${done.step} (${done.families} families, ${done.unmarked} without a register).`);
    }
}
