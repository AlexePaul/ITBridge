<template>
  <header class="nav">
    <div class="page nav-inner" :class="{ 'nav-open': isOpen }">
      <NuxtLink to="/" class="nav-brand" @click="isOpen = false">IT Bridge School</NuxtLink>

      <WhatsappButton class="nav-whatsapp-bar" />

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
        <WhatsappButton class="nav-whatsapp-wide" />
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
    <div class="nav-progress" aria-hidden="true"></div>
  </header>
</template>

<script setup lang="ts">
import { ref } from "vue";

const isOpen = ref(false);

// Nothing here listens to the scroll. The bar used to shrink once the page moved under it, and
// being in the flow it took the page with it: every crossing of the top jerked. It keeps one
// height now, and the reading line below it is drawn by CSS (`.nav-progress`).
const navigationItems = [
  { label: "Acasă", to: "/" },
  { label: "Cursuri", to: "/cursuri" },
  { label: "Locații", to: "/locatii" },
  { label: "Ghiduri", to: "/ghid" },
  { label: "Despre noi", to: "/despre-noi" },
  { label: "Contact", to: "/contact" },
];
</script>
