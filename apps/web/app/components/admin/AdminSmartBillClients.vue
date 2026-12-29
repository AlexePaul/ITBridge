<template>
  <UCard v-if="families.length > 0 || editOpen" class="border border-warning" variant="subtle">
    <div class="space-y-3">
      <div>
        <h2 class="font-semibold">
          {{ countOf(families.length, "părinte", "părinți") }} fără client în SmartBill
        </h2>
        <p class="text-sm text-muted">
          <template v-if="reading">Caut clienții în SmartBill…</template>
          <template v-else-if="readsAlone">
            Factura lor așteaptă. Adaugă-i în SmartBill, cu adresă, și se leagă singuri după nume.
            Dacă unul e deja acolo și rămâne aici, alege-i tu clientul.
          </template>
          <template v-else>
            Factura lor așteaptă. Dacă sunt deja în SmartBill, leagă-i dintr-o listă.
          </template>
        </p>
        <p v-if="problem" class="mt-1 text-sm text-warning">{{ problem }}</p>
      </div>
      <ul class="divide-y divide-default">
        <li
          v-for="family in shown"
          :key="family.parentId"
          class="flex min-h-14 items-center justify-between gap-3 py-2"
        >
          <NuxtLink :to="`/admin/profiles/${family.parentId}`" class="min-w-0 hover:text-primary">
            {{ family.name }}
            <span v-if="incomplete.has(family.parentId)" class="block text-sm text-muted">
              în SmartBill îi lipsește adresa sau sectorul
            </span>
          </NuxtLink>
          <UButton
            variant="soft"
            class="min-h-11 shrink-0"
            :aria-label="`Pune clientul pentru ${family.name}`"
            @click="edit(family)"
          >
            Pune clientul
          </UButton>
        </li>
      </ul>
      <div class="flex flex-wrap gap-2">
        <UButton
          v-if="shown.length < families.length"
          color="neutral"
          variant="ghost"
          class="min-h-11"
          @click="showAll = true"
        >
          Arată toți cei {{ families.length }}
        </UButton>
        <UButton
          v-if="readsAlone"
          class="min-h-11"
          icon="i-lucide-refresh-cw"
          :loading="reading"
          @click="readAgain"
        >
          Caută din nou în SmartBill
        </UButton>
        <UButton
          v-else-if="!reading"
          class="min-h-11"
          icon="i-lucide-clipboard-paste"
          @click="pasteOpen = true"
        >
          Leagă-i dintr-o listă
        </UButton>
      </div>
    </div>

    <AdminSmartBillClientModal
      v-if="editing"
      v-model:open="editOpen"
      :parent-id="editing.parentId"
      :initial="editing.suggested"
      :choices="left"
      @saved="linked"
    />

    <UModal v-model:open="pasteOpen" title="Leagă părinții dintr-o listă">
      <template #body>
        <div class="space-y-4">
          <p class="text-muted">
            De pe calculator: în SmartBill, la Rapoarte, Facturi, exportă în Excel. Deschide
            fișierul, copiază tot tabelul și lipește-l aici. Părinții se leagă singuri după nume.
          </p>
          <UTextarea
            v-model="pasted"
            :rows="6"
            class="w-full"
            aria-label="Tabelul copiat din Excel"
          />
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton color="neutral" variant="ghost" class="min-h-11" @click="pasteOpen = false">
            Renunță
          </UButton>
          <UButton class="min-h-11" :loading="pasting" :disabled="!pasted.trim()" @click="paste">
            Leagă
          </UButton>
        </div>
      </template>
    </UModal>
  </UCard>
</template>

<script setup lang="ts">
import { useSmartBillClientsApi } from "~/composables/api/useSmartBillClientsApi";
import { apiErrorMessage } from "~/composables/useApiError";
import { useNotifications } from "~/composables/useNotifications";
import { countOf } from "~/composables/useRomanianCount";
import type { FamilyWithoutClient, SmartBillClient } from "~/types/profile.types";

/**
 * The parents SmartBill does not know yet, as far as the office has said. Nothing is drawn when
 * there are none, which is every month nobody new came.
 */
const { fetchMissing, pasteClients, refreshClients } = useSmartBillClientsApi();
const { success, error } = useNotifications();

const families = ref<FamilyWithoutClient[]>([]);
const showAll = ref(false);
const shown = computed(() => (showAll.value ? families.value : families.value.slice(0, 5)));

const editing = ref<FamilyWithoutClient | null>(null);
const editOpen = ref(false);
const pasteOpen = ref(false);
const pasted = ref("");
const pasting = ref(false);
/** SmartBill gave its client list, so nothing has to be pasted. */
const readsAlone = ref(false);
const reading = ref(false);
const problem = ref("");
const incomplete = ref(new Set<number>());
/** Clients no family took by itself, offered in the form. */
const left = ref<SmartBillClient[]>([]);

const clientLabel = (client: SmartBillClient) => `${client.name}, ${client.address}`;

const load = async () => {
  try {
    families.value = await fetchMissing();
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut verifica clienții din SmartBill."));
  }
};

/** Lets the platform look in SmartBill first; what it cannot settle stays on the card. */
const readFromSmartBill = async (): Promise<number> => {
  reading.value = true;
  try {
    const result = await refreshClients();
    readsAlone.value = result.automatic && !result.problem;
    problem.value =
      result.problem === "access"
        ? "SmartBill n-a primit tokenul V3, deci nu pot citi clienții de acolo."
        : result.problem === "unreachable"
          ? "SmartBill nu răspunde acum, deci n-am putut citi clienții."
          : "";
    incomplete.value = new Set(result.incomplete);
    if (result.automatic) left.value = result.left;
    await load();
    return result.linked;
  } catch (err: unknown) {
    readsAlone.value = false;
    problem.value = apiErrorMessage(err, "Nu am putut citi clienții din SmartBill.");
    return 0;
  } finally {
    reading.value = false;
  }
};

const linkedMessage = (count: number) =>
  `${countOf(count, "părinte legat", "părinți legați")} de clientul din SmartBill.`;

const readAgain = async () => {
  const count = await readFromSmartBill();
  if (count > 0) success(linkedMessage(count));
  else if (!problem.value) success("Niciun părinte nou găsit în SmartBill.");
};

const edit = (family: FamilyWithoutClient) => {
  editing.value = family;
  editOpen.value = true;
};

const linked = (client: SmartBillClient) => {
  left.value = left.value.filter((choice) => clientLabel(choice) !== clientLabel(client));
  void load();
};

const paste = async () => {
  pasting.value = true;
  try {
    const result = await pasteClients(pasted.value);
    left.value = result.left;
    await load();
    pasteOpen.value = false;
    pasted.value = "";
    success(
      result.linked > 0
        ? linkedMessage(result.linked)
        : "Niciun nume nu s-a potrivit singur. Alege clientul la fiecare părinte."
    );
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut citi lista."));
  } finally {
    pasting.value = false;
  }
};

onMounted(async () => {
  await load();
  if (families.value.length === 0) return;
  const count = await readFromSmartBill();
  if (count > 0) success(linkedMessage(count));
});
</script>
