import { formatMonth } from "~/composables/useAdminFormat";
import { whatsappLink } from "~/composables/useWhatsappLink";
import type { Invoice } from "~/types/invoice.types";

/** The invoice's page on the public site, whichever host the office is on. */
export const invoicePageUrl = (siteUrl: string, publicId: string): string =>
  `${siteUrl.replace(/\/$/, "")}/invoices/${publicId}`;

/** The same words for every family and every month; only the month and the link change. */
export const invoiceMessage = (monthIssued: string, url: string): string =>
  `Bună ziua! Am emis factura aferentă lunii ${formatMonth(monthIssued)}: ${url}`;

/**
 * The chat with the invoice already announced in it, or `null` when there is nothing to send: a
 * month without charge, a document SmartBill has not numbered yet, or no usable number.
 */
export const invoiceWhatsappLink = (
  invoice: Pick<
    Invoice,
    "publicId" | "monthIssued" | "status" | "paymentReference" | "contactPhone"
  >,
  siteUrl: string
): string | null => {
  if (invoice.status === "waived" || !invoice.paymentReference) return null;
  const url = invoicePageUrl(siteUrl, invoice.publicId);
  return whatsappLink(invoice.contactPhone, invoiceMessage(invoice.monthIssued, url));
};
