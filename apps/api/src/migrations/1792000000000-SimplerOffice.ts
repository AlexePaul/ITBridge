import { MigrationInterface, QueryRunner } from 'typeorm';

/** The second parent, optional holiday classes, phone notifications and automatic invoicing. Adds only. */
export class SimplerOffice1792000000000 implements MigrationInterface {
    name = 'SimplerOffice1792000000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "profiles"
            ADD "relation" character varying(20),
            ADD "secondFirstName" character varying(100),
            ADD "secondLastName" character varying(100),
            ADD "secondPhone" character varying(30),
            ADD "secondEmail" character varying(255),
            ADD "secondRelation" character varying(20),
            ADD "messagesToSecond" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "non_teaching_periods" ADD "classesOptional" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`CREATE TABLE "push_subscriptions" (
            "id" SERIAL NOT NULL,
            "endpoint" text NOT NULL,
            "p256dh" character varying(255) NOT NULL,
            "auth" character varying(255) NOT NULL,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "user_id" integer NOT NULL,
            CONSTRAINT "UQ_0008bdfd174e533a3f98bf9af16" UNIQUE ("endpoint"),
            CONSTRAINT "PK_757fc8f00c34f66832668dc2e53" PRIMARY KEY ("id"),
            CONSTRAINT "FK_6771f119f1c06d2ccf38f238664" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
        )`);
        await queryRunner.query(`CREATE INDEX "IDX_push_subscriptions_user_id" ON "push_subscriptions" ("user_id")`);
        await queryRunner.query(`CREATE TABLE "billing_settings" (
            "id" integer NOT NULL,
            "autoInvoicing" boolean NOT NULL DEFAULT false,
            "autoSince" character varying(7),
            "autoPreviewMonth" character varying(7),
            "autoPreviewDay" date,
            CONSTRAINT "CHK_billing_settings_single_row" CHECK ("id" = 1),
            CONSTRAINT "PK_billing_settings" PRIMARY KEY ("id")
        )`);
        await queryRunner.query(`INSERT INTO "billing_settings" ("id") VALUES (1)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "billing_settings"`);
        await queryRunner.query(`DROP TABLE "push_subscriptions"`);
        await queryRunner.query(`ALTER TABLE "non_teaching_periods" DROP COLUMN "classesOptional"`);
        await queryRunner.query(`ALTER TABLE "profiles"
            DROP COLUMN "messagesToSecond", DROP COLUMN "secondRelation", DROP COLUMN "secondEmail", DROP COLUMN "secondPhone",
            DROP COLUMN "secondLastName", DROP COLUMN "secondFirstName", DROP COLUMN "relation"`);
    }
}
