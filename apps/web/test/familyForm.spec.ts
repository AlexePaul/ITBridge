import { describe, expect, it } from "vitest";
import {
  emptyParent,
  familyContacts,
  familyForm,
  familyMatches,
  familyPayload,
  invoicedParentHasName,
  isPhone,
  secondParentSchema,
} from "~/composables/useFamilyForm";
import { normalizeName } from "~/composables/useUtils";
import { whatsappLink } from "~/composables/useWhatsappLink";
import type { Profile } from "~/types/profile.types";

const family = (over: Partial<Profile> = {}) =>
  ({
    id: 1,
    firstName: "Ioana",
    lastName: "Marin",
    phone: "+40722000111",
    email: "ioana@example.com",
    relation: "mother",
    secondFirstName: "Mihai",
    secondLastName: null,
    secondPhone: "+40722000222",
    secondEmail: null,
    secondRelation: "father",
    children: [{ id: 5, firstName: "Ștefan", lastName: "Marin" }],
    ...over,
  }) as unknown as Profile;

describe("a family as the office types it", () => {
  it("goes into the form and comes out the same", () => {
    const { main, second } = familyForm(family());
    expect(familyPayload(main, second, "")).toMatchObject({
      relation: "mother",
      phone: "+40722000111",
      secondFirstName: "Mihai",
      secondLastName: null,
      secondPhone: "+40722000222",
      secondRelation: "father",
    });
  });

  it("does not guess who a parent saved without a relation is", () => {
    const { main } = familyForm(family({ relation: null }));
    expect(main.relation).toBeNull();
  });

  it("opens an empty second parent as the other one", () => {
    const none = { secondFirstName: null, secondPhone: null, secondRelation: null };
    expect(familyForm(family(none)).second.relation).toBe("father");
    expect(familyForm(family({ ...none, relation: "father" })).second.relation).toBe("mother");
  });

  it("takes the second parent off when the name is emptied", () => {
    const { main, second } = familyForm(family());
    expect(familyPayload(main, { ...second, firstName: "" }, "")).toMatchObject({
      secondFirstName: null,
      secondPhone: null,
      secondRelation: null,
    });
  });

  it("puts the invoiced parent first, and says when the messages go to the other", () => {
    const { main, second } = familyForm(family({ secondLastName: "Marin" }));
    const both = familyPayload(main, second, "", { invoice: "second", messages: "second" });
    expect(both).toMatchObject({
      firstName: "Mihai",
      relation: "father",
      secondFirstName: "Ioana",
      secondPhone: "+40722000111",
      messagesToSecond: false,
    });
    const apart = familyPayload(main, second, "", { invoice: "second", messages: "main" });
    expect(apart).toMatchObject({ firstName: "Mihai", messagesToSecond: true });
    expect(familyPayload(main, second, "").messagesToSecond).toBe(false);
  });

  it("asks for the surname of the parent on the invoice", () => {
    const { second } = familyForm(family());
    expect(
      invoicedParentHasName({ second, receivers: { invoice: "second", messages: "main" } })
    ).toBe(false);
    expect(
      invoicedParentHasName({ second, receivers: { invoice: "main", messages: "second" } })
    ).toBe(true);
  });

  it("sends an emptied number as taken off, not as untouched", () => {
    const { main, second } = familyForm(family());
    expect(familyPayload({ ...main, phone: "", email: "" }, second, "")).toMatchObject({
      phone: null,
      email: null,
      address: null,
    });
  });

  it("asks whose number it is when the second parent has only a number", () => {
    const typed = { ...emptyParent("father"), phone: "0722 000 222" };
    expect(secondParentSchema.safeParse(typed).success).toBe(false);
    expect(secondParentSchema.safeParse({ ...typed, firstName: "Mihai" }).success).toBe(true);
    expect(secondParentSchema.safeParse(emptyParent("father")).success).toBe(true);
  });
});

describe("a phone number", () => {
  it.each(["0722 123 456", "0722.123.456", "+40722123456", "0040722123456", "+4915112345678"])(
    "takes %s",
    (value) => expect(isPhone(value)).toBe(true)
  );
  it.each(["0722 123", "722123456", "+4072212345", "abc"])("refuses %s", (value) =>
    expect(isPhone(value)).toBe(false)
  );

  it("opens a WhatsApp chat, with the text already typed", () => {
    expect(whatsappLink("0722 123 456")).toBe("https://wa.me/40722123456");
    expect(whatsappLink("+40722123456", "Bună ziua! Mai e de plată")).toBe(
      "https://wa.me/40722123456?text=Bun%C4%83%20ziua!%20Mai%20e%20de%20plat%C4%83"
    );
    expect(whatsappLink(null)).toBeNull();
    expect(whatsappLink("fără număr")).toBeNull();
  });
});

describe("the search box over families", () => {
  it.each(["marin ioana", "mihai", "stefan", "0722000222", "722 000", "ioana@"])(
    "finds the family by „%s”",
    (term) => expect(familyMatches(family(), term)).toBe(true)
  );
  it("does not find it by somebody else's", () => {
    expect(familyMatches(family(), "Popescu")).toBe(false);
    expect(familyMatches(family(), "0733")).toBe(false);
  });
});

it("lists who to call, the main parent first", () => {
  expect(familyContacts(family()).map((entry) => entry.label)).toEqual(["Mama", "Tata"]);
  expect(familyContacts(family({ secondFirstName: null, secondPhone: null }))).toHaveLength(1);
});

it("writes a name with its capitals", () => {
  expect(normalizeName("  ana-maria   ȘTEFAN ")).toBe("Ana-Maria Ștefan");
});
