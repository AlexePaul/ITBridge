<template>
  <USelect v-model="choice" :items="teacherItems(people, nobody)" class="min-h-11 w-full" />
</template>

<script setup lang="ts">
import { NOBODY, teacherItems } from "~/composables/useTeachers";
import type { User } from "~/types/user.types";

/**
 * Picks who teaches. `undefined` is „not chosen yet”, `null` is nobody — offered only when
 * `nobody` says what that means on the screen.
 */
defineProps<{ people: readonly User[]; nobody?: string }>();
const model = defineModel<number | null | undefined>();

const choice = computed({
  get: () => (model.value === null ? NOBODY : model.value),
  set: (value: number | typeof NOBODY | undefined) => {
    model.value = value === NOBODY ? null : value;
  },
});
</script>
