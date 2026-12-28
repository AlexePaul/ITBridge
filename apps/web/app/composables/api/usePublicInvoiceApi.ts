import type { PublicInvoice } from "~/types/invoice.types";
import { useApi } from "./useApi";

/** The invoice behind a link sent on WhatsApp. No account: the random address is the credential. */
export const usePublicInvoiceApi = () => {
  const api = useApi();
  const apiBase = useRuntimeConfig().public.apiBase as string;

  const fetchInvoice = (publicId: string) =>
    api<PublicInvoice>(`/public-invoices/${encodeURIComponent(publicId)}`);

  /** A plain link, not a request: the browser downloads the file itself. */
  const pdfUrl = (publicId: string) =>
    `${apiBase}/public-invoices/${encodeURIComponent(publicId)}/pdf`;

  return { fetchInvoice, pdfUrl };
};
