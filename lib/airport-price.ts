import {
  AIRPORT_BANDS,
  CONCIERGE,
  bandFor,
  haversineMiles,
  roundTripCents,
  type Band,
  type LatLng,
  type Quote,
} from '@/lib/quote';
import { CLT_TERMINAL, HOTEL_ZONES } from '@/lib/hotel-zones';
import { AIRPORT_PRICING_SNAP_RADIUS_M } from '@/lib/road-distance';

/**
 * CLT airport flat pricing: the rules. The band table is AIRPORT_BANDS in lib/quote.ts.
 *
 * Spec: Claude, concierge-airport-flat-price-spec-2026-12-21, Section 5 as corrected and
 * confirmed 2026-12-22; Phil approved Option B on 2026-12-22. Built to mirror the hotel zone
 * layer (lib/hotel-price.ts) wherever the two overlap.
 *
 * WHAT AN AIRPORT PRICE IS
 *   A Concierge trip (ambulatory) where one end's RAW rider-picked point sits inside the
 *   airport pricing snap circle — AIRPORT_PRICING_SNAP_RADIUS_M (2,600 m) around the CLT
 *   terminal, the same condition pricingPoint() in lib/road-distance.ts uses to snap that
 *   end for measurement — and the other end sits outside it. The price is the AIRPORT_BANDS
 *   price at the same snapped road miles the estimate already uses. It is FLAT: no weekend,
 *   holiday or after-hours charge of any kind. A round trip is double, by the Concierge
 *   card's own rule.
 *
 *   If BOTH ends are inside the snap circle there is no airport price: that is a run across
 *   the airport's own ground, priced on the regular ladder like any other short trip.
 *
 * PRECEDENCE, fixed in code by every caller: hotel zone price first, then this layer, then
 * the regular ladder. This file never looks at the hotel table for PRICING — the one place
 * it reads lib/hotel-zones.ts beyond the terminal point is the Uptown derivation below,
 * which is part of THIS layer. The hotel check's own 2,000 m atTerminal() test is a
 * different circle for a different purpose and is untouched.
 *
 * PURE, like lib/hotel-price.ts: no database, no network, no clock. There is no
 * introductory state to look up, so there is no .server.ts twin — the form and the booking
 * route both call this directly, and the booking route refuses a client price that does
 * not match its own (airportPriceMismatch below).
 */

/** Great-circle metres, reusing the engine's haversine so there is one definition of distance. */
function metersBetween(a: LatLng, b: LatLng): number {
  return haversineMiles(a, b) * 1609.344;
}

function isPoint(p: LatLng | null | undefined): p is LatLng {
  return Boolean(p) && Number.isFinite(p!.lat) && Number.isFinite(p!.lng);
}

/**
 * The flat price for a trip of these snapped road miles, or null past the end of the card
 * (the engine's beyond-bands answer stands there). The four AIRPORT_BANDS rungs cover
 * 0–17 miles; past that the airport price reads the live Concierge ladder, so a ladder
 * change moves the long airport rungs with it.
 */
export function airportBandCents(miles: number): number | null {
  if (!Number.isFinite(miles) || miles < 0) return null;
  const flat = AIRPORT_BANDS.find((b) => miles <= b.upToMiles);
  if (flat) return flat.cents;
  return bandFor(CONCIERGE, miles)?.cents ?? null;
}

/** The full airport ladder as displayed: the flat rungs, then the ladder rungs they join. */
export const AIRPORT_LADDER_BANDS: readonly Band[] = [
  ...AIRPORT_BANDS,
  ...CONCIERGE.bands.filter(
    (b) => b.upToMiles > AIRPORT_BANDS[AIRPORT_BANDS.length - 1]!.upToMiles,
  ),
];

/**
 * True when this RAW picked point is the airport for pricing: inside the snap circle
 * pricingPoint() uses, so the pin a rider happened to pick for the airport's address —
 * the terminal itself (0 m), the parkway pin (~1,110 m), the Josh Birmingham Pkwy pin
 * (~2,408 m) — all count, and a point just past the circle does not.
 */
export function atAirport(point: LatLng | null | undefined): boolean {
  if (!isPoint(point)) return false;
  return metersBetween(point, CLT_TERMINAL) <= AIRPORT_PRICING_SNAP_RADIUS_M;
}

export type AirportDirection = 'to-airport' | 'from-airport';

/**
 * Which end is the airport and which is the trip's other end, when exactly one end is
 * inside the snap circle. Both ends inside (or neither) is not an airport-band trip.
 */
export function airportTripFor(
  pickup: LatLng | null | undefined,
  dropoff: LatLng | null | undefined,
): { direction: AirportDirection; other: LatLng } | null {
  const fromAirport = atAirport(pickup);
  const toAirport = atAirport(dropoff);
  if (fromAirport === toAirport) return null;
  return fromAirport
    ? { direction: 'from-airport', other: dropoff as LatLng }
    : { direction: 'to-airport', other: pickup as LatLng };
}

// ── The Uptown rule ──────────────────────────────────────────────────────────────────────
//
// Uptown to CLT measures 6.2–7.6 road miles depending on the address, so it straddles
// the 7-mile band edge: the same ride priced $109 or $125 on which side of an invisible
// line the route fell. That is the edge instability the hotel zones exist to kill, one
// layer down. So for AIRPORT-BAND TRIPS ONLY, any address inside the Uptown circle prices
// as the 4–7 mile band ($109), whatever the route measures. A listed Uptown hotel keeps
// its hotel price — the hotel layer outranks this one — so this rule is what a NON-hotel
// Uptown address (an office, a home, a restaurant) gets.
//
// The circle is DERIVED from the Uptown entries in lib/hotel-zones.ts, never typed: the
// centroid of the nine geocoded Uptown hotel coordinates, with a radius of the farthest
// Uptown hotel from that centroid plus 300 m (about 793 m today). If a hotel is added to
// the Uptown zone, the circle follows it.

const UPTOWN_HOTELS = HOTEL_ZONES.filter((h) => h.zone === 'uptown');

export const UPTOWN_CENTER: LatLng = {
  lat: UPTOWN_HOTELS.reduce((sum, h) => sum + h.lat, 0) / UPTOWN_HOTELS.length,
  lng: UPTOWN_HOTELS.reduce((sum, h) => sum + h.lng, 0) / UPTOWN_HOTELS.length,
};

export const UPTOWN_RADIUS_M =
  Math.max(...UPTOWN_HOTELS.map((h) => metersBetween(UPTOWN_CENTER, h))) + 300;

/** True when this point is inside the derived Uptown circle. Airport trips only — see above. */
export function inUptown(point: LatLng | null | undefined): boolean {
  if (!isPoint(point)) return false;
  return metersBetween(point, UPTOWN_CENTER) <= UPTOWN_RADIUS_M;
}

/** The 4–7 mile band price, read from the table rather than typed. */
const UPTOWN_BAND_CENTS = airportBandCents(7)!;

export type AirportQuote = {
  direction: AirportDirection;
  roundTrip: boolean;
  /** One leg at the airport band price. */
  oneWayCents: number;
  /** What the booking is charged, both legs on a round trip. This is the ONE price. */
  chargedCents: number;
  /** The card price for the whole booking. Stored as card_price_cents; driver pay comes from it. */
  cardPriceCents: number;
  /** True when the Uptown rule, not the measured miles, chose the band. */
  uptownApplied: boolean;
  /** The snapped road miles the band was read from. Null when the Uptown rule priced it. */
  miles: number | null;
};

export type AirportQuoteInput = {
  serviceLine: string;
  mobility?: string | null;
  /** The RAW rider-picked points — never pricing points; the snap test reads the raw pins. */
  pickup: LatLng | null | undefined;
  dropoff: LatLng | null | undefined;
  /**
   * The snapped road miles the estimate already uses (Google's measured drive between the
   * pricing points). Null when the drive could not be measured: the band path then has
   * nothing honest to read, and this returns null so the engine's estimate stands — except
   * on the Uptown rule, which needs no miles at all.
   */
  roadMiles?: number | null;
  returnTrip?: boolean | null;
};

/**
 * The airport flat price for this trip, or null when it is not an airport-band trip.
 * Null means "use the normal quote engine, unchanged".
 */
export function airportQuote(input: AirportQuoteInput): AirportQuote | null {
  // Concierge only. A wheelchair rider moves onto the WAV card in the engine; that is not this.
  if (input.serviceLine !== 'concierge' || input.mobility === 'wheelchair') return null;

  const trip = airportTripFor(input.pickup, input.dropoff);
  if (!trip) return null;

  let oneWay: number | null;
  let uptownApplied = false;
  let miles: number | null = null;
  if (inUptown(trip.other)) {
    // Before the measured miles, deliberately: 6.2 and 7.6 road miles price the same here.
    oneWay = UPTOWN_BAND_CENTS;
    uptownApplied = true;
  } else {
    const measured = input.roadMiles;
    if (typeof measured !== 'number' || !Number.isFinite(measured) || measured <= 0) return null;
    oneWay = airportBandCents(measured);
    if (oneWay === null) return null; // Past the last rung: a person quotes it, as on the ladder.
    miles = measured;
  }

  // Never below the entry band — the floor the whole airport card stands on.
  oneWay = Math.max(oneWay, AIRPORT_BANDS[0]!.cents);

  const roundTrip = Boolean(input.returnTrip);
  const total = roundTrip ? roundTripCents(CONCIERGE, oneWay) : oneWay;

  return {
    direction: trip.direction,
    roundTrip,
    oneWayCents: oneWay,
    chargedCents: total,
    cardPriceCents: total,
    uptownApplied,
    miles,
  };
}

/** The same price as the engine's Quote shape, so the stored row and the confirmation read it. */
export function quoteFromAirport(a: AirportQuote): Quote {
  return { ...quoteFromAirportPrice(a.chargedCents, a.roundTrip), miles: a.miles ?? 0 };
}

/**
 * The panel's Quote for a price already decided (the form's local airportQuote). The browser
 * holds only the amount and sends it back at submit so the server can refuse a stale one.
 */
export function quoteFromAirportPrice(chargedCents: number, roundTrip: boolean): Quote {
  return {
    kind: 'estimate',
    lowCents: chargedCents,
    highCents: chargedCents,
    miles: 0,
    surcharges: [],
    entryBand: false,
    waitIncludedMin: 0,
    cardLabel: 'Tassy Concierge',
    roundTrip,
    exact: true,
    measuredFrom: null,
    distanceMeasured: true,
    escortCents: 0,
    // An airport price is flat and prices the direct run; a booking with a stop is priced
    // on the normal card instead (the form and the route both drop the airport price when
    // a stop is present), so an airport quote never carries one.
    stopFeeCents: 0,
    returnStopFeeCents: 0,
    flatLabel: 'Flat airport price',
  };
}

/**
 * True when the browser SAYS it showed an airport price that is not the one the server works
 * out: a different amount, or an airport price on a trip that is not an airport trip. The
 * booking route refuses the request when this is true. A browser that sent no price is never
 * a mismatch; the server's price applies regardless. (The hotel layer's rule, word for word.)
 */
export function airportPriceMismatch(
  clientCents: number | undefined,
  server: Pick<AirportQuote, 'chargedCents'> | null,
): boolean {
  return clientCents !== undefined && clientCents !== server?.chargedCents;
}
