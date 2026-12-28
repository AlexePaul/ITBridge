/**
 * A chat with the number, opened in WhatsApp, with `text` already typed when there is one.
 * WhatsApp is the school's main channel to families. The stored form of a number is `+40…`;
 * anything that is not a number gives no link.
 */
export function whatsappLink(phone: string | null | undefined, text?: string): string | null {
  const digits = (phone ?? "").replace(/[\s().-]/g, "");
  const international = digits.startsWith("0") ? `+4${digits}` : digits;
  if (!/^\+\d{8,15}$/.test(international)) return null;
  const chat = `https://wa.me/${international.slice(1)}`;
  return text ? `${chat}?text=${encodeURIComponent(text)}` : chat;
}
