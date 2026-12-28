<template>
  <AdminPage title="Parola și dispozitivele" back-to="/admin/setari">
    <UCard>
      <template #header>
        <h2 class="font-semibold">Schimbă parola</h2>
      </template>

      <!-- Each problem under the field it is about; a toast is left for a failure that is nobody's
           field — the server, the connection. The current password is asked for because an access
           token is honoured for fifteen minutes without the server consulting `sessions`. -->
      <form class="max-w-md space-y-4" novalidate @submit.prevent="onChangePassword">
        <UFormField label="Parola actuală" :error="passwordErrors.currentPassword">
          <UInput
            v-model="form.currentPassword"
            type="password"
            autocomplete="current-password"
            size="lg"
            class="w-full"
          />
        </UFormField>
        <UFormField label="Parola nouă" :error="passwordErrors.newPassword">
          <UInput
            v-model="form.newPassword"
            type="password"
            autocomplete="new-password"
            size="lg"
            class="w-full"
            :placeholder="`Cel puțin ${MIN_PASSWORD_LENGTH} caractere`"
          />
        </UFormField>
        <UFormField label="Repetă parola nouă" :error="passwordErrors.newPasswordConfirmation">
          <UInput
            v-model="form.newPasswordConfirmation"
            type="password"
            autocomplete="new-password"
            size="lg"
            class="w-full"
          />
        </UFormField>
        <p class="text-sm text-muted">După schimbare te autentifici din nou, pe fiecare telefon.</p>
        <UButton type="submit" class="min-h-11" :loading="changing">Schimbă parola</UButton>
      </form>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="font-semibold">Unde ești autentificat</h2>
      </template>

      <AdminLoading v-if="loading" />
      <AdminError v-else-if="loadError" :message="loadError" @retry="load" />
      <template v-else>
        <ul class="divide-y divide-default">
          <li
            v-for="(session, index) in sessions"
            :key="session.id"
            class="flex min-h-14 items-center justify-between gap-3 py-2"
          >
            <span class="min-w-0">
              <span class="block font-medium">{{ deviceLabel(session.userAgent) }}</span>
              <span class="block text-sm text-muted">
                {{
                  session.current
                    ? "Dispozitivul acesta"
                    : `Folosit pe ${formatInstant(session.createdAt)}`
                }}
              </span>
            </span>
            <UButton
              v-if="!session.current"
              color="neutral"
              variant="subtle"
              class="min-h-11"
              :aria-label="`Deconectează ${index + 1}: ${deviceLabel(session.userAgent)}, folosit pe ${formatInstant(session.createdAt)}`"
              :loading="closingId === session.id"
              @click="onClose(session.id)"
            >
              Deconectează
            </UButton>
          </li>
        </ul>
        <UButton
          color="error"
          variant="outline"
          class="mt-4 min-h-11"
          @click="everywhereOpen = true"
        >
          Deconectează toate dispozitivele
        </UButton>
      </template>
    </UCard>

    <AdminConfirmModal
      v-model:open="everywhereOpen"
      title="Deconectează toate dispozitivele"
      confirm-label="Deconectează"
      danger
      :loading="ending"
      @confirm="onEverywhere"
    >
      <template #body>
        <p>Te autentifici din nou pe fiecare, inclusiv pe acesta.</p>
      </template>
    </AdminConfirmModal>
  </AdminPage>
</template>

<script setup lang="ts">
import { useAuthApi } from "~/composables/api/useAuthApi";
import { apiErrorMessage } from "~/composables/useApiError";
import {
  MIN_PASSWORD_LENGTH,
  passwordChangeProblems,
  passwordChangeRefusal,
  type PasswordChangeField,
} from "~/composables/useAuthForms";
import { useLogout } from "~/composables/useLogout";
import { useNotifications } from "~/composables/useNotifications";
import { deviceLabel, orderSessions } from "~/composables/useSessions";
import type { ActiveSession } from "~/types/auth.types";

definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Parola și dispozitivele",
});

const authApi = useAuthApi();
const { forgetSession } = useLogout();
const { success, error } = useNotifications();

const form = reactive({ currentPassword: "", newPassword: "", newPasswordConfirmation: "" });
const passwordErrors = reactive<Partial<Record<PasswordChangeField, string>>>({});
const changing = ref(false);

// A message goes when its field changes, not at the next press.
watch(
  () => ({ ...form }),
  (now, before) => {
    for (const field of Object.keys(passwordErrors) as PasswordChangeField[]) {
      if (now[field] !== before[field]) delete passwordErrors[field];
    }
  }
);

/** The server ends every session with the change, this one included, so the page leaves too. */
const onChangePassword = async () => {
  for (const field of Object.keys(passwordErrors) as PasswordChangeField[]) {
    delete passwordErrors[field];
  }
  Object.assign(passwordErrors, passwordChangeProblems(form));
  if (Object.keys(passwordErrors).length > 0) return;

  changing.value = true;
  try {
    await authApi.changePassword(form.currentPassword, form.newPassword);
    success("Parola a fost schimbată.", "Autentifică-te din nou cu parola nouă.");
    await forgetSession();
  } catch (err) {
    const refusal = passwordChangeRefusal(err);
    if (refusal) passwordErrors[refusal.field] = refusal.message;
    else error("Nu am putut schimba parola", apiErrorMessage(err));
  } finally {
    changing.value = false;
  }
};

const sessions = ref<ActiveSession[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);
const closingId = ref<number | null>(null);
const everywhereOpen = ref(false);
const ending = ref(false);

const load = async () => {
  loading.value = true;
  loadError.value = null;
  try {
    sessions.value = orderSessions(await authApi.fetchSessions());
  } catch (err) {
    loadError.value = apiErrorMessage(err, "Nu am putut încărca dispozitivele.");
  } finally {
    loading.value = false;
  }
};

const onClose = async (sessionId: number) => {
  closingId.value = sessionId;
  try {
    await authApi.closeSession(sessionId);
    sessions.value = sessions.value.filter((session) => session.id !== sessionId);
    success("Dispozitivul a fost deconectat.");
  } catch (err) {
    error("Nu am putut deconecta dispozitivul", apiErrorMessage(err));
  } finally {
    closingId.value = null;
  }
};

const onEverywhere = async () => {
  ending.value = true;
  try {
    await authApi.logoutEverywhere();
    await forgetSession();
  } catch (err) {
    error("Nu am putut deconecta dispozitivele", apiErrorMessage(err));
  } finally {
    ending.value = false;
  }
};

/** A day and a time on the school's clock — when a token was issued is an instant, not a day. */
const formatInstant = (iso: string) =>
  new Date(iso).toLocaleString("ro-RO", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Bucharest",
  });

onMounted(load);
</script>
