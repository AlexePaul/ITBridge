<template>
  <fieldset class="space-y-4">
    <legend class="mb-3 font-semibold">{{ title }}</legend>
    <p v-if="hint" class="-mt-2 text-sm text-muted">{{ hint }}</p>
    <URadioGroup
      :model-value="parent.relation ?? undefined"
      @update:model-value="parent.relation = $event as ParentForm['relation']"
      :items="RELATION_ITEMS"
      :legend="`${title}: cine este`"
      orientation="horizontal"
      :ui="{ legend: 'sr-only', item: 'min-h-11 items-center' }"
    >
      <!-- Both parents have a „Mama": read out as a list of controls, each says whose it is. -->
      <template #label="{ item }">
        {{ item.label }}<span class="sr-only">, {{ title.toLowerCase() }}</span>
      </template>
    </URadioGroup>
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <UFormField :name="`${name}.firstName`" label="Prenume" :required="required">
        <UInput v-model="parent.firstName" autocomplete="off" class="w-full" />
      </UFormField>
      <UFormField :name="`${name}.lastName`" label="Nume" :required="required">
        <UInput v-model="parent.lastName" autocomplete="off" class="w-full" />
      </UFormField>
      <UFormField :name="`${name}.phone`" label="Telefon">
        <UInput
          v-model="parent.phone"
          type="tel"
          autocomplete="off"
          placeholder="07…"
          class="w-full"
        />
      </UFormField>
      <UFormField :name="`${name}.email`" label="Email" hint="pentru facturi și anunțuri">
        <UInput v-model="parent.email" type="email" autocomplete="off" class="w-full" />
      </UFormField>
    </div>
  </fieldset>
</template>

<script setup lang="ts">
import { RELATION_ITEMS, type ParentForm } from "~/composables/useFamilyForm";

/** One parent on a family form. `name` is the field prefix the form's schema uses. */
defineProps<{ title: string; name: string; hint?: string; required?: boolean }>();

const parent = defineModel<ParentForm>({ required: true });
</script>
