<template>
  <section aria-labelledby="sistem-adrese-blocate" class="space-y-3">
    <h2 id="sistem-adrese-blocate" class="text-lg font-semibold">
      Adrese blocate la autentificare
    </h2>
    <p class="text-sm text-muted">
      După cinci parole greșite în 15 minute, de la aceeași conexiune nu se mai poate intra în cont:
      15 minute prima dată, de două ori mai mult la fiecare repetare, cel mult o zi. Cine e deja
      autentificat lucrează mai departe. Dacă a greșit un coleg, deblochează-i adresa de aici.
    </p>

    <AdminLoading v-if="loading && !blocks" />
    <AdminError v-else-if="loadError" :message="loadError" @retry="load" />
    <p v-else-if="blocks && blocks.length === 0" class="text-sm">Nicio adresă blocată acum.</p>

    <ul v-else-if="blocks" class="divide-y divide-default border-y border-default">
      <li
        v-for="block in blocks"
        :key="block.address"
        class="flex flex-wrap items-center justify-between gap-3 py-3"
      >
        <div class="min-w-0">
          <p class="font-mono text-sm break-all">{{ block.address }}</p>
          <p class="text-sm text-muted">
            Blocată până la {{ formatStamp(block.blockedUntil) }} · ultima încercare pentru contul
            „{{ block.lastUsername }}”<template v-if="block.strikes > 1">
              · a {{ block.strikes }}-a blocare la rând</template
            >
          </p>
        </div>
        <UButton
          color="neutral"
          variant="subtle"
          class="min-h-11"
          :loading="lifting === block.address"
          :aria-label="`Deblochează adresa ${block.address}`"
          @click="lift(block.address)"
        >
          Deblochează
        </UButton>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useSystemApi } from "~/composables/api/useSystemApi";
import { apiErrorMessage } from "~/composables/useApiError";
import { useNotifications } from "~/composables/useNotifications";
import type { LoginBlock } from "~/types/system.types";

/**
 * The office's override on the sign-in block (`LoginBlockService` on the API): the list of
 * addresses stopped after repeated wrong passwords, each with a way to let it back in.
 */
const systemApi = useSystemApi();
const { success, error: notifyError } = useNotifications();

const loading = ref(true);
const loadError = ref("");
const blocks = ref<LoginBlock[] | null>(null);
const lifting = ref<string | null>(null);

/** `15 dec., 16:05`, on the school's clock whatever the computer's. */
const formatStamp = (iso: string) =>
  new Date(iso).toLocaleString("ro-RO", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Bucharest",
  });

const load = async () => {
  loading.value = true;
  loadError.value = "";
  try {
    blocks.value = await systemApi.fetchLoginBlocks();
  } catch (error) {
    loadError.value = apiErrorMessage(error, "Nu am putut citi adresele blocate.");
  } finally {
    loading.value = false;
  }
};

const lift = async (address: string) => {
  lifting.value = address;
  try {
    blocks.value = await systemApi.liftLoginBlock(address);
    success("Adresa a fost deblocată.", "De la ea se poate intra din nou în cont.");
  } catch (error) {
    notifyError("Adresa nu a putut fi deblocată.", apiErrorMessage(error, "Încearcă din nou."));
    await load();
  } finally {
    lifting.value = null;
  }
};

onMounted(load);
</script>
