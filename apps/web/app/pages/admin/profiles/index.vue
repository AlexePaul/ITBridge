<template>
  <AdminPage title="Clienți">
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

    <AdminEmpty
      v-else-if="shown.length === 0"
      icon="i-lucide-users"
      :title="search ? 'Nu am găsit pe nimeni.' : 'Nicio familie încă.'"
      :description="
        search
          ? 'Încearcă alt nume sau numărul de telefon.'
          : 'Apasă „Familie nouă” și treci părinții și copiii dintr-o dată.'
      "
    />

    <!-- A list, not a table: two parents and three children on one line ran off a phone. -->
    <ul
      v-else
      class="divide-y divide-default overflow-hidden rounded-lg border border-default bg-default"
    >
      <li v-for="profile in shown" :key="profile.id" class="flex items-center gap-2 pr-3">
        <NuxtLink
          :to="`/admin/profiles/${profile.id}`"
          class="min-w-0 flex-1 px-4 py-3 transition-colors hover:bg-elevated"
        >
          <span class="block font-medium">{{ parentsOf(profile) }}</span>
          <span class="block text-sm text-muted">{{ childrenOf(profile) }}</span>
        </NuxtLink>
        <!-- WhatsApp is how the school talks to families, so it is one tap from the list. -->
        <UButton
          v-if="chatWith(profile)"
          :href="chatWith(profile)!"
          target="_blank"
          rel="noopener"
          icon="i-lucide-message-circle"
          color="success"
          variant="soft"
          class="min-h-11 min-w-11 shrink-0 justify-center"
          :aria-label="`WhatsApp: ${parentsOf(profile)}, ${childrenOf(profile)}`"
        />
      </li>
    </ul>
  </AdminPage>
</template>

<script setup lang="ts">
import { apiErrorMessage } from "~/composables/useApiError";
import { useProfileApi } from "~/composables/api/useProfileApi";
import { familyContacts, familyMatches } from "~/composables/useFamilyForm";
import { whatsappLink } from "~/composables/useWhatsappLink";
import type { Profile } from "~/types/profile.types";

/** The families: one search over both parents and the children, and a row that opens the family. */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Clienți",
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

/** A chat with the parent who receives the messages, or with the other one when only they have a number. */
const chatWith = (profile: Profile): string | null => {
  const phones = familyContacts(profile).map((contact) => contact.phone);
  if (profile.messagesToSecond) phones.reverse();
  return whatsappLink(phones.find(Boolean));
};

const parentsOf = (profile: Profile): string =>
  familyContacts(profile)
    .map((contact) => contact.name)
    .filter(Boolean)
    .join(" și ");

const childrenOf = (profile: Profile): string =>
  (profile.children ?? []).map((child) => child.firstName).join(", ") || "Fără copii";
</script>
