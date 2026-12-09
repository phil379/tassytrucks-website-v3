/**
 * Decided facts that more than one page states. They live here and nowhere else.
 *
 * WHY (Muse re-test, 2026-11-13): most of the wording failures were one fact typed on several
 * pages and later corrected on only some of them - invoicing terms, the service area, the Winnie
 * lead time, how Treatment Day works. A page that states one of these renders the constant, so
 * the next change is one edit. scripts/banned-claims/ blocks the old wordings from coming back.
 */

/** Facility accounts (Phil, Oct 2026): never monthly, never on 30-day terms. */
export const FACILITY_INVOICING = 'weekly on 7-day terms';

/**
 * Where we drive. Charlotte and Mecklenburg County stays the rule (Phil, Oct 2026; re-ruled
 * 2026-12-09: NOT the six counties). Three towns are named on purpose, and only these three (Phil,
 * 2026-12-09): Huntersville, which is inside the county, and Concord (Cabarrus County) and Mount
 * Holly (Gaston County), which are not — hence "and nearby", so the sentence never says either
 * is in Mecklenburg. No other town list:
 * scripts/banned-claims/service-area-town-list.json blocks the old ones, and
 * scripts/test-service-area.ts pins this exact wording.
 */
export const SERVICE_AREA = 'Charlotte and Mecklenburg County, including Huntersville, and nearby Concord and Mount Holly';

/** Winnie Ride routine rides (Phil, Nov 13 2026). */
export const WINNIE_LEAD_HOURS = 4;
/** "four", for sentences. Keep beside the number so they cannot drift. */
export const WINNIE_LEAD_WORD = 'four';

/** Treatment Day (Phil, Nov 13 2026): what the $11 over two Care rides buys. */
export const TREATMENT_DAY_DRIVER = 'held for your return';
