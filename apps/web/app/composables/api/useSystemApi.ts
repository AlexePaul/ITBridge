import { useApi } from "./useApi";
import { useTokenStore } from "~/stores/tokenStore";
import type { LoginBlock, SystemStatus } from "~/types/system.types";

/** `/admin/sistem`: the backend's configuration, read where it runs. The office's alone. */
export const useSystemApi = () => {
  const api = useApi();
  const tokenStore = useTokenStore();

  const fetchSystemStatus = async () =>
    api<SystemStatus>("/system/status", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** The addresses stopped from signing in after repeated wrong passwords. */
  const fetchLoginBlocks = async () =>
    api<LoginBlock[]>("/auth/login-blocks", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** Lets one address sign in again; answers with the blocks still in force. */
  const liftLoginBlock = async (address: string) =>
    api<LoginBlock[]>("/auth/login-blocks/lift", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
      body: { address },
    });

  return { fetchSystemStatus, fetchLoginBlocks, liftLoginBlock };
};
