<script setup lang="ts">
import { ref } from "vue";
import { useSeo } from "~/composables/useSeo";
import { useAuthApi } from "~/composables/api/useAuthApi";
import { useNotifications } from "~/composables/useNotifications";
import { apiErrorCode, apiErrorMessage } from "~/composables/useApiError";
import { APP_HOME } from "#shared/app-host";
import { safeReturnPath } from "~/composables/useReturnPath";

definePageMeta({
  layout: "default",
  title: "Autentificare",
});

useSeo({
  title: "Autentificare | IT Bridge School",
  description: "Intrarea biroului IT Bridge School.",
  path: "/auth/login",
  noindex: true,
});

useAppViewport();

const { login } = useAuthApi();
const { success } = useNotifications();
const route = useRoute();

const isLoading = ref(false);
const errorMessage = ref<string | null>(null);

async function onSubmit(payload: { username: string; password: string; remember: boolean }) {
  isLoading.value = true;
  errorMessage.value = null;
  try {
    // „Ține-mă minte" decides how long this browser keeps the session: seven days, or until it closes.
    await login(payload.username, payload.password, payload.remember);

    success("Bine te-am găsit!", "Autentificare reușită");

    // Back where the login interrupted them, if it did: a tapped notification opens a group's
    // register, and on a phone whose session ended that register is still what was asked for.
    await navigateTo(safeReturnPath(route.query.inapoi) ?? APP_HOME);
  } catch (error) {
    console.error("Login failed:", error);
    // The rate limit and the block are not about the pair typed in, and „parolă incorectă" would
    // have the office retype a right password, prolonging both.
    const code = apiErrorCode(error);
    errorMessage.value =
      code === "TOO_MANY_REQUESTS" || code === "LOGIN_BLOCKED"
        ? apiErrorMessage(error)
        : "Utilizator sau parolă incorectă. Te rugăm să încerci din nou.";
  } finally {
    isLoading.value = false;
  }
}
</script>

<template>
  <AuthPanel :loading="isLoading" :error-message="errorMessage" @login="onSubmit" />
</template>
