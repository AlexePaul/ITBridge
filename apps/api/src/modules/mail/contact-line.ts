import { contactUrl, invoiceUrl } from 'src/modules/auth/portal-urls';

/**
 * The line before the link at the bottom of a message to a family, and the link: the school's
 * contact page, or the invoice's own page when the message is about one.
 *
 * The variables are still called `portalNote` and `portalUrl`: a template the school has edited is
 * stored with those names in it.
 */
export const CONTACT_NOTE = 'Pentru orice întrebare, ne găsești aici:';

export function contactLine(note: string = CONTACT_NOTE): { portalNote: string; portalUrl: string } {
    return { portalNote: note, portalUrl: contactUrl() };
}

/** The invoice's page, or the contact page while the invoice has no document to show yet. */
export function invoiceLine(publicId: string | null, note = 'Factura în PDF și datele de plată:'): { portalNote: string; portalUrl: string } {
    return publicId ? { portalNote: note, portalUrl: invoiceUrl(publicId) } : contactLine();
}
