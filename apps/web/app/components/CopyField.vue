<template>
  <div class="copy-field">
    <div class="copy-text">
      <dt>{{ label }}</dt>
      <dd>{{ value }}</dd>
    </div>
    <button
      type="button"
      class="btn btn-secondary"
      :aria-label="`${copied ? 'Copiat' : 'Copiază'}: ${label}`"
      @click="copy"
    >
      {{ copied ? "Copiat" : "Copiază" }}
    </button>
    <p class="copy-status" role="status">
      <template v-if="failed"
        >Nu am putut copia. Țineți apăsat pe text și copiați-l de acolo.</template
      >
      <span v-else-if="copied" class="sr-only">Copiat: {{ label }}</span>
    </p>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{ label: string; value: string; copyValue?: string }>();

const copied = ref(false);
const failed = ref(false);

const copy = async () => {
  failed.value = false;
  try {
    await navigator.clipboard.writeText(props.copyValue ?? props.value);
    copied.value = true;
    setTimeout(() => (copied.value = false), 2500);
  } catch {
    // An in-app browser can refuse the clipboard; the text stays selectable.
    failed.value = true;
  }
};
</script>

<style scoped>
.copy-field {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 0 var(--space-3);
  padding-block: var(--space-2);
}

.copy-text {
  min-width: 0;
}

dt {
  font-size: 13px;
  color: color-mix(in srgb, var(--color-text) 70%, transparent);
}

dd {
  margin: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.btn {
  min-height: 44px;
  min-width: 96px;
}

.copy-status {
  grid-column: 1 / -1;
  margin: 0;
  font-size: 13px;
}
</style>
