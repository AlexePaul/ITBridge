import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * One number says how many children fit, in a group as in a room: the computers in the room.
 *
 * A room whose computers were never filled in (the old default, zero) keeps the seats it had. Where
 * both were filled in, the computers win: they are what a child cannot do without. No enrolment is
 * touched, whatever the numbers come out as — a group can only read as full.
 */
export class SeatsAreComputers1792800000000 implements MigrationInterface {
    name = 'SeatsAreComputers1792800000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`UPDATE "rooms" SET "computers" = "capacity" WHERE "computers" = 0`);
        await queryRunner.query(`ALTER TABLE "rooms" DROP CONSTRAINT "CHK_rooms_computers_non_negative"`);
        await queryRunner.query(`ALTER TABLE "rooms" ALTER COLUMN "computers" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "rooms" ADD CONSTRAINT "CHK_rooms_computers_positive" CHECK ("computers" > 0)`);
        await queryRunner.query(`ALTER TABLE "rooms" DROP CONSTRAINT "CHK_rooms_capacity_positive"`);
        await queryRunner.query(`ALTER TABLE "rooms" DROP COLUMN "capacity"`);
        await queryRunner.query(`ALTER TABLE "groups" DROP CONSTRAINT "CHK_groups_capacity_positive"`);
        await queryRunner.query(`ALTER TABLE "groups" DROP COLUMN "capacity"`);
    }

    /** The separate numbers are gone; each comes back as the room's computers. */
    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "rooms" ADD "capacity" integer`);
        await queryRunner.query(`UPDATE "rooms" SET "capacity" = "computers"`);
        await queryRunner.query(`ALTER TABLE "rooms" ALTER COLUMN "capacity" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "rooms" ADD CONSTRAINT "CHK_rooms_capacity_positive" CHECK ("capacity" > 0)`);
        await queryRunner.query(`ALTER TABLE "groups" ADD "capacity" integer`);
        await queryRunner.query(`UPDATE "groups" SET "capacity" = (SELECT "computers" FROM "rooms" WHERE "rooms"."id" = "groups"."room_id")`);
        await queryRunner.query(`ALTER TABLE "groups" ALTER COLUMN "capacity" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "groups" ADD CONSTRAINT "CHK_groups_capacity_positive" CHECK ("capacity" > 0)`);
        await queryRunner.query(`ALTER TABLE "rooms" DROP CONSTRAINT "CHK_rooms_computers_positive"`);
        await queryRunner.query(`ALTER TABLE "rooms" ALTER COLUMN "computers" SET DEFAULT 0`);
        await queryRunner.query(`ALTER TABLE "rooms" ADD CONSTRAINT "CHK_rooms_computers_non_negative" CHECK ("computers" >= 0)`);
    }
}
