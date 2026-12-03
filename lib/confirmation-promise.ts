/**
 * The one sentence that states how booking works: the price is agreed before
 * we move, then dispatch assigns the driver. Every page and the request form
 * use this wording; do not paraphrase it. (public/llms.txt is plain text and
 * repeats it by hand.)
 *
 * Wording changed 2026-12-03. The retired sentence promised dispatcher
 * confirmation of the driver and the price; that described the
 * pre-pay-at-booking flow Phil replaced on 2026-11-20. Firm-price lines pay
 * at booking, and once a rider is charged, dispatch assigns the driver
 * within the next two hours.
 */
export const CONFIRMATION_PROMISE =
  'The price is agreed before we move, and dispatch assigns your driver within 2 hours during business hours.';
