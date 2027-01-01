/** What the reader answered on the cookie line; `null` while nobody has. */
export type CookieChoice = "all" | "essential";

/** Where the answer is kept. `localStorage`, not a cookie: the site itself still sets none. */
export const COOKIE_CHOICE_KEY = "cookie-choice";

const isChoice = (value: string | null): value is CookieChoice =>
  value === "all" || value === "essential";

/**
 * The reader's answer about third-party cookies, shared by the line that asks and by whatever
 * depends on it.
 *
 * `known` is false until this browser has been read, after mount. Nothing that could set a cookie
 * may render before that: the server cannot know who has already said "Doar esențiale", and what
 * it wrote into the page would load for them all the same.
 *
 * Something new that needs a yes first — analytics, ads — starts on `choice === "all"`, never on
 * `choice !== "essential"`: only the map loads before an answer.
 */
export const useCookieChoice = () => {
  const choice = useState<CookieChoice | null>("cookie-choice", () => null);
  const known = useState("cookie-choice-known", () => false);

  const read = () => {
    if (known.value) return;
    try {
      const kept = localStorage.getItem(COOKIE_CHOICE_KEY);
      if (isChoice(kept)) choice.value = kept;
    } catch {
      // Storage switched off: ask again rather than guess.
    }
    known.value = true;
  };

  const choose = (answer: CookieChoice) => {
    choice.value = answer;
    try {
      localStorage.setItem(COOKIE_CHOICE_KEY, answer);
    } catch {
      // Kept for this visit; the next one asks again.
    }
  };

  return { choice, known, read, choose };
};
