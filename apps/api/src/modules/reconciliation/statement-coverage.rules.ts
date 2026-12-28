/**
 * Whether the platform has seen the bank for a due day — E16/S7. Until somebody loads a statement that
 * reaches it, „neplătită" only means nobody has looked: a family that paid on time by transfer would be
 * told it had not. Both as `YYYY-MM-DD`; `null` is a school that has loaded nothing yet.
 */
export function statementCovers(through: string | null, dueOn: string): boolean {
    return through !== null && through >= dueOn;
}
