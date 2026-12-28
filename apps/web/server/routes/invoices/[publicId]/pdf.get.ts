/**
 * The invoice's PDF, through the site rather than straight from the API: an API that is restarting,
 * or a SmartBill that has not handed the file over yet, would otherwise leave a parent looking at
 * JSON. A failure goes back to the invoice page, which says it in words.
 */
export default defineEventHandler(async (event) => {
  const publicId = encodeURIComponent(getRouterParam(event, "publicId") ?? "");
  const apiBase = useRuntimeConfig(event).public.apiBase;
  try {
    const answer = await fetch(`${apiBase}/public-invoices/${publicId}/pdf`);
    if (!answer.ok) throw new Error(`The API answered ${answer.status}`);
    const file = Buffer.from(await answer.arrayBuffer());
    setHeader(event, "content-type", "application/pdf");
    setHeader(
      event,
      "content-disposition",
      answer.headers.get("content-disposition") ?? "attachment"
    );
    return file;
  } catch {
    return sendRedirect(event, `/invoices/${publicId}?pdf=indisponibil`, 302);
  }
});
