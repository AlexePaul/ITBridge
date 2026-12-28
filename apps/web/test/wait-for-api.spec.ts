import { describe, expect, it, vi } from "vitest";
import { LIMIT_MS, waitForApi } from "../scripts/wait-for-api.mjs";

const COMMIT = "a".repeat(40);
const PRODUCTION = {
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_SHA: COMMIT,
  API_BASE: "https://api.example.com/",
};

/** Runs the wait on a clock of its own; the last answer repeats. */
const run = async (env: Record<string, string | undefined>, answers: (object | Error | 502)[]) => {
  let clock = 0;
  const fetch = vi.fn(async (_address: string) => {
    const answer = answers.length > 1 ? answers.shift()! : answers[0]!;
    if (answer instanceof Error) throw answer;
    return answer === 502
      ? new Response("", { status: 502 })
      : new Response(JSON.stringify(answer));
  });
  const outcome = await waitForApi({
    env,
    fetch: fetch as unknown as typeof globalThis.fetch,
    sleep: async (ms: number) => void (clock += ms),
    now: () => clock,
    log: () => {},
  });
  return { outcome, fetch, waited: clock };
};

describe("the production site waits for the API", () => {
  it("until the API runs the commit being published", async () => {
    // The release before this one has no `commit` at all, then the API restarts, then it is there.
    const { outcome, fetch } = await run(PRODUCTION, [
      { status: "ok" },
      { commit: "b".repeat(40) },
      502,
      new Error("ECONNREFUSED"),
      { commit: COMMIT },
    ]);

    expect(outcome).toBe("matched");
    expect(fetch).toHaveBeenCalledTimes(5);
    expect(fetch.mock.calls[0]![0]).toBe("https://api.example.com/health");
  });

  it("stops when the API went straight to a later release", async () => {
    const { outcome, waited } = await run(PRODUCTION, [
      { commit: "b".repeat(40) },
      502,
      { commit: "c".repeat(40) },
    ]);
    expect(outcome).toBe("passed");
    expect(waited).toBeLessThan(LIMIT_MS);
  });

  it("publishes anyway when the API never gets there: a broken API does not hold the site", async () => {
    const { outcome, waited } = await run(PRODUCTION, [new Error("ECONNREFUSED")]);

    expect(outcome).toBe("timed-out");
    expect(waited).toBe(LIMIT_MS);
    // Vercel stops a build at 45 minutes, and the build itself needs some of them.
    expect(LIMIT_MS).toBeLessThan(35 * 60 * 1000);
  });

  it("does not wait for an API that cannot name its commit", async () => {
    expect((await run(PRODUCTION, [{ commit: null }])).outcome).toBe("unknown");
  });

  it("asks nothing outside a production build", async () => {
    for (const env of [{ ...PRODUCTION, VERCEL_ENV: "preview" }, { API_BASE: "http://x" }, {}]) {
      const { outcome, fetch } = await run(env, [{ commit: COMMIT }]);
      expect(outcome).toBe("not-needed");
      expect(fetch).not.toHaveBeenCalled();
    }
  });
});
