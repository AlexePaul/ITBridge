import type { FormErrorEvent } from "@nuxt/ui";

/**
 * What a form does when it is not sent: the first wrong field comes into view, focused. On a phone
 * the save button is a screen below it, so a press looked as if it had done nothing.
 */
export const showFirstError = (event: FormErrorEvent): void => {
  const id = event.errors.find((entry) => entry.id)?.id;
  const field = id ? document.getElementById(id) : null;
  if (!field) return;
  field.focus({ preventScroll: true });
  field.scrollIntoView({ block: "center", behavior: "smooth" });
};
