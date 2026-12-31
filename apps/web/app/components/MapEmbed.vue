<template>
  <div ref="plate" class="map-plate">
    <div v-if="choice === 'essential'" class="card card-lg map-off">
      <p class="body-text">{{ location.street }}, {{ location.district }}</p>
      <div class="actions">
        <a :href="location.mapLink" class="btn btn-secondary" target="_blank" rel="noopener">
          Deschide în Google Maps
        </a>
        <button type="button" class="btn btn-ghost" @click="choose('all')">Arată harta aici</button>
      </div>
    </div>
    <!-- `is-revealed` from the start: the plate can appear after `useReveal` took its census, and
         one it never saw stays clipped to nothing. -->
    <div v-else class="plate is-revealed map-frame">
      <iframe
        v-if="known && near"
        :src="location.mapEmbedUrl"
        :title="`Hartă: ${SCHOOL_NAME} ${location.neighbourhood}`"
        width="100%"
        height="320"
        style="border: 0"
        loading="lazy"
        referrerpolicy="no-referrer-when-downgrade"
      ></iframe>
    </div>
    <CookieNotice v-if="near" />
  </div>
</template>

<script setup lang="ts">
import { SCHOOL_NAME, type SchoolLocation } from "#shared/school";

/**
 * The Google map on a location page. It loads by itself, as the reader scrolls near it, unless
 * they answered "Doar esențiale" on the cookie line.
 *
 * It sat behind a button until 31 December 2026 (E07 S5). The school chose the map in plain sight:
 * a parent looks for the building, and a button in front of a map is a step nobody expects. The
 * line about its cookies is rendered here, so no page can show the map without it.
 *
 * Both wait for the reader to come near, on one switch: at the top of a phone screen the line
 * covered the page's main button, long before there was any cookie to speak of.
 */
defineProps<{ location: SchoolLocation }>();

const { choice, known, read, choose } = useCookieChoice();

const plate = ref<HTMLElement | null>(null);
const near = ref(false);
let observer: IntersectionObserver | undefined;

onMounted(() => {
  read();
  if (!plate.value) return;
  observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      near.value = true;
      observer?.disconnect();
    },
    { rootMargin: "400px 0px" }
  );
  observer.observe(plate.value);
});

onBeforeUnmount(() => observer?.disconnect());
</script>
