/**
 * The email's words, as a chat message: without the closing link, because the family answers right
 * there. A template keeps the link in a paragraph with its sentence, or alone under one ending in
 * a colon; both go.
 */
export function classWhatsappText(emailText: string): string {
  const paragraphs = emailText.trim().split(/\n{2,}/);
  return paragraphs
    .filter((paragraph, index) => {
      const next = paragraphs[index + 1] ?? "";
      const introducesLink = paragraph.trimEnd().endsWith(":") && /^https?:\/\/\S+$/.test(next);
      return !/https?:\/\//.test(paragraph) && !introducesLink;
    })
    .join("\n\n");
}
