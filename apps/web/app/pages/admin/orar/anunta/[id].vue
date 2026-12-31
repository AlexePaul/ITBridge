<template>
  <AdminPage title="Anunță pe WhatsApp" back-to="/admin/orar" width="md">
    <AdminLoading v-if="loading" />
    <AdminError v-else-if="loadError" :message="loadError" @retry="load" />
    <AdminEmpty
      v-else-if="families.length === 0"
      icon="i-lucide-message-circle"
      title="Niciun anunț"
      description="Pentru ora asta nu s-a trimis niciun anunț familiilor."
    />

    <template v-else>
      <p class="text-sm text-muted">
        Mesajul e deja scris, apeși doar Trimite.
        <template v-if="families.some((family) => !family.emailed)">
          Primii sunt cei fără email: ei află doar de aici.
        </template>
      </p>
      <p class="text-sm font-medium" role="status">
        WhatsApp deschis la {{ openedCount }} din {{ families.length }}
      </p>

      <ul class="space-y-2">
        <li
          v-for="family in families"
          :key="family.parentId"
          class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-muted p-4 bg-default"
        >
          <div class="min-w-0">
            <p class="font-medium">{{ family.name }}</p>
            <p
              v-if="opened.includes(family.parentId)"
              class="flex items-center gap-1 text-sm text-success"
            >
              <UIcon name="i-lucide-check" class="size-4" />
              WhatsApp deschis
            </p>
            <p v-else class="text-sm" :class="family.emailed ? 'text-muted' : 'text-warning'">
              {{ family.emailed ? "Primește și email" : "Nu primește email" }}
            </p>
          </div>
          <UButton
            v-if="whatsappLink(family.phone)"
            :to="whatsappLink(family.phone, classWhatsappText(family.text))!"
            target="_blank"
            rel="noopener"
            color="success"
            :variant="opened.includes(family.parentId) ? 'soft' : 'solid'"
            icon="i-lucide-message-circle"
            class="min-h-11"
            :aria-label="`WhatsApp: ${family.name}`"
            @click="markOpened(family.parentId)"
          >
            WhatsApp
          </UButton>
          <UButton
            v-else
            :to="`/admin/profiles/${family.parentId}`"
            color="neutral"
            variant="outline"
            class="min-h-11"
            :aria-label="`Adaugă numărul de telefon: ${family.name}`"
          >
            Adaugă numărul
          </UButton>
        </li>
      </ul>
    </template>
  </AdminPage>
</template>

<script setup lang="ts">
import { useClassSessionsApi } from "~/composables/api/useClassSessionsApi";
import { useAnnouncedTo } from "~/composables/useAnnouncedTo";
import { apiErrorMessage } from "~/composables/useApiError";
import { classWhatsappText } from "~/composables/useClassMessage";
import { whatsappLink } from "~/composables/useWhatsappLink";
import type { ClassAnnouncement } from "~/types/class-session.types";

/** After a class is called off, moved or put back: its families, each one tap from its message. */
definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Anunță pe WhatsApp",
});

const sessionId = Number(useRoute().params.id);
const sessionsApi = useClassSessionsApi();

const loading = ref(true);
const loadError = ref("");
const announcement = ref<ClassAnnouncement | null>(null);
const families = computed(() => announcement.value?.families ?? []);

const { opened, markOpened } = useAnnouncedTo(computed(() => announcement.value?.key ?? null));
const openedCount = computed(
  () => families.value.filter((family) => opened.value.includes(family.parentId)).length
);

const load = async () => {
  loading.value = true;
  loadError.value = "";
  try {
    announcement.value = await sessionsApi.fetchAnnouncement(sessionId);
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err, "Nu am putut încărca familiile de anunțat.");
  } finally {
    loading.value = false;
  }
};

onMounted(load);
</script>
