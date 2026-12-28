import { MigrationInterface, QueryRunner } from 'typeorm';

/** The invoice's public address, given to the rows that exist too, and when its WhatsApp message was opened. */
export class InvoicePublicLink1792200000000 implements MigrationInterface {
    name = 'InvoicePublicLink1792200000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoices" ADD "publicId" uuid, ADD "whatsappOpenedAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`UPDATE "invoices" SET "publicId" = gen_random_uuid()`);
        await queryRunner.query(`ALTER TABLE "invoices" ALTER COLUMN "publicId" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "invoices" ADD CONSTRAINT "UQ_ef615089b3d172d2ba85715a682" UNIQUE ("publicId")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoices" DROP CONSTRAINT "UQ_ef615089b3d172d2ba85715a682"`);
        await queryRunner.query(`ALTER TABLE "invoices" DROP COLUMN "whatsappOpenedAt", DROP COLUMN "publicId"`);
    }
}
