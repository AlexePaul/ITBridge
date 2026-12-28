export type {
  AnnouncementAudience,
  AnnouncementAudienceBreakdown,
  AnnouncementDetail,
  AnnouncementKind,
  AnnouncementPreview,
  AnnouncementResult,
  AnnouncementSummary,
  AnnouncementUndeliverableRecipient,
  SendAnnouncementDto,
} from "@itbridge/types";

import type { AnnouncementAudience, AnnouncementKind } from "@itbridge/types";

/** Romanian labels for announcements — E17/S7. Next to the screen, per the standing rule. */
export const AUDIENCE_LABELS: Record<AnnouncementAudience, string> = {
  group: "O grupă",
  location: "O locație",
  all: "Toată școala",
};
