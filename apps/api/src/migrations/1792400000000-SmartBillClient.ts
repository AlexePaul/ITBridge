import { MigrationInterface, QueryRunner } from 'typeorm';

/** The SmartBill client each family is invoiced as. Null: not linked yet, so its invoices wait. */
export class SmartBillClient1792400000000 implements MigrationInterface {
    name = 'SmartBillClient1792400000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "profiles" ADD "smartBillClient" jsonb`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "profiles" DROP COLUMN "smartBillClient"`);
    }
}
