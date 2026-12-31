<template>
  <UCollapsible
    v-model:open="open"
    class="overflow-hidden rounded-lg border border-default bg-default"
  >
    <button
      type="button"
      class="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-elevated"
    >
      <span class="min-w-0 flex-1">
        <span class="block font-medium">{{ label }}</span>
        <span v-if="hint" class="block truncate text-sm text-muted">{{ hint }}</span>
      </span>
      <UIcon
        name="i-lucide-chevron-down"
        class="size-5 shrink-0 text-muted transition-transform"
        :class="open && 'rotate-180'"
      />
    </button>
    <template #content>
      <div class="border-t border-default p-4">
        <slot />
      </div>
    </template>
  </UCollapsible>
</template>

<script setup lang="ts">
/** „Avansat": what matters and is opened a few times a year, folded until somebody asks for it. */
withDefaults(defineProps<{ label?: string; hint?: string }>(), {
  label: "Avansat",
  hint: undefined,
});

const open = defineModel<boolean>("open", { default: false });
</script>
