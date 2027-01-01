<template>
  <div class="min-h-screen flex flex-col">
    <!-- Eight header tab stops sit before the content on every navigation. -->
    <a href="#continut" class="skip-link">Sari la conținut</a>
    <Navbar />
    <UMain id="continut" tabindex="-1">
      <slot />
    </UMain>
    <AppFooter />
  </div>
</template>

<script setup lang="ts">
// Every page under this layout declares its own head through useSeo — a title
// written here would fight with it.

// The site's own look, over the tokens the office's app reads: see `html.site` in `classical.css`.
useHead({
  htmlAttrs: { class: "site" },
  meta: [
    {
      key: "theme-light",
      "data-hid": "theme-light",
      name: "theme-color",
      content: "#f3f2f2",
      media: "(prefers-color-scheme: light)",
    },
    {
      key: "theme-dark",
      "data-hid": "theme-dark",
      name: "theme-color",
      content: "#262624",
      media: "(prefers-color-scheme: dark)",
    },
  ],
});
</script>
