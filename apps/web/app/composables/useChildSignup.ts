import * as z from "zod";
import { useChildrenApi } from "~/composables/api/useChildrenApi";
import { useEnrollmentsApi } from "~/composables/api/useEnrollmentsApi";
import { ageOn } from "~/composables/useAdminFormat";
import { todayKey } from "~/composables/useAttendanceCalendar";
import { DATE_KEY_PATTERN } from "~/composables/useDateField";
import { normalizeName } from "~/composables/useUtils";
import type { Group } from "~/types/group.types";

/** A child and the group they join, typed together: one form, not a child here and a group there. */
export interface ChildForm {
  firstName: string;
  lastName: string;
  birthDate: string;
  groupId: number;
  /** A first class, free, until somebody decides. */
  trial: boolean;
  startDate: string;
}

/** No group yet. A `USelect` cannot hold an empty value. */
export const NO_GROUP = 0;

export const emptyChild = (lastName = ""): ChildForm => ({
  firstName: "",
  lastName,
  birthDate: "",
  groupId: NO_GROUP,
  trial: false,
  startDate: todayKey(),
});

export const childSchema = z.object({
  firstName: z.string().trim().min(1, "Prenumele este obligatoriu"),
  lastName: z.string().trim().min(1, "Numele este obligatoriu"),
  birthDate: z
    .string()
    .regex(DATE_KEY_PATTERN, "Data nașterii este obligatorie")
    .refine((value) => value <= todayKey(), "Data nașterii nu poate fi în viitor"),
  groupId: z.number(),
  trial: z.boolean(),
  startDate: z.string().regex(DATE_KEY_PATTERN, "Alege ziua de început"),
});

/**
 * What the server would warn about (E11/S6), said while the group is being chosen. A warning asks
 * once and takes the answer; shown here, pressing the button is the answer.
 */
export function ageWarning(
  child: Pick<ChildForm, "birthDate">,
  group: Pick<Group, "minAge" | "maxAge"> | undefined
): string | null {
  if (!group || !child.birthDate) return null;
  const age = ageOn(child.birthDate);
  if (age === null || (age >= group.minAge && age <= group.maxAge)) return null;
  return `Copilul are ${age} ani, iar grupa e pentru ${group.minAge}–${group.maxAge} ani.`;
}

export const useChildSignup = () => {
  const childrenApi = useChildrenApi();
  const enrollmentsApi = useEnrollmentsApi();

  /**
   * The child, then the seat. Two requests, because a group that is full must not cost the office
   * the child it has just typed: `onCreated` says the first half is on file.
   */
  const signUp = async (
    parentId: number,
    form: ChildForm,
    { warned, onCreated }: { warned: boolean; onCreated?: () => void }
  ) => {
    const child = await childrenApi.createChild({
      firstName: normalizeName(form.firstName),
      lastName: normalizeName(form.lastName),
      birthDate: form.birthDate,
      parentId,
    } as Parameters<typeof childrenApi.createChild>[0]);
    onCreated?.();
    if (form.groupId === NO_GROUP) return;
    await enrollmentsApi.enrol({
      childId: child.id,
      groupId: form.groupId,
      status: form.trial ? "TRIAL" : "ACTIVE",
      startDate: form.startDate,
      ...(warned ? { acknowledgeWarnings: true } : {}),
    });
  };

  return { signUp };
};
