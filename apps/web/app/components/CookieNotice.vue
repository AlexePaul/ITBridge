<template>
  <!-- In `<body>`, because an ancestor that is being moved by a page transition would carry a fixed
       child along with it. -->
  <ClientOnly>
    <Teleport to="body">
      <div
        v-if="known && choice === null"
        class="cookie-notice"
        role="region"
        aria-label="Cookie-uri"
      >
        <p>
          Cookie-uri Google Maps.
          <a
            href="https://policies.google.com/technologies/cookies?hl=ro"
            target="_blank"
            rel="noopener"
            >Detalii</a
          >
        </p>
        <div class="cookie-notice-actions">
          <button type="button" class="btn btn-ghost" @click="choose('essential')">
            Doar esențiale
          </button>
          <button type="button" class="btn btn-secondary" @click="choose('all')">Accept</button>
        </div>
      </div>
    </Teleport>
  </ClientOnly>
</template>

<script setup lang="ts">
/**
 * The cookie line, shown where there is a cookie to speak of: today, the pages with the Google map.
 *
 * "Detalii" leads to Google's own page, since they are Google's cookies. When the school publishes
 * its cookie policy (`/cookies` in `shared/parked-pages.ts`), the link belongs there.
 */
const { choice, known, read, choose } = useCookieChoice();

onMounted(read);
</script>
