import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The mails that spoke about an account; nothing sends them any more. The last one still leaves, and
 * goes back to its default: an edited copy links the consent text, a page that is not public.
 */
const DROPPED_TEMPLATES = [
    'email-confirmation',
    'legal-acceptance',
    'password-reset',
    'account-claim',
    'account-approved',
    'account-rejected',
    'account-suspended',
    'account-reactivated',
    'approval-needed',
    'publication-consent-granted',
];

/**
 * Families have no accounts: the parents' logins and everything that existed for them go.
 *
 * **No family loses anything.** A profile only pointed at its login, so its children, invoices,
 * payments and messages stay where they are. What a deleted login had written down — an announced
 * absence, for one — keeps its row and loses the name (`SET NULL`).
 *
 * `down` puts the structure back, never the accounts: those come only from a backup.
 */
export class NoParentAccounts1792600000000 implements MigrationInterface {
    name = 'NoParentAccounts1792600000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "account_claims"`);
        await queryRunner.query(`DROP TABLE "email_confirmations"`);
        await queryRunner.query(`DROP TABLE "password_resets"`);
        await queryRunner.query(`DROP TABLE "document_acceptances"`);
        await queryRunner.query(`DROP TYPE "public"."document_acceptances_document_enum"`);

        await queryRunner.query(`ALTER TABLE "profiles" DROP COLUMN "user_id"`);
        await queryRunner.query(`DELETE FROM "users" WHERE "role" = 'PARENT'`);

        await queryRunner.query(`ALTER TABLE "users"
            DROP COLUMN "emailConfirmedAt", DROP COLUMN "approvalStatus", DROP COLUMN "approvalDecidedAt",
            DROP COLUMN "rejectionReason", DROP COLUMN "suspendedAt", DROP COLUMN "suspensionReason"`);
        await queryRunner.query(`DROP TYPE "public"."users_approvalstatus_enum"`);

        await queryRunner.query(`ALTER TYPE "public"."users_role_enum" RENAME TO "users_role_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."users_role_enum" AS ENUM('ADMIN')`);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "role" TYPE "public"."users_role_enum" USING "role"::text::"public"."users_role_enum"`);
        await queryRunner.query(`DROP TYPE "public"."users_role_enum_old"`);

        await queryRunner.query(`DELETE FROM "mail_templates" WHERE "key" = ANY($1)`, [DROPPED_TEMPLATES]);
        // An edited consent mail linked the portal's profile page, under a variable that is gone.
        await queryRunner.query(`UPDATE "mail_templates"
            SET "bodyText" = replace("bodyText", '{{profileUrl}}', '{{contactUrl}}'),
                "bodyHtml" = replace("bodyHtml", '{{profileUrl}}', '{{contactUrl}}')
            WHERE "bodyText" LIKE '%{{profileUrl}}%' OR "bodyHtml" LIKE '%{{profileUrl}}%'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TYPE "public"."users_role_enum" RENAME TO "users_role_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."users_role_enum" AS ENUM('PARENT', 'ADMIN')`);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "role" TYPE "public"."users_role_enum" USING "role"::text::"public"."users_role_enum"`);
        await queryRunner.query(`DROP TYPE "public"."users_role_enum_old"`);

        await queryRunner.query(`CREATE TYPE "public"."users_approvalstatus_enum" AS ENUM('PENDING', 'APPROVED', 'REJECTED')`);
        await queryRunner.query(`ALTER TABLE "users"
            ADD "emailConfirmedAt" TIMESTAMP WITH TIME ZONE,
            ADD "approvalStatus" "public"."users_approvalstatus_enum" NOT NULL DEFAULT 'PENDING',
            ADD "approvalDecidedAt" TIMESTAMP WITH TIME ZONE,
            ADD "rejectionReason" character varying(500),
            ADD "suspendedAt" TIMESTAMP WITH TIME ZONE,
            ADD "suspensionReason" character varying(500)`);
        // Every login left is the office's, and the code that reads these columns let admins through.
        await queryRunner.query(`UPDATE "users" SET "emailConfirmedAt" = now(), "approvalStatus" = 'APPROVED', "approvalDecidedAt" = now()`);

        await queryRunner.query(`ALTER TABLE "profiles" ADD "user_id" integer`);
        await queryRunner.query(`ALTER TABLE "profiles" ADD CONSTRAINT "REL_9e432b7df0d182f8d292902d1a" UNIQUE ("user_id")`);
        await queryRunner.query(
            `ALTER TABLE "profiles" ADD CONSTRAINT "FK_9e432b7df0d182f8d292902d1a2" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL`,
        );

        await queryRunner.query(`CREATE TYPE "public"."document_acceptances_document_enum" AS ENUM('terms', 'privacy', 'unusual_clauses')`);
        await queryRunner.query(`CREATE TABLE "document_acceptances" (
            "id" SERIAL NOT NULL,
            "document" "public"."document_acceptances_document_enum" NOT NULL,
            "version" character varying(20) NOT NULL,
            "acceptedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "user_id" integer NOT NULL,
            CONSTRAINT "UQ_document_acceptance_user_document_version" UNIQUE ("user_id", "document", "version"),
            CONSTRAINT "PK_40dc31274a8410ba03ac3ee5de2" PRIMARY KEY ("id"),
            CONSTRAINT "FK_a6c8f3a077ca4ec1f8e0bdd5420" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
        )`);
        await queryRunner.query(`CREATE INDEX "IDX_document_acceptances_user_document" ON "document_acceptances" ("user_id", "document")`);

        await queryRunner.query(`CREATE TABLE "password_resets" (
            "id" SERIAL NOT NULL,
            "tokenHash" character varying(64) NOT NULL,
            "email" character varying(255) NOT NULL,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
            "consumedAt" TIMESTAMP WITH TIME ZONE,
            "user_id" integer NOT NULL,
            CONSTRAINT "UQ_7f6aae0fcc807c9e7194ca5cc4a" UNIQUE ("tokenHash"),
            CONSTRAINT "PK_4816377aa98211c1de34469e742" PRIMARY KEY ("id"),
            CONSTRAINT "FK_f7a4c3bc48f24df007936d217be" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
        )`);
        await queryRunner.query(`CREATE INDEX "IDX_7f6aae0fcc807c9e7194ca5cc4" ON "password_resets" ("tokenHash")`);
        await queryRunner.query(`CREATE INDEX "IDX_password_resets_user_id" ON "password_resets" ("user_id")`);

        await queryRunner.query(`CREATE TABLE "email_confirmations" (
            "id" SERIAL NOT NULL,
            "tokenHash" character varying(64) NOT NULL,
            "email" character varying(255) NOT NULL,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
            "consumedAt" TIMESTAMP WITH TIME ZONE,
            "user_id" integer NOT NULL,
            CONSTRAINT "UQ_1bea918d85b9f77d212f476d635" UNIQUE ("tokenHash"),
            CONSTRAINT "PK_178b5599cd7e3ec9cfdfb144b50" PRIMARY KEY ("id"),
            CONSTRAINT "FK_97c4781eabb13c92ea53f21d8f9" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
        )`);
        await queryRunner.query(`CREATE INDEX "IDX_1bea918d85b9f77d212f476d63" ON "email_confirmations" ("tokenHash")`);
        await queryRunner.query(`CREATE INDEX "IDX_email_confirmations_user_id" ON "email_confirmations" ("user_id")`);

        await queryRunner.query(`CREATE TABLE "account_claims" (
            "id" SERIAL NOT NULL,
            "tokenHash" character varying(64) NOT NULL,
            "email" character varying(255) NOT NULL,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
            "usedAt" TIMESTAMP WITH TIME ZONE,
            "profile_id" integer NOT NULL,
            "user_id" integer,
            CONSTRAINT "UQ_0168ef161513de5b82eb5da6b14" UNIQUE ("tokenHash"),
            CONSTRAINT "PK_635baaa6b8e28487b49bed21d91" PRIMARY KEY ("id"),
            CONSTRAINT "FK_64379673b1cb66ff42ff42955f2" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE,
            CONSTRAINT "FK_f132a2090a545faec2333fe524e" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
        )`);
        await queryRunner.query(`CREATE INDEX "IDX_0168ef161513de5b82eb5da6b1" ON "account_claims" ("tokenHash")`);
        await queryRunner.query(`CREATE INDEX "IDX_account_claims_profile_id" ON "account_claims" ("profile_id")`);
        await queryRunner.query(`CREATE INDEX "IDX_account_claims_user_id" ON "account_claims" ("user_id")`);
    }
}
