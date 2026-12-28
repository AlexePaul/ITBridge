import type { PublicInvoice } from "~/types/invoice.types";
import { useApi } from "./useApi";

/** The invoice behind a link sent on WhatsApp. No account: the random address is the credential. */
export const usePublicInvoiceApi = () => {
  const api = useApi();

  const fetchInvoice = (publicId: string) =>
    api<PublicInvoice>(`/public-invoices/${encodeURIComponent(publicId)}`);

  /**
   * The PDF for the preview, from the site's own download route: the API would refuse this host. A
   * file that is not there is answered with a redirect to the page, which here is a failure.
   */
  const fetchPdf = async (publicId: string): Promise<Blob> => {
    const answer = await fetch(`/invoices/${encodeURIComponent(publicId)}/pdf`, {
      redirect: "error",
    });
    if (!answer.ok) throw new Error(`The invoice PDF answered ${answer.status}`);
    return answer.blob();
  };

  return { fetchInvoice, fetchPdf };
};
