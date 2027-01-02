import { describe, expect, it } from "vitest";
import { CONTACT_SUBJECTS, HONEYPOT_FIELD, contactMessageSchema } from "../shared/contact";
import { PUBLIC_PAGES } from "../shared/seo";
import { SCHOOL_WHATSAPP_HREF, SCHOOL_WHATSAPP_WORKSHOP_HREF } from "../shared/school";
import {
  WORKSHOP_ROOMS,
  WORKSHOP_SECTORS,
  WORKSHOP_SUBJECT,
  workshopAsContactMessage,
  workshopFieldErrorsOf,
  workshopFieldOf,
  workshopRequestSchema,
} from "../shared/workshop";

const request = {
  name: "Maria Ionescu",
  reply: "0712345678",
  school: "Școala Gimnazială nr. 100, clasa a III-a B",
};

describe("workshopRequestSchema", () => {
  it("accepts the three boxes a teacher has to fill, and nothing more", () => {
    expect(workshopRequestSchema.safeParse(request).success).toBe(true);
  });

  it("takes the empty strings an untouched form sends for the optional boxes", () => {
    const result = workshopRequestSchema.safeParse({ ...request, when: "", notes: "" });
    expect(result.success).toBe(true);
  });

  it("puts each refusal under its own field", () => {
    const result = workshopRequestSchema.safeParse({ name: " ", reply: "", school: "a" });
    expect(result.success).toBe(false);
    expect(Object.keys(workshopFieldErrorsOf(result.error!)).sort()).toEqual([
      "name",
      "reply",
      "school",
    ]);
  });
});

describe("workshopAsContactMessage", () => {
  const parse = (input: Record<string, unknown>) => {
    const result = workshopRequestSchema.safeParse(input);
    if (!result.success) throw new Error("the fixture must be a valid request");
    return result.data;
  };

  it("is a message the contact route accepts, with only the required boxes filled", () => {
    const message = workshopAsContactMessage(parse(request));
    expect(contactMessageSchema.safeParse(message).success).toBe(true);
    expect(message.subject).toBe(WORKSHOP_SUBJECT);
    expect(message.message).toBe("Școala și clasa: Școala Gimnazială nr. 100, clasa a III-a B");
  });

  it("still fits the route's limit when every box is as long as this form allows", () => {
    const message = workshopAsContactMessage(
      parse({ ...request, school: "a".repeat(200), when: "b".repeat(200), notes: "c".repeat(3000) })
    );
    expect(contactMessageSchema.safeParse(message).success).toBe(true);
  });

  it("names the week and carries the note, each on its own line", () => {
    const message = workshopAsContactMessage(
      parse({ ...request, when: "săptămâna 22–26 martie", notes: "Sunt 28 de elevi." })
    );
    expect(message.message.split("\n")).toEqual([
      `Școala și clasa: ${request.school}`,
      "Când: săptămâna 22–26 martie",
      "",
      "Sunt 28 de elevi.",
    ]);
  });

  it("passes a filled honeypot on, so the route drops the message as it does the form's", () => {
    const message = workshopAsContactMessage(parse({ ...request, [HONEYPOT_FIELD]: "spam" }));
    expect(message[HONEYPOT_FIELD]).toBe("spam");
  });
});

describe("the workshop request, among the rest of the site", () => {
  it("is sent under a subject the contact form also offers", () => {
    expect(CONTACT_SUBJECTS).toContain(WORKSHOP_SUBJECT);
  });

  it("shows the route's own refusals under boxes this form has", () => {
    expect(workshopFieldOf("name")).toBe("name");
    expect(workshopFieldOf("reply")).toBe("reply");
    expect(workshopFieldOf("message")).toBe("notes");
    expect(workshopFieldOf("subject")).toBeNull();
  });

  it("names the two rooms and their sectors", () => {
    expect(WORKSHOP_SECTORS).toBe("Sectorul 6 și Sectorul 1");
    expect(WORKSHOP_ROOMS).toBe("Drumul Taberei și Străulești");
  });

  it("opens the same chat as the rest of the site, with a teacher's first line", () => {
    const chat = (href: string) => href.split("?")[0];
    expect(chat(SCHOOL_WHATSAPP_WORKSHOP_HREF)).toBe(chat(SCHOOL_WHATSAPP_HREF));
    expect(decodeURIComponent(SCHOOL_WHATSAPP_WORKSHOP_HREF)).toContain("pentru clasa mea");
  });

  it("is a published page, so the sitemap, llms.txt and the gates all read it", () => {
    expect(PUBLIC_PAGES.map((page) => page.path)).toContain("/pentru-scoli");
  });
});
