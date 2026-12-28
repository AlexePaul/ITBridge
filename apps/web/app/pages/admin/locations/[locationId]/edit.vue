<template>
  <AdminPage
    title="Editează locația"
    subtitle="Adresa se schimbă aici, într-un singur loc."
    back-to="/admin/locations"
  >
    <UCard v-if="location" class="hover:shadow-lg transition-shadow">
      <LocationForm
        :initial="location"
        submit-label="Salvează"
        :loading="saving"
        @submit="handleSubmit"
      />
    </UCard>

    <AdminLoading v-else />
  </AdminPage>
</template>

<script setup lang="ts">
import { apiErrorMessage } from "~/composables/useApiError";
import { useLocationsApi } from "~/composables/api/useLocationsApi";
import { useNotifications } from "~/composables/useNotifications";
import { useLocationStore } from "~/stores/locationStore";
import type { Location } from "~/types/location.types";

definePageMeta({
  layout: "dashboard" as any,
  middleware: "admin-check" as any,
  title: "Editează locația",
});

const route = useRoute();
const { success, error } = useNotifications();
const locationStore = useLocationStore();
const locationsApi = useLocationsApi();
const saving = ref(false);

const locationId = Number(route.params.locationId);
const location = ref<Location | null>(null);

onMounted(async () => {
  // Asked for on every visit, like the group's form: the layout read the list when the app opened,
  // which can be days ago, and saving writes back every field of the form.
  try {
    await locationsApi.fetchLocations();
  } catch (err: unknown) {
    // Not the old copy instead: saving it would undo what changed since.
    error(apiErrorMessage(err, "Eroare la încărcarea locației"));
    await navigateTo("/admin/locations");
    return;
  }
  const found = locationStore.locations.find((item) => item.id === locationId);
  if (!found) {
    error("Locația nu a fost găsită");
    await navigateTo("/admin/locations");
    return;
  }
  location.value = found as Location;
});

async function handleSubmit(payload: Record<string, unknown>) {
  // Third instance of the same defect as the two group forms: without this the button stays live
  // while the write is in flight, and a second press is a second location.
  saving.value = true;
  try {
    await locationsApi.updateLocation(locationId, payload);
    success("Locație actualizată");
    await navigateTo("/admin/locations");
  } catch (err: unknown) {
    error(apiErrorMessage(err, "Eroare la actualizarea locației"));
  } finally {
    saving.value = false;
  }
}
</script>
