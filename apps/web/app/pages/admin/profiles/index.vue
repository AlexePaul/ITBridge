<template>
  <AdminPage title="Părinți" width="xl">
    <template #actions>
      <UButton icon="i-lucide-plus" class="min-h-11" to="/admin/profiles/new">Familie nouă</UButton>
    </template>

    <AdminSearchInput
      v-model="search"
      label="Caută"
      placeholder="Nume, copil, telefon sau email"
      size="lg"
      clear-label="Șterge căutarea"
      class="max-w-xl"
    />

    <AdminLoading v-if="loading" />
    <AdminError v-else-if="loadError" :message="loadError" @retry="load" />

    <AdminTable
      v-else
      :rows="shown"
      :columns="columns"
      :to="(profile) => `/admin/profiles/${profile.id}`"
      empty-icon="i-lucide-users"
      :empty-text="search ? 'Nu am găsit pe nimeni.' : 'Nicio familie încă.'"
      :empty-description="
        search
          ? 'Încearcă alt nume sau numărul de telefon.'
          : 'Apasă „Familie nouă” și treci părinții și copiii dintr-o dată.'
      "
    />
  </AdminPage>
</template>

<script setup lang="ts">
import { apiErrorMessage } from "~/composables/useApiError";
import { useProfileApi } from "~/composables/api/useProfileApi";
import { familyContacts, familyMatches } from "~/composables/useFamilyForm";
import type { AdminTableColumn } from "~/types/admin-ui.types";
import type { Profile } from "~/types/profile.types";

/** The families: one search over both parents and the children, and a row that opens the family. */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Părinți",
});

const profileApi = useProfileApi();
const profiles = ref<Profile[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);
const route = useRoute();
const router = useRouter();
/** Kept in the address, so coming back from a family finds the list as it was left. */
const search = ref(typeof route.query.q === "string" ? route.query.q : "");
watch(search, (value) => {
  void router.replace({ query: { ...route.query, q: value || undefined } });
});

/** An erased family is an emptied row the law keeps; there is nobody left in it to look for. */
const shown = computed(() =>
  profiles.value
    .filter((profile) => !profile.erasedAt && familyMatches(profile, search.value))
    .sort((a, b) =>
      `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, "ro")
    )
);

const load = async () => {
  loading.value = true;
  loadError.value = null;
  try {
    profiles.value = await profileApi.fetchFamilies();
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err, "Nu am putut încărca familiile.");
  } finally {
    loading.value = false;
  }
};

onMounted(load);

const columns: AdminTableColumn<Profile>[] = [
  {
    key: "name",
    label: "Părinți",
    icon: "i-lucide-user",
    accessor: (profile) =>
      familyContacts(profile)
        .map((contact) => contact.name)
        .filter(Boolean)
        .join(" și "),
  },
  {
    key: "children",
    label: "Copii",
    icon: "i-lucide-baby",
    accessor: (profile) =>
      (profile.children ?? []).map((child) => child.firstName).join(", ") || "Fără copii",
  },
  { key: "phone", wideOnly: true, label: "Telefon", icon: "i-lucide-phone" },
];
</script>
