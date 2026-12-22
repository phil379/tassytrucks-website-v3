import { CONFIRMATION_PROMISE } from '@/lib/confirmation-promise';
import { STOP_FEE_CENTS, stopAvailable } from '@/lib/stops';
import { isPetLine, type ServiceLine } from '@/lib/trip-request';
import { OPERATING_TIME_ZONE, parseLocalDateTime } from '@/lib/time';
import { WAV_PARTNER_LINE } from '@/lib/wav';
import { resolvePoint, zipPlace } from '@/lib/zip-centroids';

/**
 * Instant fare estimator — APPROVED CARD, 2026-09-24.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * DISTANCE BANDS, NOT A METER
 * ─────────────────────────────────────────────────────────────────────────────
 * A band is a promise: "anywhere inside 12 miles is $74." It is legible on a
 * phone, it survives being read aloud down a phone line, and it cannot be
 * argued with afterwards. A meter is what these customers are trying to escape.
 *
 * Bands also tell the truth about precision. Straight-line distance is not road
 * distance, so the old formula produced fake-precise ranges like "$83 - $97".
 * Here the optimistic and the pessimistic road distance are priced separately:
 * land in the same band and the customer sees ONE number; straddle an edge and
 * they see a range. The uncertainty shows up where it actually is.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * THE SIX LINES
 * ─────────────────────────────────────────────────────────────────────────────
 *   Tassy Care        one way, ambulatory medical              from $49
 *   Tassy Care WAV    wheelchair, partner-run vehicles          from $109
 *   Tassy Recovery    round trip + wait, after a procedure     from $135
 *   Tassy Concierge   one way, premium, nothing medical        from $69
 *   Winnie Ride       pet transport, owner not travelling      from $49
 *   Tassy Scholar     by the route, billed monthly            quoted
 *
 * Every published price clears 35-50% gross margin against a real driver wage.
 * The model is docs/PRICING_RESEARCH.md and the workbook that produced it.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * THREE DECISIONS THAT LOOK ARBITRARY AND ARE NOT
 * ─────────────────────────────────────────────────────────────────────────────
 *  1. RECOVERY AND CONCIERGE ARE DIFFERENT PRODUCTS, NOT TIERS. Recovery is
 *     bought because a surgery center will not discharge a sedated patient
 *     without a responsible adult — inelastic, sold to the discharge planner.
 *     Concierge is bought because someone wants a good car to the airport —
 *     elastic, sold to the rider. Putting a trained medical operator in a golf
 *     trip is pure cost against a customer who will not pay for it.
 *
 *  2. CARE WAV IS PRICED HERE (CARE_WAV, published 2026-09-30). Tassy owns no
 *     wheelchair-accessible vehicle; the rides are run in partner-owned vehicles,
 *     so the card is a number the business holds by subcontract. The partner
 *     paperwork and insurance are still open: see lib/wav.ts, which gates only the
 *     new "book and pay at the card price" wording, never the price itself.
 *
 *  3. THE ENTRY BAND IS 3 MILES, NOT 5. Widening it was tested so the headline
 *     could read "under five miles, $49". It costs 7 points of margin and $10
 *     per driver hour, because a 5-mile door-to-door medical trip is about 42
 *     paid driver minutes against 35. The narrow band stands.
 */

/**
 * ON. Prices show the moment both ends resolve — from Google Places when the
 * Maps key is present, otherwise from the typed ZIP (lib/zip-centroids.ts).
 */
export const SHOW_ESTIMATES = true;

/**
 * THE FALLBACK ONLY. When two real coordinates are available the engine uses
 * Google's actual driving distance (lib/road-distance.ts) and these are not
 * consulted at all. They exist for the case with nothing to measure: a ZIP
 * centroid, a typed address, no Maps key.
 *
 * Calibrated 2026-09-24 against 16 real Charlotte-metro pairs measured through
 * the Routes API:
 *
 *     min 1.12   p10 1.20   median 1.36   mean 1.39   p90 1.59   max 1.75
 *
 * The previous pair, 1.25/1.45, bracketed only the middle of that. The low end
 * mattered: a trip whose straight-line miles times 1.25 sat just under a band
 * cap was usually a band higher in reality, so the site quoted $59 for a ride
 * the card prices at $69. Every one of those is $10 off the top, and the error
 * only ever ran one way.
 *
 * These now sit at roughly p25 and p90 of the measured spread. The honest cost
 * is a wider printed range on ZIP-only estimates, which is the truth: without
 * the two addresses we do not know whether this is a 1.12 trip or a 1.75 one.
 */
const ROAD_FACTOR_LOW = 1.3;
const ROAD_FACTOR_MID = 1.36;
const ROAD_FACTOR_HIGH = 1.55;

/**
 * TASSY ESCORT — a trained driver walks the patient out, rather than waiting
 * at the curb. Flat, charged once, Tassy Recovery only.
 *
 * WHY THIS IS NOT A HIRED ROLE. The obvious build was to employ CNAs for this.
 * A CNA in Charlotte runs $17.88/hour on average and $22–27 loaded, and nobody
 * hires for ninety minutes — a practical call-out is two to four hours, so one
 * escort would cost $45–90 in labor against a $135 Recovery fare. Worse, a
 * licensed clinical operator in the vehicle implies clinical care the company
 * is not licensed to provide, which enlarges the insurance question rather than
 * answering it. Walking someone from a discharge desk to a car is an escort
 * task, not a clinical one.
 *
 * So the driver who was already dispatched arrives fifteen minutes early and
 * goes inside. The marginal cost is about twenty-five minutes of time that is
 * already on the road — roughly $10–15 — which is why this price holds up.
 *
 * WHY $45 RATHER THAN $35. This is the only thing that makes a booking possible
 * for a patient with nobody to sign them out; today that request is declined
 * outright. Demand for it is inelastic and the alternative is no trip at all,
 * so it sits at the top of the approved range.
 *
 * ⚠️ UNVERIFIED AND LOAD-BEARING: some surgery centers will not discharge a
 * sedated patient to a paid escort, only to a responsible adult who takes them
 * home. That rule varies by facility and has NOT been checked with any
 * Charlotte center yet. Until it has, sell this as "we walk them out", never as
 * "we can be your responsible adult".
 */
export const ESCORT_CENTS = 4500;

/** Lines that can carry an escort. Recovery only — see the note above. */
export const ESCORT_LINES: readonly ServiceLine[] = ['recovery'];

export function escortAvailable(service: string): boolean {
  return ESCORT_LINES.includes(service as ServiceLine);
}

export type LatLng = { lat: number; lng: number };

/** One rung of a card. `upToMiles` is inclusive; `cents` is the whole fare. */
export type Band = { upToMiles: number; cents: number };

export type Card = {
  /** What the customer is being sold, in their words. */
  label: string;
  /** Ascending by `upToMiles`. Past the last rung, the engine stops guessing. */
  bands: Band[];
  /** On-site wait included in the band price, in minutes. */
  waitIncludedMin: number;
  /** Charged per 30 minutes beyond the included wait, in cents. */
  waitOverage: number;
  /** Each passenger or pet beyond the first, in cents. */
  perExtra: number;
  /**
   * What a return trip multiplies the band by.
   *   2.0  — two separate dispatches, full price each.
   *   1.8  — the driver waits and returns, so the second leg is discounted 10%.
   *   1.0  — the card is ALREADY a round trip (Recovery).
   */
  returnFactor: number;
  /** Never quote a return trip below this, in cents. */
  returnFloor: number;
};

/**
 * Tassy Care — one-way ambulatory medical transport.
 * Dialysis, infusion, physical therapy, specialists. Averages 43% margin.
 */
export const CARE: Card = {
  label: 'Tassy Care',
  bands: [
    { upToMiles: 3, cents: 4900 },
    { upToMiles: 7, cents: 5900 },
    { upToMiles: 12, cents: 7400 },
    { upToMiles: 17, cents: 8900 },
    { upToMiles: 22, cents: 10900 },
    { upToMiles: 30, cents: 12900 },
  ],
  // 20 everywhere on Care (Phil, 2026-11-13; was 15). One number on every page and estimate.
  waitIncludedMin: 20,
  waitOverage: 2000,
  perExtra: 1000,
  returnFactor: 2,
  returnFloor: 0,
};

/**
 * Tassy Recovery — the ride home after a procedure.
 *
 * THE BAND PRICE IS ALREADY THE ROUND TRIP. That is what makes this a product
 * rather than a fare: a discharge is not a ride, it is an afternoon. Ticking
 * "return trip" changes nothing, and `returnFactor: 1` is how the engine says
 * so instead of silently charging twice.
 *
 * 20 minutes of wait, set by Phil on 2026-09-24 (down from 30). Worth knowing
 * what that traded: it is about $5.37 of driver cost per trip, roughly four
 * points of margin, against the risk that a discharge routinely overruns and
 * the overage gets charged on most trips — which would turn the one-price
 * promise into a surprise bill, the exact thing the price sheet says never
 * happens. The operating fix is to dispatch on the facility's call rather than
 * the scheduled time, so the 20 minutes is a buffer that is rarely spent.
 */
/**
 * RECOVERY PRICES HELD AT LAUNCH, Phil 2026-10-14.
 *
 * Bands are the published card (135/149/169/195/225/259). A higher ladder
 * (145/170/190/220/255/295) was drafted and NOT taken: Phil chose to launch at
 * today's prices and review about 90 days after go-live, on evidence (trips
 * completed, facility feedback, on-time, trips turned away). Do not raise
 * without a decision. Driver share is capped at 55% (PAY_04).
 *
 * BASE RAISED on that decision, Phil 2026-12-03: the entry band only,
 * $129 -> $135; the rest of the ladder is unchanged. A progressive path
 * toward ~$185 was named for later and NOT taken — change the numbers here
 * only on a decision, as before.
 *
 * No per-person charge on Recovery either (Phil, 2026-10-14): the patient's
 * companion rides home with them, and a $15 line on a discharge day is the
 * wrong note. Tassy Escort (+$45) is a different product and is unchanged.
 */
export const RECOVERY: Card = {
  label: 'Tassy Recovery',
  bands: [
    { upToMiles: 3, cents: 13500 },
    { upToMiles: 7, cents: 14900 },
    { upToMiles: 12, cents: 16900 },
    { upToMiles: 17, cents: 19500 },
    { upToMiles: 22, cents: 22500 },
    { upToMiles: 30, cents: 25900 },
  ],
  waitIncludedMin: 20,
  waitOverage: 3500,
  perExtra: 0,
  returnFactor: 1,
  returnFloor: 0,
};

/**
 * TASSY CARE, TREATMENT DAY — proposed 2026-10-16, Phil: "go".
 *
 * A flat, all-in ROUND TRIP for recurring treatment visits (infusion, radiation,
 * dialysis, therapy). It is a variant of Care, not a new service line: same
 * driver pay model, same dispatch, same ops queue row (service_line stays
 * 'care'), priced from its own card. The customer picks it with one yes/no on
 * the Care form; nothing about WHY they ride is asked or stored.
 *
 * WHY NOT RECOVERY. Recovery assumes the driver waits about 20 minutes and
 * brings the patient home. An infusion is two to eight hours, so the driver is
 * released and the return leg is dispatched when the patient calls. That is the
 * model Charlotte and Baltimore competitors both sell ("call when ready").
 *
 * THE PRICE. Two Care legs plus about $11: the $11 pays for a pre-ride wipe-down
 * (about five minutes of driver time plus supplies) and a late-model SUV. The
 * ladder is Care's own, doubled, then lifted: 98/118/148/178/218/258 -> 109/129/
 * 159/189/229/269. Estimated contribution 27-30% against a 25% floor and a 30%
 * target (docs: margin-targets-by-line). The model is back-solved and insurance
 * and dispatch per leg are still unverified. Phil said he will adjust the price
 * later: change the numbers HERE, regenerate nothing else, and the form, the
 * chemo page and the server all follow because every one of them reads this card.
 *
 * `returnFactor: 1` — the band IS the round trip, exactly like Recovery, so
 * ticking "return trip" can never double it. No per-person charge: a companion
 * rides free. The standing ride plan (15% off, 8+ legs a month) is still sold
 * on the phone; it is not wired into the estimator.
 *
 * CLAIMS. The ride standard is stated as PRACTICES (wipe-down, mask, sick-driver
 * rule). Never copy "sterile", "prevents infection" or "safe for the
 * immunocompromised" onto any surface: the insurer and counsel have not cleared
 * health-protection wording.
 *
 * NO WAIT CHARGE (Phil, 2026-11-20). /pricing and the chemotherapy page
 * promise "no wait charges however long the day runs" — a Treatment Day can
 * run two to eight hours, and the driver is released and re-dispatched, so
 * there is no waiting driver to charge for. This card used to carry a
 * $20/30-min wait overage that contradicted the published promise; Phil ruled
 * the published page authoritative. `waitOverage` stays a field — every card
 * carries it and /api/price-list publishes it — so ZERO, not absence, is how
 * the promise is kept in the one price list, and no surface can quote or
 * charge a Treatment Day wait fee from this card again.
 */
export const TREATMENT_DAY: Card = {
  label: 'Tassy Care · Treatment Day',
  bands: [
    { upToMiles: 3, cents: 10900 },
    { upToMiles: 7, cents: 12900 },
    { upToMiles: 12, cents: 15900 },
    { upToMiles: 17, cents: 18900 },
    { upToMiles: 22, cents: 22900 },
    { upToMiles: 30, cents: 26900 },
  ],
  waitIncludedMin: 0,
  waitOverage: 0,
  perExtra: 0,
  returnFactor: 1,
  returnFloor: 0,
};

/** Treatment Day exists on Tassy Care, ambulatory only. Wheelchair is quoted on its own card. */
export function treatmentDayAvailable(serviceLine: string, mobility?: string | null): boolean {
  return serviceLine === 'care' && mobility !== 'wheelchair';
}

/**
 * Tassy Concierge — premium, one way, nothing medical.
 * Airport, golf, dinner, events, collecting a client from their hotel.
 *
 * Entry lowered from $79 to $69 (Phil, 2026-09-24) and the ladder re-spaced so
 * the steps stay even — a $69 entry against an unchanged $99 second rung would
 * have been a 43% jump off the floor. Still the highest-contribution per-ride
 * line in the business at 41-50% margin and $40-57 per driver hour, and the
 * cheaper entry buys volume in the evenings and weekends where the demand
 * demonstrably is.
 *
 * Round trip is TWO reserved legs at full price — the driver is released in
 * between. A customer who needs the driver to wait is buying Recovery.
 */
/**
 * CONCIERGE short bands lifted 2026-09-30.
 *
 * CLT airport is the job, and Charlotte black car prices it at $80+ sedan, $95+
 * SUV one way. Tassy quoted $69 under 3 miles and $89 under 7 -- in a full-size
 * Expedition -- undercutting the market floor in a bigger vehicle. Lifted to
 * $89/$99 so the entry rungs meet the market. Everything past 7 miles was
 * already competitive and is untouched.
 *
 * "No surge, ever" is the differentiator. It is worth money; do not also discount.
 * The hourly product for airport standby is CONCIERGE_HOURLY below.
 */
export const CONCIERGE: Card = {
  label: 'Tassy Concierge',
  bands: [
    { upToMiles: 3, cents: 8900 },
    { upToMiles: 7, cents: 9900 },
    { upToMiles: 12, cents: 10900 },
    { upToMiles: 17, cents: 12900 },
    { upToMiles: 22, cents: 15500 },
    { upToMiles: 30, cents: 18500 },
  ],
  waitIncludedMin: 0,
  waitOverage: 3500,
  // Phil 2026-10-14: no per-person charge on Concierge. The car is a black
  // sedan or black SUV and the card price covers everyone who fits in it, the
  // way a black fare does elsewhere. Nobody should be billed $15 for a spouse
  // or a child on the way to dinner. Up to 6 riders; larger groups call us.
  perExtra: 0,
  returnFactor: 2,
  returnFloor: 0,
};

/**
 * CLT AIRPORT FLAT BANDS — Concierge only (spec: Claude,
 * concierge-airport-flat-price-spec-2026-12-21, confirmed 2026-12-22; Phil
 * approved Option B 2026-12-22).
 *
 * A Concierge trip with one end at the CLT terminal prices FLAT off these
 * bands instead of the ladder above: no weekend, holiday or after-hours
 * charge, ever — flat means flat, the same treatment the hotel zones get.
 * Only the middle of the ladder moves: the 0–3 rung stays at the ladder's
 * $89 (the airport-area hotel prices live there, and a two-mile ride must
 * not cost what a twelve-mile one does), and past 17 miles the airport
 * price IS the ladder ($155 / $185), so only four rungs are stated here.
 * lib/airport-price.ts holds the rules that read this table — when a trip
 * counts as an airport trip, the Uptown rule, and the precedence against
 * the hotel zones. The ladder itself is unchanged: a non-airport Concierge
 * trip prices exactly as it did before.
 *
 * REVERT RULE (part of the approval): review at 60 days or 15 airport
 * bookings, whichever comes first. Revert if airport bookings drop by more
 * than a third against the 60 days before, or if inquiries cite price.
 * Reverting is a data change here, nothing else.
 */
export const AIRPORT_BANDS: Band[] = [
  { upToMiles: 3, cents: 8900 },
  { upToMiles: 7, cents: 10900 },
  { upToMiles: 12, cents: 12500 },
  { upToMiles: 17, cents: 14500 },
];

/**
 * Winnie Ride — dedicated pet transport, owner NOT in the car.
 *
 * Uber Pet is not the competitor: that is a $3-5 surcharge for bringing your
 * dog along WITH you. This is the trip you cannot take — the vet appointment on
 * a workday, the groomer, the boarding drop-off.
 *
 * ⚠️ MARGIN NOTE: at 35% and about $24 per driver hour this is the thinnest
 * line in the business, which is why a partner operates it and why it should be
 * the LAST service to receive a scarce driver hour. Settle the partner split as
 * a FLAT per-trip platform fee ($8-10), never a percentage: an 80/20 split
 * leaves the operator at roughly 18% on a short trip and will not hold.
 */
/**
 * REPRICED 2026-09-30 — Winnie was half the market.
 *
 * The one direct Charlotte comparable, VIP Pet Transport, charges $95 FLAT for a
 * one-way direct pickup and drop-off. Winnie's LONGEST ride -- 25 miles -- was
 * $89. The card's own note called Winnie "the thinnest line, 39.5% left to
 * Tassy" and suggested handing it to a partner for $8-10 a trip. That was never
 * a margin problem. It was a price problem wearing a margin costume: same car,
 * same driver, same 45% split, $20 less on the ticket.
 *
 * At $49 Tassy netted $16.23 a trip. At $69 it nets $26.65 -- +64% on identical
 * work. The card now sits under the $95 comp on short hops, where the trip
 * genuinely is shorter, and above it past 15 miles where it genuinely is not.
 *
 * Launch plan (Phil): 5% off the first month, then the rate holds -- meet the
 * market, do not undercut it. See WINNIE_LAUNCH_DISCOUNT.
 */
export const WINNIE: Card = {
  label: 'Winnie Ride',
  bands: [
    // TAPERED 2026-09-30 (second pass). The first reprice put this rung at $69
    // on one Charlotte comparable. A fuller read found five published rate
    // sheets clustered far lower at short distance -- Tails On Time (NC) $20,
    // Furrari $25, Lex's $30, The Fetching Post $30, and a Charlotte market
    // average of $30 + $0.60/mi -- so $69 was roughly 2x the field on the band
    // a first-time caller prices you on.
    //
    // Those five are pet SITTERS with a car: no 45% driver split, no dispatch
    // line, no commercial livery. Their cost base is not reachable from here --
    // at $30 Tassy clears $6.33 against a $16.29 break-even. So the entry rung
    // comes down to meet them halfway, not down to match them, and the rungs
    // above hold where that cost structure actually competes.
    { upToMiles: 5, cents: 5900 },
    { upToMiles: 10, cents: 7900 },
    { upToMiles: 15, cents: 8900 },
    { upToMiles: 20, cents: 9900 },
    { upToMiles: 25, cents: 10900 },
  ],
  waitIncludedMin: 15,
  waitOverage: 2500,
  // The driver waits with the animal and brings it back, so the second leg is
  // discounted 10%. 1.8 x $59 = $106.20.
  returnFactor: 1.8,
  // The floor tracks the ENTRY band's round trip and has to move every time
  // that band does. Left at $124 after the entry rung came down to $59, a
  // five-mile round trip would have been charged $124 for a journey the card
  // prices at $106 -- the same class of error as a floor left too low, just
  // pointing the other way.
  returnFloor: 10600,
  perExtra: 1500,
};

/**
 * Launch offer, Phil 2026-09-30: 5% off a new customer's first month, then the
 * rate holds. Deliberately small -- a deep introductory discount teaches a pet
 * owner to wait for the next one, and it would undo the repricing above.
 */
export const WINNIE_LAUNCH_DISCOUNT = {
  pct: 0.05,
  months: 1,
  label: '5% off your first month',
} as const;

/** Which card prices which service line. Absence here means "a person quotes it". */
const CARD_FOR_LINE: Partial<Record<ServiceLine, Card>> = {
  care: CARE,
  recovery: RECOVERY,
  concierge: CONCIERGE,
  winnie: WINNIE,
  // Legacy alias — rows written before 2026-09-26 still price correctly.
  pet: WINNIE,
};

/**
 * Lines a person quotes, with the reason the customer is told.
 *
 * `scholar` is a semester commitment priced on the route — how many children,
 * how many STOPS, how far. Stop count is what drives the cost, so a per-ride
 * price would misrepresent the product and undercut the only deal worth
 * signing. `wellness` and `guardian` are retired but still resolve so old rows
 * in the ops queue keep rendering.
 */
const QUOTE_ONLY_MESSAGE: Partial<Record<ServiceLine, string>> = {
  scholar:
    'Tassy Scholar is priced per route for the school year, not per ride — how many children, how many stops, how far. Send the request and we will quote yours.',
  wellness:
    'Send the request and a dispatcher will call you back with a price.',
  guardian:
    'Tassy Guardian is quoted individually. Send the request and a dispatcher will call you back with a price.',
};

/** Shown when a wheelchair request still falls through to a person (no card for the line). */
const WAV_MESSAGE = `${WAV_PARTNER_LINE} A dispatcher quotes your route: send the request and you will have a price before anything is booked. ${CONFIRMATION_PROMISE}`;

/**
 * TASSY CARE WAV — wheelchair rides in ramp-equipped partner vehicles.
 *
 * Tassy owns no WAV: the rides are run in vehicles owned by partners in our partner network
 * (first partner agreed 60 / 35 / 5). The card is published. What a WAV policy costs is still
 * unknown and has to come out of Tassy's 40%.
 *
 * Anchored to the North Carolina private-pay market: $65-110 base, $3.00-5.50
 * per mile, against a $88 national average base. The card below tracks the
 * middle of that range and mirrors Care's band structure so the two read as one
 * price list rather than two products.
 *
 * The `care_wav` pay_rates row is the partner's share. Its live value needs a read-back: see
 * docs/proposed-migrations/WAV_01_care_wav_partner_60.sql.
 *
 * The prize this unlocks is not private pay. VA non-emergent WHEELCHAIR
 * transport is a 100% SDVOSB set-aside under 38 U.S.C. 8127(d) -- competitors
 * without Phil's certification are barred from bidding. No WAV, no bid.
 */
export const CARE_WAV: Card = {
  label: 'Tassy Care WAV',
  // REPRICED 2026-10-02 by Phil, from 119/139/169/199/229/269 on 0-3/7/12/17/22/30.
  //
  // THE SEPT 30 RAISE COMPARED TWO DIFFERENT THINGS. It anchored this card to
  // Capitol Transportation's published NC schedule -- $120 for 0-5 mi, $140
  // (5-10), $160 (10-15), $180 (15-20) -- and concluded $119 for 0-3 mi sat
  // "at or just under Capitol". It did not. Capitol gives FIVE miles for $120;
  // the card gave THREE for $119 and then jumped to $139. At 4 miles, an
  // ordinary Charlotte medical run, Tassy was 16% OVER Capitol, not under it.
  //
  // Checked again 2026-10-02 against what Charlotte actually publishes:
  //   Medical Transportation of America (Charlotte, private pay)
  //       wheelchair $100 one way INCLUDING THE FIRST 3 MILES, $180 round trip,
  //       +$15 after 7pm, +$30 Sundays and holidays
  //   Capitol Transportation (NC)   $120 / $140 / $160 / $180, then $9/mi
  //   Published NC private-pay range  $65-110 base + $3.00-5.50/mi
  //       (national average base $88)
  // Against the nearest real comparison the card was 19% high one way AND 19%
  // high round trip, and above the top of the published NC band.
  //
  // THE OTHER HALF OF THE SEPT 30 ERROR, worth naming so it is not repeated:
  // it justified the raise with the VA set-aside -- non-emergent wheelchair
  // transport is 100% SDVOSB under 38 U.S.C. 8127(d), awarded firm-fixed-price.
  // True, and irrelevant here. A VA bid is a sealed number priced against a
  // government estimate. THE PUBLIC RETAIL CARD IS NOT THE VA BID. Pricing this
  // card to win facility and private-pay work costs nothing on that contract.
  // The wrong number was raised to protect the right one.
  //
  // Entry rung set at $95 rather than $99: Phil's call, a deliberate step under
  // MTA's $100, and it buys a FIVE mile band against their three. We still do
  // not surcharge nights, weekends or holidays, so on the trips that actually
  // happen the gap is wider than the headline.
  //
  // REPRICED 2026-10-23 by Phil: the two shortest rungs, 95 -> 109 (0-5 mi) and
  // 125 -> 129 (6-10 mi). The upper rungs (155 / 185 / 225) are unchanged. The
  // 0-5 mile rung was the one sitting under the middle of the NC private-pay
  // range ($65-110 base, $3.00-5.50/mi), and it is the rung most medical runs use.
  // Against the Charlotte comparisons above it is still BELOW Capitol on both rungs
  // ($109 vs $120 for 0-5 mi, $129 vs $140 for 5-10 mi) and a step over MTA's $100
  // first-3-miles base, while giving five miles to their three.
  //
  // The 2026-10-02 note above argued for a deliberately low entry rung. This
  // is a conscious reversal of that choice for the short rungs, made on the
  // market-midpoint reasoning, not a correction of an error.
  bands: [
    { upToMiles: 5, cents: 10900 },
    { upToMiles: 10, cents: 12900 },
    { upToMiles: 15, cents: 15500 },
    { upToMiles: 20, cents: 18500 },
    { upToMiles: 30, cents: 22500 },
  ],
  waitIncludedMin: 20,
  waitOverage: 3000,
  perExtra: 0,
  returnFactor: 1.8,
  // Was $180 at the entry rung, matching MTA's published round trip, where 1.8 x $95
  // alone gave $171. SINCE 2026-10-23 THIS NO LONGER BINDS: 1.8 x $109 is $196, above
  // $180, so every rung now clears the floor on the factor ($109 -> $196, $129 -> $232,
  // $155 -> $279, $185 -> $333, $225 -> $405). It is kept as a guard rather than
  // removed, so a later cut to the entry rung cannot undercut a $180 round trip.
  // Moved WITH the card every time the entry band moves -- a floor left at 21400
  // would exceed the 11-15 mile round trip.
  returnFloor: 18000,
};

/**
 * The card a request should be priced on, or null when a person quotes it.
 *
 * WHEELCHAIR IS THE ONE PLACE THE PASSENGER, NOT THE SERVICE LINE, DECIDES.
 * Someone who picks Tassy Care or Tassy Recovery and then says wheelchair needs
 * a ramp-equipped vehicle with securement. Quoting them
 * the ambulatory price is a promise the operation cannot keep -- a sedan cannot
 * carry that passenger at any price.
 *
 * CHANGED 2026-09-30: this used to return null for care + wheelchair, sending
 * every such request to a phone call. It now prices on CARE_WAV, and it covers
 * RECOVERY too, which it never did -- a post-procedure wheelchair passenger was
 * being quoted the ambulatory Recovery rate, which is the exact error the
 * comment above warns about, on the line where the passenger is least able to
 * absorb it.
 *
 * Tassy's model is partner-supplied wheelchair vehicles. See CARE_WAV for the market anchoring.
 */
export function cardFor(serviceLine: ServiceLine, mobility?: string | null): Card | null {
  // EVERY passenger line, not just Care. mobilityOptionsFor() offers Wheelchair
  // on Care, Recovery AND Concierge -- so a wheelchair user booking an airport
  // run was being quoted the ambulatory SUV rate, the same broken promise the
  // note above describes. Pet lines never reach here; isPetLine gets a different
  // option set, and a `mobility=wheelchair` pet request is already rejected
  // upstream rather than dispatched as a wheelchair job for a dog.
  if (mobility === 'wheelchair' && !isPetLine(serviceLine)) {
    return CARE_WAV;
  }
  return CARD_FOR_LINE[serviceLine] ?? null;
}

/**
 * Recovery with a wheelchair passenger is ALWAYS a round trip. Recovery means the driver waits
 * and brings the patient home, but the wheelchair switch moves the price onto the Care WAV card,
 * whose bands are one way until "return trip" is ticked - so an unticked box priced the
 * whole job at the one-way WAV rate ($109) and the return leg was never charged.
 */
export function roundTripForced(serviceLine: ServiceLine, mobility?: string | null): boolean {
  return serviceLine === 'recovery' && mobility === 'wheelchair';
}

/** True when this request is quoted by a person rather than by the table. */
export function isQuoteOnly(serviceLine: ServiceLine, mobility?: string | null): boolean {
  return cardFor(serviceLine, mobility) === null;
}

function quoteOnlyMessage(serviceLine: ServiceLine, mobility?: string | null): string {
  // Retained for any wheelchair request that still falls through to a person --
  // a line without a WAV card, or a distance past the last rung.
  if (mobility === 'wheelchair') return WAV_MESSAGE;
  return (
    QUOTE_ONLY_MESSAGE[serviceLine] ??
    'Send the request and a dispatcher will call you back with a price.'
  );
}

/**
 * Surcharges, in cents. Benchmarked against a Charlotte NEMT operator publishing
 * $120 weekday / $150 weekend / +$45 after hours — both of these sit under it.
 */
export const SURCHARGES = {
  afterHours: 2500,
  weekend: 2000,
  /**
   * Added 2026-10-14. A flat charge on six major holidays, IN PLACE OF the
   * weekend charge (a holiday that lands on a Saturday is charged once, at the
   * holiday rate). After hours still stacks. Local operators publish it:
   * Charlotte Metro Transportation $175 holiday vs $120 weekday ($55 more) and
   * Medical Transportation of America +$30 on Sundays and holidays; the
   * national template page shows +50% to +100%. $45 sits in the local range
   * and matches the escort price, so the pricing page stays one flat list.
   */
  holiday: 4500,
} as const;

/** Day of month of the nth `weekday` (0 = Sun) in a month; n = -1 means the last. */
function nthWeekdayOfMonth(year: number, month: number, weekday: number, n: number): number {
  if (n > 0) {
    const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    return 1 + ((weekday - firstDow + 7) % 7) + (n - 1) * 7;
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lastDow = new Date(Date.UTC(year, month - 1, lastDay)).getUTCDay();
  return lastDay - ((lastDow - weekday + 7) % 7);
}

/**
 * The holiday this local calendar date falls on, or null. Six days only:
 * New Year's Day, Memorial Day, Independence Day, Labor Day, Thanksgiving and
 * Christmas Day. The actual date is used, not the "observed" Friday or Monday.
 * Extending the list is a pricing decision, not a code fix.
 */
export function holidayName(year: number, month: number, day: number): string | null {
  if (month === 1 && day === 1) return "New Year's Day";
  if (month === 5 && day === nthWeekdayOfMonth(year, 5, 1, -1)) return 'Memorial Day';
  if (month === 7 && day === 4) return 'Independence Day';
  if (month === 9 && day === nthWeekdayOfMonth(year, 9, 1, 1)) return 'Labor Day';
  if (month === 11 && day === nthWeekdayOfMonth(year, 11, 4, 4)) return 'Thanksgiving Day';
  if (month === 12 && day === 25) return 'Christmas Day';
  return null;
}

/** Before this hour, or at/after the evening one, counts as after hours. */
const DAY_STARTS_HOUR = 6;
const DAY_ENDS_HOUR = 20;

/**
 * Standing Ride Plan — the recurring product. Data only; not wired into the
 * estimator until the booking flow can take a recurring schedule.
 *
 * 15% off every leg, minimum 8 legs a month, each ride billed after the ride
 * (no monthly billing run exists yet), same driver at the
 * same time. It sells the ROUTE, not a discount: it gives Tassy a predictable
 * midday slot and gives the customer the thing a national competitor charges
 * $10-20 a trip extra for — the same driver every time.
 */
export const STANDING_RIDE_PLAN = {
  discount: 0.15,
  minLegsPerMonth: 8,
  lines: ['care', 'recovery'] as const,
} as const;

/** Prepaid ride pack, and the Winnie recurring plans. Data only. */
export const CARE_PACK_10 = { rides: 10, discount: 0.1, validMonths: 12 } as const;
/**
 * CONCIERGE HOURLY — airport standby, events, an evening held open.
 * Priced by Phil 2026-09-30, and he drives CLT himself, so this is operator
 * knowledge rather than a scrape.
 *
 * The market quotes $120/hr for a business sedan and $150/hr for a first-class
 * SUV, both on a THREE-hour minimum. Phil's read is that the three-hour minimum
 * is the part that loses the booking, because Uber Black holds a car on two --
 * so Tassy matches the sedan rate in a full-size SUV and undercuts on the
 * minimum, which is the term a customer actually feels.
 *
 * $120 x 2 = $240 floor. At the Concierge 35% split the driver takes $84 for two
 * hours, which beats what those hours pay on the distance card, and is why a
 * driver will hold the slot rather than chase pings.
 *
 * NOT wired into the quote engine. The engine prices distance; this is time, and
 * a half-built hourly path that silently returns a distance quote is the kind of
 * silent wrong answer that costs a customer. It is quoted by a person until the
 * hourly flow is built properly.
 */
export const CONCIERGE_HOURLY = {
  centsPerHour: 12000,
  minimumHours: 2,
  vehicle: 'Full-size SUV',
  note: 'Two-hour minimum, not three. No surge, ever.',
} as const;


export const WINNIE_PLANS = [
  { legs: 4, discount: 0.1, label: '4 rides a month' },
  { legs: 8, discount: 0.15, label: '8 rides a month' },
] as const;

/**
 * ── PUBLISHED RATE TABLE HELPERS ─────────────────────────────────────────────
 *
 * /pricing used to carry its own hand-typed copies of every band. On
 * 2026-09-30 Winnie was repriced here and the page went on quoting $49 for a
 * ride the engine charged $69 at -- two sources of truth, and the customer-
 * facing one was the wrong one. These exist so the page can be DERIVED from the
 * cards. Never hand-type a fare into a page again.
 */

/** "Up to 5 miles" for the first rung, "6 – 10 miles" after that. */
export function bandLabel(bands: readonly Band[], i: number): string {
  if (i === 0) return `Up to ${bands[0].upToMiles} miles`;
  return `${bands[i - 1].upToMiles + 1} – ${bands[i].upToMiles} miles`;
}

/** "Over 30 miles" — the rung past the card, where a person quotes it. */
export function overBandLabel(bands: readonly Band[]): string {
  return `Over ${bands[bands.length - 1].upToMiles} miles`;
}

/**
 * What the return leg costs, by the card's own rule.
 * The floor matters: on Winnie 1.8 x $69 = $124.20 and the floor is $124, so
 * the two agree — but a floor left behind after a reprice is how a round trip
 * ends up cheaper than the one-way it contains.
 */
export function roundTripCents(card: Card, oneWayCents: number): number {
  return Math.max(Math.round(oneWayCents * card.returnFactor), card.returnFloor);
}

/** Whole dollars, the way every published table shows them. */
export function dollars(cents: number): string {
  return `$${Math.round(cents / 100)}`;
}

export type Surcharge = { label: string; cents: number };

export type Quote = {
  kind: 'estimate';
  lowCents: number;
  highCents: number;
  miles: number;
  surcharges: Surcharge[];
  /** True when the trip landed in the cheapest rung — drives "from" copy. */
  entryBand: boolean;
  waitIncludedMin: number;
  /** Card label, so the panel can name which card it used. */
  cardLabel: string;
  /** True when the price already covers both legs (Recovery, or a return). */
  roundTrip: boolean;
  /**
   * FALSE when the distance came from ZIP centroids rather than picked
   * addresses. The panel must say so — a ZIP-derived price is a good estimate
   * and a bad promise, and the difference belongs on screen.
   */
  exact: boolean;
  /** "Charlotte, NC to Matthews, NC" when measured from ZIPs, else null. */
  measuredFrom: string | null;
  /**
   * TRUE when `miles` is Google's real driving distance, FALSE when it is a
   * straight line stretched by a factor.
   *
   * The panel uses this to choose between "11.1 miles" and "about 10.6 miles".
   * That distinction is not pedantry: a customer who checks our number against
   * Google Maps and finds it short concludes the price is wrong too.
   */
  distanceMeasured: boolean;
    /** $45 when a Tassy Escort was asked for, 0 otherwise. Already in the total. */
  escortCents: number;
  /**
   * The stop fee for the OUTBOUND leg's stop (lib/stops.ts), 0 when that leg
   * has no stop. Already in the total, and kept as its own component — the
   * panel prints it as its own line and the stored record keeps it separate,
   * never blended into the band price.
   */
  stopFeeCents: number;
  /** The stop fee for the RETURN leg's stop, 0 when it has none. Already in the total. */
  returnStopFeeCents: number;
  /**
   * The rung the measured distance landed in: over `bandOverMiles`, up to `bandUpToMiles`.
   * Null when the distance is a range across rungs. A rung's ceiling is exact (12.0 miles is
   * the 12-mile price, 12.2 is the next rung), and the panel says so when a trip is just over
   * one, so the price does not read as a mistake (Muse F16, 2026-11-13).
   */
  bandOverMiles?: number | null;
  bandUpToMiles?: number | null;
  /**
   * Set only on a hotel zone price (lib/hotel-price.ts). The panel prints this instead of a
   * mileage, because a fixed hotel price is not worked out from the route.
   */
  flatLabel?: string;
};

export type QuoteOnly = {
  kind: 'quote-only';
  reason: 'beyond-bands' | 'quoted-line' | 'wheelchair' | 'unlocated';
  miles: number | null;
  message: string;
};

export type QuoteResult = Quote | QuoteOnly;

/** Great-circle miles between two points. */
export function haversineMiles(a: LatLng, b: LatLng): number {
  const R = 3958.7613; // mean Earth radius, miles
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The rung a distance falls in, or null when it is past the end of the card. */
export function bandFor(card: Card, miles: number): Band | null {
  return card.bands.find((b) => miles <= b.upToMiles) ?? null;
}

/** Which surcharges a Charlotte-local pickup time attracts. */
export function surchargesFor(
  requestedAt: string | null | undefined,
  serviceLine?: ServiceLine | null,
): Surcharge[] {
  const when = parseLocalDateTime(requestedAt);
  if (!when) return [];

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: OPERATING_TIME_ZONE,
    hour12: false,
    hour: '2-digit',
    weekday: 'short',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(when);

  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 12) % 24;
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? 0);
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? 0);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? 0);

  const out: Surcharge[] = [];
  // Concierge carries no separate early or late charge (Phil, 2026-10-14): the
  // airport run is the job, and a 4:40 AM trip should cost what the card says.
  // Recovery's waiver is early-side only (Phil, 2026-12-03): a surgery day
  // starts before 6 AM, so the before-6 AM charge is never charged on
  // Recovery. The evening charge is unchanged — a Recovery pickup at or
  // after 8 PM still carries it, like every line except Concierge. Weekend
  // and holiday charges still apply to Recovery.
  const beforeDayStarts = hour < DAY_STARTS_HOUR;
  const afterDayEnds = hour >= DAY_ENDS_HOUR;
  const recoveryEarlyWaived = serviceLine === 'recovery' && beforeDayStarts;
  if (serviceLine !== 'concierge' && !recoveryEarlyWaived && (beforeDayStarts || afterDayEnds)) {
    out.push({ label: 'After hours', cents: SURCHARGES.afterHours });
  }
  // A listed holiday replaces the weekend charge; it is never charged on top.
  if (holidayName(year, month, day)) {
    out.push({ label: 'Holiday', cents: SURCHARGES.holiday });
  } else if (weekday === 'Sat' || weekday === 'Sun') {
    out.push({ label: 'Weekend', cents: SURCHARGES.weekend });
  }
  return out;
}

export type QuoteInput = {
  serviceLine: ServiceLine;
  /** Coordinates from a PICKED Google place, when there are any. */
  pickup?: { lat?: number | null; lng?: number | null } | null;
  dropoff?: { lat?: number | null; lng?: number | null } | null;
  /** The raw text in the two address fields. Used for the ZIP fallback. */
  pickupAddress?: string | null;
  dropoffAddress?: string | null;
  requestedAt?: string | null;
  passengers?: number | null;
  /**
   * Tassy Care only: the patient is a minor riding with the required named
   * adult (lib/care-intake.ts `isAccompaniedMinor`, derived from the care
   * intake by both the form and the server). That adult is a safety
   * requirement, not a chosen extra, so they are not counted toward
   * perExtra (Phil, 2026-11-19). Ignored on every other line.
   */
  accompaniedMinor?: boolean | null;
  returnTrip?: boolean | null;
  /** Switches Tassy Care to a WAV quote when it is `wheelchair`. */
  mobility?: string | null;
  /**
   * REAL driving miles from Google's Routes API, when we have them.
   *
   * Supplied by /api/distance in the browser and by the Routes call in
   * app/api/trip-request/route.ts on the server. When this is a finite
   * positive number it wins outright: it selects the band, it is the number
   * printed on screen, and the estimate collapses to a single price because
   * there is no longer anything to be uncertain about.
   *
   * Undefined and null are ordinary states — no key, Google slow, a ZIP-only
   * address. The straight-line fallback covers them.
   */
  roadMiles?: number | null;
  /**
   * A stop on the OUTBOUND leg (pickup -> stop -> destination), priced by
   * lib/stops.ts: the leg's band is chosen on the route THROUGH the stop and
   * the flat stop fee is added once for the leg. `stop` is the picked place,
   * `stopAddress` its raw text (ZIP fallback, like the two ends). When
   * roadMiles is supplied it must already be the through-stop route miles —
   * the form and the server both measure it that way (lib/road-distance.ts
   * roadDistanceVia).
   */
  stop?: { lat?: number | null; lng?: number | null } | null;
  stopAddress?: string | null;
  /**
   * A stop on the RETURN leg of a round trip (destination -> stop -> pickup).
   * Trips are asymmetric (Phil, 2026-11-19): the ride there is usually
   * direct, the pharmacy stop belongs on the way home. Ignored when the trip
   * is not a round trip. `returnRoadMiles` is the measured return route:
   * through the return stop when it has one, or the direct way back when
   * only the outbound leg has a stop (the return does not retrace the
   * detour). Without any stop the return leg mirrors the outbound miles
   * exactly, as it always has.
   */
  returnStop?: { lat?: number | null; lng?: number | null } | null;
  returnStopAddress?: string | null;
  returnRoadMiles?: number | null;
  /**
   * Tassy Escort — the driver goes inside and walks them out. Recovery only;
   * silently ignored on every other line so a stale query string cannot add
   * $45 to a pet ride.
   */
  escort?: boolean | null;
  /**
   * Tassy Care, Treatment Day — a flat round trip from TREATMENT_DAY. Ignored on
   * every line but ambulatory Care, so a stale query string cannot reprice a
   * Recovery, Concierge or pet ride.
   */
  treatmentDay?: boolean | null;
};

/**
 * The estimate, a "we will quote this" answer, or null when there is nothing to
 * measure at all.
 *
 * Three distinct outcomes, and keeping them distinct is the whole point:
 *   null          — neither a picked place nor a ZIP we serve. Ask for a ZIP.
 *   'quote-only'  — measurable, but this line or this distance is a phone call.
 *   'estimate'    — a price the business will stand behind.
 *
 * DISTANCE COMES FROM WHICHEVER SOURCE IS BETTER. A picked Google place gives
 * exact coordinates. Failing that — no Maps key, an address typed rather than
 * picked, Places down — the ZIP in the typed address gives a centroid, and the
 * result is flagged `exact: false` so the panel can label it honestly. A good
 * estimate beats a blank panel; an unlabelled one does not.
 */
export function estimateTrip(input: QuoteInput): QuoteResult | null {
  // The line-level answer comes first: a parent picking Scholar should learn how
  // it is priced immediately, not after filling in two addresses.
  if (isQuoteOnly(input.serviceLine, input.mobility)) {
    return {
      kind: 'quote-only',
      reason: input.serviceLine === 'care' ? 'wheelchair' : 'quoted-line',
      miles: null,
      message: quoteOnlyMessage(input.serviceLine, input.mobility),
    };
  }

  const from = resolvePoint(input.pickup, input.pickupAddress);
  const to = resolvePoint(input.dropoff, input.dropoffAddress);
  if (!from || !to) return null;

  const card =
    input.treatmentDay && treatmentDayAvailable(input.serviceLine, input.mobility)
      ? TREATMENT_DAY
      : cardFor(input.serviceLine, input.mobility);
  if (!card) return null;

  // Recovery is already a round trip, so ticking the box must not double it. A wheelchair
  // Recovery is forced to one (see roundTripForced), whatever the box says; the form and the
  // server both come through here, so the price on screen is the price that is stored.
  const returnTrip = Boolean(input.returnTrip) || roundTripForced(input.serviceLine, input.mobility);

  // ── Stops (lib/stops.ts; Phil, 2026-11-19). Each leg prices on its own
  // route: the band for that leg's driving miles THROUGH its stop, plus the
  // flat stop fee for each leg that has one. A stop address that cannot be
  // placed at all (no picked point, no ZIP we serve) is a conversation, not
  // a silently direct price — the same honesty as an unplaceable pickup.
  const stopsOn = stopAvailable(input.serviceLine);
  const outStopGiven = stopsOn && Boolean(input.stopAddress?.trim());
  const outStop = outStopGiven ? resolvePoint(input.stop, input.stopAddress) : null;
  const retStopGiven = stopsOn && returnTrip && Boolean(input.returnStopAddress?.trim());
  const retStop = retStopGiven ? resolvePoint(input.returnStop, input.returnStopAddress) : null;
  if ((outStopGiven && !outStop) || (retStopGiven && !retStop)) {
    return {
      kind: 'quote-only',
      reason: 'unlocated',
      miles: null,
      message: `We could not place that stop on the map. Send the request and a dispatcher will price the trip with your stop included. ${CONFIRMATION_PROMISE}`,
    };
  }
  const stopFeeCents = outStop ? STOP_FEE_CENTS : 0;
  const returnStopFeeCents = retStop ? STOP_FEE_CENTS : 0;

  // A measured road distance ends the guessing. Both ends of the range become
  // the same number, so the panel prints one price instead of a spread, and the
  // mileage on screen is the mileage the customer's own phone will show.
  const measured =
    typeof input.roadMiles === 'number' && Number.isFinite(input.roadMiles) && input.roadMiles > 0
      ? input.roadMiles
      : null;
  const measuredReturn =
    typeof input.returnRoadMiles === 'number' &&
    Number.isFinite(input.returnRoadMiles) &&
    input.returnRoadMiles > 0
      ? input.returnRoadMiles
      : null;

  /** One leg's distance range: measured wins outright; else the straight line through the leg's stop, stretched by the road factors. */
  const legMiles = (
    a: LatLng,
    b: LatLng,
    via: LatLng | null,
    legMeasured: number | null,
  ): { low: number; mid: number; high: number } | null => {
    if (legMeasured !== null) return { low: legMeasured, mid: legMeasured, high: legMeasured };
    const straight = via ? haversineMiles(a, via) + haversineMiles(via, b) : haversineMiles(a, b);
    if (!Number.isFinite(straight)) return null;
    return { low: straight * ROAD_FACTOR_LOW, mid: straight * ROAD_FACTOR_MID, high: straight * ROAD_FACTOR_HIGH };
  };

  const out = legMiles(from.point, to.point, outStop?.point ?? null, measured);
  if (!out) return null;
  // The return leg's distance, in order: its own measured route when the
  // caller measured one (through its stop, or direct when only the way
  // there has a stop); the straight line through its stop; the straight
  // DIRECT line back when the way there detoured but the way back does not
  // (the return does not retrace the outbound stop); and only when neither
  // leg has a stop, the outbound leg itself — the way back mirrors the way
  // there, exactly as it always has.
  const ret = !returnTrip
    ? null
    : retStop
      ? legMiles(to.point, from.point, retStop.point, measuredReturn)
      : measuredReturn !== null
        ? legMiles(to.point, from.point, null, measuredReturn)
        : outStop
          ? legMiles(to.point, from.point, null, null)
          : out;
  if (retStop && !ret) return null;

  // Past the last rung. Do NOT extrapolate: the reason the card ends is that
  // beyond it the trip stops being a lookup and starts being a conversation
  // about tolls, driver hours and whether the vehicle comes back empty.
  //
  // THE MIDDLE ESTIMATE OF EACH LEG DECIDES THIS, not the pessimistic one.
  // Uptown to Concord is 25.5 real road miles — comfortably inside the 30-mile
  // rung — but 19.4 straight-line times the p90 factor is 30.1, and judging it
  // on that number turns a priceable trip into "call us". Refusing to quote is
  // the most expensive mistake this function can make; a range that clips at
  // the top rung is the cheap one.
  const midBand = bandFor(card, out.mid);
  const retMidBand = ret ? bandFor(card, ret.mid) : null;
  if (!midBand || (ret !== null && !retMidBand)) {
    return {
      kind: 'quote-only',
      reason: 'beyond-bands',
      miles: Math.round(out.mid * 10) / 10,
      message: `That is a longer trip than our published ${card.label} rates cover. Send the request and a dispatcher will quote it. ${CONFIRMATION_PROMISE}`,
    };
  }

  // Clamped to the card, having already established the trip belongs on it.
  const lowBand = bandFor(card, out.low) ?? card.bands[0]!;
  const highBand = bandFor(card, out.high) ?? card.bands[card.bands.length - 1]!;
  const retLowBand = ret ? (bandFor(card, ret.low) ?? card.bands[0]!) : null;
  const retHighBand = ret ? (bandFor(card, ret.high) ?? card.bands[card.bands.length - 1]!) : null;

  const surcharges = surchargesFor(input.requestedAt, input.serviceLine);
  const surchargeTotal = surcharges.reduce((sum, s) => sum + s.cents, 0);
  // The adult required to ride with a minor Care patient is not an extra
  // passenger (see QuoteInput.accompaniedMinor). Everyone past them still
  // is: child + mother + grandmother is one extra, not two.
  const requiredAdult = input.serviceLine === 'care' && input.accompaniedMinor ? 1 : 0;
  const extras = Math.max(0, (input.passengers ?? 1) - 1 - requiredAdult) * card.perExtra;

  // Charged ONCE, like a surcharge and unlike a fare. The driver walks them out
  // of the building one time; a return leg does not double it.
  const escortCents =
    input.escort && escortAvailable(input.serviceLine) ? ESCORT_CENTS : 0;

  const bothLegs = card.returnFactor === 1 || returnTrip;

  const price = (band: Band, retBand: Band | null) => {
    // Price each leg on its own band, then add what is charged once.
    // Surcharges, extra passengers, the escort and the stop fees do not
    // double on a return trip — the driver is dispatched once, at one hour
    // of the day, and a stop is one stop.
    let legs: number;
    if (!returnTrip || retBand === null) {
      legs = band.cents;
    } else if (card.returnFactor === 1) {
      // The band IS the round trip (Recovery, Treatment Day): it prices the
      // longer of the two legs' routes.
      legs = Math.max(band.cents, retBand.cents);
    } else if (card.returnFactor === 2) {
      legs = band.cents + retBand.cents;
    } else {
      // The 1.8x cards (Winnie, Care WAV): the full band out and the
      // remaining 0.8 back. On equal legs that is exactly
      // Math.round(band x 1.8) — the outbound band is a whole number of
      // cents, so a booking with no stops prices byte-identically to before.
      legs = band.cents + Math.round(retBand.cents * (card.returnFactor - 1));
    }
    return (
      roundTo(Math.max(legs, returnTrip ? card.returnFloor : 0), 100) +
      surchargeTotal +
      extras +
      escortCents +
      stopFeeCents +
      returnStopFeeCents
    );
  };

  // A round trip on Winnie carries a longer wait than a one-way: the driver
  // stays with the animal rather than leaving and coming back for it.
  const waitIncludedMin =
    card === WINNIE && returnTrip ? 20 : card.waitIncludedMin;

  const exact =
    from.exact && to.exact && (outStop === null || outStop.exact) && (retStop === null || retStop.exact);
  const fromPlace = zipPlace(from.zip);
  const toPlace = zipPlace(to.zip);

  return {
    kind: 'estimate',
    lowCents: price(lowBand, retLowBand),
    highCents: price(highBand, retHighBand),
    // The MIDDLE estimate of the outbound leg, not the low one. Printing the
    // optimistic figure is what made the site read 10.6 miles for an
    // 11.1-mile drive.
    miles: Math.round(out.mid * 10) / 10,
    surcharges,
    entryBand:
      lowBand === card.bands[0] &&
      highBand === card.bands[0] &&
      (retLowBand === null || retLowBand === card.bands[0]) &&
      (retHighBand === null || retHighBand === card.bands[0]),
    waitIncludedMin,
    cardLabel: card.label,
    roundTrip: bothLegs,
    exact,
    measuredFrom: exact || !fromPlace || !toPlace ? null : `${fromPlace} to ${toPlace}`,
        distanceMeasured: measured !== null,
    escortCents,
    stopFeeCents,
    returnStopFeeCents,
    bandOverMiles:
      lowBand === highBand && retLowBand === retHighBand
        ? (card.bands[card.bands.indexOf(lowBand) - 1]?.upToMiles ?? 0)
        : null,
    bandUpToMiles: lowBand === highBand && retLowBand === retHighBand ? lowBand.upToMiles : null,
  };
}

/** Round to the nearest `step` cents, so a 1.8x leg reads $89 rather than $88.20. */
function roundTo(cents: number, step: number): number {
  return Math.round(cents / step) * step;
}

export function formatUsd(cents: number): string {
  return `$${Math.round(cents / 100).toLocaleString('en-US')}`;
}

/** "$74–$89", or "$74" when both road estimates landed in the same band. */
export function formatRange(quote: Quote): string {
  return quote.lowCents === quote.highCents
    ? formatUsd(quote.lowCents)
    : `${formatUsd(quote.lowCents)}–${formatUsd(quote.highCents)}`;
}
