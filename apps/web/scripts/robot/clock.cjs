/**
 * The simulated clock of the robot's servers, loaded with `node --require` before anything else.
 *
 * `ROBOT_CLOCK_FILE` holds the distance, in milliseconds, between the real clock and the one the
 * school lives on. The file is read again as the process runs, so the robot moves a running server
 * from Monday to Wednesday by writing one number.
 *
 * Only `Date` is replaced. The timers keep their real pace, with one exception: the queues of the
 * API look for work every thirty seconds, and a run that waited for each of them would spend most
 * of its life asleep, so long intervals are shortened.
 */
const { readFileSync } = require("node:fs");

const FILE = process.env.ROBOT_CLOCK_FILE;
const REREAD_MS = 50;
const LONG_INTERVAL_MS = 5_000;
const SPEED_UP = 20;

if (FILE) {
  const RealDate = Date;
  const realNow = RealDate.now.bind(RealDate);
  let offset = 0;
  let readAt = -Infinity;

  const now = () => {
    const real = realNow();
    if (real - readAt >= REREAD_MS) {
      readAt = real;
      const written = Number(readFileSync(FILE, "utf8"));
      // An empty read is the file caught half-way through being written: keep the last answer.
      if (Number.isFinite(written) && written !== 0) offset = written;
    }
    return real + offset;
  };

  globalThis.Date = new Proxy(RealDate, {
    construct: (target, args, newTarget) =>
      Reflect.construct(target, args.length === 0 ? [now()] : args, newTarget),
    apply: () => new RealDate(now()).toString(),
    get: (target, key) => (key === "now" ? now : Reflect.get(target, key)),
  });

  const realSetInterval = globalThis.setInterval;
  globalThis.setInterval = (callback, ms, ...args) =>
    realSetInterval(callback, ms >= LONG_INTERVAL_MS ? ms / SPEED_UP : ms, ...args);
}
