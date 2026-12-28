<template>
  <div v-if="way !== 'none'" class="w-full">
    <UButton
      icon="i-lucide-download"
      color="neutral"
      variant="subtle"
      block
      class="min-h-11"
      :aria-expanded="way === 'ios' ? showSteps : undefined"
      @click="onClick"
    >
      Instalează aplicația
    </UButton>
    <p v-if="way === 'ios' && showSteps" class="mt-2 text-sm text-muted">
      În Safari, apasă pe „Partajează”, apoi pe „Adaugă pe ecranul principal”. Aplicația apare
      printre celelalte, cu iconița școlii.
    </p>
  </div>
</template>

<script setup lang="ts">
import { useInstallPrompt } from "~/composables/useInstallPrompt";

/**
 * The way into the installed app, at the foot of the admin menu. Draws nothing once the app is
 * installed, when it is already running as one, or in a browser that cannot install it.
 */
const { way, install } = useInstallPrompt();
const showSteps = ref(false);

const onClick = () => {
  if (way.value === "prompt") void install();
  else showSteps.value = !showSteps.value;
};
</script>
