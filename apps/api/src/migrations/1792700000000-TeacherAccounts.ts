import { MigrationInterface, QueryRunner } from 'typeorm';

/** Teacher accounts, a teacher on each group, and somebody else for one class. Only adds: every row stays as it is. */
export class TeacherAccounts1792700000000 implements MigrationInterface {
    name = 'TeacherAccounts1792700000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TYPE "public"."users_role_enum" ADD VALUE 'TEACHER'`);
        await queryRunner.query(`ALTER TABLE "users" ADD "name" character varying(60)`);
        await queryRunner.query(`ALTER TABLE "groups" ADD "teacher_id" integer`);
        await queryRunner.query(`ALTER TABLE "class_sessions" ADD "substitute_id" integer`);
        await queryRunner.query(`CREATE INDEX "IDX_groups_teacher_id" ON "groups" ("teacher_id")`);
        await queryRunner.query(`CREATE INDEX "IDX_class_sessions_substitute_id" ON "class_sessions" ("substitute_id")`);
        await queryRunner.query(
            `ALTER TABLE "groups" ADD CONSTRAINT "FK_e9703f1aa2b5ae1000816cf385d" FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
        );
        await queryRunner.query(
            `ALTER TABLE "class_sessions" ADD CONSTRAINT "FK_99b0786c04742a98495816e1d9a" FOREIGN KEY ("substitute_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
        );
    }

    /** The teacher accounts go: the role they carry no longer exists, and an admin is more than they were given. */
    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "class_sessions" DROP CONSTRAINT "FK_99b0786c04742a98495816e1d9a"`);
        await queryRunner.query(`ALTER TABLE "groups" DROP CONSTRAINT "FK_e9703f1aa2b5ae1000816cf385d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_class_sessions_substitute_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_groups_teacher_id"`);
        await queryRunner.query(`ALTER TABLE "class_sessions" DROP COLUMN "substitute_id"`);
        await queryRunner.query(`ALTER TABLE "groups" DROP COLUMN "teacher_id"`);
        await queryRunner.query(`DELETE FROM "users" WHERE "role" = 'TEACHER'`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "name"`);
        await queryRunner.query(`ALTER TYPE "public"."users_role_enum" RENAME TO "users_role_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."users_role_enum" AS ENUM('ADMIN')`);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "role" TYPE "public"."users_role_enum" USING "role"::text::"public"."users_role_enum"`);
        await queryRunner.query(`DROP TYPE "public"."users_role_enum_old"`);
    }
}
