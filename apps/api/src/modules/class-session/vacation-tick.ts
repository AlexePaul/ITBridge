/**
 * The vacation tick of a class that changed day — E12/S8, for a class that moves.
 *
 * The day the class is held decides what it costs: in a holiday with optional classes only who comes
 * pays. A class leaving such a holiday loses the tick the holiday gave it. Outside both, and on the
 * same day, a tick somebody put by hand stays.
 */
export function vacationTick(input: { isVacation: boolean; sameDay: boolean; isOptional: boolean; wasOptional: boolean }): boolean {
    if (input.isOptional) return true;
    if (input.sameDay) return input.isVacation;
    return input.wasOptional ? false : input.isVacation;
}
