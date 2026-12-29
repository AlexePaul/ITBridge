import { APP_HOME, APP_SIGN_IN } from "#shared/app-host";
import { useTokenStore } from "~/stores/tokenStore";
import { useUserStore } from "~/stores/userStore";
import { authInitialized } from "~/plugins/01.auth.client";

/**
 * The gate names what is private, not what is public. With an allow-list of
 * public paths, every new page on the public site was one forgotten line away
 * from redirecting visitors — and search engines — to the login form.
 */
export const protectedPrefixes = ["/admin"];

export const isProtectedRoute = (path: string) =>
  protectedPrefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

// middleware/auth.ts
export default defineNuxtRouteMiddleware(async (to, from) => {
  // Wait for auth to be initialized
  if (!authInitialized.value) {
    return;
  }

  const userStore = useUserStore();
  const tokenStore = useTokenStore();

  // Somebody signed in has no use for the form.
  if (to.path === APP_SIGN_IN) {
    return userStore.user ? navigateTo(APP_HOME) : undefined;
  }

  // Signed out means *neither* token. The refresh token is the durable half of a session — it
  // outlives the browser closing, while the access token does not — so testing the access token
  // alone would bounce somebody whose session is still perfectly valid.
  if (!tokenStore.accessToken && !tokenStore.refreshToken) {
    // The login form is handed the address it interrupted (`inapoi`): the register a notification
    // pointed at, not the home screen with the group to find all over again.
    if (isProtectedRoute(to.path)) {
      return navigateTo({ path: APP_SIGN_IN, query: { inapoi: to.fullPath } });
    }
    return;
  }

  return;
});
