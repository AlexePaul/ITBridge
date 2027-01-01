<template>
  <div>
    <!-- A row the reader scrolls: a swipe on a phone, the trackpad or the arrows on a computer.
         Nothing moves until it is asked to, so there is nothing to pause. -->
    <div ref="track" class="strip" role="group" :aria-label="label" tabindex="0" @scroll="measure">
      <figure v-for="photo in photos" :key="photo.src" class="strip-item">
        <!-- No `height`: with both, the image server crops to a square around the middle before the
             browser sees the file, which cuts the heads off a portrait. -->
        <NuxtPicture
          format="webp"
          :src="photo.src"
          :alt="photo.alt"
          width="1200"
          sizes="sm:80vw md:380px"
          loading="lazy"
        />
        <figcaption class="note">{{ photo.caption }}</figcaption>
      </figure>
    </div>

    <div class="strip-controls">
      <button
        type="button"
        class="btn btn-secondary btn-icon"
        aria-label="Fotografiile anterioare"
        :aria-disabled="atStart"
        @click="step(-1)"
      >
        <UIcon name="i-lucide-chevron-left" class="size-5" />
      </button>
      <button
        type="button"
        class="btn btn-secondary btn-icon"
        aria-label="Fotografiile următoare"
        :aria-disabled="atEnd"
        @click="step(1)"
      >
        <UIcon name="i-lucide-chevron-right" class="size-5" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";

defineProps<{
  photos: { src: string; alt: string; caption: string }[];
  label: string;
}>();

const track = ref<HTMLElement>();
const atStart = ref(true);
const atEnd = ref(false);

const measure = () => {
  const el = track.value;
  if (!el) return;
  atStart.value = el.scrollLeft < 2;
  atEnd.value = el.scrollLeft + el.clientWidth > el.scrollWidth - 2;
};

/** One photograph at a time; `scroll-snap` settles it on the edge of the text column. */
const step = (direction: 1 | -1) => {
  const el = track.value;
  const item = el?.querySelector<HTMLElement>(".strip-item");
  if (!el || !item) return;
  const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollBy({
    left: direction * (item.offsetWidth + gap),
    behavior: still ? "auto" : "smooth",
  });
};

onMounted(measure);
</script>
