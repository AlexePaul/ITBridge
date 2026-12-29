import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FAKE_CREDENTIALS, FakeSmartBill } from "../../../api/test/fake-smartbill.ts";
import { startStorage } from "./storage.mjs";

/**
 * The whole platform on this machine: the built API, the built site, a database made from nothing,
 * and stand-ins for the two services that are somebody else's, SmartBill and the bucket.
 *
 * It cannot reach anything real. The database has to be on this machine and is dropped and made
 * again under the robot's own name; SmartBill's address is the stand-in's, written here and read
 * from nowhere else; there is no mail key, so no message leaves.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../../..");
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1"];

export const ADMIN = { username: "robot", password: "robot-parola-lunga" };

/** Invented, with a checksum the API accepts. Beneficiary and account of a school that is not one. */
export const SCHOOL = {
  SCHOOL_LEGAL_NAME: "SCOALA DE PROBA SRL",
  SCHOOL_CUI: "12345678",
  SCHOOL_REG_COM: "J40/1/2020",
  SCHOOL_SEAT: "Str. Exemplului 1, Sector 1, București",
  SCHOOL_IBAN: "RO49AAAA1B31007593840000",
  SCHOOL_BANK: "Banca de Probă",
};

/** The moment a Romanian wall clock shows `2027-01-11T16:20`. */
export function schoolTime(stamp) {
  const asUtc = new Date(`${stamp}:00Z`);
  const shown = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Bucharest",
    dateStyle: "short",
    timeStyle: "short",
  }).format(asUtc);
  return new Date(asUtc.getTime() * 2 - new Date(`${shown.replace(" ", "T")}:00Z`).getTime());
}

async function freePort() {
  const server = createServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address();
  await new Promise((done) => server.close(done));
  return port;
}

/** Node without a shell, so that stopping it stops the server itself (see `preview-site.mjs`). */
function start(args, { cwd, env, log }) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  const file = createWriteStream(log, { flags: "a" });
  child.stdout.pipe(file);
  child.stderr.pipe(file);
  // Whatever way the robot itself ends, nothing it started is left running.
  const kill = () => child.kill("SIGKILL");
  process.once("exit", kill);
  void child.once("exit", () => process.off("exit", kill));
  const gone = new Promise((done) => child.once("exit", (code, signal) => done(signal ?? code)));
  return {
    gone,
    stop: async () => {
      child.kill("SIGTERM");
      const stubborn = setTimeout(() => child.kill("SIGKILL"), 5_000);
      await gone;
      clearTimeout(stubborn);
    },
  };
}

async function untilAnswers(url, server, log) {
  const deadline = Date.now() + 60_000;
  let exited = null;
  void server.gone.then((how) => (exited = how));
  while (Date.now() < deadline) {
    if (exited !== null) break;
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(2_000) })).ok) return;
    } catch {
      // Not up yet; the loop is the wait.
    }
    await new Promise((done) => setTimeout(done, 150));
  }
  const tail = readFileSync(log, "utf8").split("\n").slice(-25).join("\n");
  throw new Error(`${url} did not answer (${exited ?? "still starting"}).\n${tail}`);
}

const fromApi = createRequire(join(REPO, "apps/api/package.json"));

/** A sheet that can be drawn, where SmartBill's would be: a preview of it must not come out white. */
function fiscalPdf({ series, number, payload }) {
  const PDFDocument = fromApi("pdfkit");
  return new Promise((done) => {
    const sheet = new PDFDocument({ size: "A4" });
    const chunks = [];
    sheet.on("data", (chunk) => chunks.push(chunk));
    sheet.on("end", () => done(Buffer.concat(chunks)));
    sheet.fontSize(24).text(`Factura ${series} ${number}`);
    sheet.fontSize(14).moveDown().text(`Client: ${payload.client.name}`);
    sheet.text(`Total: ${payload.products[0].price} lei`);
    sheet.end();
  });
}

/**
 * @param {object} options
 * @param {string} options.out where the servers write their logs
 * @param {string} options.at the school's clock when everything starts, `2027-01-02T10:00`
 * @param {string} [options.name] one database per run, so that two can go at once
 * @param {string} [options.apiDir] another checkout's `apps/api`, built: the API of another release
 */
export async function startStack({ out, at, name = "month", apiDir = join(REPO, "apps/api") }) {
  const host = process.env.DB_HOST ?? "127.0.0.1";
  if (!LOCAL_HOSTS.includes(host)) {
    throw new Error(`The robot drops its database first, so it only runs on this machine: ${host}`);
  }
  const databaseName = `itbridge_robot_${name}`;
  mkdirSync(out, { recursive: true });

  const clockFile = join(out, "clock");
  let offset = 0;
  const writeClock = (stamp) => {
    offset = schoolTime(stamp).getTime() - Date.now();
    writeFileSync(clockFile, String(offset));
  };
  writeClock(at);

  const [apiPort, webPort] = [await freePort(), await freePort()];
  const api = `http://127.0.0.1:${apiPort}`;
  const web = `http://127.0.0.1:${webPort}`;
  const storage = await startStorage();
  const smartBill = new FakeSmartBill();
  const papers = new Map();
  smartBill.pdf = async (document) => {
    if (!papers.has(document.number)) papers.set(document.number, await fiscalPdf(document));
    return papers.get(document.number);
  };
  const smartBillUrl = await smartBill.start();

  // Nothing of the caller's environment but what Node needs to run: a `.env` with a real token in
  // it, sourced in this shell, stays out of the servers. The site has two values from its build,
  // which are emptied below.
  const base = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    TZ: "Europe/Bucharest",
    NODE_ENV: "production",
    ROBOT_CLOCK_FILE: clockFile,
  };
  const apiEnv = {
    ...base,
    ...SCHOOL,
    PORT: String(apiPort),
    DB_HOST: host,
    DB_PORT: process.env.DB_PORT ?? "5432",
    DB_USER: process.env.DB_USER ?? "itbridge",
    DB_PASSWORD: process.env.DB_PASSWORD ?? "dev_password",
    DB_NAME: databaseName,
    JWT_ACCESS_TOKEN_SECRET: "robot-access-secret-invented",
    JWT_REFRESH_TOKEN_SECRET: "robot-refresh-secret-invented",
    AWS_REGION: "eu-central-1",
    AWS_S3_BUCKET: "robot",
    AWS_S3_ENDPOINT: storage.url,
    AWS_ACCESS_KEY_ID: "robot",
    AWS_SECRET_ACCESS_KEY: "robot-storage",
    CORS_ORIGINS: web,
    SITE_URL: web,
    RATE_LIMIT_ENABLED: "false",
    MAIL_OUTBOX_ENABLED: "false",
    SMARTBILL_USERNAME: FAKE_CREDENTIALS.username,
    SMARTBILL_TOKEN: FAKE_CREDENTIALS.token,
    SMARTBILL_CIF: FAKE_CREDENTIALS.cif,
    SMARTBILL_INVOICE_SERIES: "ITB",
    SMARTBILL_RECEIPT_SERIES: "CH",
    SMARTBILL_BASE_URL: smartBillUrl,
    SMARTBILL_LIVE_DB: databaseName,
  };

  const notificationsFile = join(out, "notifications");
  writeFileSync(notificationsFile, "");
  apiEnv.ROBOT_NOTIFICATIONS_FILE = notificationsFile;

  const clock = ["--require", join(HERE, "clock.cjs")];
  const outside = ["--require", join(HERE, "outside.cjs")];
  const databaseLog = join(out, "database.log");
  const prepared = start([join(HERE, "database.cjs")], {
    cwd: apiDir,
    env: {
      ...apiEnv,
      SKIP_ENV_VALIDATION: "true",
      ROBOT_CLOCK_MS: String(offset),
      ROBOT_USERNAME: ADMIN.username,
      ROBOT_PASSWORD: ADMIN.password,
    },
    log: databaseLog,
  });
  if ((await prepared.gone) !== 0) {
    throw new Error(`The database could not be made.\n${readFileSync(databaseLog, "utf8")}`);
  }

  const { Client } = fromApi("pg");
  const database = new Client({
    host,
    port: Number(apiEnv.DB_PORT),
    user: apiEnv.DB_USER,
    password: apiEnv.DB_PASSWORD,
    database: databaseName,
  });
  await database.connect();

  let apiServer = null;
  const startApi = async (mode) => {
    if (apiServer) await apiServer.stop();
    const log = join(out, "api.log");
    apiServer = start([...clock, ...outside, "dist/main.js"], {
      cwd: apiDir,
      // The V3 token only from `live` on: before it the clients are linked from a pasted list.
      env: {
        ...apiEnv,
        SMARTBILL_MODE: mode,
        ...(mode === "live" ? { SMARTBILL_V3_TOKEN: FAKE_CREDENTIALS.v3Token } : {}),
      },
      log,
    });
    await untilAnswers(`${api}/health`, apiServer, log);
  };
  await startApi("draft");

  const webLog = join(out, "web.log");
  const webServer = start([...clock, ".output/server/index.mjs"], {
    cwd: join(REPO, "apps/web"),
    env: {
      ...base,
      PORT: String(webPort),
      HOST: "127.0.0.1",
      NUXT_PUBLIC_API_BASE: api,
      NUXT_RESEND_API_KEY: "",
      NUXT_PUBLIC_APP_HOST: "",
      NUXT_PUBLIC_SITE_URL: web,
    },
    log: webLog,
  });
  await untilAnswers(web, webServer, webLog);

  return {
    api,
    web,
    smartBill,
    /** The file SmartBill made for one of its invoices, byte for byte. */
    paperOf: (number) => papers.get(number),
    /** The school's clock, now. */
    now: () => new Date(Date.now() + offset),
    /** Moves every server and the database to another moment. */
    setClock: async (stamp) => {
      writeClock(stamp);
      await database.query("UPDATE robot_clock SET ms = $1", [offset]);
      // Longer than the servers wait before they read the file again.
      await new Promise((done) => setTimeout(done, 80));
    },
    /** The API stopped and started, as a deploy does; `mode` is SmartBill's: `draft` or `live`. */
    restartApi: startApi,
    /** The office signed in without a browser, for what a browser cannot be asked to do here. */
    signInApi: async () => {
      const ask = async (method, path, body, token) => {
        const answer = await fetch(`${api}${path}`, {
          method,
          headers: {
            "content-type": "application/json",
            ...(token ? { authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(body),
        });
        if (!answer.ok)
          throw new Error(`${method} ${path}: ${answer.status} ${await answer.text()}`);
        return answer.text();
      };
      const { accessToken } = JSON.parse(await ask("POST", "/auth/login", ADMIN));
      return (method, path, body) => ask(method, path, body, accessToken);
    },
    /** What the office's phones were told so far, oldest first. */
    notifications: () =>
      readFileSync(notificationsFile, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line)),
    query: async (sql, values) => (await database.query(sql, values)).rows,
    stop: async () => {
      await Promise.all([apiServer?.stop(), webServer.stop()]);
      await database.end();
      await smartBill.stop();
      storage.stop();
    },
  };
}
