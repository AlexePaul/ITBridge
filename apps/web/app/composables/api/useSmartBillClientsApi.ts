import { useApi } from "./useApi";
import type {
  ClientRefreshResult,
  FamilyWithoutClient,
  PastedClientsResult,
  SmartBillClient,
} from "~/types/profile.types";

/** Which SmartBill client each family is invoiced as. Office only. */
export const useSmartBillClientsApi = () => {
  const api = useApi();

  const fetchMissing = async () => api<FamilyWithoutClient[]>("/smartbill-clients/missing");

  const linkClient = async (parentId: number, client: SmartBillClient) =>
    api<SmartBillClient>(`/smartbill-clients/${parentId}`, { method: "PUT", body: client });

  const pasteClients = async (text: string) =>
    api<PastedClientsResult>("/smartbill-clients/paste", { method: "POST", body: { text } });

  /** Has the platform read SmartBill's client list and link the families the names settle. */
  const refreshClients = async () =>
    api<ClientRefreshResult>("/smartbill-clients/refresh", { method: "POST" });

  return { fetchMissing, linkClient, pasteClients, refreshClients };
};
