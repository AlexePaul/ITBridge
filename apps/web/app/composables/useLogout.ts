import { useTokenStore } from "~/stores/tokenStore";
import { useUserStore } from "~/stores/userStore";
import { useAuthApi } from "~/composables/api/useAuthApi";
import { useOfficePush } from "~/composables/useOfficePush";
import { useNotifications } from "~/composables/useNotifications";
import { useChildrenStore } from "~/stores/childrenStore";

export const useLogout = () => {
  const tokenStore = useTokenStore();
  const userStore = useUserStore();
  const childrenStore = useChildrenStore();
  const authApi = useAuthApi();
  const push = useOfficePush();
  const { info } = useNotifications();

  /** What this browser holds of a session that is over, and back to the sign-in form. */
  const forgetSession = async () => {
    tokenStore.clearTokens();
    userStore.logout();
    childrenStore.clearChildren();
    await navigateTo("/auth/login");
  };

  const handleLogout = async () => {
    await push.release();
    // Revoke server-side first, while the refresh token is still in the cookie. Clearing the
    // cookies alone left the session live for seven days.
    await authApi.logout();

    info("Te-am deconectat.", "Sesiunea de pe acest dispozitiv s-a închis.");
    await forgetSession();
  };

  return { handleLogout, forgetSession };
};
