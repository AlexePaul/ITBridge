import { MigrationInterface, QueryRunner } from 'typeorm';

/** „Altă sumă" for one family on one month, typed on the issuing screen. */
export class FamilyMonthAmounts1792100000000 implements MigrationInterface {
    name = 'FamilyMonthAmounts1792100000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "family_month_amounts" (
            "id" SERIAL NOT NULL,
            "monthIssued" character varying(7) NOT NULL,
            "amount" numeric(10,2) NOT NULL,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "parent_id" integer NOT NULL,
            "created_by_id" integer,
            CONSTRAINT "PK_family_month_amounts" PRIMARY KEY ("id"),
            CONSTRAINT "FK_48419cd2a90633b6a4908f0692b" FOREIGN KEY ("parent_id") REFERENCES "profiles"("id") ON DELETE CASCADE,
            CONSTRAINT "FK_e4676353d637b97bc001fed54ae" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL
        )`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_family_month_amount" ON "family_month_amounts" ("parent_id", "monthIssued")`);
        await queryRunner.query(`CREATE INDEX "IDX_family_month_amounts_created_by_id" ON "family_month_amounts" ("created_by_id")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "family_month_amounts"`);
    }
}
