<template>
  <div>
    <div ref="pages" class="space-y-4" :aria-busy="drawing" />
    <p v-if="drawing" class="py-12 text-center text-muted">Se încarcă factura…</p>
    <AdminError
      v-else-if="failed"
      message="Factura nu poate fi afișată aici. O poți deschide cu butonul de sus."
      :on-retry="draw"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * A PDF, drawn by the app itself, page under page.
 *
 * Not an `<iframe>`: an iPhone does not draw a PDF inside one, so the installed app showed an empty
 * white box (Paul, 28 December 2026). pdf.js draws the same picture on every device. It is loaded
 * here and only here, since it weighs more than the rest of the screen.
 */
const props = defineProps<{ pdf: Blob; label: string }>();

/** Sharp enough to pinch into on a phone, where a page is 360 points wide. */
const MIN_PAGE_PIXELS = 1600;

const pages = ref<HTMLElement | null>(null);
const drawing = ref(true);
const failed = ref(false);
let release: (() => void) | null = null;

const draw = async () => {
  drawing.value = true;
  failed.value = false;
  release?.();
  pages.value?.replaceChildren();
  try {
    const [{ getDocument, PDFWorker }, { default: Worker }] = await Promise.all([
      import("pdfjs-dist/legacy/build/pdf.mjs"),
      import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker"),
    ]);
    const port = new Worker();
    const worker = PDFWorker.create({ port });
    const task = getDocument({ data: new Uint8Array(await props.pdf.arrayBuffer()), worker });
    release = () => {
      release = null;
      void task.destroy();
      worker.destroy();
      port.terminate();
    };

    const doc = await task.promise;
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const natural = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: MIN_PAGE_PIXELS / natural.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      canvas.className = "block h-auto w-full rounded-lg bg-white shadow-lg";
      canvas.setAttribute("role", "img");
      canvas.setAttribute(
        "aria-label",
        doc.numPages > 1 ? `${props.label}, pagina ${number}` : props.label
      );
      await page.render({ canvas, viewport }).promise;
      pages.value?.append(canvas);
    }
  } catch (err: unknown) {
    // Left while it was still drawing: `release` stopped it, and nobody is looking.
    if (!pages.value) return;
    console.error("The invoice PDF could not be drawn", err);
    failed.value = true;
  } finally {
    release?.();
    drawing.value = false;
  }
};

onMounted(draw);
onBeforeUnmount(() => release?.());
</script>
