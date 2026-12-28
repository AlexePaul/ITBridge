<template>
  <div class="space-y-4">
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <UFormField :name="field('firstName')" label="Prenume" required>
        <UInput v-model="child.firstName" autocomplete="off" class="w-full" />
      </UFormField>
      <UFormField :name="field('lastName')" label="Nume" required>
        <UInput v-model="child.lastName" autocomplete="off" class="w-full" />
      </UFormField>
      <UFormField :name="field('birthDate')" label="Data nașterii" required>
        <AdminDateField v-model="child.birthDate" :max="today" :label="`data nașterii${suffix}`" />
      </UFormField>
      <UFormField :name="field('groupId')" label="Grupa">
        <USelect v-model="child.groupId" :items="items" class="w-full" />
      </UFormField>
      <template v-if="child.groupId !== NO_GROUP">
        <UFormField :name="field('startDate')" label="Vine din">
          <AdminDateField v-model="child.startDate" :label="`ziua de început${suffix}`" />
        </UFormField>
        <UCheckbox
          v-model="child.trial"
          label="E la probă"
          description="Gratuit, până decizi dacă rămâne."
          class="self-end pb-1"
        />
      </template>
    </div>
    <UAlert
      v-if="warning"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      :title="warning"
      description="Îl poți înscrie oricum."
    />
  </div>
</template>

<script setup lang="ts">
import { todayKey } from "~/composables/useAttendanceCalendar";
import { ageWarning, NO_GROUP, type ChildForm } from "~/composables/useChildSignup";
import { groupItems } from "~/composables/useMainLocation";
import type { Group } from "~/types/group.types";

/** One child on a form. `name` is the field prefix, where the form holds more than one. */
const props = withDefaults(defineProps<{ groups: Group[]; name?: string; number?: number }>(), {
  name: "",
  number: undefined,
});

const child = defineModel<ChildForm>({ required: true });

const today = todayKey();
const field = (key: string) => (props.name ? `${props.name}.${key}` : key);
/** Tells one calendar button from the next to somebody who hears the page. */
const suffix = computed(() => (props.number ? `, copilul ${props.number}` : ""));
const items = computed(() => [
  { value: NO_GROUP, label: "Fără grupă deocamdată" },
  ...groupItems(props.groups),
]);
const warning = computed(() =>
  ageWarning(
    child.value,
    props.groups.find((group) => group.id === child.value.groupId)
  )
);
</script>
