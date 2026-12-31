/**
 * Who this backend writes to, from `MAIL_OUTBOX_ENABLED`: nobody (`false`), the school's own mailbox
 * alone (`office`), or everybody (anything else, unset included).
 *
 * `office` is Paul's choice of 31 December 2026: the internal reminders are worth having while the
 * families still hear from the school on WhatsApp. Everything is queued either way, so what a family
 * was not sent stays readable in the delivery record.
 */
export type MailAudience = 'none' | 'office' | 'everyone';

export function mailAudience(env: NodeJS.ProcessEnv = process.env): MailAudience {
    if (env.MAIL_OUTBOX_ENABLED === 'false') return 'none';
    // Read loosely, so a stray space can never be the difference between the office and every family.
    return env.MAIL_OUTBOX_ENABLED?.trim().toLowerCase() === 'office' ? 'office' : 'everyone';
}
