import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AIRPORT_BANDS, CONCIERGE, bandFor, bandLabel, estimateTrip, haversineMiles, overBandLabel, surchargesFor } from '../lib/quote';
import {
  AIRPORT_LADDER_BANDS, UPTOWN_CENTER, UPTOWN_RADIUS_M, airportBandCents, airportPriceMismatch,
  airportQuote, airportTripFor, atAirport, inUptown, quoteFromAirport,
} from '../lib/airport-price';
import { atTerminal, driverPayDollarsFromCard, hotelBySlug, hotelQuote } from '../lib/hotel-price';
import { CLT_TERMINAL, HOTEL_ZONES } from '../lib/hotel-zones';
import { AIRPORT_PRICING_SNAP_RADIUS_M } from '../lib/road-distance';
import { buildPriceTable } from '../lib/price-table';

let n = 0;
function t(name: string, fn: () => void) {
  fn();
  n++;
  console.log(`ok - ${name}`);
}

const TERMINAL = { lat: CLT_TERMINAL.lat, lng: CLT_TERMINAL.lng };
// The pins from the Nov 21 mispricing (see lib/road-distance.ts): the parkway pin
// ~1,110 m from the terminal centre, and the Josh Birmingham Pkwy pin ~2,408 m out.
const PARKWAY_PIN = { lat: 35.2250704, lng: -80.9480529 };
const NEAR_EDGE_PIN = { lat: 35.2301254, lng: -80.9335469 };
// A point ~2,700 m due north of the terminal: just past the snap circle, nearer than
// the nearest listed hotel (Hampton, ~2,819 m).
const JUST_BEYOND_PIN = { lat: 35.2406364, lng: -80.9539428 };
// An ordinary Charlotte address, well outside every circle in this file.
const PRUITT = { lat: 35.2263648, lng: -80.89841 };

const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  haversineMiles(a, b) * 1609.344;

const hotel = (slug: string) => {
  const h = hotelBySlug(slug);
  assert.ok(h, `hotel ${slug} exists`);
  return { lat: h!.lat, lng: h!.lng };
};

// ── The band table (Option B, Phil 2026-12-22) ───────────────────────────────────────────

t('the airport bands: only the middle of the ladder moves', () => {
  assert.deepEqual(
    AIRPORT_BANDS.map((b) => [b.upToMiles, b.cents]),
    [
      [3, 8900],
      [7, 10900],
      [12, 12500],
      [17, 14500],
    ],
  );
  // The rungs the bands join are the ladder's own, unchanged.
  assert.equal(bandFor(CONCIERGE, 20)?.cents, 15500);
  assert.equal(bandFor(CONCIERGE, 25)?.cents, 18500);
});

t('band edges: a rung ceiling is exact, the next mile up is the next rung', () => {
  assert.equal(airportBandCents(3.0), 8900);
  assert.equal(airportBandCents(3.1), 10900);
  assert.equal(airportBandCents(7.0), 10900);
  assert.equal(airportBandCents(7.1), 12500);
  assert.equal(airportBandCents(12.0), 12500);
  assert.equal(airportBandCents(12.1), 14500);
  assert.equal(airportBandCents(17.0), 14500);
  assert.equal(airportBandCents(17.1), 15500);
  assert.equal(airportBandCents(22.0), 15500);
  assert.equal(airportBandCents(22.1), 18500);
  assert.equal(airportBandCents(30.0), 18500);
  assert.equal(airportBandCents(30.1), null);
});

// ── The terminal test: the 2,600 m snap condition on the RAW pins ────────────────────────

t('every observed airport pin is inside the snap circle; the hotel circle is a different, smaller one', () => {
  assert.equal(AIRPORT_PRICING_SNAP_RADIUS_M, 2600);
  assert.equal(CLT_TERMINAL.radiusMeters, 2000); // the hotel test's circle, untouched
  assert.ok(metres(PARKWAY_PIN, TERMINAL) > 1000 && metres(PARKWAY_PIN, TERMINAL) < 1200);
  assert.ok(metres(NEAR_EDGE_PIN, TERMINAL) > 2300 && metres(NEAR_EDGE_PIN, TERMINAL) < 2500);
  assert.ok(atAirport(TERMINAL));
  assert.ok(atAirport(PARKWAY_PIN));
  assert.ok(atAirport(NEAR_EDGE_PIN));
  assert.ok(metres(JUST_BEYOND_PIN, TERMINAL) > 2600 && metres(JUST_BEYOND_PIN, TERMINAL) < 2819);
  assert.ok(!atAirport(JUST_BEYOND_PIN));
  assert.ok(!atAirport(PRUITT));
  assert.ok(!atAirport(null));
});

t('the three terminal pins all fire a band, in both directions', () => {
  for (const pin of [TERMINAL, PARKWAY_PIN, NEAR_EDGE_PIN]) {
    const out = airportQuote({ serviceLine: 'concierge', pickup: PRUITT, dropoff: pin, roadMiles: 6.5 });
    assert.equal(out?.chargedCents, 10900);
    assert.equal(out?.direction, 'to-airport');
    const back = airportQuote({ serviceLine: 'concierge', pickup: pin, dropoff: PRUITT, roadMiles: 6.5 });
    assert.equal(back?.chargedCents, 10900);
    assert.equal(back?.direction, 'from-airport');
  }
});

t('a pin just beyond the snap circle gets no airport band', () => {
  assert.equal(airportTripFor(PRUITT, JUST_BEYOND_PIN), null);
  assert.equal(
    airportQuote({ serviceLine: 'concierge', pickup: PRUITT, dropoff: JUST_BEYOND_PIN, roadMiles: 6.5 }),
    null,
  );
});

t('both ends at the airport: no airport band — the regular ladder prices it', () => {
  assert.equal(airportTripFor(TERMINAL, NEAR_EDGE_PIN), null);
  assert.equal(
    airportQuote({ serviceLine: 'concierge', pickup: TERMINAL, dropoff: NEAR_EDGE_PIN, roadMiles: 2.8 }),
    null,
  );
  const ladder = estimateTrip({
    serviceLine: 'concierge',
    pickup: TERMINAL,
    dropoff: NEAR_EDGE_PIN,
    roadMiles: 2.8,
    requestedAt: '2026-12-23T12:00',
  });
  assert.equal(ladder?.kind, 'estimate');
  assert.equal(ladder?.kind === 'estimate' && ladder.lowCents, 8900); // the ladder's 0–3 rung
  assert.equal(ladder?.kind === 'estimate' && ladder.flatLabel, undefined);
});

t('only Concierge, only ambulatory: other lines and wheelchair get no airport price', () => {
  assert.equal(airportQuote({ serviceLine: 'care', pickup: PRUITT, dropoff: TERMINAL, roadMiles: 6.5 }), null);
  assert.equal(
    airportQuote({ serviceLine: 'concierge', mobility: 'wheelchair', pickup: PRUITT, dropoff: TERMINAL, roadMiles: 6.5 }),
    null,
  );
});

t('no measured miles, no band (the Uptown rule below is the one exception)', () => {
  assert.equal(airportQuote({ serviceLine: 'concierge', pickup: PRUITT, dropoff: TERMINAL, roadMiles: null }), null);
  assert.equal(airportQuote({ serviceLine: 'concierge', pickup: PRUITT, dropoff: TERMINAL }), null);
});

t('past the last rung an airport trip is a conversation, not an extrapolated price', () => {
  assert.equal(airportQuote({ serviceLine: 'concierge', pickup: PRUITT, dropoff: TERMINAL, roadMiles: 35 }), null);
});

// ── Reading B: the precedence semantics at the ~2,408 m pin ─────────────────────────────
// A listed hotel keeps its hotel price when atTerminal() passes (terminal point or any
// pin within 2,000 m). From the ~2,408 m pin there is NO hotel price: the trip falls
// through to the airport band, priced by the snapped road miles (or the Uptown rule).

const AFTER_INTRO = new Date('2026-12-20T15:00:00Z');
const FIRST_BOOKING = '2026-11-01T15:00:00Z';
const hotelQ = (pickup: { lat: number; lng: number }, dropoff: { lat: number; lng: number }) =>
  hotelQuote({ serviceLine: 'concierge', pickup, dropoff, now: AFTER_INTRO, introFirstBookingAt: FIRST_BOOKING });

t('Reading B: at the terminal point the hotel prices stand, unchanged', () => {
  assert.equal(atTerminal(TERMINAL), true);
  assert.equal(hotelQ(hotel('sheraton-airport'), TERMINAL)?.chargedCents, 8900);
  assert.equal(hotelQ(hotel('jw'), TERMINAL)?.chargedCents, 9900);
});

t('Reading B: from the ~2,408 m pin there is no hotel price — the airport band takes it', () => {
  assert.equal(atTerminal(NEAR_EDGE_PIN), false); // outside the hotel layer's 2,000 m circle
  assert.equal(hotelQ(hotel('sheraton-airport'), NEAR_EDGE_PIN), null);
  assert.equal(hotelQ(hotel('jw'), NEAR_EDGE_PIN), null);
  // Sheraton falls to the 0–3 band at its own road miles: $89, the same as its hotel price.
  const sheraton = airportQuote({
    serviceLine: 'concierge', pickup: hotel('sheraton-airport'), dropoff: NEAR_EDGE_PIN, roadMiles: 2.8,
  });
  assert.equal(sheraton?.chargedCents, 8900);
  assert.equal(sheraton?.uptownApplied, false);
  // JW Marriott falls to the Uptown rule: $109, not its $99 hotel price (the known gap).
  const jw = airportQuote({
    serviceLine: 'concierge', pickup: hotel('jw'), dropoff: NEAR_EDGE_PIN, roadMiles: 6.9,
  });
  assert.equal(jw?.chargedCents, 10900);
  assert.equal(jw?.uptownApplied, true);
});

// ── The Uptown rule ───────────────────────────────────────────────────────────────────────

t('the Uptown circle is derived from the hotel table, not typed', () => {
  const uptown = HOTEL_ZONES.filter((h) => h.zone === 'uptown');
  assert.equal(uptown.length, 9);
  const centroid = {
    lat: uptown.reduce((s, h) => s + h.lat, 0) / uptown.length,
    lng: uptown.reduce((s, h) => s + h.lng, 0) / uptown.length,
  };
  assert.deepEqual(UPTOWN_CENTER, centroid);
  assert.equal(UPTOWN_RADIUS_M, Math.max(...uptown.map((h) => metres(centroid, h))) + 300);
  for (const h of uptown) assert.ok(inUptown(h), `${h.label} is inside its own circle`);
  for (const h of HOTEL_ZONES.filter((x) => x.zone !== 'uptown')) {
    assert.ok(!inUptown(h), `${h.label} is outside the Uptown circle`);
  }
});

/** A point at `radiusM` metres from the Uptown centroid, at bearing `deg`, clear of every listed hotel. */
function uptownPointAt(radiusM: number, deg: number): { lat: number; lng: number } {
  const rad = (deg * Math.PI) / 180;
  return {
    lat: UPTOWN_CENTER.lat + (radiusM * Math.cos(rad)) / 110_940,
    lng: UPTOWN_CENTER.lng + (radiusM * Math.sin(rad)) / 90_930,
  };
}
function clearUptownPoint(inside: boolean): { lat: number; lng: number } {
  for (let deg = 0; deg < 360; deg += 10) {
    const p = uptownPointAt(inside ? UPTOWN_RADIUS_M - 120 : UPTOWN_RADIUS_M + 200, deg);
    if (inside !== inUptown(p)) continue;
    if (HOTEL_ZONES.every((h) => metres(p, h) > 200)) return p;
  }
  throw new Error('no clear Uptown test point found');
}

t('Uptown: inside the circle, 6.2 and 7.6 road miles price the same — $109 flat', () => {
  const inside = clearUptownPoint(true);
  for (const miles of [6.2, 7.6]) {
    const q = airportQuote({ serviceLine: 'concierge', pickup: inside, dropoff: TERMINAL, roadMiles: miles });
    assert.equal(q?.chargedCents, 10900, `${miles} miles`);
    assert.equal(q?.uptownApplied, true);
    assert.equal(q?.oneWayCents, 10900);
  }
  // The Uptown price needs no measured miles at all.
  const unmeasured = airportQuote({ serviceLine: 'concierge', pickup: inside, dropoff: TERMINAL, roadMiles: null });
  assert.equal(unmeasured?.chargedCents, 10900);
});

t('Uptown: just outside the circle, 7.6 road miles takes the 8–12 band — $125', () => {
  const outside = clearUptownPoint(false);
  const q = airportQuote({ serviceLine: 'concierge', pickup: outside, dropoff: TERMINAL, roadMiles: 7.6 });
  assert.equal(q?.chargedCents, 12500);
  assert.equal(q?.uptownApplied, false);
});

// ── Flat means flat ───────────────────────────────────────────────────────────────────────

t('no surcharge on an airport price: Saturday 4 AM and Christmas Day price like a Wednesday noon', () => {
  // The ladder, for contrast: Concierge still takes the weekend and holiday charges.
  assert.deepEqual(surchargesFor('2026-12-26T04:00', 'concierge').map((s) => s.label), ['Weekend']);
  assert.deepEqual(surchargesFor('2026-12-25T12:00', 'concierge').map((s) => s.label), ['Holiday']);
  // The airport layer takes no time at all, and its Quote carries no surcharges.
  const q = airportQuote({ serviceLine: 'concierge', pickup: PRUITT, dropoff: TERMINAL, roadMiles: 10 });
  assert.equal(q?.chargedCents, 12500);
  const quote = quoteFromAirport(q!);
  assert.deepEqual(quote.surcharges, []);
  assert.equal(quote.lowCents, 12500);
  assert.equal(quote.highCents, 12500);
  assert.equal(quote.flatLabel, 'Flat airport price');
});

t('a round trip is double, by the card rule', () => {
  const q = airportQuote({ serviceLine: 'concierge', pickup: PRUITT, dropoff: TERMINAL, roadMiles: 10, returnTrip: true });
  assert.equal(q?.oneWayCents, 12500);
  assert.equal(q?.chargedCents, 25000);
  assert.equal(q?.cardPriceCents, 25000);
  const uptownRt = airportQuote({
    serviceLine: 'concierge', pickup: clearUptownPoint(true), dropoff: TERMINAL, roadMiles: 7.6, returnTrip: true,
  });
  assert.equal(uptownRt?.chargedCents, 21800);
});

// ── card_price_cents and driver pay ───────────────────────────────────────────────────────

t('the card price is the band price, and driver pay comes off it at 55%', () => {
  assert.equal(driverPayDollarsFromCard(8900), 48);
  assert.equal(driverPayDollarsFromCard(10900), 59);
  assert.equal(driverPayDollarsFromCard(12500), 68);
  assert.equal(driverPayDollarsFromCard(14500), 79);
  for (const [miles, cents] of [[2, 8900], [5, 10900], [10, 12500], [15, 14500], [20, 15500], [25, 18500]] as const) {
    const q = airportQuote({ serviceLine: 'concierge', pickup: PRUITT, dropoff: TERMINAL, roadMiles: miles });
    assert.equal(q?.cardPriceCents, cents, `${miles} miles`);
    assert.equal(q?.chargedCents, cents, `${miles} miles`);
  }
});

t('the client-price guard: a sent price must match the server’s, an unsent one never mismatches', () => {
  const server = airportQuote({ serviceLine: 'concierge', pickup: PRUITT, dropoff: TERMINAL, roadMiles: 10 });
  assert.equal(airportPriceMismatch(undefined, server), false);
  assert.equal(airportPriceMismatch(12500, server), false);
  assert.equal(airportPriceMismatch(10900, server), true);
  assert.equal(airportPriceMismatch(12500, null), true);
  assert.equal(airportPriceMismatch(undefined, null), false);
});

// ── Typed addresses keep the range ────────────────────────────────────────────────────────

t('typed (ZIP-only) addresses keep the engine’s range behaviour — no flat airport price', () => {
  // The airport layer needs picked points; with none it has nothing to say.
  assert.equal(airportQuote({ serviceLine: 'concierge', pickup: null, dropoff: null, roadMiles: null }), null);
  const est = estimateTrip({
    serviceLine: 'concierge',
    pickupAddress: 'Charlotte, NC 28208',
    dropoffAddress: 'Charlotte, NC 28202',
    requestedAt: '2026-12-23T12:00',
  });
  assert.equal(est?.kind, 'estimate');
  if (est?.kind === 'estimate') {
    assert.equal(est.exact, false); // a ZIP estimate, labelled as one
    assert.equal(est.flatLabel, undefined); // priced by the ladder's range machinery, not a flat price
  }
});

// ── The golden test: the displayed table IS the engine ────────────────────────────────────

t('golden: the published airport table equals the engine, rung for rung', () => {
  const { airport } = buildPriceTable();
  assert.equal(airport.key, 'airport');
  assert.deepEqual(airport.rows.map((r) => r.oneWayCents), [8900, 10900, 12500, 14500, 15500, 18500]);
  airport.rows.forEach((row, i) => {
    const rung = AIRPORT_LADDER_BANDS[i]!;
    assert.equal(row.band, bandLabel(AIRPORT_LADDER_BANDS, i), `rung ${i} label`);
    assert.equal(row.oneWayCents, airportBandCents(rung.upToMiles), `rung ${i} one way`);
    assert.equal(row.roundTripCents, row.oneWayCents * 2, `rung ${i} round trip`);
  });
  assert.equal(airport.overBand, overBandLabel(AIRPORT_LADDER_BANDS));
  assert.equal(airport.fromCents, AIRPORT_BANDS[0]!.cents);
});

// ── Wiring ────────────────────────────────────────────────────────────────────────────────

t('wiring: the booking route decides hotel first, then airport, stores the card price, guards the client price', () => {
  const route = readFileSync(new URL('../app/api/trip-request/route.ts', import.meta.url), 'utf8');
  assert.ok(route.includes("import { airportPriceMismatch, airportQuote, quoteFromAirport } from '@/lib/airport-price';"));
  assert.ok(route.includes('hotel || hasStop || hasReturnStop'));
  assert.ok(route.includes('roadMiles: measured?.miles ?? null'));
  assert.ok(route.includes('pickup: pickupPoint,'));
  assert.ok(route.includes('airportPriceMismatch(data.airportQuotedCents, airport)'));
  assert.ok(route.includes('...(airport ? { card_price_cents: airport.cardPriceCents } : {})'));
  assert.ok(route.includes('!airport &&')); // the promo never discounts a guarded flat price
});

t('wiring: the form shows the airport price under the hotel price and sends it back at submit', () => {
  const form = readFileSync(new URL('../components/request/RequestForm.tsx', import.meta.url), 'utf8');
  assert.ok(form.includes("import { airportQuote, quoteFromAirportPrice } from '@/lib/airport-price';"));
  assert.ok(form.includes('return quoteFromAirportPrice(airportPrice.chargedCents, returnTrip);'));
  assert.ok(form.includes("estimate?.flatLabel === 'Flat airport price' && airportPrice"));
  assert.ok(form.includes('airportQuotedCents:'));
});

t('wiring: /airport shows the generated table only when no hotel price is on the page', () => {
  const page = readFileSync(new URL('../app/airport/page.tsx', import.meta.url), 'utf8');
  assert.ok(page.includes('Flat price to and from CLT, quoted at booking'));
  assert.ok(page.includes('<AirportRates />'));
  assert.ok(page.includes('{!hotel && ('));
});

t('wiring: /pricing generates its metadata and surcharge amounts, and carries the airport group', () => {
  const page = readFileSync(new URL('../app/pricing/page.tsx', import.meta.url), 'utf8');
  assert.ok(page.includes('buildPriceTable()'));
  assert.ok(!page.includes('Tassy Care from $49')); // typed metadata copy is gone
  assert.ok(page.includes('dollars(SURCHARGES.afterHours)'));
  assert.ok(page.includes('dollars(SURCHARGES.weekend)'));
  assert.ok(page.includes('dollars(SURCHARGES.holiday)'));
  assert.ok(page.includes('no surcharges'));
  assert.ok(page.includes('<AirportRates />'));
});

console.log(`${n} passed`);
