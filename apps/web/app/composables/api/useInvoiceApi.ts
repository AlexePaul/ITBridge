import type { ArrearsRow } from "~/types/arrears.types";
import type {
  AutoInvoicingStatus,
  FiscalQueueStatus,
  Invoice,
  FamilyMonthAmountDto,
  InvoiceWorksheet,
  IssueInvoicesResult,
  PaymentDetails,
  SessionCountOverrideDto,
} from "~/types/invoice.types";
import { useApi } from "./useApi";
import { useTokenStore } from "~/stores/tokenStore";

export const useInvoiceApi = () => {
  const api = useApi();
  const tokenStore = useTokenStore();

  const invoices = ref<Invoice[]>([]);

  /**
   * The invoices a screen shows. An admin screen names the month it is about: without it the API
   * answers with every invoice ever issued — 6.9 MB at three years (review of 26 September 2026).
   * A parent's list is only ever their own, so the portal asks for all of it.
   */
  const fetchInvoices = async (filter: { monthIssued?: string } = {}) => {
    const query = filter.monthIssued
      ? `?monthIssued=${encodeURIComponent(filter.monthIssued)}`
      : "";
    const fetchedInvoices = await api<Invoice[]>(`/invoices${query}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${tokenStore.accessToken}`,
      },
    });

    invoices.value = fetchedInvoices;
  };

  const fetchInvoice = async (invoiceId: number) => api<Invoice>(`/invoices/${invoiceId}`);

  /** The billing months that have invoices, oldest first — what the overview needs, and nothing else. */
  const fetchIssuedMonths = async () =>
    api<string[]>("/invoices/months", {
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  const getInvoices = () => {
    return invoices.value;
  };

  /**
   * The month's issuing worksheet — every family, every child, and the count already read from
   * the registers — E15/S9. Plus the month's sessions with no register, which the screen shows
   * first.
   */
  const fetchWorksheet = async (monthIssued: string) =>
    api<InvoiceWorksheet>(`/invoices/worksheet?monthIssued=${monthIssued}`, {
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /**
   * Issues the month. Only the month and the date to print: the server counts from the same
   * registers the worksheet showed, so there is no second number for the two to disagree on.
   */
  const issueInvoices = async (payload: { monthIssued: string; dateIssued: string }) =>
    api<IssueInvoicesResult>("/invoices/issue", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
      body: payload,
    });

  /**
   * "Bill this many instead" for one child and month — the override on the issuing screen. A
   * recorded decision, not a number on the issue call; the worksheet reflects it on reload.
   */
  const setSessionCountOverride = async (payload: SessionCountOverrideDto) =>
    api<unknown>("/invoices/overrides", {
      method: "PUT",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
      body: payload,
    });

  /** Drops the decision: the registers speak again. */
  const clearSessionCountOverride = async (monthIssued: string, childId: number) =>
    api<unknown>(`/invoices/overrides/${monthIssued}/${childId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** „Altă sumă" for a family on one month; `null` goes back to the calculated one. */
  const setFamilyMonthAmount = async (
    monthIssued: string,
    parentId: number,
    amount: number | null
  ) => {
    const headers = { Authorization: `Bearer ${tokenStore.accessToken}` };
    if (amount === null)
      return api<unknown>(`/invoices/amounts/${monthIssued}/${parentId}`, {
        method: "DELETE",
        headers,
      });
    const body: FamilyMonthAmountDto = { monthIssued, parentId, amount };
    return api<unknown>("/invoices/amounts", { method: "PUT", headers, body });
  };

  /** Where a bank transfer goes, from the school's settings — terms §11.3. Any account. */
  const fetchPaymentDetails = async () =>
    api<PaymentDetails>("/invoices/payment-details", {
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** Who has not paid, oldest debt first — E16/S7. Admin only. */
  const fetchArrears = async () =>
    api<ArrearsRow[]>("/invoices/arrears", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** Whether the month's invoices leave by themselves, and where the next month stands. ADMIN. */
  const fetchAutomation = async () => api<AutoInvoicingStatus>("/invoices/automation");

  const setAutomation = async (enabled: boolean, withTaughtMonth = false) =>
    api<AutoInvoicingStatus>("/invoices/automation", {
      method: "PUT",
      body: { enabled, withTaughtMonth },
    });

  /**
   * Where the SmartBill queue stands — E16/S3 — with the mode beside the counts, because "în
   * coadă" means one thing when the platform is sending and another when it is switched off.
   */
  const fetchFiscalQueue = async (monthIssued?: string) =>
    api<FiscalQueueStatus>(
      `/invoices/fiscal-queue${monthIssued ? `?monthIssued=${monthIssued}` : ""}`,
      { headers: { Authorization: `Bearer ${tokenStore.accessToken}` } }
    );

  /** Sends a refused invoice again, or one under review that somebody found missing in SmartBill. */
  const retryFiscal = async (invoiceId: number) =>
    api<Invoice>(`/invoices/${invoiceId}/fiscal/retry`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** "SmartBill did issue it, with this number" — the way out of review. Digits, as SmartBill prints them. */
  const confirmFiscal = async (invoiceId: number, number: string) =>
    api<Invoice>(`/invoices/${invoiceId}/fiscal/confirm`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
      body: { number },
    });

  /**
   * Deletes an invoice issued by mistake, so its month can be issued again for the family. The API
   * refuses one with payments on it or a fiscal document behind it, and says which.
   */
  const deleteInvoice = async (invoiceId: number) =>
    api<void>(`/invoices/${invoiceId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /**
   * The office opened WhatsApp with this invoice's message. `keepalive`, because the phone leaves
   * for WhatsApp in the same tap and the browser may freeze the page behind it.
   */
  const markWhatsappOpened = async (invoiceId: number) =>
    api<void>(`/invoices/${invoiceId}/whatsapp`, { method: "POST", keepalive: true });

  /** One invoice with a typed amount, for trying the whole way out. Refused once SmartBill is live. */
  const issueTestInvoice = async (parentId: number, amount: number) =>
    api<Invoice>("/invoices/test", { method: "POST", body: { parentId, amount } });

  return {
    markWhatsappOpened,
    issueTestInvoice,
    fetchAutomation,
    setAutomation,
    fetchPaymentDetails,
    deleteInvoice,
    fetchFiscalQueue,
    retryFiscal,
    confirmFiscal,
    fetchArrears,
    fetchWorksheet,
    issueInvoices,
    setFamilyMonthAmount,
    setSessionCountOverride,
    clearSessionCountOverride,
    getInvoices,
    fetchInvoices,
    fetchInvoice,
    fetchIssuedMonths,
  };
};
