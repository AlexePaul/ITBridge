import { useApi } from "./useApi";
import { useTokenStore } from "~/stores/tokenStore";
import { useUserStore } from "~/stores/userStore";
import type { ActiveSession, LoginResponse } from "~/types/auth.types";

export const useAuthApi = () => {
  const api = useApi();
  const tokenStore = useTokenStore();

  /**
   * `remember` is „Ține-mă minte": ticked, the refresh token is kept seven days; unticked, it goes
   * when the browser closes. The server issues the same token either way — the choice is only how
   * long this browser holds it.
   */
  const login = async (username: string, password: string, remember = false) => {
    const response = await api<LoginResponse>("/auth/login", {
      method: "POST",
      body: { username, password },
    });

    // Store tokens in the Pinia store
    if (response && response.accessToken) {
      tokenStore.setAccessToken(response.accessToken);
      tokenStore.setRefreshToken(response.refreshToken || "", remember);
    }

    // Awaited: `/auth/login` returning is not the same as the session being readable. Unawaited,
    // this left `userStore.user` null for the length of a round trip — and `admin-check` sends a
    // null user back to the login page.
    //
    // Caught, because the tokens are already stored and the session really exists: `/auth/me`
    // failing is something the app recovers from on its next load, and reporting it to the
    // caller would say „utilizator sau parolă incorectă" about a password that was right.
    try {
      await useUserStore().fetchUser();
    } catch {
      // Left to the boot plugin, which asks again.
    }

    return response;
  };

  /**
   * Changes the password from inside the account. The current one is required, and not as ceremony:
   * an access token is honoured for fifteen minutes without the server consulting `sessions`, so a
   * tab left open on a shared machine reaches this route.
   *
   * The server ends every session, this one included, so the caller signs out afterwards rather
   * than carrying tokens that have stopped meaning anything.
   */
  const changePassword = async (currentPassword: string, newPassword: string) => {
    return api<{ message: string }>("/auth/change-password", {
      method: "POST",
      body: { currentPassword, newPassword },
    });
  };

  /**
   * Real logout: tells the server to revoke the refresh token, rather than only forgetting it here.
   *
   * Without this call E05/S7 was delivered on the backend and unused — the sessions row stayed
   * live and the token kept working for its full seven days after the user pressed "log out".
   * Deliberately best-effort: the local session must be cleared even if the request fails, and
   * revoking an unknown token is a no-op server-side, so there is nothing to report to the user.
   */
  const logout = async () => {
    const refreshToken = tokenStore.refreshToken;
    if (!refreshToken) return;
    try {
      await api<{ message: string }>("/auth/logout", {
        method: "POST",
        body: { refreshToken },
      });
    } catch (err) {
      console.error("Logout request failed; clearing the local session anyway:", err);
    }
  };

  /**
   * The account's open sessions, this one marked — terms §4.5. The refresh token goes in the body so
   * the server can say which session is this browser's; it never goes in a URL.
   */
  const fetchSessions = () =>
    api<ActiveSession[]>("/auth/sessions", {
      method: "POST",
      body: { refreshToken: tokenStore.refreshToken ?? undefined },
    });

  /**
   * „Deconectează-te de pe toate dispozitivele" — terms §4.4. Every session of the account ends on
   * the server, this one included; the caller signs out locally afterwards.
   */
  const logoutEverywhere = () => api<{ message: string }>("/auth/logout-all", { method: "POST" });

  /** Closes one of the caller's own sessions — terms §4.5: „să-l închizi dacă nu e al tău". */
  const closeSession = (sessionId: number) =>
    api<{ message: string }>(`/auth/sessions/${sessionId}`, { method: "DELETE" });

  return {
    login,
    fetchSessions,
    logoutEverywhere,
    closeSession,
    changePassword,
    logout,
  };
};
