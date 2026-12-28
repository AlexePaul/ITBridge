<template>
  <AdminPage title="Copil nou" :back-to="familyUrl">
    <UForm :schema="childSchema" :state="state" class="space-y-4" @submit="save">
      <UCard>
        <AdminChildFields v-model="state" :groups="groups" />
      </UCard>
      <AdminFormActions submit-label="Salvează copilul" :cancel-to="familyUrl" :loading="saving" />
    </UForm>
  </AdminPage>
</template>

<script setup lang="ts">
import { useGroupsApi } from "~/composables/api/useGroupsApi";
import { useProfileApi } from "~/composables/api/useProfileApi";
import { apiErrorMessage } from "~/composables/useApiError";
import { ageWarning, childSchema, emptyChild, useChildSignup } from "~/composables/useChildSignup";
import { useNotifications } from "~/composables/useNotifications";
import type { Group } from "~/types/group.types";

definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Copil nou",
});

const route = useRoute();
const parentId = Number(route.params.profileId);
const familyUrl = `/admin/profiles/${parentId}`;

const groupsApi = useGroupsApi();
const profileApi = useProfileApi();
const { signUp } = useChildSignup();
const { success, error } = useNotifications();

const groups = ref<Group[]>([]);
const saving = ref(false);
const state = ref(emptyChild());

onMounted(async () => {
  try {
    const [allGroups, family] = await Promise.all([
      groupsApi.fetchGroups(),
      profileApi.fetchProfile(String(parentId)),
    ]);
    groups.value = allGroups;
    if (!state.value.lastName) state.value.lastName = family[0]?.lastName ?? "";
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut încărca grupele. Copilul se poate salva și fără."));
  }
});

async function save() {
  saving.value = true;
  let created = false;
  try {
    const group = groups.value.find((entry) => entry.id === state.value.groupId);
    await signUp(parentId, state.value, {
      warned: !!ageWarning(state.value, group),
      onCreated: () => (created = true),
    });
    success("Copilul a fost salvat.");
    await navigateTo(familyUrl);
  } catch (err: unknown) {
    if (created) {
      // On file already: left on the form, a second press would add the child twice.
      error("Copilul e salvat, dar nu e în grupă", apiErrorMessage(err));
      await navigateTo(familyUrl);
      return;
    }
    error(apiErrorMessage(err, "Nu am putut salva copilul."));
  } finally {
    saving.value = false;
  }
}
</script>
