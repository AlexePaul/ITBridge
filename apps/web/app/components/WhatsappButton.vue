<template>
  <a
    :href="href"
    class="btn btn-secondary btn-icon nav-whatsapp"
    target="_blank"
    rel="noopener"
    aria-label="Scrie-ne pe WhatsApp"
  >
    <span class="inline-flex" aria-hidden="true" v-html="icon"></span>
  </a>
</template>

<script setup lang="ts">
import whatsappSvg from "~/assets/icons/whatsapp.svg?raw";

/**
 * The chat with the school, in the header because the header is on every page and covers nothing:
 * a floating button would sit over the map, the cookie line or the page's own main button.
 * It is a plain link, so nothing is asked of WhatsApp until somebody presses it.
 */
const icon = whatsappSvg.replace("<svg", '<svg fill="currentColor" width="18" height="18"');

const href = useWhatsappSchool();
</script>
