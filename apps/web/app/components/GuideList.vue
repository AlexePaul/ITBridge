<template>
  <div class="cols-2" data-reveal-children>
    <div v-for="guide in guides" :key="guide.slug" class="card card-lg">
      <h3 class="sub-title">
        <NuxtLink :to="`/ghid/${guide.slug}`" class="link">{{ guide.title }}</NuxtLink>
      </h3>
      <p class="body-text">{{ guide.blurb }}</p>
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
 */
const props = defineProps<{ except?: string }>();
const guides = computed(() => GUIDES.filter((guide) => guide.slug !== props.except));
</script>
