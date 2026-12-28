<template>
  <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
    <div class="min-w-48 flex-1">
      <p class="font-medium">
        {{ contact.name || contact.label }}
        <span v-if="contact.name && contact.label" class="text-sm font-normal text-muted">
          {{ contact.label.toLowerCase() }}
        </span>
      </p>
      <p class="text-sm break-words text-muted">
        {{ [contact.phone, contact.email].filter(Boolean).join(" · ") || "Fără telefon și email" }}
      </p>
      <p v-if="contact.receives" class="text-sm text-muted">{{ contact.receives }}</p>
    </div>
    <div class="flex gap-2">
      <UButton
        v-if="contact.phone"
        :href="`tel:${contact.phone}`"
        icon="i-lucide-phone"
        variant="soft"
        class="min-h-11 px-4"
        :aria-label="`Sună: ${who}`"
      >
        Sună
      </UButton>
      <UButton
        v-if="whatsapp"
        :href="whatsapp"
        target="_blank"
        rel="noopener"
        icon="i-lucide-message-circle"
        color="success"
        variant="soft"
        class="min-h-11 px-4"
        :aria-label="`WhatsApp: ${who}`"
      >
        WhatsApp
      </UButton>
      <UButton
        v-if="contact.email"
        :href="`mailto:${contact.email}`"
        icon="i-lucide-mail"
        color="neutral"
        variant="ghost"
        class="min-h-11 min-w-11 justify-center"
        :aria-label="`Email: ${who}`"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { FamilyContact } from "~/composables/useFamilyForm";
import { whatsappLink } from "~/composables/useWhatsappLink";

/** A parent, with the three ways to reach them one tap away. */
const props = defineProps<{ contact: FamilyContact }>();

const who = computed(() => props.contact.name || props.contact.label || "părinte");
const whatsapp = computed(() => whatsappLink(props.contact.phone));
</script>
