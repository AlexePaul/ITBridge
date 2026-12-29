<template>
  <UModal v-model:open="open" title="Clientul din SmartBill">
    <template #body>
      <form id="smartbill-client" class="space-y-4" @submit.prevent="save">
        <p class="text-muted">
          Factura pleacă exact cu datele de aici, deci scrie-le ca în SmartBill.
        </p>
        <p v-if="note" class="text-sm text-warning">{{ note }}</p>
        <UFormField v-if="choices.length > 0" name="choice" label="Alege din SmartBill">
          <USelectMenu
            :model-value="undefined"
            :items="choices.map(clientLabel)"
            placeholder="Caută clientul"
            :search-input="{ placeholder: 'Caută după nume' }"
            aria-label="Clientul din SmartBill"
            class="min-h-11 w-full"
            @update:model-value="choose"
          />
        </UFormField>
        <UFormField name="name" label="Nume" required>
          <UInput v-model="form.name" class="w-full" :maxlength="200" />
        </UFormField>
        <UFormField name="address" label="Adresă" required>
          <UInput v-model="form.address" class="w-full" :maxlength="255" />
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField name="city" label="Localitate" help="În București: Sector 1–6" required>
            <UInput v-model="form.city" class="w-full" :maxlength="100" />
          </UFormField>
          <UFormField name="county" label="Județ" help="Sau București" required>
            <UInput v-model="form.county" class="w-full" :maxlength="100" />
          </UFormField>
        </div>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="ghost" class="min-h-11" @click="open = false">
          Renunță
        </UButton>
        <UButton
          type="submit"
          form="smartbill-client"
          class="min-h-11"
          :loading="saving"
          :disabled="!complete"
        >
          Salvează
        </UButton>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useSmartBillClientsApi } from "~/composables/api/useSmartBillClientsApi";
import { apiErrorMessage } from "~/composables/useApiError";
import { useNotifications } from "~/composables/useNotifications";
import type { SmartBillClient } from "~/types/profile.types";

const props = withDefaults(
  defineProps<{
    parentId: number;
    initial: SmartBillClient;
    choices?: SmartBillClient[];
    note?: string;
  }>(),
  { choices: () => [], note: "" }
);
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ saved: [client: SmartBillClient] }>();

const { linkClient } = useSmartBillClientsApi();
const { success, error } = useNotifications();
const form = reactive<SmartBillClient>({ name: "", address: "", city: "", county: "" });
const saving = ref(false);
const complete = computed(() =>
  [form.name, form.address, form.city, form.county].every((text) => text.trim() !== "")
);

watch(open, (isOpen) => isOpen && Object.assign(form, props.initial), { immediate: true });

const clientLabel = (client: SmartBillClient) => `${client.name}, ${client.address}`;
const choose = (label: string | undefined) => {
  const client = props.choices.find((choice) => clientLabel(choice) === label);
  if (client) Object.assign(form, client);
};

const save = async () => {
  if (!complete.value || saving.value) return;
  saving.value = true;
  try {
    const client = await linkClient(props.parentId, { ...form });
    success(`Factura pleacă pe ${client.name}.`);
    open.value = false;
    emit("saved", client);
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut salva clientul din SmartBill."));
  } finally {
    saving.value = false;
  }
};
</script>
