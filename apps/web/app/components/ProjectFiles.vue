<template>
  <!-- A family has nowhere of its own to open its child's work, so this is where the office takes the
       file from when a parent asks for it. -->
  <div class="flex flex-wrap items-center gap-x-4">
    <UButton
      v-for="file in files"
      :key="file.id"
      variant="link"
      icon="i-lucide-download"
      class="min-h-11 max-w-full px-0"
      :label="file.originalName"
      :aria-label="`Descarcă ${file.originalName}, ${project.child.firstName} ${project.child.lastName}`"
      :loading="downloading === file.id"
      @click="download(file.id)"
    />
    <UButton
      v-for="link in project.links"
      :key="`link-${link.id}`"
      variant="link"
      icon="i-lucide-external-link"
      class="min-h-11 max-w-full px-0"
      :label="link.label"
      :aria-label="`Deschide ${link.label}, ${project.child.firstName} ${project.child.lastName}`"
      :to="link.url"
      target="_blank"
      rel="noopener noreferrer"
    />
    <p v-if="files.length + project.links.length === 0" class="text-xs text-muted">fără fișiere</p>
  </div>
</template>

<script setup lang="ts">
import { useProjectsApi } from "~/composables/api/useProjectsApi";
import { apiErrorMessage } from "~/composables/useApiError";
import { useNotifications } from "~/composables/useNotifications";
import type { Project } from "~/types/project.types";

const props = defineProps<{ project: Project }>();

const { fileDownloadUrl } = useProjectsApi();
const notifications = useNotifications();
const downloading = ref<number | null>(null);

const files = computed(() => props.project.versions.flatMap((version) => version.files));

async function download(fileId: number) {
  downloading.value = fileId;
  try {
    const { url } = await fileDownloadUrl(props.project.id, fileId);
    // The browser follows the signed URL itself: it carries `Content-Disposition: attachment`, so the
    // file is saved, never rendered.
    window.location.href = url;
  } catch (err) {
    notifications.error("Nu am putut deschide fișierul", apiErrorMessage(err));
  } finally {
    downloading.value = null;
  }
}
</script>
