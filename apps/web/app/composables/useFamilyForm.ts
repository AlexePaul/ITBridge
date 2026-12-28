import * as z from "zod";
import { normalizeName } from "~/composables/useUtils";
import type { ParentRelation } from "@itbridge/types";
import type { Profile } from "~/types/profile.types";

/**
 * A family as the office types it: the parent who gets the invoices, and the other one to call.
 * One shape for „Familie nouă" and for the edit form, so the two cannot ask different questions.
 */
export interface ParentForm {
  /** `null` on a family saved before anybody said who the parent is: shown unset, never guessed. */
  relation: ParentRelation | null;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
}

export const RELATION_ITEMS: { value: ParentRelation; label: string }[] = [
  { value: "mother", label: "Mama" },
  { value: "father", label: "Tata" },
  { value: "other", label: "Altcineva" },
];

export const RELATION_LABELS: Record<ParentRelation, string> = {
  mother: "Mama",
  father: "Tata",
  other: "Contact",
};

/** Whoever is not already on the form: a mother first makes the other one the father. */
export const otherRelation = (relation: ParentRelation): ParentRelation =>
  relation === "mother" ? "father" : "mother";

export const emptyParent = (relation: ParentRelation): ParentForm => ({
  relation,
  firstName: "",
  lastName: "",
  phone: "",
  email: "",
});

/** A Romanian number as people write it, or any other country's with its `+`. */
export const isPhone = (value: string): boolean =>
  /^(?:(?:\+|00)40|0)[237]\d{8}$|^\+(?!40)\d{8,15}$/.test(value.replace(/[\s().-]/g, ""));

const contact = {
  relation: z.enum(["mother", "father", "other"]).nullable(),
  phone: z.string().refine((value) => !value.trim() || isPhone(value), {
    message: "Numărul nu e complet. Exemplu: 0722 123 456",
  }),
  email: z
    .string()
    .trim()
    .pipe(z.literal("").or(z.email("Adresa de email nu pare validă."))),
};

export const mainParentSchema = z.object({
  ...contact,
  firstName: z.string().trim().min(1, "Prenumele este obligatoriu"),
  lastName: z.string().trim().min(1, "Numele este obligatoriu"),
});

/** All of it optional; a phone or an address with no name could not be told whose it is. */
export const secondParentSchema = z
  .object({ ...contact, firstName: z.string(), lastName: z.string() })
  .refine((parent) => parent.firstName.trim() || !(parent.phone.trim() || parent.email.trim()), {
    message: "Scrie și prenumele, ca să știi pe cine suni",
    path: ["firstName"],
  });

export type Which = "main" | "second";

/**
 * Whose name the invoice is on, and who gets the messages about it. Usually the same parent; a
 * family where the father is invoiced and the mother reads the messages picks one of each.
 */
export interface Receivers {
  invoice: Which;
  messages: Which;
}

export const sameReceiver = (): Receivers => ({ invoice: "main", messages: "main" });

/** An invoice needs a full name on it, and the second parent's surname is otherwise optional. */
export const invoicedParentHasName = (state: { second: ParentForm; receivers: Receivers }) =>
  state.receivers.invoice === "main" ||
  !state.second.firstName.trim() ||
  Boolean(state.second.lastName.trim());

export const receiversSchema = z.object({
  invoice: z.enum(["main", "second"]),
  messages: z.enum(["main", "second"]),
});

const typed = (value: string): string | null => value.trim() || null;
const typedName = (value: string): string | null => (value.trim() ? normalizeName(value) : null);

const other = (which: Which): Which => (which === "main" ? "second" : "main");

/**
 * What goes on the wire. What is not typed is sent as `null`, which is how a number or an address
 * is taken off the family; the relation goes with the name, never on its own.
 */
export function familyPayload(
  main: ParentForm,
  second: ParentForm,
  address: string,
  receivers: Receivers = sameReceiver()
): Partial<Profile> {
  const hasSecond = Boolean(second.firstName.trim());
  // The parent on the invoice is the family's main one, so choosing the other swaps the two.
  if (hasSecond && receivers.invoice === "second") {
    const swapped = { invoice: "main", messages: other(receivers.messages) } as const;
    return familyPayload(second, main, address, swapped);
  }
  const secondFirstName = typedName(second.firstName);
  return {
    firstName: normalizeName(main.firstName),
    lastName: normalizeName(main.lastName),
    phone: typed(main.phone),
    email: typed(main.email),
    relation: main.relation,
    address: typed(address),
    secondFirstName,
    // A mother and a father usually share the name; left empty, it is not guessed.
    secondLastName: secondFirstName ? typedName(second.lastName) : null,
    secondPhone: secondFirstName ? typed(second.phone) : null,
    secondEmail: secondFirstName ? typed(second.email) : null,
    secondRelation: secondFirstName ? second.relation : null,
    messagesToSecond: hasSecond && receivers.messages === "second",
  };
}

/** The other way: a family on file, into the form. A relation nobody recorded opens unset. */
export function familyForm(profile: Profile): {
  main: ParentForm;
  second: ParentForm;
  receivers: Receivers;
} {
  return {
    receivers: { invoice: "main", messages: profile.messagesToSecond ? "second" : "main" },
    main: {
      relation: profile.relation ?? null,
      firstName: profile.firstName ?? "",
      lastName: profile.lastName ?? "",
      phone: profile.phone ?? "",
      email: profile.email ?? "",
    },
    second: {
      relation:
        profile.secondRelation ??
        (profile.secondFirstName ? null : otherRelation(profile.relation ?? "mother")),
      firstName: profile.secondFirstName ?? "",
      lastName: profile.secondLastName ?? "",
      phone: profile.secondPhone ?? "",
      email: profile.secondEmail ?? "",
    },
  };
}

export interface FamilyContact {
  name: string;
  /** „Mama", „Tata", or nothing where nobody recorded it. */
  label: string | null;
  phone: string | null;
  email: string | null;
  /** What this parent gets, said only where there are two to tell apart. */
  receives?: string | null;
}

/** Who the family is, in the order the office calls: the main contact, then the other parent. */
export function familyContacts(profile: Profile): FamilyContact[] {
  const full = (first?: string | null, last?: string | null) =>
    `${first ?? ""} ${last ?? ""}`.trim();
  const contacts: FamilyContact[] = [
    {
      name: full(profile.firstName, profile.lastName),
      label: profile.relation ? RELATION_LABELS[profile.relation] : null,
      phone: profile.phone || null,
      email: profile.email || null,
    },
  ];
  const second = full(profile.secondFirstName, profile.secondLastName);
  if (second || profile.secondPhone || profile.secondEmail) {
    const toSecond = Boolean(profile.messagesToSecond);
    contacts[0]!.receives = toSecond ? "Factura e pe acest nume" : "Primește factura și mesajele";
    contacts.push({
      name: second,
      label: profile.secondRelation ? RELATION_LABELS[profile.secondRelation] : "Celălalt părinte",
      phone: profile.secondPhone || null,
      email: profile.secondEmail || null,
      receives: toSecond ? "Primește mesajele despre facturi" : null,
    });
  }
  return contacts;
}

const plain = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * One search box over everything somebody might have in front of them: either parent's name, number
 * or address, or a child's name. Accents do not matter, and `0722…` finds the stored `+40722…`.
 */
export function familyMatches(profile: Profile, term: string): boolean {
  const words = plain(term.trim());
  if (!words) return true;
  const contacts = familyContacts(profile);
  const text = plain(
    [
      ...contacts.flatMap((entry) => [entry.name, entry.email ?? ""]),
      `${profile.lastName ?? ""} ${profile.firstName ?? ""}`,
      ...(profile.children ?? []).map((child) => `${child.firstName} ${child.lastName}`),
    ].join("\n")
  );
  if (text.includes(words)) return true;
  const digits = term.replace(/\D/g, "").replace(/^(40|0)/, "");
  return (
    digits.length >= 3 &&
    /^[\d\s+().-]+$/.test(term.trim()) &&
    contacts.some((entry) => (entry.phone ?? "").replace(/\D/g, "").includes(digits))
  );
}
