const STORAGE_KEY = "whatsapp-class-announcement";

/**
 * Which families of one announcement already had their chat opened. Kept on the phone, because
 * switching to WhatsApp can make it reload the app; only the newest announcement is remembered.
 */
export function useAnnouncedTo(key: Ref<string | null>) {
  const opened = ref<number[]>([]);

  const read = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
        key: string;
        opened: number[];
      } | null;
      opened.value = saved && saved.key === key.value ? saved.opened : [];
    } catch {
      opened.value = [];
    }
  };

  const markOpened = (parentId: number) => {
    if (!opened.value.includes(parentId)) opened.value = [...opened.value, parentId];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ key: key.value, opened: opened.value }));
    } catch {
      // Private browsing: the ticks last as long as the screen.
    }
  };

  watch(key, read, { immediate: true });
  return { opened, markOpened };
}
