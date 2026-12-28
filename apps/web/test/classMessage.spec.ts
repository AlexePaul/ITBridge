import { describe, expect, it } from "vitest";
import { classWhatsappText } from "~/composables/useClassMessage";

const kept = "Bună, Ana!\n\nOra de luni nu se mai ține. Motivul:\nprofesorul e bolnav.";

describe("a class message on WhatsApp", () => {
  it("drops a link alone under its sentence", () => {
    expect(
      classWhatsappText(`${kept}\n\nOrarul e aici:\n\nhttps://x.ro/contact\n\nIT Bridge School`)
    ).toBe(`${kept}\n\nIT Bridge School`);
  });

  it("drops a link in the same paragraph as its sentence", () => {
    expect(classWhatsappText(`${kept}\n\nOrarul e aici: https://x.ro\n\nIT Bridge School`)).toBe(
      `${kept}\n\nIT Bridge School`
    );
  });

  it("keeps everything else as it was written", () => {
    expect(classWhatsappText(kept)).toBe(kept);
  });
});
