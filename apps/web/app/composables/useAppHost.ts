import { sameHost } from "#shared/app-host";

/**
 * Whether this page is being read on the app's own host (`APP_HOST`, see `shared/app-host.ts`).
 * False everywhere while the variable is unset.
 */
export const useAppHost = (): boolean => {
  const appHost = useRuntimeConfig().public.appHost as string | undefined;
  return Boolean(appHost) && sameHost(useRequestURL().host, appHost as string);
};
