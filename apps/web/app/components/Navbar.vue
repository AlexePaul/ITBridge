<template>
  <header class="nav" :class="{ 'is-stuck': isStuck }">
    <div class="page nav-inner" :class="{ 'nav-open': isOpen }">
      <NuxtLink to="/" class="nav-brand" @click="isOpen = false">IT Bridge School</NuxtLink>

      <button
        type="button"
        class="btn btn-secondary btn-icon nav-toggle"
        :aria-expanded="isOpen"
        aria-controls="nav-menu"
        :aria-label="isOpen ? 'Închide meniul' : 'Deschide meniul'"
        @click="isOpen = !isOpen"
      >
        <UIcon :name="isOpen ? 'i-lucide-x' : 'i-lucide-menu'" class="size-4" />
      </button>

      <nav id="nav-menu" class="nav-links" aria-label="Navigare principală">
        <NuxtLink
          v-for="item in navigationItems"
          :key="item.to"
          :to="item.to"
          class="nav-link"
          @click="isOpen = false"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>

      <div class="nav-actions">
        <!--
            Leads to the contact page while the booking form of E20/S2 is parked
            (`shared/parked-pages.ts`); when `/proba` opens, this is the link that moves there.
          -->
        <NuxtLink to="/contact" class="btn btn-primary" @click="isOpen = false">
          Înscrie-ți copilul
        </NuxtLink>
      </div>
    </div>

    <!-- Decoration, and duplicated by the scrollbar the browser already draws,
         so it stays out of the accessibility tree. -->
    <div class="nav-progress" aria-hidden="true" :style="{ '--progress': progress }"></div>
  </header>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";

const isOpen = ref(false);

// The bar is sticky: it takes an edge once the page has moved under it, and
// carries how far down that page the reader is. Both are read on one rAF per
// scroll burst rather than on every event, and neither exists on the server —
// the header renders flat and gains the state on mount.
const isStuck = ref(false);
const progress = ref(0);
let frame = 0;

const measure = () => {
  frame = 0;
  const top = window.scrollY;
  const scrollable = document.documentElement.scrollHeight - window.innerHeight;
  isStuck.value = top > 8;
  progress.value = scrollable > 0 ? Math.min(top / scrollable, 1) : 0;
};

const onScroll = () => {
  if (!frame) frame = requestAnimationFrame(measure);
};

onMounted(() => {
  measure();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener("scroll", onScroll);
  window.removeEventListener("resize", onScroll);
  cancelAnimationFrame(frame);
});

const navigationItems = [
  { label: "Acasă", to: "/" },
  { label: "Cursuri", to: "/cursuri" },
  { label: "Locații", to: "/locatii" },
  { label: "Ghiduri", to: "/ghid" },
  { label: "Despre noi", to: "/despre-noi" },
  { label: "Contact", to: "/contact" },
];
</script>
