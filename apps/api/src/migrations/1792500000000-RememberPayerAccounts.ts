import { MigrationInterface, QueryRunner } from 'typeorm';

/** The account a bank line came from, when and how it was recorded, why it was set aside, and how far the statements reach. */
export class RememberPayerAccounts1792500000000 implements MigrationInterface {
    name = 'RememberPayerAccounts1792500000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "bank_statement_lines" ADD "payerIban" character varying(34)`);
        await queryRunner.query(`ALTER TABLE "bank_statement_lines" ADD "automatic" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "bank_statement_lines" ADD "ignoredReason" character varying(10)`);
        await queryRunner.query(`UPDATE "bank_statement_lines" SET "ignoredReason" = 'line' WHERE "ignoredAt" IS NOT NULL`);
        await queryRunner.query(`ALTER TABLE "bank_statement_lines" ADD "matchedAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`UPDATE "bank_statement_lines" SET "matchedAt" = "importedAt" WHERE "payment_id" IS NOT NULL`);
        await queryRunner.query(`ALTER TABLE "billing_settings" ADD "statementThrough" date`);
        await queryRunner.query(`CREATE INDEX "IDX_bank_statement_lines_payer_iban" ON "bank_statement_lines" ("payerIban")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_bank_statement_lines_payer_iban"`);
        await queryRunner.query(`ALTER TABLE "billing_settings" DROP COLUMN "statementThrough"`);
        await queryRunner.query(`ALTER TABLE "bank_statement_lines" DROP COLUMN "matchedAt"`);
        await queryRunner.query(`ALTER TABLE "bank_statement_lines" DROP COLUMN "ignoredReason"`);
        await queryRunner.query(`ALTER TABLE "bank_statement_lines" DROP COLUMN "automatic"`);
        await queryRunner.query(`ALTER TABLE "bank_statement_lines" DROP COLUMN "payerIban"`);
    }
}
