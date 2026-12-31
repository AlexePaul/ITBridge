<template>
  <span class="flex flex-wrap gap-1" aria-hidden="true">
    <span
      v-for="seat in capacity"
      :key="seat"
      class="size-3 rounded-[3px] border"
      :class="
        seat <= taken
          ? 'border-(--office-press) bg-(--office-press)'
          : seat <= taken + held
            ? 'border-dashed border-primary'
            : 'border-accented'
      "
    />
  </span>
</template>

<script setup lang="ts">
/**
 * A group drawn as the room it sits in: a square a seat, filled when somebody has it, dashed when
 * it is promised to a family on the waiting list. Always beside the same thing in words, which is
 * what a screen reader gets. The numbers are `occupancyOf`'s, given to it and never counted here.
 */
withDefaults(defineProps<{ taken: number; capacity: number; held?: number }>(), { held: 0 });
</script>
