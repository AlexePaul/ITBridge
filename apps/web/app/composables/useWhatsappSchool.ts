import { computed } from "vue";
import { SCHOOL_WHATSAPP_HREF, schoolWhatsapp } from "#shared/school";

/**
 * The chat with the school, for the header and the footer. A family reading an invoice is not
 * asking about the courses, so there the message stays empty.
 */
export const useWhatsappSchool = () => {
  const route = useRoute();
  return computed(() =>
    route.path.startsWith("/invoices/") ? schoolWhatsapp() : SCHOOL_WHATSAPP_HREF
  );
};
