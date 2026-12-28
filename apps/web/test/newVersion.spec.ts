import { describe, expect, it, vi } from "vitest";
import { createVersionWatch } from "../app/composables/useNewVersion";

describe("an app left open notices a new version", () => {
  it("is outdated once the published build is another one", async () => {
    const watch = createVersionWatch("old", async () => "new");
    expect(watch.isOutdated()).toBe(false);
    await watch.check();
    expect(watch.isOutdated()).toBe(true);
  });

  it("is not outdated on the same build, without a connection, or without an answer", async () => {
    for (const read of [
      async () => "old",
      async () => undefined,
      async () => Promise.reject(new Error("offline")),
    ]) {
      const watch = createVersionWatch("old", read);
      await watch.check();
      expect(watch.isOutdated()).toBe(false);
    }
  });

  it("asks at most once a minute, however often the app is brought back", async () => {
    let clock = 0;
    const read = vi.fn(async () => "old");
    const watch = createVersionWatch("old", read, () => clock);
    await watch.check();
    await watch.check();
    expect(read).toHaveBeenCalledTimes(1);
    clock = 60_000;
    await watch.check();
    expect(read).toHaveBeenCalledTimes(2);
  });
});
