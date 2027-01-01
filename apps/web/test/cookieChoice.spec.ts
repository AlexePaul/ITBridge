import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref, type Ref } from "vue";
import { COOKIE_CHOICE_KEY, useCookieChoice } from "~/composables/useCookieChoice";

describe("useCookieChoice", () => {
  let kept: Map<string, string>;
  let states: Map<string, Ref<unknown>>;

  /** A new visit: the page's memory is gone, the browser's is not. */
  const newVisit = () => states.clear();

  beforeEach(() => {
    kept = new Map();
    states = new Map();
    vi.stubGlobal("useState", (key: string, init: () => unknown) => {
      if (!states.has(key)) states.set(key, ref(init()));
      return states.get(key);
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("knows nothing until the browser has been read", () => {
    expect(useCookieChoice().known.value).toBe(false);
  });

  it("asks on a first visit", () => {
    const cookies = useCookieChoice();
    cookies.read();

    expect(cookies.known.value).toBe(true);
    expect(cookies.choice.value).toBeNull();
  });

  it.each(["all", "essential"] as const)("remembers %s on the next visit", (answer) => {
    useCookieChoice().choose(answer);
    newVisit();

    const next = useCookieChoice();
    next.read();

    expect(next.choice.value).toBe(answer);
  });

  it("asks again when what is stored is not an answer", () => {
    kept.set(COOKIE_CHOICE_KEY, "1");

    const cookies = useCookieChoice();
    cookies.read();

    expect(cookies.choice.value).toBeNull();
  });

  it("holds the answer for the visit when the browser keeps nothing", () => {
    const refuse = () => {
      throw new Error("denied");
    };
    vi.stubGlobal("localStorage", { getItem: refuse, setItem: refuse });

    const cookies = useCookieChoice();
    cookies.read();
    expect(cookies.choice.value).toBeNull();

    cookies.choose("essential");
    expect(useCookieChoice().choice.value).toBe("essential");
  });
});
