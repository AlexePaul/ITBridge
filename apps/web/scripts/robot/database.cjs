/**
 * The robot's database, made from nothing by the API that is about to be tested: its own compiled
 * migrations and its own way of creating an admin. Run with that API's folder as the working
 * directory, so a release from another checkout brings its own schema.
 *
 * `robot_now()` replaces `now()` in every column default, for the reason the API has a simulated
 * clock: a row the school wrote in January must not say it was written today.
 */
const { createRequire } = require("node:module");
const { join } = require("node:path");

const fromApi = createRequire(join(process.cwd(), "dist", "main.js"));

async function main() {
  const { Client } = fromApi("pg");
  const name = process.env.DB_NAME;
  const connection = {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  };

  const maintenance = new Client({ ...connection, database: "postgres" });
  await maintenance.connect();
  await maintenance.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await maintenance.query(`CREATE DATABASE "${name}"`);
  await maintenance.end();

  const source = fromApi("./data-source.js").default;
  await source.initialize();
  await source.runMigrations({ transaction: "each" });

  await source.query(`CREATE TABLE robot_clock (ms bigint NOT NULL)`);
  await source.query(`INSERT INTO robot_clock VALUES ($1)`, [process.env.ROBOT_CLOCK_MS]);
  await source.query(
    `CREATE FUNCTION robot_now() RETURNS timestamptz LANGUAGE sql STABLE AS
     $$ SELECT clock_timestamp() + (SELECT ms FROM robot_clock) * interval '1 millisecond' $$`
  );
  const columns = await source.query(
    `SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND column_default ~* '^(\\(?now\\(\\)|CURRENT_TIMESTAMP)'`
  );
  for (const { table_name: table, column_name: column } of columns) {
    await source.query(`ALTER TABLE "${table}" ALTER COLUMN "${column}" SET DEFAULT robot_now()`);
  }

  const { createOrResetAdmin } = fromApi("./modules/user/admin-account.js");
  await createOrResetAdmin(source, {
    username: process.env.ROBOT_USERNAME,
    password: process.env.ROBOT_PASSWORD,
    reset: false,
  });
  await source.destroy();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
