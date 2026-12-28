<template>
  <AdminPage title="Catalog cu un copil în plus" width="xl" back-to="/admin/setari">
    <AdminLoading v-if="loading" />
    <AdminError v-else-if="loadError" :message="loadError" @retry="load" />
    <AdminEmpty v-else-if="groups.length === 0" title="Nicio grupă încă." icon="i-lucide-users" />
    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      <GroupCard
        v-for="group in groups"
        :key="group.id"
        :group="group"
        :to="`/admin/attendance/group/${group.id}`"
        show-weekday
      />
    </div>
  </AdminPage>
</template>

<script setup lang="ts">
import { useGroupsApi } from "~/composables/api/useGroupsApi";
import { apiErrorMessage } from "~/composables/useApiError";
import { byMainLocation } from "~/composables/useMainLocation";
import type { Group } from "~/types/group.types";

/** Pick a group, see its registers. */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Catalog cu un copil în plus",
});

const groupsApi = useGroupsApi();
const groups = ref<Group[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);

const load = async () => {
  loading.value = true;
  loadError.value = null;
  try {
    groups.value = byMainLocation(await groupsApi.fetchGroups());
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err, "Nu am putut încărca grupele.");
  } finally {
    loading.value = false;
  }
};
onMounted(load);
</script>
