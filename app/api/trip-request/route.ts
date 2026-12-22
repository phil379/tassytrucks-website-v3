import { NextResponse } from 'next/server';
import {
  fullName,
  resolveServiceAlias,
  tripRequestSchema,
  UNAVAILABLE_SERVICE_LINES,
} from '@/lib/trip-request';
import { estimateTrip, formatRange } from '@/lib/quote';
import { hotelPriceMismatch, isHotelSmokeTest, quoteFromHotel } from '@/lib/hotel-price';
import { hotelQuoteServer } from '@/lib/hotel-price.server';
import { airportPriceMismatch, airportQuote, quoteFromAirport } from '@/lib/airport-price';
import { attributionSlug } from '@/lib/hotel-card';
import { resolvePoint } from '@/lib/zip-centroids';
import { withUnit } from '@/lib/address-unit';
import { unpricedFor } from '@/lib/price-fallback';
import { isOutOfAreaPickup, outOfAreaNote, serviceAreaMiles } from '@/lib/service-area';
import { supabaseAdmin, TRIP_REQUESTS_TABLE } from '@/lib/supabase-admin';
import { nextTripNumber } from '@/lib/trip-number';
import { looksLikeTestIdentity } from '@/lib/test-data';
import { fireNotifications, type FacilityAlertContext } from '@/lib/notifications';
import { clientIp, rateLimit } from '@/lib/rate-limit';
import { containsNul, MAX_REQUEST_BODY_CHARS } from '@/lib/request-guards';
import { coerceLatLng, pricingPoint, roadDistance, roadDistanceVia } from '@/lib/road-distance';
import { STOP_FEE_CENTS } from '@/lib/stops';
import { entryPointFromSource, validateDetails, type DetailValidation } from '@/lib/trip-details';
import { payAtBookingEligible } from '@/lib/pay-at-booking';
import { BLACK_FRIDAY, blackFridayActive, blackFridayDiscount } from '@/lib/promo';
import { confirmTrip } from '@/lib/ops-confirm';
import { createHash } from 'node:crypto';
import {
  buildCareConsentText, buildCareIntakeRecord, careIntakeSchema, CARE_PLAN_NOT_AVAILABLE, isAccompaniedMinor, isPayerEnabled,
} from '@/lib/care-intake';
import { buildSmsConsent } from '@/lib/sms-consent';
import { buildFamilyPhones, rideTrackingEnabled, type FamilyPhoneValues } from '@/lib/ride-link';
import { parseLocalDateTime } from '@/lib/time';
import { sanitizeStaffMarker } from '@/lib/staff-booking.server';
import { BOOKINGS_PAUSED_MESSAGE, bookingsPaused } from '@/lib/bookings-paused';
import { WHEELCHAIR_FORM_CLOSED_ERROR, wheelchairRidesOpen } from '@/lib/wheelchair-waitlist';
import { currentFacilitySession } from '@/lib/facility-auth';
import { resolvePayer } from '@/lib/facility.server';
import {
  bookableLinesFor, canBook, facilityTripExtrasSchema, initialPaymentStatus,
} from '@/lib/facility';

/**
 * Submissions allowed per IP per hour.
 *
 * Deliberately a knob rather than a literal. Two reasons:
 *
 *   1. A clinic or office coordinator booking rides for several patients comes
 *      from one NAT'd IP shared with the whole building. Five is fine for a
 *      household and wrong for a facility partner, which is the customer the
 *      NEMT side is trying to win.
 *   2. The Playwright suite submits more in one run than any real visitor
 *      would, and a 429 there fails tests that are asserting something else
 *      entirely. playwright.config.ts sets this high for the test server.
 *
 * This is a speed bump against form spam, not a security control -
 * lib/rate-limit.ts is explicit about why (per-instance memory on serverless).
 */
const REQUESTS_PER_IP_PER_HOUR = Number(process.env.TRIP_REQUEST_RATE_LIMIT) || 5;

/**
 * The same knob for a SIGNED-IN facility, and the reason the note above was
 * written before there was anything to apply it to.
 *
 * Facility Phase 2 made case 1 real: a dialysis centre booking Monday's eight
 * patients from one building, behind one NAT'd IP, would hit 429 on the sixth
 * and the coordinator would conclude the portal is broken. Five is a household
 * limit; this is the partner we are trying to win.
 *
 * Claiming to be a facility to get the higher ceiling buys nothing: the
 * honeypot and the elapsedMs check run first, and a request with the flag and
 * no valid session is refused at the session check below without writing a row.
 * The worst a script gains is more rejections per hour.
 */
const FACILITY_REQUESTS_PER_HOUR = Number(process.env.FACILITY_TRIP_REQUEST_RATE_LIMIT) || 40;


export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Fastest a human plausibly fills this form. Below it, treat as a script. */
const MIN_FILL_MS = 3_000;

/**
 * POST /api/trip-request — the one write path for the request pipeline.
 *
 * Order matters: validate, store, then alert. The insert is the only step that
 * can fail the request. Notifications run after the row exists and can never
 * turn a captured request into a 500.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    const text = await request.text();
    // Refused before it is parsed: nothing a visitor can type comes near this size.
    if (text.length > MAX_REQUEST_BODY_CHARS) {
      return NextResponse.json({ ok: false, error: 'That request is too large.' }, { status: 413 });
    }
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ ok: false, error: 'Expected a JSON body.' }, { status: 400 });
  }

  // A NUL character cannot be stored, and used to surface as "we could not save your request" (500).
  if (containsNul(body)) {
    return NextResponse.json(
      { ok: false, error: 'Please check the form.', fieldErrors: { form: 'Remove any unusual characters and try again.' } },
      { status: 400 },
    );
  }

  const raw = (body ?? {}) as Record<string, unknown>;

  // A staff marker is worth only what its signature proves. Verify it here,
  // before anything reads it: an unverified staffMarker is deleted, and the
  // booking is then judged by the public rules, 4-hour lead included. A
  // verified one stays for the schema's lead check (lib/staff-booking.ts).
  sanitizeStaffMarker(raw);

  // ───────────────────────────────────────────────────────────────────────────
  // Bot checks. Both answer 200 with a null id so a script learns nothing from
  // the status code — and the CLIENT treats a null id as a failure, because a
  // request that was not stored must never render "Request received".
  //
  // The honeypot is `hp_token`, not `company`. `company`/`organization` is an
  // autofill category: browsers and password managers fill it from the saved
  // profile even when the field is off-screen, tabIndex -1 and aria-hidden.
  // That dropped two real submissions in production on 2026-09-25.
  //
  // `elapsedMs` is the signal that actually distinguishes a bot: a script posts
  // immediately, a person cannot complete this form in under three seconds. It
  // is optional so a client cached before this shipped still submits.
  // ───────────────────────────────────────────────────────────────────────────
  const trippedHoneypot = typeof raw.hp_token === 'string' && raw.hp_token.trim() !== '';
  const elapsed = typeof raw.elapsedMs === 'number' ? raw.elapsedMs : null;
  const submittedTooFast = elapsed !== null && elapsed < MIN_FILL_MS;

  if (trippedHoneypot || submittedTooFast) {
    // Logged, because a false positive here costs a booking and is otherwise
    // invisible — the only trace would be a customer who says they submitted.
    console.warn(
      `[trip-request] discarded as bot: honeypot=${trippedHoneypot} elapsedMs=${elapsed ?? 'absent'}`,
    );
    return NextResponse.json({ ok: true, id: null, stored: false });
  }

  // Declared here rather than in the facility block below because the rate
  // limit has to know, and the rate limit runs first.
  const wantsFacilityBooking = raw.facilityBooking === true;

  // The pause switch (Phil, 2026-11-20; lib/bookings-paused.ts): with
  // BOOKINGS_PAUSED=1 a NEW public booking is refused at the door, with the
  // reason stated, before any rate budget is spent or a row is written — the
  // form's pages show the same sentence instead of the form. Facility
  // bookings are a partner flow and are not paused; claiming to be one buys
  // a script nothing, because the session check below still refuses it
  // without writing a row (the same reasoning as the facility rate bucket).
  if (bookingsPaused() && !wantsFacilityBooking) {
    return NextResponse.json({ ok: false, error: BOOKINGS_PAUSED_MESSAGE }, { status: 503 });
  }

  const ip = clientIp(request.headers);
  // Separate bucket, not just a bigger number: a shared office IP must not be
  // able to exhaust the retail allowance for everyone else behind it, and the
  // reverse.
  const limit = wantsFacilityBooking
    ? rateLimit(`trip-request:facility:${ip}`, FACILITY_REQUESTS_PER_HOUR, 60 * 60 * 1000)
    : rateLimit(`trip-request:${ip}`, REQUESTS_PER_IP_PER_HOUR, 60 * 60 * 1000);
  if (!limit.ok) {
    // Say how long. "Too many requests" alone left a tester retrying blind for 16 minutes
    // (Muse, 2026-11-13). The limit is per connection, so a busy office can share one.
    const minutes = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
    return NextResponse.json(
      {
        ok: false,
        error: `We have had several requests from this connection in the last hour. Please try again in about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}, or call us at (704) 941-8508 and we will book it for you now.`,
      },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Resolve a retired service-line value to its replacement BEFORE anything
  // looks at it. `pet` became `winnie` on 2026-09-26, and `pet` is now in
  // UNAVAILABLE_SERVICE_LINES — so a browser still holding a bundle cached from
  // before the rename posts `pet` and would be refused by the guard below,
  // never even reaching the zod enum. That is a real booking lost for as long
  // as the cache lives.
  //
  // This has to run ahead of BOTH checks, not just the parse: the unavailable
  // guard is the earlier one, so aliasing after it would never fire.
  //
  // `resolveServiceAlias` is the same function coerceServiceLine uses on the
  // `?service=` query path, so the two inbound routes cannot drift apart.
  // ───────────────────────────────────────────────────────────────────────────
  if (typeof raw.serviceLine === 'string') {
    const resolved = resolveServiceAlias(raw.serviceLine);
    if (resolved !== raw.serviceLine) {
      console.info(
        `[trip-request] legacy service line "${raw.serviceLine}" resolved to "${resolved}" — stale client bundle`,
      );
      raw.serviceLine = resolved;
    }
  }

  // Explicit guard for lines that exist as a product but are not currently
  // bookable. The zod enum below already rejects these, but this states the
  // reason out loud and survives someone re-adding a line to the enum without
  // meaning to re-open requests for it.
  if (typeof raw.serviceLine === 'string' && UNAVAILABLE_SERVICE_LINES.includes(raw.serviceLine as never)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'That service is not currently accepting requests. Please call (704) 941-8508 to ask about availability.',
        fieldErrors: { serviceLine: 'Not currently available' },
      },
      { status: 400 },
    );
  }

  const parsed = tripRequestSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return NextResponse.json({ ok: false, error: 'Please check the form.', fieldErrors }, { status: 400 });
  }

  const data = parsed.data;

  // Phil, 2026-12-09 (Spec 2): rides where the rider stays in the
  // wheelchair are closed on every surface, and this route is the last
  // door — every booking writer (the public form, the facility console,
  // a saved facility passenger) lands here. No staff bypass: there is no
  // vehicle to send. The transfer value ('wheelchair_transfer') is NOT
  // refused; it books on the Care card like any ambulatory ride.
  if (data.mobility === 'wheelchair' && !wheelchairRidesOpen()) {
    return NextResponse.json(
      { ok: false, error: 'Please check the form.', fieldErrors: { mobility: WHEELCHAIR_FORM_CLOSED_ERROR } },
      { status: 400 },
    );
  }

  // The per-service answers get their own pass, against the spec rather than
  // against zod. A missing pet name or an unrecognised grade comes back here as
  // a field error keyed `details.<key>`, which is exactly what the form expects.
  //
  // OMITTING THE KEY ENTIRELY IS NOT THE SAME AS LEAVING IT BLANK. The form
  // always posts the object, even empty, so a customer always gets the
  // questions enforced. A caller that does not send the key at all is an older
  // integration that predates these questions, and the answer to that is a row
  // a dispatcher has to chase on the phone — not a rejected booking. Same rule
  // as the legacy single `contactName` field: keep the old shape working.
  const suppliedDetails = data.tripDetails !== undefined && data.tripDetails !== null;
  const detailCheck: DetailValidation = suppliedDetails
    ? validateDetails(data.serviceLine, data.tripDetails, { passengers: data.passengers, mobility: data.mobility })
    : { ok: true, values: {} };

  if (!detailCheck.ok) {
    const fieldErrors: Record<string, string> = {};
    for (const [key, message] of Object.entries(detailCheck.errors)) {
      fieldErrors[`details.${key}`] = message;
    }
    return NextResponse.json(
      { ok: false, error: 'Please check the form.', fieldErrors },
      { status: 400 },
    );
  }
  // Tassy Care intake. The form sends it on every Care ride: card (the only
  // enabled payment today) needs just an 18+ date of birth, which is checked and
  // NOT stored. A plan payer would need the full intake, but plans are disabled. The consent
  // text and hash are built HERE from the version in lib/care-intake.ts - the
  // browser only says which boxes were ticked - and the signing IP / agent /
  // time are stamped by the server, so the record proves what was shown.
  let careIntake: ReturnType<typeof buildCareIntakeRecord> | null = null;
  // Set from the VALIDATED intake below: a minor patient riding with the
  // required named adult. The quote further down reads it, so the stored
  // price never charges that adult as an extra passenger — the same
  // predicate the form's live estimate used (lib/care-intake.ts).
  let accompaniedMinor = false;
  if (data.careIntake !== undefined && data.careIntake !== null) {
    if (data.serviceLine !== 'care' || wantsFacilityBooking) {
      return NextResponse.json(
        { ok: false, error: 'Please check the form.', fieldErrors: { careIntake: 'Not used for this booking' } },
        { status: 400 },
      );
    }
    const intake = careIntakeSchema.safeParse(data.careIntake);
    if (!intake.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of intake.error.issues) {
        const key = `careIntake.${issue.path.join('.') || 'form'}`;
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return NextResponse.json({ ok: false, error: 'Please check the form.', fieldErrors }, { status: 400 });
    }
    // Plan billing is switched off (lib/care-intake.ts). The form disables these
    // options, so only a hand-built POST gets here: refuse it, never store it.
    if (!isPayerEnabled(intake.data.payer)) {
      return NextResponse.json(
        { ok: false, error: CARE_PLAN_NOT_AVAILABLE, fieldErrors: { 'careIntake.payer': CARE_PLAN_NOT_AVAILABLE } },
        { status: 400 },
      );
    }
    accompaniedMinor = isAccompaniedMinor(intake.data);
    careIntake = buildCareIntakeRecord(intake.data, {
      textHash: 'sha256:' + createHash('sha256').update(buildCareConsentText(intake.data.signerName ?? '')).digest('hex'),
      signedAt: new Date().toISOString(),
      ip: ip || null,
      ua: request.headers.get('user-agent')?.slice(0, 500) ?? null,
    });
  }
  // An empty object is stored as NULL, not as `{}`. A dispatcher scanning the
  // queue should be able to tell "this line asks nothing extra" from "they
  // answered nothing", and `{}` reads as neither.
  const validatedDetails = Object.keys(detailCheck.values).length > 0 ? detailCheck.values : null;
  // Text-message opt-in. Ignored on a facility booking: there the phone is the PASSENGER's, and a
  // coordinator ticking a box cannot consent for them. Merged AFTER validation because
  // validateDetails() drops keys it does not know, which is right for answers and wrong here.
  const smsConsent = wantsFacilityBooking ? null : buildSmsConsent(data.smsConsent, data.contactPhone);
  // "Where is my ride" family numbers. Only with the flag on AND the booking's text opt-in: they are
  // texted on the booking's consent, so without it they are not stored at all (lib/ride-link.ts).
  let familyPhones: FamilyPhoneValues = {};
  if (rideTrackingEnabled() && smsConsent) {
    const family = buildFamilyPhones(data.familyPhone1, data.familyPhone2, data.contactPhone, data.familyPermission === true);
    if (!family.ok) {
      return NextResponse.json({ ok: false, error: 'Please check the form.', fieldErrors: family.errors }, { status: 400 });
    }
    familyPhones = family.values;
  }
  const withConsent = smsConsent ? { ...(validatedDetails ?? {}), ...smsConsent, ...familyPhones } : validatedDetails;
  // HOTEL CARD ATTRIBUTION (lib/hotel-card.ts). Which hotel's card or link the booking came from,
  // kept only when it is a listed slug. Merged after validation for the same reason as consent.
  // It is NOT a price input: the price below is worked out from the two addresses alone.
  const sourceHotelSlug = attributionSlug(data.sourceHotelSlug);
  // RENEW ENTRY POINT (Tassy Wellness & Med-Spa). A booking that arrived on a /renew link
  // carries utm_source=renew in the stamped source string. The board renders trip_details
  // keys, so the entry point is stamped here, after validation, the same way as the hotel
  // slug. Only concierge/recovery can come from /renew; the value is allow-listed, never
  // free text from the URL.
  const entryPoint =
    data.serviceLine === 'concierge' || data.serviceLine === 'recovery'
      ? entryPointFromSource(typeof raw.source === 'string' ? raw.source : null)
      : null;
  const tripDetails =
    sourceHotelSlug || entryPoint
      ? {
          ...(withConsent ?? {}),
          ...(sourceHotelSlug ? { source_hotel_slug: sourceHotelSlug } : {}),
          ...(entryPoint ? { entry_point: entryPoint } : {}),
        }
      : withConsent;

  // ───────────────────────────────────────────────────────── facility context
  //
  // Facility Phase 2. One write path, not two: a facility booking is a retail
  // booking with an account attached, so it runs through everything above
  // unchanged and only the columns below differ.
  //
  // THREE RULES, each of which is the whole point:
  //
  //  1. `facility_id` comes from the SESSION COOKIE, never the body. A facility
  //     id accepted off a form is one coordinator billing another facility's
  //     account. facilityTripExtrasSchema has no such field on purpose.
  //
  //  2. A facility booking that cannot be attributed FAILS. It is never quietly
  //     downgraded to retail. The coordinator pressed a button that said "on
  //     the Memorial account"; storing that trip with payer 'passenger' would
  //     send a patient an invoice for a ride their clinic agreed to cover, and
  //     nothing on screen would have said so. An expired session is a 401 they
  //     can act on.
  //
  //  3. The session is only read when the client ASKS for a facility booking.
  //     currentFacilitySession() calls getUser(), which is a round trip to the
  //     auth server, and making every retail booking on the public form pay for
  //     it would be a real latency cost for a case that does not apply. A
  //     retail POST that sets the flag with no cookie gets a 401, not a
  //     silently retail row — see rule 2.
  //
  // `wantsFacilityBooking` is resolved up with the rate limit, which needs it.

  let facilityColumns: Record<string, unknown> = {};
  let facilityUserEmail: string | null = null;
  let facilityAlert: FacilityAlertContext | undefined;

  if (wantsFacilityBooking) {
    const session = await currentFacilitySession();
    if (!session) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Your sign-in has expired, so we could not put this on your account. Ask us for a new link, or call (704) 941-8508 and we will book it for you.',
        },
        { status: 401 },
      );
    }

    // canBook() is the credit decision, and 'pending' + invoice_weekly is the
    // case it exists for: a stranger must not be able to open a weekly-invoice
    // account and start accruing charges before anyone has approved it. A
    // patient_card account carries no credit exposure and is let through.
    if (!canBook(session.facility)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Your account is still with us for approval, so it cannot be billed yet. Call (704) 941-8508 and we will take this booking by phone today.',
        },
        { status: 403 },
      );
    }

    // THE PICKER IS UI; THIS IS THE RULE. A vet clinic must not be able to book
    // Tassy Concierge, by a stale link, a cached bundle or a hand-crafted POST.
    // Crossing the passenger type is never a booking anyone wanted and reaches
    // a driver as a job the vehicle cannot do.
    if (!bookableLinesFor(session.facility.kind).some((l) => l.value === data.serviceLine)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'That service is not available on your account. Call (704) 941-8508 if you think it should be.',
          fieldErrors: { serviceLine: 'Not available on this account' },
        },
        { status: 400 },
      );
    }

    const extras = facilityTripExtrasSchema.safeParse({
      facilityRef: raw.facilityRef,
      authorizedBy: raw.authorizedBy,
      payer: raw.payer,
    });

    if (!extras.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of extras.error.issues) {
        const key = issue.path.join('.') || 'form';
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return NextResponse.json(
        { ok: false, error: 'Please check the form.', fieldErrors },
        { status: 400 },
      );
    }

    // The facility's billing mode decides unless the coordinator overrode it on
    // this one trip. A dialysis centre has standing patients on account AND
    // one-off self-payers; that is a per-trip question, not a per-facility
    // setting the requester cannot see.
    const payer = resolvePayer(session.facility, extras.data.payer ?? null);

    // A saved passenger id is accepted only after proving it belongs to THIS
    // facility. Without that check a guessed id would link one clinic's trip to
    // another clinic's roster -- the same class of mistake facility_id from the
    // body would have been.
    let facilityPatientId: string | null = null;
    const claimedPatient = typeof raw.facilityPatientId === 'string' ? raw.facilityPatientId : null;
    if (claimedPatient) {
      const { data: owned } = await supabaseAdmin()
        .from('facility_patients')
        .select('id')
        .eq('id', claimedPatient)
        .eq('facility_id', session.facilityId)
        .maybeSingle();
      // Silently dropped rather than rejected: an archived or stale profile
      // must not cost the coordinator the booking. The trip still stores.
      facilityPatientId = owned?.id ?? null;
    }

    facilityUserEmail = session.email || null;
    facilityAlert = { facilityName: session.facility.name, facilityRef: extras.data.facilityRef || null, payer };
    facilityColumns = {
      facility_id: session.facilityId,
      facility_user_id: session.facilityUserId,
      facility_patient_id: facilityPatientId,
      facility_ref: extras.data.facilityRef || null,
      payer,
      // 'on_account' for a facility payer, 'unpaid' for a passenger payer. The
      // dashboard counts only on-account trips toward what the facility owes,
      // so getting this wrong is a wrong invoice, not a cosmetic flag.
      payment_status: initialPaymentStatus(payer),
    };
  }

  const source = typeof raw.source === 'string' ? raw.source.slice(0, 500) : null;
  // The visitor's browser string is deliberately NOT stored on the ride row: nothing needs it to
  // deliver a ride (privacy audit 2026-10-24). A signed care consent still records it above, as evidence.

  // ── Stops (lib/stops.ts). The schema has already ruled on the line, the
  // leg and the "same as one of the ends" cases. What remains is the
  // standard the two ends are held to: a stop must be placeable — a picked
  // point, or a typed address with a ZIP we serve — or the route through it
  // can be neither priced nor driven. Refused here with a field error,
  // never silently dropped and never silently priced as a direct trip.
  const stopPoint = coerceLatLng({ lat: data.stopLat, lng: data.stopLng });
  const returnStopPoint = coerceLatLng({ lat: data.returnStopLat, lng: data.returnStopLng });
  const hasStop = Boolean(data.stopAddress?.trim());
  const hasReturnStop = Boolean(data.returnStopAddress?.trim());
  const stopFieldErrors: Record<string, string> = {};
  if (hasStop && !resolvePoint(stopPoint, data.stopAddress)) {
    stopFieldErrors.stopAddress =
      'Pick your stop from the list as you type, or add its ZIP code so we can find it';
  }
  if (hasReturnStop && !resolvePoint(returnStopPoint, data.returnStopAddress)) {
    stopFieldErrors.returnStopAddress =
      'Pick your stop on the way back from the list as you type, or add its ZIP code so we can find it';
  }
  if (Object.keys(stopFieldErrors).length > 0) {
    return NextResponse.json(
      { ok: false, error: 'Please check the form.', fieldErrors: stopFieldErrors },
      { status: 400 },
    );
  }

  // The SAME measured distance the visitor was shown, fetched again here rather
  // than trusted from the body - a price the browser can edit is not a price.
  // Cached in lib/road-distance.ts, so in practice this is the browser's own
  // lookup served back with no second call to Google. Null is fine: the engine
  // falls back to the straight-line estimate exactly as the form did.
  // With a stop, the measured route goes THROUGH it — each leg separately,
  // so the return leg's stop prices the way back, not the way there.
  const pickupPoint = coerceLatLng({ lat: data.pickupLat, lng: data.pickupLng });
  const dropoffPoint = coerceLatLng({ lat: data.dropoffLat, lng: data.dropoffLng });
  // PRICING POINTS (lib/road-distance.ts pricingPoint, Phil 2026-11-21). An
  // airport end is measured — and fallback-priced — as the canonical CLT
  // terminal point, whichever pin the rider picked for the airport's
  // address: the ride ends at the terminal, so the band must not depend on
  // the pin. These feed ONLY the distance measurement and the estimate
  // below. The rider's actual pins stay in pickupPoint / dropoffPoint for
  // everything else: the hotel check, the stored pickup_lat/lng and
  // dropoff_lat/lng, and the service-area measurement further down.
  const pickupPricingPoint = pricingPoint(pickupPoint);
  const dropoffPricingPoint = pricingPoint(dropoffPoint);
  const measured =
    pickupPricingPoint && dropoffPricingPoint
      ? stopPoint
        ? await roadDistanceVia(pickupPricingPoint, stopPoint, dropoffPricingPoint)
        : // A stop typed with a ZIP but never picked: there is no point to
          // measure through, so the direct measured miles must NOT win — the
          // engine falls back to centroid routing through the stop, exactly
          // as the form's estimate did.
          hasStop
          ? null
          : await roadDistance(pickupPricingPoint, dropoffPricingPoint)
      : null;
  const measuredReturn =
    pickupPricingPoint && dropoffPricingPoint && returnStopPoint
      ? await roadDistanceVia(dropoffPricingPoint, returnStopPoint, pickupPricingPoint)
      : // Only the way there has a stop: the way back is the direct drive,
        // measured as itself — it does not retrace the outbound detour.
        pickupPricingPoint && dropoffPricingPoint && stopPoint
        ? await roadDistance(dropoffPricingPoint, pickupPricingPoint)
        : null;

  // Recomputed here from the coordinates that arrived, never taken from the
  // request body. Null whenever the addresses were typed instead of picked -
  // there is nothing to measure, and a guessed price is worse than none.
  const quoted = estimateTrip({
    serviceLine: data.serviceLine,
    roadMiles: measured?.miles ?? null,
    // The stops, leg by leg: picked points plus the typed text for the ZIP
    // fallback, and the measured return route when the way back has a stop.
    stop: stopPoint,
    stopAddress: data.stopAddress,
    returnStop: returnStopPoint,
    returnStopAddress: data.returnStopAddress,
    returnRoadMiles: measuredReturn?.miles ?? null,
    // Read from the VALIDATED details, so the stored estimate matches the one
    // on screen. The engine ignores it off Recovery.
    escort: tripDetails?.escort === 'yes',
    // Same rule as the form: read from the VALIDATED details, Care ambulatory only.
    treatmentDay: tripDetails?.flat_round_trip === 'yes',
    pickup: pickupPricingPoint,
    dropoff: dropoffPricingPoint,
    // The typed addresses are passed too, so a row with no picked place still
    // gets a ZIP-derived estimate rather than a blank in the ops queue.
    pickupAddress: data.pickupAddress,
    dropoffAddress: data.dropoffAddress,
    requestedAt: data.requestedAt,
    passengers: data.passengers,
    // From the validated care intake above: the adult required to ride
    // with a minor patient is not an extra passenger.
    accompaniedMinor,
    returnTrip: data.returnTrip,
    // Wheelchair moves Tassy Care onto the WAV card. The form has always
    // collected this; until now the price ignored it.
    mobility: data.mobility,
  });

  // HOTEL ZONE PRICE. Decided here, from the coordinates, never from a `?hotel=` link or from the
  // price the browser says it saw. Null for every trip that is not a listed hotel <-> CLT ride, and
  // then nothing below changes. A hotel price is flat: no surcharge of any kind (lib/hotel-price.ts).
  // A booking with a stop is never a hotel price: the flat rate prices the direct hotel <-> CLT
  // run, so a stop takes the trip onto the normal card, priced through the stop — the same price
  // the form showed when the stop was added.
  const hotel =
    hasStop || hasReturnStop
      ? null
      : await hotelQuoteServer({
          serviceLine: data.serviceLine,
          mobility: data.mobility,
          pickup: pickupPoint,
          dropoff: dropoffPoint,
          returnTrip: data.returnTrip,
        });
  // A client that SENT a hotel price must have been shown the same one. Anything else (another
  // amount, or a hotel price for a trip that is not a hotel trip) is refused with nothing stored.
  if (hotelPriceMismatch(data.hotelQuotedCents, hotel)) {
    console.warn(
      `[trip-request] refused: client hotel price ${data.hotelQuotedCents} vs server ${hotel?.chargedCents ?? 'none'}`,
    );
    return NextResponse.json(
      {
        ok: false,
        error: 'That price is out of date. Reload the page to see the current price, or call (704) 941-8508.',
        fieldErrors: { hotelQuotedCents: 'Price changed' },
      },
      { status: 409 },
    );
  }

  // CLT AIRPORT FLAT PRICE (lib/airport-price.ts). Decided here, from the RAW coordinates
  // and the same measured miles the estimate above used — never from the body. Below the
  // hotel price in precedence: it is only computed when there is no hotel price, so a
  // listed hotel <-> CLT trip is always the hotel's price. A booking with a stop is never
  // an airport price either: the flat price prices the direct run, the same rule as the
  // hotel price above.
  const airport =
    hotel || hasStop || hasReturnStop
      ? null
      : airportQuote({
          serviceLine: data.serviceLine,
          mobility: data.mobility,
          pickup: pickupPoint,
          dropoff: dropoffPoint,
          roadMiles: measured?.miles ?? null,
          returnTrip: data.returnTrip,
        });
  // The same guard as the hotel price: a client that SENT an airport price must have been
  // shown the same one the server works out.
  if (airportPriceMismatch(data.airportQuotedCents, airport)) {
    console.warn(
      `[trip-request] refused: client airport price ${data.airportQuotedCents} vs server ${airport?.chargedCents ?? 'none'}`,
    );
    return NextResponse.json(
      {
        ok: false,
        error: 'That price is out of date. Reload the page to see the current price, or call (704) 941-8508.',
        fieldErrors: { airportQuotedCents: 'Price changed' },
      },
      { status: 409 },
    );
  }

  // Only a real estimate is stored as a number. A 'quote-only' answer (Scholar,
  // or a trip past the last band) is NOT a price and must not be written into
  // the estimate columns, where /ops would read it as one.
  let estimate = hotel
    ? quoteFromHotel(hotel)
    : airport
      ? quoteFromAirport(airport)
      : quoted?.kind === 'estimate'
        ? quoted
        : null;

  // BLACK FRIDAY (lib/promo.ts, Phil 2026-11-23): 10% off a firm online price booked
  // inside the window. Applied HERE, on the server's own estimate, before anything
  // downstream reads it — so the price text, the stored estimate, the pay-at-booking
  // charge and the receipt all carry the same discounted figure, and the row records
  // the discount itself (discount_label / discount_cents) for the receipt to itemise.
  // Hotel flat prices (their own intro pricing + price guard), airport flat prices
  // (their own price guard) and facility bookings (their own volume ladder) are
  // excluded; ranges and ZIP estimates have no firm price to discount. Driver pay
  // stays on the list fare (lib/discounts.ts).
  const promo =
    !hotel &&
    !airport &&
    !wantsFacilityBooking &&
    estimate &&
    estimate.exact &&
    estimate.lowCents === estimate.highCents &&
    blackFridayActive(new Date())
      ? { label: BLACK_FRIDAY.label, ...blackFridayDiscount(estimate.lowCents) }
      : null;
  if (promo && estimate) {
    estimate = { ...estimate, lowCents: promo.agreedCents, highCents: promo.agreedCents };
  }

  // What the confirmation screen and the auto-reply email tell the customer, so the price is
  // never first heard on a later phone call.
  // A range (low and high differ) is an estimate however it was measured, so it is never
  // `exact`: the screen and the email key their wording off these two flags.
  const priceIsRange = Boolean(estimate && estimate.lowCents !== estimate.highCents);
  const price = estimate
    ? { text: formatRange(estimate), exact: estimate.exact && !priceIsRange, range: priceIsRange }
    : null;

  // A PRICED line that still has no number: estimateTrip() could not place one end or both
  // (an address typed instead of picked, with no ZIP in it), or the trip is past the last band.
  // Scholar is the other 'quote-only' case and is priced by plan, so it is NOT marked.
  // Here the customer would otherwise see nothing where a price was promised, and a
  // dispatcher would see a row that looks like any other. See lib/price-fallback.ts.
  // A trip past the last price band ('quote-only', reason 'beyond-bands') is the same situation
  // for the dispatcher - no number, someone must quote it - so it gets the same marker.
  const { priceUnavailable, note: unpricedNote } = hotel || airport
    ? { priceUnavailable: false, note: null }
    : unpricedFor(quoted, {
        pickup: !resolvePoint({ lat: data.pickupLat, lng: data.pickupLng }, data.pickupAddress),
        dropoff: !resolvePoint({ lat: data.dropoffLat, lng: data.dropoffLng }, data.dropoffAddress),
      });

  // OUT-OF-AREA PICKUP (lib/service-area.ts, Phil 2026-11-20). The booking is still
  // captured, but the customer is told it is not a confirmed booking and that we will
  // call with a quote, and the row is marked for dispatch. Measured from the same
  // resolved point the estimate used — a picked place, else the typed ZIP's centroid;
  // no point at all keeps today's behaviour exactly. Facility bookings are not
  // measured: their pickups are the facility's business, not the retail area's.
  // A far DROPOFF from a Charlotte pickup is not this: it already landed as a
  // beyond-bands quote request above, untouched.
  // PAY-AT-BOOKING GUARD: this is computed here, BEFORE the pay-at-booking
  // decision below, and passed into it — a flagged booking is never
  // auto-confirmed or charged, however firm its price. It lands as a plain
  // quote request, exactly as the service-area decision intends.
  const pickupResolvedPoint = resolvePoint(pickupPoint, data.pickupAddress)?.point ?? null;
  const outOfArea = !wantsFacilityBooking && isOutOfAreaPickup(pickupResolvedPoint);
  const outOfAreaMiles = outOfArea ? serviceAreaMiles(pickupResolvedPoint) : null;

  // One internal_notes value carrying every marker that applies, the unpriced note
  // first so the [NEEDS PRICE] prefix check (lib/price-fallback.ts isNeedsPrice)
  // keeps reading the rows it reads today.
  const internalNotes =
    [unpricedNote, outOfArea ? outOfAreaNote(outOfAreaMiles) : null].filter(Boolean).join(' ') ||
    null;

  // PAY AT BOOKING (lib/pay-at-booking.ts, Phil 2026-11-20). A firm-price retail
  // booking on Care / Recovery / Concierge (and Winnie, when it opens) is confirmed
  // at booking and the rider pays the price on screen. Decided here, from the same
  // server-computed estimate the row will store — never from the body — and acted
  // on after the insert below. Wheelchair rides, ranges, ZIP estimates, unpriced,
  // out-of-area and facility bookings stay on the dispatcher flow, untouched.
  const payAtBooking = payAtBookingEligible({
    serviceLine: data.serviceLine,
    mobility: data.mobility,
    facility: wantsFacilityBooking,
    price: estimate
      ? { exact: price?.exact ?? false, lowCents: estimate.lowCents, highCents: estimate.highCents }
      : null,
    outOfArea,
  });

  // What dispatch reads: the picked address, then the door. The estimate above was
  // computed from the address alone, so a unit can never break the match.
  const pickupStored = withUnit(data.pickupAddress, data.pickupUnit);
  const dropoffStored = withUnit(data.dropoffAddress, data.dropoffUnit);

  let id: string;
  // Assigned before the insert so the same reference can be echoed on the confirmation screen.
  let tripNumber: string | null = null;
  try {
    tripNumber = await nextTripNumber();
    const { data: inserted, error } = await supabaseAdmin()
      .from(TRIP_REQUESTS_TABLE)
      .insert({
        service_line: data.serviceLine,
        // Human-friendly reference, assigned here (see lib/trip-number.ts).
        trip_number: tripNumber,
        // contact_name stays the combined value: /ops, the notification
        // templates and every row written before the split all read it.
        contact_name: fullName(data),
        contact_first_name: data.contactFirstName,
        contact_last_name: data.contactLastName,
        contact_phone: data.contactPhone,
        contact_email: data.contactEmail || null,
        // trip_requests has carried is_test_data since before the dispatch board
        // shipped, and the board, the KPI counts and the dashboard all filter on
        // it -- while every booking written here left it to default false. A
        // plus-tagged address is Phil (or a friend) walking the funnel; keep
        // those bookings off the board and out of the revenue numbers.
        // On a facility booking the contact email is the PASSENGER'S, so the
        // retail check alone would miss Phil walking the funnel as a test
        // facility and put the trip on the real dispatch board. Check the
        // signed-in coordinator too.
        // A HOTEL ride uses the narrower smoke-test rule (lib/hotel-price.ts): only
        // name+tag@tassytrucks.com is test data, so a real guest at name+qa@gmail.com stays on the
        // board and counts toward the intro. A signed-in facility coordinator is still checked.
        is_test_data: hotel
          ? isHotelSmokeTest(data.contactEmail) || looksLikeTestIdentity(facilityUserEmail)
          : looksLikeTestIdentity(data.contactEmail) || looksLikeTestIdentity(facilityUserEmail),
        preferred_contact: data.preferredContact,
        pickup_address: pickupStored,
        dropoff_address: dropoffStored,
        // Charlotte wall-clock -> UTC instant. Never `new Date(naiveString)`
        // here: this function runs in UTC and would shift the trip 4 hours.
        requested_at: parseLocalDateTime(data.requestedAt)!.toISOString(),
        return_trip: data.returnTrip,
        return_at:
          data.returnTrip && data.returnAt
            ? (parseLocalDateTime(data.returnAt)?.toISOString() ?? null)
            : null,
        // Set only when the visitor PICKED a suggestion. A typed address leaves
        // these null, which is how a later mileage quote can tell which rows it
        // can measure and which have to be geocoded first.
        pickup_place_id: data.pickupPlaceId || null,
        pickup_lat: data.pickupLat ?? null,
        pickup_lng: data.pickupLng ?? null,
        dropoff_place_id: data.dropoffPlaceId || null,
        dropoff_lat: data.dropoffLat ?? null,
        dropoff_lng: data.dropoffLng ?? null,
        estimate_low_cents: estimate?.lowCents ?? null,
        estimate_high_cents: estimate?.highCents ?? null,
        estimate_miles: estimate?.miles ?? null,
        // Only true when the range was on screen. An estimate computed for the
        // ops queue while the public display is off is not a promise.
        estimate_shown: Boolean(estimate && data.estimateShown),
        // Black Friday only: every other insert leaves both columns null, exactly as
        // before. The discounted estimate above plus these two columns are what let
        // the receipt itemise the discount and still foot (lib/receipt-email.ts).
        ...(promo ? { discount_label: promo.label, discount_cents: promo.discountCents } : {}),
        // Marks a row that has no price so /ops shows it as one that needs a price.
        ...(internalNotes ? { internal_notes: internalNotes } : {}),
        passengers: data.passengers ?? 1,
        mobility: data.mobility || null,
        vehicle_notes: data.vehicleNotes || null,
        // Validated above, never the raw body. See lib/trip-details.ts.
        trip_details: tripDetails,
        // Null unless a payer-billed Tassy Care ride. See the block above.
        care_intake: careIntake,
        source,
        // Only on a hotel zone booking, so every other insert is unchanged (and keeps working before
        // the migration is applied). card_price_cents is the standard card price for the booking;
        // driver pay is derived from it in the ops repo, never from the charged amount above.
        ...(hotel
          ? {
              card_price_cents: hotel.cardPriceCents,
              hotel_slug: hotel.slug,
              hotel_zone: hotel.zone,
              hotel_intro: hotel.introApplied,
            }
          : {}),
        // Only on an airport-band booking: the band price stored as the card price, so
        // driver pay is derived from it in the ops repo exactly as it is for a hotel
        // booking, never from anything else. Every other insert leaves the column unset.
        ...(airport ? { card_price_cents: airport.cardPriceCents } : {}),
        // Booking-time stops (STOP_01 migration), leg by leg, only when the
        // booking has them — every other insert is unchanged and keeps
        // working before the migration is applied. The fee columns record
        // what the stored estimate charged per leg (estimate_low/high_cents
        // already include them, so ops confirms the stored total and never
        // recomputes); on a quote-only trip the fee recorded is the flat fee
        // that will apply when dispatch prices it.
        ...(hasStop
          ? {
              stop_address: data.stopAddress!.trim(),
              stop_place_id: data.stopPlaceId || null,
              stop_lat: data.stopLat ?? null,
              stop_lng: data.stopLng ?? null,
              stop_fee_cents: estimate?.stopFeeCents || STOP_FEE_CENTS,
            }
          : {}),
        ...(hasReturnStop
          ? {
              return_stop_address: data.returnStopAddress!.trim(),
              return_stop_place_id: data.returnStopPlaceId || null,
              return_stop_lat: data.returnStopLat ?? null,
              return_stop_lng: data.returnStopLng ?? null,
              return_stop_fee_cents: estimate?.returnStopFeeCents || STOP_FEE_CENTS,
            }
          : {}),
        // Empty for every retail booking, so this spread changes nothing there.
        // See the facility-context block above for where these come from and
        // why facility_id is not among the fields a form may set.
        ...facilityColumns,
      })
      .select('id')
      .single();

    // PostgREST does not throw — an ignored `error` is how rows silently vanish.
    if (error) throw new Error(error.message);
    if (!inserted?.id) throw new Error('Insert returned no id');

    id = inserted.id as string;
  } catch (err) {
    console.error('[trip-request] INSERT FAILED:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { ok: false, error: 'We could not save your request. Please call (704) 941-8508.' },
      { status: 500 },
    );
  }

  // Past this line the request is captured. Nothing below may change the status code.
  // The alert gets the VALIDATED details, the same object that went into the
  // row — never the raw body, or a dispatcher's email could be made to print
  // whatever a script chose to post.
  // The form's datetime-local values are naive Charlotte wall-clock strings.
  // The notification templates call `new Date(...)`, which on Vercel (UTC)
  // reads them 4-5 hours early ("6:00 AM" for a 10:00 AM pickup). Hand them real
  // instants, exactly as the stored row does, so every email agrees with /ops.
  const notifications = await fireNotifications(id, {
    ...data,
    pickupAddress: pickupStored,
    dropoffAddress: dropoffStored,
    requestedAt: parseLocalDateTime(data.requestedAt)?.toISOString() ?? data.requestedAt,
    returnAt: data.returnAt
      ? (parseLocalDateTime(data.returnAt)?.toISOString() ?? data.returnAt)
      : data.returnAt,
    tripDetails,
  }, tripNumber, facilityAlert, price, priceUnavailable, payAtBooking, outOfArea);

  // Confirm the pay-at-booking trips NOW, through the one confirm path a
  // dispatcher uses (lib/ops-confirm.ts): confirmation code, Stripe Payment
  // Link at the stored firm price, confirmation email with the pay button,
  // row stamped confirmed, rider text pinged. The rider's next screen is the
  // pay step (payNow below). A failure here NEVER loses the booking: the row
  // stays a plain request, dispatch confirms it the way they always have, and
  // the rider sees the ordinary "Request received" screen — the auto-reply
  // they just got promised the pay link "follows with your confirmation",
  // which stays true on that path too.
  let payNow: { url: string; amountCents: number } | null = null;
  if (payAtBooking) {
    try {
      const confirmed = await confirmTrip({
        id,
        agreedCents: estimate!.lowCents,
        onAccount: false,
        refuseClosed: true,
        refuseIfAlreadyConfirmed: true,
      });
      if (confirmed.ok && confirmed.payUrl) {
        payNow = { url: confirmed.payUrl, amountCents: confirmed.amountCents };
      } else if (!confirmed.ok) {
        console.error('[trip-request] pay-at-booking confirm did not complete:', confirmed.code, 'trip', id);
      } else {
        // Confirmed but no pay link (Stripe not configured on this deployment):
        // the trip is confirmed and dispatch can send the link from the queue.
        console.error('[trip-request] pay-at-booking trip confirmed without a pay link:', id);
      }
    } catch (e) {
      console.error('[trip-request] pay-at-booking confirm failed (booking kept as a request):', e);
    }
  }

  return NextResponse.json(
    { ok: true, id, tripNumber, notifications, price, priceUnavailable, payNow, outOfArea },
    { status: 200 },
  );
}
