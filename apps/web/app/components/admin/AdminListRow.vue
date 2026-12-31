<template>
  <div
    class="sheet-row flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
    :class="[clickable && 'hover:bg-muted transition-colors cursor-pointer', dimmed && 'bg-muted']"
    v-bind="clickable ? { role: 'button', tabindex: 0 } : {}"
    @click="clickable && emit('click')"
    @keydown.enter.self="clickable && emit('click')"
    @keydown.space.self.prevent="clickable && emit('click')"
  >
    <!-- Beside its buttons while there is room for a line of text, above them when there is not. -->
    <div class="min-w-0 flex-1 basis-52">
      <div class="flex items-center gap-2 flex-wrap">
        <UBadge v-if="id !== undefined" variant="subtle" color="primary">#{{ id }}</UBadge>
        <span class="font-medium" :class="dimmed && 'text-muted'">{{ title }}</span>
        <slot name="badges" />
      </div>
      <p v-if="subtitle" class="text-muted text-sm mt-0.5">{{ subtitle }}</p>
      <slot />
    </div>
    <div
      v-if="$slots.actions"
      class="ml-auto flex flex-wrap items-center justify-end gap-2"
      @click.stop
    >
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * One record as a row — E18/S5a.
 *
 * Six screens drew this same shape by hand: identity on the left, actions on the right, a border
 * that was `border-gray-200` on some and `border-muted` on others. This is the shape, once, on
 * tokens. `#badges` sits inline after the title (states: Probă, Trecut, Inactivă); `#actions` is
 * the right-hand column and swallows its clicks so a delete button inside a clickable row does not
 * also navigate; the default slot is for extra body lines.
 *
 * A clickable row is `role="button"`, so it answers to Enter and Space, as a button does — Space
 * was missing. Both only when the row itself has focus (`.self`): `@click.stop` on the actions
 * column stops clicks, not keys, so Enter on a button in that column also opened the row.
 */
withDefaults(
  defineProps<{
    title: string;
    subtitle?: string;
    /** Renders the `#id` badge in front of the title. */
    id?: number | string;
    clickable?: boolean;
    /** The calendar's past rows, an inactive group: still there, visibly less alive. */
    dimmed?: boolean;
  }>(),
  { subtitle: undefined, id: undefined, clickable: false, dimmed: false }
);

const emit = defineEmits<{ click: [] }>();
</script>
