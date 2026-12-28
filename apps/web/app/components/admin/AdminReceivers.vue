<template>
  <!-- One parent on file gets everything, so there is nothing to ask. -->
  <UCard v-if="second.firstName.trim()">
    <div class="grid gap-4 sm:grid-cols-2">
      <URadioGroup
        :model-value="receivers.invoice"
        legend="Factura e pe numele"
        :items="parents"
        orientation="horizontal"
        :ui="{ item: 'min-h-11 items-center' }"
        @update:model-value="invoiceTo($event as Which)"
      />
      <URadioGroup
        v-model="receivers.messages"
        legend="Mesajele le primește"
        :items="parents"
        orientation="horizontal"
        :ui="{ item: 'min-h-11 items-center' }"
      />
    </div>
  </UCard>
</template>

<script setup lang="ts">
import type { ParentForm, Receivers, Which } from "~/composables/useFamilyForm";

/** Which parent the invoice is written to and which one hears about it. The same, until told. */
const props = defineProps<{ main: ParentForm; second: ParentForm }>();
const receivers = defineModel<Receivers>({ required: true });

const parents = computed<{ value: Which; label: string }[]>(() => [
  { value: "main", label: props.main.firstName.trim() || "Primul părinte" },
  { value: "second", label: props.second.firstName.trim() },
]);

/** The messages follow the invoice while the two go to the same parent. */
const invoiceTo = (which: Which) => {
  const together = receivers.value.messages === receivers.value.invoice;
  receivers.value = { invoice: which, messages: together ? which : receivers.value.messages };
};
</script>
