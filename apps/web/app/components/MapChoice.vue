<template>
  <!-- The answer lives in this browser, so the server has nothing to write here. -->
  <ClientOnly>
    <div class="map-choice">
      <p class="body-text" role="status">
        {{ stopped ? "Acum harta Google e oprită." : "Acum harta Google e pornită." }}
      </p>
      <button
        type="button"
        class="btn btn-secondary"
        @click="choose(stopped ? 'all' : 'essential')"
      >
        {{ stopped ? "Pornește harta" : "Oprește harta" }}
      </button>
    </div>
  </ClientOnly>
</template>

<script setup lang="ts">
import { computed, onMounted } from "vue";

/** The same answer as the cookie line's, for a reader who wants to change it later. */
const { choice, read, choose } = useCookieChoice();
const stopped = computed(() => choice.value === "essential");

onMounted(read);
</script>
