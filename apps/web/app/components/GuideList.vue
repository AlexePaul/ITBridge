<template>
  <div class="cols-2" data-reveal-children>
    <div v-for="guide in guides" :key="guide.slug" class="card card-lg guide-card">
      <span class="kicker">{{ guide.audience }}</span>
      <h3 class="sub-title">
        <NuxtLink :to="`/ghid/${guide.slug}`" class="link">{{ guide.title }}</NuxtLink>
      </h3>
      <p class="body-text">{{ guide.blurb }}</p>
      <p class="note guide-time">{{ guide.minutes }} minute de citit</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { GUIDES } from "#shared/guides";

/**
 * The guides as cards: all of them on /ghid and on /cursuri, the other three
 * at the foot of each guide. Derived from GUIDES, so a fifth guide is listed
 * everywhere by being declared.
 *
 * Each card says who it is for and how long it takes, because that is what a
 * parent decides on before the title: whether this one is about their child.
 */
const props = defineProps<{ except?: string }>();
const guides = computed(() => GUIDES.filter((guide) => guide.slug !== props.except));
</script>

<style scoped>
/* The reading time sits at the foot of the card, so two cards of different
   length still end on the same line. */
.guide-time {
  margin-top: auto;
}
</style>
