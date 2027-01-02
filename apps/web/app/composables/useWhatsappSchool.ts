import { computed } from "vue";
import {
  SCHOOL_WHATSAPP_HREF,
  SCHOOL_WHATSAPP_WORKSHOP_HREF,
  schoolWhatsapp,
} from "#shared/school";

/**
 * The chat with the school, for the header and the footer. A family reading an invoice is not
 * asking about the courses, so there the message stays empty; a teacher on the page for schools
 * is asking for a workshop, so there it says that.
 */
export const useWhatsappSchool = () => {
  const route = useRoute();
  return computed(() => {
    if (route.path.startsWith("/invoices/")) return schoolWhatsapp();
    if (route.path.startsWith("/pentru-scoli")) return SCHOOL_WHATSAPP_WORKSHOP_HREF;
    return SCHOOL_WHATSAPP_HREF;
  });
};
