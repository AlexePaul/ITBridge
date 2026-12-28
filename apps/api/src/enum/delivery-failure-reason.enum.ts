/**
 * Why a message had nowhere to go — E17/S5.
 *
 * Named `DeliveryFailureReason`, not `UndeliverableReason`, because E14's send report already owns
 * that name (`no_email`).
 */
export enum DeliveryFailureReason {
    /** The family has no email address on file. */
    NO_ADDRESS = 'no_address',
    /** Only on rows written while families had accounts: the address was never confirmed. */
    UNCONFIRMED_ADDRESS = 'unconfirmed_address',
}
