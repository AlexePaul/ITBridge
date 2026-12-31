<template>
  <div class="w-full mx-auto space-y-6 sm:px-4 sm:py-2" :class="widthClass">
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div class="flex min-w-0 items-start gap-1">
        <!-- Where every phone keeps the way back: at the start of the title, not among the actions. -->
        <UButton
          v-if="backTo"
          :to="backTo"
          icon="i-lucide-chevron-left"
          variant="ghost"
          aria-label="Înapoi"
          class="-my-1.5 -ml-3 min-h-11 min-w-11 shrink-0 justify-center"
          :ui="{ leadingIcon: 'size-6' }"
        />
        <div class="min-w-0">
          <h1 class="text-2xl font-bold sm:text-3xl">{{ title }}</h1>
          <p v-if="subtitle" class="mt-1 max-w-prose text-muted">{{ subtitle }}</p>
        </div>
      </div>
      <div v-if="$slots.actions" class="flex flex-wrap items-center gap-3">
        <slot name="actions" />
      </div>
    </div>
    <slot />
  </div>
</template>

<script setup lang="ts">
/**
 * The admin page shell — E18/S5a.
 *
 * Every admin screen opened with the same five lines of header markup, hand-copied with small
 * mutations: three different max-widths, an `h-11` hack to align the header button with a badge,
 * and one page with an unstyled `h1`. This is that header, once. The `#actions` slot is where the
 * count badge and the create button go; `backTo` is the chevron in front of the title.
 */
const props = withDefaults(
  defineProps<{
    title: string;
    subtitle?: string;
    /** Renders the chevron back, linking here. */
    backTo?: string;
    /** `md` for a single centered form, `lg` for most lists, `xl` for wide tables. */
    width?: "md" | "lg" | "xl";
  }>(),
  { subtitle: undefined, backTo: undefined, width: "lg" }
);

const widthClass = computed(
  () => ({ md: "max-w-md", lg: "max-w-5xl", xl: "max-w-7xl" })[props.width]
);
</script>
