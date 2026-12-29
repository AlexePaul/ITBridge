<template>
  <AdminPage title="Editează familia" :back-to="familyUrl">
    <AdminLoading v-if="loading" />
    <AdminError v-else-if="loadError" :message="loadError" @retry="load" />
    <UForm
      v-else
      :schema="schema"
      :state="state"
      class="space-y-4"
      @submit="save"
      @error="showFirstError"
    >
      <UCard>
        <AdminParentFields v-model="state.main" name="main" title="Părinte" required />
      </UCard>
      <UCard>
        <AdminParentFields
          v-model="state.second"
          name="second"
          title="Celălalt părinte"
          hint="Opțional, ca să ai pe cine suna."
        />
      </UCard>
      <AdminReceivers v-model="state.receivers" :main="state.main" :second="state.second" />
      <UCard>
        <UFormField
          name="address"
          label="Adresa"
          hint="opțional; pe factură merge cea din SmartBill"
        >
          <UInput v-model="state.address" autocomplete="off" class="w-full" />
        </UFormField>
      </UCard>
      <AdminFormActions submit-label="Salvează" :cancel-to="familyUrl" :loading="saving" />
    </UForm>
  </AdminPage>
</template>

<script setup lang="ts">
import * as z from "zod";
import { useProfileApi } from "~/composables/api/useProfileApi";
import { apiErrorMessage } from "~/composables/useApiError";
import {
  emptyParent,
  familyForm,
  familyPayload,
  invoicedParentHasName,
  mainParentSchema,
  receiversSchema,
  sameReceiver,
  secondParentSchema,
} from "~/composables/useFamilyForm";
import { showFirstError } from "~/composables/useFormErrors";
import { useNotifications } from "~/composables/useNotifications";

definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Editează familia",
});

const route = useRoute();
const familyId = Number(route.params.profileId);
const familyUrl = `/admin/profiles/${familyId}`;
const profileApi = useProfileApi();
const { success, error } = useNotifications();

const loading = ref(true);
const loadError = ref<string | null>(null);
const saving = ref(false);

const schema = z
  .object({
    main: mainParentSchema,
    second: secondParentSchema,
    address: z.string(),
    receivers: receiversSchema,
  })
  .refine(invoicedParentHasName, {
    message: "Scrie și numele, fiindcă factura e pe numele lui",
    path: ["second", "lastName"],
  });
const state = reactive({
  main: emptyParent("mother"),
  second: emptyParent("father"),
  receivers: sameReceiver(),
  address: "",
});

const load = async () => {
  loading.value = true;
  loadError.value = null;
  try {
    const family = (await profileApi.fetchProfile(String(familyId)))[0];
    if (!family) {
      loadError.value = "Familia asta nu există.";
      return;
    }
    Object.assign(state, familyForm(family));
    state.address = family.address ?? "";
  } catch (err: unknown) {
    loadError.value = apiErrorMessage(err, "Nu am putut încărca familia.");
  } finally {
    loading.value = false;
  }
};
onMounted(load);

async function save() {
  saving.value = true;
  try {
    await profileApi.updateProfile(
      familyPayload(state.main, state.second, state.address, state.receivers),
      familyId
    );
    success("Familia a fost salvată.");
    await navigateTo(familyUrl);
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Nu am putut salva familia."));
  } finally {
    saving.value = false;
  }
}
</script>
