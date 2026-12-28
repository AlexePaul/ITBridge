export type {
  ChildConsents,
  ConsentChannel,
  ConsentInForce,
  FamilyConsents,
  PublicationConsentRecord,
  PublicationPurpose,
  PurposeConsent,
} from "@itbridge/types";

import type { PublicationPurpose } from "@itbridge/types";

/** What each purpose is called on a screen — E07/S2. One today; the showcase joins it with E14 S6. */
export const PURPOSE_LABELS: Record<PublicationPurpose, string> = {
  promotion: "Materialele de promovare ale școlii",
};
