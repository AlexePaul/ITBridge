import { useApi } from "./useApi";
import { useTokenStore } from "~/stores/tokenStore";
import type { ProfileSummary } from "~/types/profile.types";
import type { FamilyRetention, RetentionSchedule } from "~/types/retention.types";
import type {
  ChildConsents,
  ConsentInForce,
  FamilyConsents,
  PublicationPurpose,
} from "~/types/consent.types";

/** How a request the office writes down reached it. */
export type ErasureRequestChannel = "phone" | "email" | "in_person";

export const ERASURE_REQUEST_CHANNEL_LABELS: Record<ErasureRequestChannel, string> = {
  phone: "La telefon",
  email: "Pe email",
  in_person: "La birou",
};

/** A family waiting, as the office queue lists it. */
export type ErasurePending = ProfileSummary;

/** What an erasure removed and what it kept — shown back to whoever pressed the button. */
export interface ErasureReport {
  profileId: number;
  childrenRemoved: number;
  leadsRemoved: number;
  discountsRemoved: number;
  messagesRemoved: number;
  invoicesKept: number;
}

/**
 * The rights a family exercises over its own data — E07/S4.
 *
 * The office acts for the family: every call names it, and the server lets only an admin in.
 */
export const usePrivacyApi = () => {
  const api = useApi();
  const tokenStore = useTokenStore();

  /** The office queue, oldest request first. ADMIN. */
  const fetchPendingErasures = async (): Promise<ErasurePending[]> =>
    api<ErasurePending[]>("/privacy/erasure/pending", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** Carries it out. ADMIN, and it cannot be undone. */
  const eraseProfile = async (profileId: number): Promise<ErasureReport> =>
    api<ErasureReport>(`/privacy/erasure/${profileId}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /**
   * The office writes down a request the family made by phone, by email or at the desk — terms §17
   * send families to the school. ADMIN.
   */
  const recordErasureRequest = async (
    profileId: number,
    via: ErasureRequestChannel
  ): Promise<{ requestedAt: string }> =>
    api<{ requestedAt: string }>(`/privacy/erasure/${profileId}/request`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
      body: { via },
    });

  /** The family told the office it changed its mind. ADMIN. */
  const withdrawErasureForFamily = async (profileId: number): Promise<void> =>
    api<void>(`/privacy/erasure/${profileId}/request`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** Everything the school holds about one family. ADMIN. */
  const fetchFamilyExport = async (profileId: number): Promise<unknown> =>
    api<unknown>(`/privacy/export/${profileId}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** Withdrawn families and when each goes — E22/S3. ADMIN. */
  const fetchRetention = async (): Promise<RetentionSchedule> =>
    api<RetentionSchedule>("/privacy/retention", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** One family's row — `null` while it is not withdrawn — with the terms. ADMIN. */
  const fetchFamilyRetention = async (profileId: number): Promise<FamilyRetention> =>
    api<FamilyRetention>(`/privacy/retention/${profileId}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** Records that the family left, on `withdrawnOn` or today — E04/S5. ADMIN. */
  const withdrawFamily = async (
    profileId: number,
    withdrawnOn?: string
  ): Promise<FamilyRetention> =>
    api<FamilyRetention>(`/privacy/retention/${profileId}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
      body: withdrawnOn ? { withdrawnOn } : {},
    });

  /** Takes a withdrawal back: the family came back, or it was a mistake. ADMIN. */
  const reinstateFamily = async (profileId: number): Promise<void> =>
    api<void>(`/privacy/retention/${profileId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** One family, for its page on the admin side. ADMIN. */
  const fetchFamilyConsents = async (profileId: number): Promise<FamilyConsents> =>
    api<FamilyConsents>(`/privacy/consents/profile/${profileId}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** The children whose work may be used today. ADMIN. */
  const fetchConsentsInForce = async (
    purpose: PublicationPurpose = "promotion"
  ): Promise<ConsentInForce[]> =>
    api<ConsentInForce[]>("/privacy/consents/in-force", {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
      query: { purpose },
    });

  /**
   * Records it, from a paper form. Idempotent: a second press
   * while one is in force changes nothing. The answer is the child as it now stands.
   */
  const grantConsent = async (
    childId: number,
    purpose: PublicationPurpose = "promotion"
  ): Promise<ChildConsents> =>
    api<ChildConsents>(`/privacy/consents/${childId}/${purpose}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  /** Takes it back — as easily as it was given. The office is told on the server's side. */
  const revokeConsent = async (
    childId: number,
    purpose: PublicationPurpose = "promotion"
  ): Promise<ChildConsents> =>
    api<ChildConsents>(`/privacy/consents/${childId}/${purpose}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenStore.accessToken}` },
    });

  return {
    fetchPendingErasures,
    eraseProfile,
    recordErasureRequest,
    withdrawErasureForFamily,
    fetchFamilyExport,
    fetchRetention,
    fetchFamilyRetention,
    withdrawFamily,
    reinstateFamily,
    fetchFamilyConsents,
    fetchConsentsInForce,
    grantConsent,
    revokeConsent,
  };
};
