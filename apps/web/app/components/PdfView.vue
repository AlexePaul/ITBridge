<template>
  <div>
    <div ref="pages" class="space-y-4" :aria-busy="drawing" />
    <p v-if="drawing" class="py-12 text-center text-muted">Se încarcă factura…</p>
    <slot v-else-if="failed" name="failed" :retry="draw" />
  </div>
</template>

<script setup lang="ts">
/**
 * A PDF, drawn by the app itself, page under page.
 *
 * Not an `<iframe>`: an iPhone does not draw a PDF inside one, so the installed app showed an empty
 * white box (Paul, 28 December 2026). pdf.js draws the same picture on every device. It is loaded
 * when this is mounted and not before, since it weighs more than the rest of the screen.
 *
 * A PDF that cannot be drawn leaves nothing behind but the `failed` slot: no empty box.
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
    // Read first: nothing may be awaited between the worker and its error listener below.
    const data = new Uint8Array(await props.pdf.arrayBuffer());
    const port = new Worker();
    const worker = PDFWorker.create({ port });
    const task = getDocument({ data, worker });
    release = () => {
      release = null;
      // The worker goes last: pdf.js waits for its answer before it lets the fonts go. A worker that
      // never loaded has no answer to give, hence the limit.
      const stopped = task.destroy().catch(() => undefined);
      const limit = new Promise((resolve) => setTimeout(resolve, 2_000));
      void Promise.race([stopped, limit]).then(() => {
        worker.destroy();
        port.terminate();
      });
    };
    // Given a worker, pdf.js takes it for ready, so one that failed to load would be waited on forever.
    const broken = new Promise<never>((_, reject) => {
      port.onerror = () => reject(new Error("The PDF worker did not load"));
    });

    const doc = await Promise.race([task.promise, broken]);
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
