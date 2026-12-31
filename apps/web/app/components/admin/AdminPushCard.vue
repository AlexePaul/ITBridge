<template>
  <div
    v-if="visible"
    class="flex flex-wrap items-center gap-3 rounded-lg border border-muted p-4 bg-default"
  >
    <UIcon
      :name="state === 'on' ? 'i-lucide-bell-ring' : 'i-lucide-bell'"
      class="size-6 shrink-0 text-primary"
    />
    <div class="min-w-0 flex-1 basis-56">
      <p class="font-medium">{{ copy.title }}</p>
      <p class="text-sm text-muted">{{ copy.text }}</p>
    </div>
    <UButton v-if="state === 'off'" class="min-h-11" :loading="busy" @click="turnOn">
      Pornește
    </UButton>
    <UButton
      v-else-if="state === 'on'"
      class="min-h-11"
      color="neutral"
      variant="outline"
      :loading="busy"
      @click="turnOff"
    >
      Oprește
    </UButton>
  </div>
</template>

<script setup lang="ts">
import { apiErrorMessage } from "~/composables/useApiError";
import { useNotifications } from "~/composables/useNotifications";
import { useOfficePush, type PushState } from "~/composables/useOfficePush";

/**
 * Turning the phone's notifications on. On „Azi" (`nudge`) it is there only while there is
 * something to do about it; on „Mai multe" it always says where things stand.
 */
const props = withDefaults(defineProps<{ nudge?: boolean }>(), { nudge: false });

const { state, busy, refresh, enable, disable } = useOfficePush();
const { success, error } = useNotifications();

const COPY: Record<PushState, { title: string; text: string }> = {
  checking: { title: "", text: "" },
  off: {
    title: "Notificări pe telefon",
    text: "Când începe o oră, telefonul îți amintește de prezență. Apeși și se deschide grupa.",
  },
  on: {
    title: "Notificările sunt pornite",
    text: "Telefonul te anunță când începe o oră, când a rămas o prezență nefăcută și când pleacă facturile.",
  },
  install: {
    title: "Notificări pe iPhone",
    text: "Pune întâi aplicația pe ecranul principal: în Safari, „Partajează”, apoi „Adaugă pe ecranul principal”. Deschide-o de acolo și pornește-le.",
  },
  denied: {
    title: "Notificările sunt blocate",
    text: "Browserul le-a refuzat. Se deblochează din setările lui, la site-ul acesta.",
  },
  unsupported: {
    title: "Notificări",
    text: "Browserul acesta nu știe notificări. Pe telefon merg din aplicația instalată.",
  },
};

const copy = computed(() => COPY[state.value]);
const visible = computed(() =>
  props.nudge ? state.value === "off" || state.value === "install" : state.value !== "checking"
);

const turnOn = async () => {
  try {
    await enable();
    if (state.value === "on") success("Notificările sunt pornite.");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut porni notificările."));
  }
};

const turnOff = async () => {
  try {
    await disable();
    success("Notificările sunt oprite pe dispozitivul acesta.");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut opri notificările."));
  }
};

onMounted(() => {
  void refresh().catch(() => {});
});
</script>
