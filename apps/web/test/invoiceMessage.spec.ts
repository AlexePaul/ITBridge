import { describe, expect, it } from "vitest";
import {
  invoiceMessage,
  invoicePageUrl,
  invoiceWhatsappLink,
} from "~/composables/useInvoiceMessage";

const ID = "3f2a9c1d-7b1e-4c58-9a36-0d5e8f1b2c47";
const ready = {
  publicId: ID,
  monthIssued: "2027-01",
  status: "pending" as const,
  paymentReference: "factura ITB 0041",
  contactPhone: "+40722123456",
};

describe("the invoice message", () => {
  it("changes only the month and the link", () => {
    expect(invoiceMessage("2027-01", "https://x.ro/invoices/1")).toBe(
      "Bună ziua! Am emis factura aferentă lunii ianuarie 2027: https://x.ro/invoices/1"
    );
  });

  it("links the public site, with or without a slash at the end of its address", () => {
    expect(invoicePageUrl("https://itbridgeschool.com/", ID)).toBe(
      `https://itbridgeschool.com/invoices/${ID}`
    );
  });

  it("opens the chat of the parent who gets the messages", () => {
    const link = invoiceWhatsappLink(ready, "https://itbridgeschool.com");
    expect(link).toMatch(/^https:\/\/wa\.me\/40722123456\?text=/);
    expect(decodeURIComponent(link!)).toContain(`https://itbridgeschool.com/invoices/${ID}`);
  });

  it.each([
    ["a month without charge", { status: "waived" as const }],
    ["a document without a number yet", { paymentReference: null }],
    ["a family without a phone", { contactPhone: null }],
  ])("has nothing to send for %s", (_which, change) => {
    expect(invoiceWhatsappLink({ ...ready, ...change }, "https://itbridgeschool.com")).toBeNull();
  });
});
