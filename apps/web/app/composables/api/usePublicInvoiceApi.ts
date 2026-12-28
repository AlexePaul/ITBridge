import type { PublicInvoice } from "~/types/invoice.types";
import { useApi } from "./useApi";

/** The invoice behind a link sent on WhatsApp. No account: the random address is the credential. */
export const usePublicInvoiceApi = () => {
  const api = useApi();

  const fetchInvoice = (publicId: string) =>
    api<PublicInvoice>(`/public-invoices/${encodeURIComponent(publicId)}`);

  return { fetchInvoice };
};
