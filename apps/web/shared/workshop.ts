import { z } from "zod";
import { HONEYPOT_FIELD, type ContactField, type ContactMessage } from "./contact";
import { SCHOOL_LOCATIONS } from "./school";

/**
 * The free workshop the school holds for a class, at the class's own school — the page at
 * `/pentru-scoli`, where a teacher asks for one.
 *
 * The facts are here, once, as the rest of the school's facts are in `school.ts` and `courses.ts`.
 * They are the school's usual answers, written down before a first page existed: a workshop that
 * needs another length or another room is agreed in the reply, which is why the page says
 * "stabilim împreună" beside each of them.
 */

/** One school period. */
export const WORKSHOP_MINUTES = 50;

/** The classes a workshop is held for, as a teacher names them. */
export const WORKSHOP_CLASSES = "de la clasa pregătitoare la clasa a VIII-a";

/**
 * The last day a school may hold „Școala altfel” or „Săptămâna verde” in the school year
 * 2026–2027: both run „în perioada 7 septembrie 2026 – 23 aprilie 2027”, five consecutive working
 * days chosen by each school (the Ministry's order on the structure of the school year, art. 4;
 * edu.ro, press release 10 of 2026). Changes every school year — read the new order in February.
 */
export const SCHOOL_PROGRAMMES_UNTIL = "23 aprilie 2027";
export const SCHOOL_PROGRAMMES_YEAR = "2026–2027";

/** "Sectorul 6 și Sectorul 1", from the two rooms, so a third address widens the answer itself. */
export const WORKSHOP_SECTORS = SCHOOL_LOCATIONS.map((location) =>
  location.district.replace("Sector ", "Sectorul ")
).join(" și ");

/** "Drumul Taberei și Străulești", the two rooms by the names their neighbourhoods go by. */
export const WORKSHOP_ROOMS = SCHOOL_LOCATIONS.map((location) => location.neighbourhood).join(
  " și "
);

/** The subject the request arrives under, one of `CONTACT_SUBJECTS`. */
export const WORKSHOP_SUBJECT =
  "Atelier gratuit pentru o clasă" satisfies ContactMessage["subject"];

/**
 * What a teacher is asked: who they are, how to reach them, which class. The week and the note are
 * optional — a request with only the first three is one the school can already answer. No pupil's
 * name is asked for anywhere, and the privacy page says so.
 */
export const workshopRequestSchema = z.object({
  name: z
    .string("Numele este obligatoriu")
    .trim()
    .min(2, "Scrie-ne numele tău")
    .max(120, "Numele este prea lung"),
  reply: z
    .string("Lasă un telefon sau un email")
    .trim()
    .min(5, "Lasă un telefon sau un email la care te putem găsi")
    .max(160, "Datele de contact sunt prea lungi"),
  school: z
    .string("Scrie-ne școala și clasa")
    .trim()
    .min(5, "Scrie-ne școala și clasa")
    .max(200, "Textul este prea lung"),
  when: z.string().trim().max(200, "Textul este prea lung").optional(),
  notes: z
    .string()
    .trim()
    .max(3000, "Mesajul este prea lung; păstrează-l sub 3000 de caractere")
    .optional(),
  [HONEYPOT_FIELD]: z.string().max(200).optional(),
});

export type WorkshopRequest = z.infer<typeof workshopRequestSchema>;

export type WorkshopField = "name" | "reply" | "school" | "when" | "notes";

export const WORKSHOP_FIELDS: WorkshopField[] = ["name", "reply", "school", "when", "notes"];

/** Zod's issue list, flattened to one message per field — the first one wins. */
export const workshopFieldErrorsOf = (
  error: z.ZodError
): Partial<Record<WorkshopField, string>> => {
  const errors: Partial<Record<WorkshopField, string>> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && (WORKSHOP_FIELDS as string[]).includes(field)) {
      errors[field as WorkshopField] ??= issue.message;
    }
  }
  return errors;
};

/**
 * The request as the contact route takes it. There is one sending path on the site,
 * `server/api/contact.post.ts`, and this form uses it: the school, the week and the note become
 * the message, under the workshop's own subject, so the email that arrives reads as a request
 * and is answered from the same inbox as every other.
 */
export const workshopAsContactMessage = (request: WorkshopRequest): ContactMessage => ({
  name: request.name,
  reply: request.reply,
  subject: WORKSHOP_SUBJECT,
  message: [
    `Școala și clasa: ${request.school}`,
    ...(request.when ? [`Când: ${request.when}`] : []),
    ...(request.notes ? ["", request.notes] : []),
  ].join("\n"),
  ...(request[HONEYPOT_FIELD] ? { [HONEYPOT_FIELD]: request[HONEYPOT_FIELD] } : {}),
});

/**
 * Where the contact route's own field errors belong on this form. It re-validates what it
 * receives, and answers in the contact form's fields: the name and the reply are the same two
 * boxes here, and the message is made of three, so its error goes under the note.
 */
export const workshopFieldOf = (field: ContactField): WorkshopField | null =>
  field === "name" || field === "reply" ? field : field === "message" ? "notes" : null;
