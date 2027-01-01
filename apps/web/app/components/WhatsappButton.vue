<template>
  <a
    :href="href"
    class="btn btn-secondary nav-whatsapp"
    target="_blank"
    rel="noopener"
    aria-label="Scrie-ne pe WhatsApp"
  >
    <span class="nav-whatsapp-icon" aria-hidden="true" v-html="icon"></span>
    <span class="nav-whatsapp-label">WhatsApp</span>
  </a>
</template>

<script setup lang="ts">
import { computed } from "vue";
import whatsappSvg from "~/assets/icons/whatsapp.svg?raw";
import { SCHOOL_WHATSAPP_HREF, schoolWhatsapp } from "#shared/school";

/**
 * The chat with the school, in the header because the header is on every page and covers nothing:
 * a floating button would sit over the map, the cookie line or the page's own main button.
 * It is a plain link, so nothing is asked of WhatsApp until somebody presses it.
 */
const icon = whatsappSvg.replace("<svg", '<svg fill="currentColor" width="18" height="18"');

// A family reading an invoice is not asking about the courses, so there the message stays empty.
const route = useRoute();
const href = computed(() =>
  route.path.startsWith("/invoices/") ? schoolWhatsapp() : SCHOOL_WHATSAPP_HREF
);
</script>
