import { z } from 'zod';
import { CONFIRMATION_PROMISE } from '@/lib/confirmation-promise';
import { staffLeadExemption } from '@/lib/staff-booking';
import { addressesMatch, coordinatesMatch, stopAvailable } from '@/lib/stops';
import { parseLocalDateTimeMs, toLocalDateTimeInput } from '@/lib/time';

/**
 * The Trip Request pipeline — shared contract between the client form and the
 * server route. The server re-validates with this same schema; client-side
 * validation is a courtesy, the server is authoritative.
 *
 * PRIVACY — HARD REQUIREMENT: nothing in this pipeline collects a diagnosis,
 * procedure name, condition, or medication. `vehicleNotes` exists to prepare the
 * VEHICLE (a wheelchair, a carrier, a cooler) and the form says so in copy. Do
 * not add a clinical field here.
 */

/**
 * The service lines, in the order a visitor sees them.
 *
 * RECOVERY AND CONCIERGE ARE DIFFERENT PRODUCTS, NOT TIERS OF ONE. They used to
 * be a single line called "VIP Concierge" and that was the costliest modelling
 * mistake on the card:
 *
 *   recovery  — the ride home after a procedure. Bought because a surgery
 *               center will not discharge a sedated patient without a
 *               responsible adult. Inelastic. Round trip, driver waits.
 *   concierge — airport, golf, dinner, events. Bought because someone wants a
 *               good car. Elastic, and needs no medical training at all.
 *
 * Collapsing them put a trained medical operator into golf trips — pure cost
 * against a customer who will not pay for it — and sold a discharge as a
 * luxury, to a patient whose free alternative is asking their daughter.
 *
 * `wellness` is retired into UNAVAILABLE_SERVICE_LINES rather than deleted, so
 * rows written before the split still render a real name in the ops queue.
 */
const ALL_SERVICE_LINES = [
  { value: 'care', label: 'Tassy Care — medical appointments', short: 'Tassy Care', href: '/nemt' },
  { value: 'recovery', label: 'Tassy Recovery — ride home after a procedure', short: 'Tassy Recovery', href: '/recover' },
  { value: 'concierge', label: 'Tassy Concierge — airport, golf, events', short: 'Tassy Concierge', href: '/vip' },
  { value: 'winnie', label: 'Winnie Ride — pet transport', short: 'Winnie Ride', href: '/winnie' },
  // Legacy alias for `winnie`, retired below rather than deleted so rows
  // written before 2026-09-26 still render a real name in /ops.
  { value: 'pet', label: 'Winnie Ride — pet transport', short: 'Winnie Ride', href: '/winnie' },
  { value: 'scholar', label: 'Tassy Scholar — school and after-school', short: 'Tassy Scholar', href: '/school' },
  { value: 'wellness', label: 'Tassy Wellness — IV therapy, med-spa', short: 'Tassy Wellness', href: '/renew' },
  { value: 'guardian', label: 'Tassy Guardian — oncology, discharge', short: 'Tassy Guardian', href: '/recover' },
] as const;

export type ServiceLine = (typeof ALL_SERVICE_LINES)[number]['value'];

/**
 * Service lines that exist as a product but cannot currently be requested.
 *
 * `guardian` (Tassy Guardian) requires CNA-trained drivers the company does not
 * have right now. The /recover page stays up and the line keeps its identity —
 * it is simply not bookable, and its CTA asks about availability instead.
 *
 * Removing it from SERVICE_LINES does three things at once: it leaves the
 * dropdown, it drops out of SERVICE_VALUES so the shared zod enum rejects it on
 * the server, and `serviceLabel()` still resolves it so existing rows in the
 * ops queue keep rendering a real name.
 */
export const UNAVAILABLE_SERVICE_LINES: readonly ServiceLine[] = ['guardian', 'wellness', 'pet'];

export function isRequestable(value: string): value is ServiceLine {
  return SERVICE_VALUES.includes(value as ServiceLine);
}

/** The lines a visitor can actually pick. Drives the dropdown AND the zod enum. */
export const SERVICE_LINES = ALL_SERVICE_LINES.filter(
  (s) => !UNAVAILABLE_SERVICE_LINES.includes(s.value),
);

export const SERVICE_VALUES = SERVICE_LINES.map((s) => s.value) as [ServiceLine, ...ServiceLine[]];

/**
 * The lines where the driver waits on site, which drives the extra copy block.
 *
 * Only Recovery now. Concierge is one way and the driver is released — if a
 * Concierge customer needs the car to wait, the product they want is Recovery,
 * and the form should not imply otherwise.
 */
export const WAIT_TIME_LINES: ServiceLine[] = ['recovery'];

/**
 * Mobility options, by service line.
 *
 * A single shared list was asking pet owners whether their dog uses a walker or
 * a cane, and asking dialysis patients whether they travel in a pet carrier.
 * Both questions read as "this form was not built for you", on the one page
 * where that costs a booking.
 *
 * So the question itself changes with the service line: who is travelling
 * decides which list, which label, and which default. `other` is in both lists
 * deliberately - it is the escape hatch for either.
 */
export const PASSENGER_MOBILITY_OPTIONS = [
  { value: 'ambulatory', label: 'Ambulatory — walks unaided' },
  { value: 'walker', label: 'Walker / cane' },
  // Phil, 2026-12-09 (Spec 2): the ambulatory door. The rider moves to a
  // vehicle seat UNAIDED — the driver does not help with the transfer —
  // and the folded chair rides in the back. Priced on the Care card.
  { value: 'wheelchair_transfer', label: 'Wheelchair, can move to a vehicle seat unaided' },
  // Stays in the chair: NOT OPEN. The value stays for old trips and saved
  // facility passengers; the form and API refuse new bookings with it
  // (lib/wheelchair-waitlist.ts, wheelchairRidesOpen()).
  { value: 'wheelchair', label: 'Wheelchair, stays in the chair (not open yet)' },
  { value: 'other', label: 'Other' },
] as const;

export const PET_MOBILITY_OPTIONS = [
  { value: 'pet_carrier', label: 'Travels in a carrier or crate' },
  { value: 'pet_leash', label: 'On a leash or harness' },
  { value: 'pet_assist', label: 'Needs help getting in and out' },
  { value: 'other', label: 'Other' },
] as const;

/** Service lines whose passenger is an animal. */
export const PET_LINES: readonly ServiceLine[] = ['winnie', 'pet'];

export function isPetLine(service: string): boolean {
  return PET_LINES.includes(service as ServiceLine);
}

/** Every value either list can produce. Drives the shared zod enum. */
export const MOBILITY_VALUES = [
  ...new Set([
    ...PASSENGER_MOBILITY_OPTIONS.map((m) => m.value),
    ...PET_MOBILITY_OPTIONS.map((m) => m.value),
  ]),
] as [string, ...string[]];

/** The list to render for this service line. */
export function mobilityOptionsFor(service: string) {
  return isPetLine(service) ? PET_MOBILITY_OPTIONS : PASSENGER_MOBILITY_OPTIONS;
}

/** The question to ask above that list. */
export function mobilityLabelFor(service: string): string {
  return isPetLine(service) ? 'How does your pet travel?' : 'Mobility';
}

/** "Passengers" is the wrong noun for a crate of cats. */
/** Most riders one booking can carry. Concierge is a black sedan or SUV: 6, then call us. */
export function maxPassengersFor(service: string): number {
  return service === 'concierge' ? 6 : 8;
}

export function passengerLabelFor(service: string): string {
  return isPetLine(service) ? 'Pets' : 'Passengers';
}

export function defaultMobilityFor(service: string): string {
  return isPetLine(service) ? 'pet_carrier' : 'ambulatory';
}

/** Resolves ANY stored value to a readable label, for /ops and emails. */
export function mobilityLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const all = [...PASSENGER_MOBILITY_OPTIONS, ...PET_MOBILITY_OPTIONS];
  return all.find((m) => m.value === value)?.label ?? value;
}

/**
 * Kept for anything still importing the old flat list. New code should call
 * `mobilityOptionsFor(service)` so the question matches the passenger.
 * @deprecated
 */
export const MOBILITY_OPTIONS = PASSENGER_MOBILITY_OPTIONS;

export const PREFERRED_CONTACT = ['phone', 'text', 'email'] as const;

/** Earliest bookable time: now + 4 hours. */
export const MIN_LEAD_TIME_MS = 4 * 60 * 60 * 1000;

export const VEHICLE_NOTES_MAX = 300;

/** Verbatim copy — these strings are asserted by the test suite. */
export const COPY = {
  headline: 'Request a ride',
  submit: 'Request a Ride',
  medicalWarning:
    'Please do not include medical details, diagnoses, or procedure names.',
  confirmation:
    `${CONFIRMATION_PROMISE} You see the price before anything is booked or charged, and if anything about the trip changes, you hear the new price from us first.`,
  /**
   * The same place on the form, for a pay-at-booking line (lib/pay-at-booking.ts, Phil
   * 2026-11-20): the price is firm before the rider books, so the promise is that they
   * see it before they pay — not that a dispatcher confirms it first.
   */
  confirmationPayAtBooking:
    `${CONFIRMATION_PROMISE} You see the price before you pay, and you pay it when you book. If anything about the trip changes, you hear the new price from us first.`,
    /** One sentence on every booking form, so no rider wonders when or how they pay (Muse F20). */
  howYouPay: 'We confirm your price first, then send a secure link to pay. No card is taken on this form.',
  /**
   * The pay-at-booking twin of howYouPay (Phil, 2026-11-20): on Care, Recovery, Concierge
   * and Winnie the price on screen is the price, and the rider pays it when they book.
   * The card still goes to Stripe's page, never to this form — that half of the sentence
   * does not change.
   */
  howYouPayAtBooking:
    'Your price is shown before you book, and you pay it when you book, on a secure payment page. No card is taken on this form.',
  howYouPayScholar:
    'We confirm your price first, then send a secure link to pay. Scholar is billed monthly. No card is taken on this form.',
  waitTime:
    'Tassy Recovery covers the trip there, the wait, and the trip home, with 20 minutes of on-site wait included. Longer than that is $35 per extra half hour — quoted to you before it is charged, never after.',
} as const;

const trimmed = (max: number) => z.string().trim().max(max);

/**
 * A coordinate that may be absent.
 *
 * `z.coerce.number().nullable()` does NOT work here: coercion runs first and
 * `Number(null)` is 0, so a missing latitude would silently validate as the
 * equator. The preprocess maps every flavour of "not provided" to undefined
 * before any coercion happens.
 */
const optionalCoordinate = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === null || v === undefined || v === '' ? undefined : v),
    z.coerce.number().min(min).max(max).optional(),
  );

const tripRequestObject = z
  .object({
    serviceLine: z.enum(SERVICE_VALUES),

    pickupAddress: trimmed(500).min(5, 'Enter a pickup address'),
    dropoffAddress: trimmed(500).min(5, 'Enter a destination'),
    // Apartment / unit / suite, in its own field so it cannot break address matching.
    // See lib/address-unit.ts. Optional; the server stores it joined to the address.
    pickupUnit: trimmed(40).optional().nullable(),
    dropoffUnit: trimmed(40).optional().nullable(),

    requestedAt: z
      .string()
      .min(1, 'Choose a date and time')
      .refine((v) => !Number.isNaN(parseLocalDateTimeMs(v)), 'Enter a valid date and time'),

    returnTrip: z.boolean().default(false),
    returnAt: z.string().optional().nullable(),

    passengers: z.coerce.number().int().min(1, 'At least 1').max(8, 'Call us for groups over 8').default(1),

    mobility: z.enum(MOBILITY_VALUES).optional().nullable(),

    vehicleNotes: trimmed(VEHICLE_NOTES_MAX).optional().nullable(),

    // What the address picker resolved, when the visitor PICKED a suggestion
    // rather than typing freehand. All optional: a typed address is still a
    // valid request, it just cannot be measured.
    pickupPlaceId: trimmed(300).optional().nullable(),
    pickupLat: optionalCoordinate(-90, 90),
    pickupLng: optionalCoordinate(-180, 180),
    dropoffPlaceId: trimmed(300).optional().nullable(),
    dropoffLat: optionalCoordinate(-90, 90),
    dropoffLng: optionalCoordinate(-180, 180),

    // Booking-time stops (lib/stops.ts; Phil, 2026-11-19): one optional stop
    // per leg. The outbound stop sits between pickup and destination; the
    // return stop sits between destination and pickup on the way back of a
    // round trip. Same shape as the two ends — the address text plus what
    // the picker resolved — and the same standard: the route enforces that a
    // stop can actually be placed (picked point or a ZIP we serve), and the
    // cross-field rules below keep a stop from being one of the trip's own
    // ends or riding on a line that does not take stops.
    stopAddress: trimmed(500).optional().nullable(),
    stopPlaceId: trimmed(300).optional().nullable(),
    stopLat: optionalCoordinate(-90, 90),
    stopLng: optionalCoordinate(-180, 180),
    returnStopAddress: trimmed(500).optional().nullable(),
    returnStopPlaceId: trimmed(300).optional().nullable(),
    returnStopLat: optionalCoordinate(-90, 90),
    returnStopLng: optionalCoordinate(-180, 180),

    /**
     * Whether the customer actually SAW a price range before submitting.
     *
     * Only this flag comes from the client. The amounts never do - the server
     * recomputes the estimate from the coordinates it received, because a
     * number the browser could edit is not a number you can defend in a billing
     * dispute.
     */
    // STRICT, not z.coerce.boolean(): coercion turns the string "false" (and "0", and any
    // non-empty string) into true, so a client that sent "false" was recorded as having shown
    // the customer a price. Only a real true, or the string "true", counts.
    estimateShown: z.preprocess((v) => v === true || v === 'true', z.boolean()),

    /**
     * The hotel zone price the visitor SAW, in cents, when the panel showed one. Never trusted: the
     * server works the hotel price out again from the coordinates and refuses the booking when
     * the two differ (lib/hotel-price.server.ts). Absent on every ride that is not a hotel ride.
     */
    /**
     * ATTRIBUTION ONLY: the hotel whose card or link the visitor came from (/airport?hotel=<slug>).
     * Stored as trip_details.source_hotel_slug when it names a listed hotel; never read by pricing.
     */
    sourceHotelSlug: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim().slice(0, 64) : undefined),
      z.string().optional(),
    ),

    hotelQuotedCents: z.preprocess(
      (v) => (v === null || v === undefined || v === '' ? undefined : Number(v)),
      z.number().int().min(0).max(1_000_000).optional(),
    ),

    /**
     * The CLT airport flat price the visitor SAW, in cents, when the panel showed one.
     * Same rule as the hotel price above: never trusted — the server works the airport
     * price out again (lib/airport-price.ts) and refuses the booking when the two differ.
     * Absent on every ride that is not an airport-band ride.
     */
    airportQuotedCents: z.preprocess(
      (v) => (v === null || v === undefined || v === '' ? undefined : Number(v)),
      z.number().int().min(0).max(1_000_000).optional(),
    ),

    contactFirstName: trimmed(100).min(1, 'Enter your first name'),
    contactLastName: trimmed(100).min(1, 'Enter your last name'),
    contactPhone: trimmed(40).min(7, 'Enter a phone number we can reach you on'),
    contactEmail: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]).optional().nullable(),
    preferredContact: z.enum(PREFERRED_CONTACT).default('phone'),

    /**
     * Whether this came from the facility portal (/facility/request). Only
     * routes the email rule below: a facility booking is invoiced to the
     * facility, so the rider email stays optional there. The route reads the
     * same flag off the raw body for auth; keeping it in the parsed data means
     * the rule and the route cannot disagree about which booking this is.
     */
    facilityBooking: z.boolean().optional(),

    /**
     * Optional, unchecked by default. See lib/sms-consent.ts. A strict boolean on purpose:
     * z.coerce.boolean() would turn the string "false" into true, and a text sent to
     * someone who said no is a TCPA problem, not a bug.
     */
    smsConsent: z.boolean().optional().default(false),

    /**
     * Up to two family numbers to text the "where is my ride" link to (lib/ride-link.ts). Raw
     * strings here; the route validates and normalises them with buildFamilyPhones(), and only
     * when RIDE_TRACKING_LINK_ENABLED is on and the booking opted into texts. Otherwise ignored.
     */
    familyPhone1: z.string().max(40).optional().nullable(),
    familyPhone2: z.string().max(40).optional().nullable(),
    /** The booker's confirmation that the family members agreed to ride texts (lib/ride-link.ts). */
    familyPermission: z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean()).optional(),

    /**
     * The per-service answers, as raw strings off the form.
     *
     * Deliberately UNTYPED here. The shape depends on the service line, and the
     * authority on it is validateDetails() in lib/trip-details.ts, which the
     * route runs separately — teaching zod the same rules in a second place is
     * how the two drift apart. All this line does is let the key through
     * without failing the whole request.
     */
    tripDetails: z.unknown().optional().nullable(),

    /**
     * Tassy Care medical-booking intake (DOB, payer, consent). Untyped here for
     * the same reason as tripDetails: lib/care-intake.ts is the one authority and
     * the route runs it separately, so the rules live in one place.
     */
    careIntake: z.unknown().optional().nullable(),

    /**
     * Honeypot — must stay empty.
     *
     * NOT named "company". `company`/`organization` is an autofill CATEGORY:
     * Chrome, Safari and every password manager recognise it and fill it from
     * the saved profile, even on a field that is off-screen, tabIndex -1 and
     * aria-hidden. A real customer submitting the form therefore tripped the
     * bot check, the request was dropped, and the UI said "Request received".
     * That happened in production on 2026-09-25, twice, to Phil.
     *
     * `hp_token` matches no autofill heuristic. Do not rename it to anything
     * that reads like a real field.
     */
    hp_token: z.string().optional().nullable(),

    /**
     * Milliseconds between the form rendering and the submit. The real bot
     * signal: a script posts instantly, a person cannot fill this form in
     * under a few seconds. Optional so an older cached client still submits.
     */
    elapsedMs: z.coerce.number().int().min(0).optional().nullable(),

    /**
     * Staff booking marker (lib/staff-booking.ts). Present only on a booking
     * entered from a signed TassyOps staff link; it is what earns the
     * lead-time exemption in the refine below. This schema reads the marker's
     * SHAPE — the route verifies its signature server-side and deletes an
     * unverified one before parsing — so a member of the public cannot claim
     * the exemption by adding a parameter: an unsigned or expired marker is
     * judged exactly as a public booking.
     */
    staffMarker: z.string().max(120).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    // Charlotte wall-clock, not the server's zone. See lib/time.ts.
    const requested = parseLocalDateTimeMs(data.requestedAt);
    // Staff entering a caller's booking are exempt from the 4-hour lead
    // (Phil, 2026-11-20): dispatch books the ride it just agreed on the
    // phone. Only the marker's shape is read here — the route has already
    // verified the signature and deleted any marker that did not prove
    // itself (lib/staff-booking.server.ts), so an exempt parse on the server
    // is always a proven staff booking. A staff pickup still cannot be in
    // the past.
    const staffExempt = staffLeadExemption(data.staffMarker);
    if (!Number.isNaN(requested) && requested < Date.now() + (staffExempt ? 0 : MIN_LEAD_TIME_MS)) {
      ctx.addIssue({
        code: 'custom',
        path: ['requestedAt'],
        message: staffExempt
          ? 'Please choose a pickup time in the future.'
          : 'Please choose a time at least 4 hours from now.',
      });
    }

    if (data.returnTrip) {
      const returning = parseLocalDateTimeMs(data.returnAt);
      if (!data.returnAt || Number.isNaN(returning)) {
        ctx.addIssue({ code: 'custom', path: ['returnAt'], message: 'Choose a return date and time' });
      } else if (!Number.isNaN(requested) && returning <= requested) {
        ctx.addIssue({ code: 'custom', path: ['returnAt'], message: 'The return must be after the pickup' });
      }
    }

    // A rider booking without an email cannot be confirmed: dispatch confirms
    // the price by emailing a secure pay link, and there is no other channel
    // for it. (Muse lifecycle test, 2026-11-13: T-20261113-0012 was booked with
    // no email and sat undispatchable — "Quote it first" with nowhere to send
    // the quote.) Facility bookings are invoiced to the facility, so the rider
    // email stays optional there — except when the booker asked to be reached
    // by email, which is the old rule, kept for that case.
    if (!data.contactEmail) {
      if (!data.facilityBooking) {
        ctx.addIssue({
          code: 'custom',
          path: ['contactEmail'],
          message: 'Add an email address — it is how we send your secure pay link and receipt',
        });
      } else if (data.preferredContact === 'email') {
        ctx.addIssue({
          code: 'custom',
          path: ['contactEmail'],
          message: 'Add an email address, or choose phone or text instead',
        });
      }
    }

    // Concierge carries up to 6 riders (Phil, 2026-10-14). The form caps the
    // input, but a hand-built POST could still send 8.
    if (data.serviceLine === 'concierge' && (data.passengers ?? 1) > 6) {
      ctx.addIssue({
        code: 'custom',
        path: ['passengers'],
        message: 'Call us for groups over 6',
      });
    }

    // The mobility answer has to belong to the list that service line shows.
    // The form can only offer the right list, but a hand-crafted POST can pair
    // serviceLine=pet with mobility=wheelchair, and that row would reach a
    // driver as a wheelchair job for a dog.
    if (data.mobility) {
      const allowed = mobilityOptionsFor(data.serviceLine).map((m) => m.value as string);
      if (!allowed.includes(data.mobility)) {
        ctx.addIssue({
          code: 'custom',
          path: ['mobility'],
          message: isPetLine(data.serviceLine)
            ? 'Choose how your pet travels'
            : 'Choose a mobility option for this service',
        });
      }
    }

    // Stops (lib/stops.ts). The form only offers them where they belong, but
    // the API is the authority: a stop rides only on a line that takes stops,
    // a return stop needs a return trip, and a stop that IS one of the trip's
    // own ends is not a stop — it is a mistake the rider should hear about
    // here, not a detour the driver discovers later.
    const stopText = (v: string | null | undefined) => (typeof v === 'string' ? v.trim() : '');
    const samePlace = (
      address: string,
      placeId: string | null | undefined,
      lat: number | undefined,
      lng: number | undefined,
      otherAddress: string,
      otherPlaceId: string | null | undefined,
      otherLat: number | undefined,
      otherLng: number | undefined,
    ) =>
      addressesMatch(address, otherAddress) ||
      (Boolean(placeId) && placeId === otherPlaceId) ||
      coordinatesMatch({ lat, lng }, { lat: otherLat, lng: otherLng });
    const checkStop = (
      address: string,
      placeId: string | null | undefined,
      lat: number | undefined,
      lng: number | undefined,
      path: 'stopAddress' | 'returnStopAddress',
      leg: 'there' | 'back',
    ) => {
      if (!stopAvailable(data.serviceLine)) {
        ctx.addIssue({
          code: 'custom',
          path: [path],
          message: 'Stops cannot be added to this service online — call (704) 941-8508 and we will arrange it',
        });
        return;
      }
      if (
        samePlace(address, placeId, lat, lng, data.pickupAddress, data.pickupPlaceId, data.pickupLat, data.pickupLng)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: [path],
          message:
            leg === 'back'
              ? 'Your stop on the way back is the same as your pickup address — your ride home ends there. Remove the stop, or pick the place you want to stop at on the way back.'
              : 'Your stop is the same as your pickup address. Remove the stop, or pick the place you want to stop at on the way.',
        });
      }
      if (
        samePlace(address, placeId, lat, lng, data.dropoffAddress, data.dropoffPlaceId, data.dropoffLat, data.dropoffLng)
      ) {
        ctx.addIssue({
          code: 'custom',
          path: [path],
          message:
            leg === 'back'
              ? 'Your stop on the way back is the same as your destination — the ride back starts there. Remove the stop, or pick the place you want to stop at on the way back.'
              : 'Your stop is the same as your destination. Remove the stop, or pick the place you want to stop at on the way.',
        });
      }
    };
    if (stopText(data.stopAddress)) {
      checkStop(data.stopAddress!, data.stopPlaceId, data.stopLat, data.stopLng, 'stopAddress', 'there');
    }
    if (stopText(data.returnStopAddress)) {
      if (!data.returnTrip) {
        ctx.addIssue({
          code: 'custom',
          path: ['returnStopAddress'],
          message: 'A stop on the way back needs a round trip — tick "I need a return trip" or remove the stop',
        });
      } else {
        checkStop(
          data.returnStopAddress!,
          data.returnStopPlaceId,
          data.returnStopLat,
          data.returnStopLng,
          'returnStopAddress',
          'back',
        );
      }
    }
  });

/**
 * Fill first/last name from a legacy single `contactName`.
 *
 * The form now posts contactFirstName + contactLastName. Anything already
 * integrated against the old single-field API - and every row written before
 * today - sends `contactName`. Splitting it here keeps one authority for the
 * rule instead of duplicating it in the route and the client, and means the
 * old shape keeps working rather than 400ing.
 *
 * Runs before validation, so a legacy caller sends "Maria Santos" and gets the
 * same result as a form that posted the two fields separately.
 */
function fillNamesFromLegacy(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw;
  const input = { ...(raw as Record<string, unknown>) };

  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const first = str(input.contactFirstName);
  const last = str(input.contactLastName);
  const legacy = str(input.contactName);

  if (!first && !last && legacy) {
    const gap = legacy.indexOf(' ');
    input.contactFirstName = gap === -1 ? legacy : legacy.slice(0, gap);
    input.contactLastName = gap === -1 ? '' : legacy.slice(gap + 1).trim();
  }

  return input;
}

export const tripRequestSchema = z.preprocess(fillNamesFromLegacy, tripRequestObject);

export type TripRequestInput = z.infer<typeof tripRequestObject>;

/** The full name, as one string — what /ops, emails and the manifest read. */
export function fullName(data: Pick<TripRequestInput, 'contactFirstName' | 'contactLastName'>): string {
  return `${data.contactFirstName} ${data.contactLastName}`.trim();
}

/**
 * Round `now` up to the next 15 minutes, +lead, as a value for
 * <input type="datetime-local">. The lead defaults to the public 4 hours;
 * a proven staff session passes 0 (lib/staff-booking.ts).
 *
 * Rendered in Charlotte time, not the device's. A customer booking from a
 * phone still set to Pacific would otherwise see a floor three hours off the
 * one the server enforces and get rejected for a time the picker offered.
 */
export function minDateTimeLocal(now = new Date(), leadMs: number = MIN_LEAD_TIME_MS): string {
  const floor = new Date(now.getTime() + leadMs);
  // Round up on the instant, so the 15-minute grid survives the zone change.
  const rounded = new Date(Math.ceil(floor.getTime() / 900_000) * 900_000);
  return toLocalDateTimeInput(rounded);
}

/** Resolves ANY line, including unavailable ones, so /ops renders legacy rows. */
export function serviceLabel(value: string): string {
  return ALL_SERVICE_LINES.find((s) => s.value === value)?.label ?? value;
}

/** Brand name only — for customer-facing copy and PII-free alert titles. */
export function serviceShortName(value: string): string {
  return ALL_SERVICE_LINES.find((s) => s.value === value)?.short ?? value;
}

/** First 8 characters of the uuid — the human-quotable reference. */
export function shortRef(id: string): string {
  return id.slice(0, 8);
}

/**
 * Legacy `?service=` values that must land somewhere real.
 *
 * `pet` was the canonical pet line until 2026-09-26. It is still in
 * ALL_SERVICE_LINES so historical rows render, but it is no longer requestable
 * — so without this alias an inbound /request?service=pet link (there are
 * seven live SEO pages' worth, plus anything already shared) would fail the
 * requestable check and silently degrade to `care`. A pet owner would land on
 * the medical form.
 */
const LEGACY_SERVICE_ALIASES: Record<string, ServiceLine> = { pet: 'winnie' };

/**
 * Resolve a retired service-line value to its replacement, or return it
 * unchanged. Anything unrecognised passes straight through so the caller's own
 * validation still reports it.
 *
 * Used on BOTH inbound paths — the `?service=` query param and the POST body.
 * A browser holding a bundle cached before the rename posts the old value, and
 * rejecting that costs a real booking for as long as the cache lives.
 */
export function resolveServiceAlias<T extends string | undefined | null>(raw: T): T | ServiceLine {
  return raw && LEGACY_SERVICE_ALIASES[raw] ? LEGACY_SERVICE_ALIASES[raw] : raw;
}

/** Normalise an arbitrary `?service=` param to a valid line, defaulting to care. */
/**
 * Did `?service=` actually name a line we offer?
 *
 * coerceServiceLine always returns something, so its result cannot distinguish
 * "the visitor chose Scholar" from "the visitor asked for Guardian, which we no
 * longer take, and got Care". That difference decides whether /request states
 * the decision or opens the picker — and stating a decision the visitor did not
 * make is worse than asking, because they came here wanting something else.
 *
 * Aliases count as honoured: ?service=pet resolves to Winnie, which IS what
 * they asked for under its old name.
 */
export function serviceWasHonoured(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const aliased = resolveServiceAlias(raw);
  return SERVICE_VALUES.includes(aliased as ServiceLine);
}

export function coerceServiceLine(raw: string | undefined | null): ServiceLine {
  // Aliases resolve BEFORE the requestable check, or a retired value never
  // reaches its replacement.
  const aliased = resolveServiceAlias(raw);
  return SERVICE_VALUES.includes(aliased as ServiceLine) ? (aliased as ServiceLine) : 'care';
}
