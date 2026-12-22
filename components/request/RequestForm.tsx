'use client';

import { FAMILY_PERMISSION_LABEL } from '@/lib/ride-link-copy';
import { SMS_CONSENT_LABEL, SMS_CONSENT_DISCLOSURE } from '@/lib/sms-consent';
import { useEffect, useMemo, useRef, useState } from 'react';
import { prefillWhen } from '@/lib/text-link-prefill';
import { usePathname, useSearchParams } from 'next/navigation';
import { Loader2, CheckCircle2 } from 'lucide-react';
import {
  COPY,
  SERVICE_LINES,
  VEHICLE_NOTES_MAX,
  WAIT_TIME_LINES,
  coerceServiceLine,
  defaultMobilityFor,
  minDateTimeLocal,
  mobilityLabel,
  mobilityLabelFor,
  mobilityOptionsFor,
  maxPassengersFor,
  MIN_LEAD_TIME_MS,
  passengerLabelFor,
  tripRequestSchema,
  type ServiceLine,
  serviceShortName,
} from '@/lib/trip-request';
import { STAFF_MARKER_PARAM, staffLeadExemption } from '@/lib/staff-booking';
import AddressAutocomplete, { type ResolvedPlace } from '@/components/request/AddressAutocomplete';
import DateTimeField from '@/components/request/DateTimeField';
import { SCHOOL_PLANS, planBySlug } from '@/lib/school-plans';
import TripDetailsFields from '@/components/request/TripDetailsFields';
import ServiceSidePanel from '@/components/request/ServiceSidePanel';
import { detailsFor, validateDetails } from '@/lib/trip-details';
import { facilityTripExtrasSchema } from '@/lib/facility';
import { CARE_WAV, SHOW_ESTIMATES, estimateTrip, formatRange, formatUsd, isQuoteOnly, surchargesFor } from '@/lib/quote';
import { blackFridayActive, blackFridayDiscount } from '@/lib/promo';
import { wavBookAndPayNote } from '@/lib/wav';
import {
  WHEELCHAIR_CLOSED_LINE,
  WHEELCHAIR_JOIN_HREF,
  WHEELCHAIR_TRANSFER_LINE,
  wheelchairRidesOpen,
} from '@/lib/wheelchair-waitlist';
import { quoteFromHotelPrice } from '@/lib/hotel-price';
import { airportQuote, quoteFromAirportPrice } from '@/lib/airport-price';
import {
  PICK_ADDRESS_MESSAGE,
  PICK_TO_SEE_PRICE,
  PRICE_PENDING_MESSAGE,
  PRICE_RANGE_NOTE,
  priceKind,
  priceLabel,
} from '@/lib/price-fallback';
import CareIntakeFields, { EMPTY_CARE_INTAKE, type CareIntakeValues } from './CareIntakeFields';
import { careIntakeSchema, isAccompaniedMinor } from '@/lib/care-intake';
import { payAtBookingLine } from '@/lib/pay-at-booking';
import { pricingPoint } from '@/lib/road-distance';
import { OUT_OF_AREA_MESSAGE } from '@/lib/service-area';
import { freeCancellationSentence, REFUNDS_PATH } from '@/lib/refund-policy';
import {
  STOP_TERMS_LINE,
  stopAvailable,
  stopButtonLabel,
  stopFeeLine,
  stopHeading,
  stopIntro,
  type StopLeg,
} from '@/lib/stops';

const labelCls = 'block text-sm font-medium mb-1.5';

/**
 * Apartment, unit or suite, in its own box under an address.
 *
 * Typed into the address field it stops Google matching the building, so the visitor
 * types the whole address by hand and ends up with no price. Here it is uncontrolled and
 * read from the form on submit; the server joins it to the address for dispatch and
 * leaves it out of the price. Defined at module level so typing here is never reset by
 * the form re-rendering.
 */
function UnitField({ name }: { name: 'pickupUnit' | 'dropoffUnit' }) {
  return (
    <div className="mt-3">
      <label className={labelCls} htmlFor={name}>
        Apt, unit or suite <span className="ink-soft font-normal">(optional)</span>
      </label>
      <input
        id={name}
        name={name}
        type="text"
        className="form-field"
        autoComplete="address-line2"
        maxLength={40}
        placeholder="Apt, suite or unit"
      />
    </div>
  );
}

/**
 * Accessibility notes for anyone editing this form.
 *
 * The audience is wheelchair users, dialysis and post-surgical patients, and
 * their adult children filling this in one-handed on a phone. Three things here
 * are load-bearing, not decoration:
 *   1. every input has a real <label for>, plus aria-invalid + aria-describedby
 *      wiring it to its own error text;
 *   2. errors are ALSO summarised in a role="alert" region, because an inline
 *      <p> that appears next to a field is not announced by a screen reader
 *      unless focus happens to be there;
 *   3. focus moves to that summary on a failed submit, so a keyboard or screen
 *      reader user is told what happened instead of being silently returned to
 *      the top of a long form.
 */
/**
 * Facility context, passed only by /facility/request.
 *
 * Resolved SERVER-SIDE from the session cookie and passed down for DISPLAY and
 * for defaults. The id is not here and must not be: /api/trip-request reads
 * facility_id off the session itself, so nothing this component renders can
 * change which account a trip is billed to. All this prop does is tell the
 * coordinator which account they are on and ask the two questions a facility
 * booking adds.
 */
export type FacilityContext = {
  name: string;
  /** 'patient' / 'pet' / 'resident' — wording only, never stored. */
  passengerNoun: string;
  /** The facility's default payer, from its billing mode. The toggle's start. */
  defaultPayer: 'facility' | 'passenger';
  /**
   * The lines this account may book. A vet clinic never sees Tassy Concierge;
   * a dialysis centre never sees Winnie Ride. Resolved server-side from the
   * facility's kind — see bookableLinesFor() in lib/facility.ts.
   */
  allowedLines?: readonly { value: string; label: string }[];
  /**
   * The facility's own address, prefilled into Pickup.
   *
   * Almost every facility trip starts at the facility. Prefilling saves the
   * retyping AND is the difference between a quote appearing and the panel
   * sitting on "pick an address to see your price" — a coordinator typing
   * "DaVita Pineville" from memory never includes a ZIP, so the engine has
   * nothing to measure from. They can still overwrite it; it is a default,
   * not a lock.
   */
  address?: string | null;
  /**
   * The signed-in coordinator's own details, prefilled into "the person we call
   * back" so they are not retyped on every ride. Defaults only; all four fields
   * stay editable, and any that is empty leaves the input blank.
   */
  contact?: { firstName: string; lastName: string; phone: string; email: string };
  /**
   * A saved passenger, when the coordinator arrived from the Passengers screen.
   *
   * Name and mobility only. There is no age, date of birth or record number on
   * the profile to carry — see lib/facility.ts. The id rides along so the trip
   * links back and the profile's trip count stays true; the server re-checks it
   * belongs to this facility before storing it.
   */
  patient?: {
    id: string;
    name: string;
    mobility: string | null;
    /** Veterinary accounts only. Two dogs on one account are often both "Max". */
    breed?: string | null;
    ref: string | null;
  } | null;
};

export default function RequestForm({
  textLinkPrefill = false,
  initialService,
  servicePreselected = false,
  googleMapsApiKey,
  facility,
  hotelPrefill,
  rideTrackingEnabled = false,
  withServicePanel = false,
}: {
  initialService: ServiceLine;
  /**
   * From /airport?hotel=<slug>: the two addresses to start with, already picked. Display and
   * pre-fill only. The price is decided on the server from the coordinates, never from this.
   */
  hotelPrefill?: { pickup: ResolvedPlace; dropoff: ResolvedPlace; price?: { slug: string; chargedCents: number } };
  /** True when the URL carried ?service= — see the decided line below. */
  servicePreselected?: boolean;
  /** Set on /facility/request only. Undefined is the retail form, unchanged. */
  facility?: FacilityContext;
  /**
   * Passed down from a dynamically-rendered server component rather than read
   * from NEXT_PUBLIC_*, so rotating the key takes effect on the next request
   * instead of needing a rebuild. Undefined is a supported state: the address
   * fields degrade to plain text inputs.
   */
  googleMapsApiKey?: string;
  /**
   * RIDE_TRACKING_LINK_ENABLED, read on the server and passed down like googleMapsApiKey. When on,
   * a booking that opts into texts can list up to two family numbers for the "where is my ride" link.
   */
  rideTrackingEnabled?: boolean;
  /**
   * TEXT_TO_BOOK_MODE is on (dry_run or live), read on the server and passed down. Only then does a
   * `?when=` link pre-fill the pickup time. Off (the default) ignores it.
   */
  textLinkPrefill?: boolean;
  /**
   * Set on the public /request page only: the form renders beside a panel
   * showing the selected line's picture, name and starting price, and the
   * panel follows every service change (picker, decided line, or the
   * panel's own thumbnails — all of which run through changeService, so a
   * switch still resets mobility and details exactly as it does today).
   * The airport and facility forms leave this off and render as before.
   */
  withServicePanel?: boolean;
}) {
  const [smsChecked, setSmsChecked] = useState(false);
  /** The family-number fields: feature on, a retail booking, and the text box ticked. */
  const familyFieldsShown = rideTrackingEnabled && !facility && smsChecked;
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // A signed staff link (TassyOps "book a ride for a caller") carries a
  // marker that exempts this session from the 4-hour lead — dispatch books
  // the ride it just agreed on the phone. Shape only here; the server
  // verifies the signature and deletes a marker that does not prove itself,
  // so a hand-typed parameter changes nothing (lib/staff-booking.ts).
  const staffMarker = searchParams.get(STAFF_MARKER_PARAM);
  const staffExempt = staffLeadExemption(staffMarker);

  const [service, setService] = useState<ServiceLine>(initialService);
  /**
   * Show the picker only when the choice has NOT already been made.
   *
   * Arriving at /request?service=scholar means a parent has already chosen, on
   * a page that explained the service. Re-offering Care, Recovery, Concierge and
   * Winnie invites them to reconsider a decision they came here having made.
   * The decision is stated instead, with `change` as the escape hatch for the
   * parent who realises they actually need Care for a grandparent.
   */
  const [showServicePicker, setShowServicePicker] = useState(!servicePreselected);

  /**
   * What the picker offers. The full list for a retail visitor; only the lines
   * whose PASSENGER TYPE matches for a facility — a vet clinic booking an
   * airport transfer is not a booking anyone wanted, and it reaches a driver
   * as a job the vehicle cannot do.
   */
  const serviceOptions = facility?.allowedLines ?? SERVICE_LINES;

  /**
   * Mobility is a function of WHO is travelling, so it has to be state, not a
   * defaultValue. Switching to Winnie Ride must swap the whole question — a pet
   * owner should never be asked whether their dog uses a walker or a cane.
   *
   * The initial value honours `?mobility=` so the wheelchair-transport landing
   * page, which already deep-links `mobility=wheelchair`, arrives with the
   * right option selected instead of quietly defaulting to "walks unaided".
   */
  const [mobility, setMobility] = useState<string>(() => {
    // A saved passenger's mobility wins over the URL: the coordinator picked a
    // person, and that person's wheelchair is a fact about them, not a hint.
    const requested = facility?.patient?.mobility ?? searchParams.get('mobility');
    const allowed = mobilityOptionsFor(initialService).map((m) => m.value as string);
    return requested && allowed.includes(requested) ? requested : defaultMobilityFor(initialService);
  });

  /**
   * Who pays for THIS trip. Starts at the facility's own default and is a
   * per-trip question, because a dialysis centre has standing patients on
   * account and one-off self-payers in the same week. The server re-resolves
   * this against the facility's billing mode either way; the control exists so
   * the coordinator can see and change the answer, not so the browser decides
   * it.
   */
  const [payer, setPayer] = useState<'facility' | 'passenger'>(
    facility?.defaultPayer ?? 'facility',
  );

  /**
   * The per-service answers — pet breed, school, who signs the patient out.
   * Kept as plain strings here and coerced once, by the shared validator, so
   * the form and the server agree on what a number or a date means.
   */
  const [details, setDetails] = useState<Record<string, string>>((): Record<string, string> =>
    // ?flat=1 (the treatment-day landing page) pre-selects the flat round trip on Care.
    initialService === 'care' && searchParams.get('flat') === '1' ? { flat_round_trip: 'yes' } : {},
  );
  /** Tassy Care medical billing. Only sent when a payer is chosen on a Care ride. */
  const [care, setCare] = useState<CareIntakeValues>(EMPTY_CARE_INTAKE);

  // Booking-time stops (lib/stops.ts): one optional stop per leg, each with
  // the same lifted state as the two ends — the picked place plus the raw
  // text — so the estimate, the distance lookup and the submit all read the
  // same thing. `Open` is whether the rider expanded that leg's control.
  const [stopOpen, setStopOpen] = useState(false);
  const [stopPlace, setStopPlace] = useState<ResolvedPlace | null>(null);
  const [stopText, setStopText] = useState('');
  const [stopSuggest, setStopSuggest] = useState(false);
  const [returnStopOpen, setReturnStopOpen] = useState(false);
  const [returnStopPlace, setReturnStopPlace] = useState<ResolvedPlace | null>(null);
  const [returnStopText, setReturnStopText] = useState('');
  const [returnStopSuggest, setReturnStopSuggest] = useState(false);

  function changeService(next: ServiceLine) {
    setService(next);
    // Carry the answer over when it still exists in the new list (`other` does),
    // otherwise fall back to that line's sensible default.
    const allowed = mobilityOptionsFor(next).map((m) => m.value as string);
    setMobility((current) => (allowed.includes(current) ? current : defaultMobilityFor(next)));
    // Wipe the detail block. The keys overlap across lines by coincidence, not
    // by meaning — carrying a pet's name into a Scholar request would put a
    // dog's name where a child's belongs.
    setDetails({});
    // A stop cannot ride on a line that does not take stops (Scholar): clear
    // both legs rather than carry a pharmacy into a school route. Between
    // lines that do take stops the addresses are the rider's own and stay.
    if (!stopAvailable(next)) {
      setStopOpen(false);
      setStopPlace(null);
      setStopText('');
      setReturnStopOpen(false);
      setReturnStopPlace(null);
      setReturnStopText('');
    }
    setErrors((current) => {
      const kept: Record<string, string> = {};
      for (const [key, message] of Object.entries(current)) {
        if (!key.startsWith('details.')) kept[key] = message;
      }
      return kept;
    });
  }

  const [returnTrip, setReturnTrip] = useState(false);

  // Lifted out of the address fields so the estimate can react to them. Null
  // whenever the visitor edits an address after picking it — a price that
  // describes a corrected address is worse than no price.
  const [pickupPlace, setPickupPlace] = useState<ResolvedPlace | null>(hotelPrefill?.pickup ?? null);
  const [dropoffPlace, setDropoffPlace] = useState<ResolvedPlace | null>(hotelPrefill?.dropoff ?? null);
  /** Raw field text. Feeds the ZIP fallback when no place could be picked. */
  const [pickupText, setPickupText] = useState(hotelPrefill?.pickup.address ?? facility?.address ?? '');
  const [dropoffText, setDropoffText] = useState(hotelPrefill?.dropoff.address ?? '');
  /** True once Google's suggestions are loaded for that field. Only then must an address be picked. */
  const [pickupSuggest, setPickupSuggest] = useState(false);
  const [dropoffSuggest, setDropoffSuggest] = useState(false);
  /** Stops ride only on the lines lib/stops.ts allows, and only count once the rider has typed one. */
  const stopsSupported = stopAvailable(service);
  const stopActive = stopsSupported && stopOpen && stopText.trim().length > 0;
  const returnStopActive =
    stopsSupported && returnTrip && returnStopOpen && returnStopText.trim().length > 0;
  const stopLat = stopPlace?.lat ?? null;
  const stopLng = stopPlace?.lng ?? null;
  const returnStopLat = returnStopPlace?.lat ?? null;
  const returnStopLng = returnStopPlace?.lng ?? null;
  // `?when=YYYY-MM-DDTHH:mm` pre-fills the time (a text-to-book link), ONLY when the server passed
  // textLinkPrefill (TEXT_TO_BOOK_MODE on). Off: ignored, the form opens as before.
  const [whenValue, setWhenValue] = useState(() => prefillWhen(searchParams.get('when'), textLinkPrefill));
  /**
   * The date on its own, before a time is chosen (Muse item 28). A Saturday costs more whatever
   * the hour, so the panel prices the date at midday instead of showing a weekday number.
   */
  const [whenDate, setWhenDate] = useState('');
  const [passengers, setPassengers] = useState(1);
  // What the Passengers/Pets box actually shows while typing. Kept as raw
  // text so the field can be emptied and retyped; `passengers` above stays
  // the sanitized number every calculation reads.
  const [passengersText, setPassengersText] = useState('1');
  const [notes, setNotes] = useState('');
  const [preferred, setPreferred] = useState<'phone' | 'text' | 'email'>('phone');

  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // What the confirmation screen echoes back, so a visitor can see exactly what was captured.
  const [receipt, setReceipt] = useState<{
    tripNumber: string | null;
    when: string | null;
    price: { text: string; exact: boolean; range: boolean } | null;
    /** The server could not price the trip: say a dispatcher will, rather than show nothing. */
    priceUnavailable: boolean;
    /**
     * The pickup is outside the Charlotte service area (lib/service-area.ts): not a
     * confirmed booking, whatever the trip itself priced at — say so, and say a call
     * with a quote is what happens next.
     */
    outOfArea: boolean;
    /**
     * Pay at booking (lib/pay-at-booking.ts): the server confirmed the trip and
     * minted its pay link, so the confirmation screen's next step is paying —
     * the /pay address, which opens the branded Stripe checkout. Null on every
     * dispatcher-flow booking, where the screen is unchanged.
     */
    payNow: { url: string; amountCents: number } | null;
  } | null>(null);

  const errorSummaryRef = useRef<HTMLDivElement>(null);

  /**
   * When this form first rendered. The gap to submit is the real bot signal —
   * a script posts instantly; a person cannot fill this in under three seconds.
   * A ref, not state, so it is fixed at mount and never triggers a re-render.
   */
  const renderedAtRef = useRef<number>(Date.now());

  /** Errors for the detail block, keyed the way that block expects them. */
  const detailErrors = useMemo(() => {
    const out: Record<string, string> = {};
    for (const [key, message] of Object.entries(errors)) {
      if (key.startsWith('details.')) out[key.slice('details.'.length)] = message;
    }
    return out;
  }, [errors]);

  const [minDateTime, setMinDateTime] = useState('');
  useEffect(
    () => setMinDateTime(minDateTimeLocal(new Date(), staffExempt ? 0 : MIN_LEAD_TIME_MS)),
    [staffExempt],
  );
  // The confirmation replaces a long form: bring it to the top so the heading is not hidden behind the sticky header.
  useEffect(() => {
    if (done) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [done]);

  /** `source` = page path + any utm params, stamped on the row. */
  const source = useMemo(() => {
    const utm = new URLSearchParams();
    searchParams.forEach((value, key) => utm.set(key, value));
    const qs = utm.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }, [pathname, searchParams]);

  /**
   * On since the rate card was approved (2026-09-24). The query flag stays so a
   * future card can be reviewed on the live site before it is published.
   */
  const estimatesEnabled = SHOW_ESTIMATES || searchParams.get('preview_quote') === '1';

  /**
   * Phil, 2026-12-09 (Spec 2): "stays in the chair" is closed. The closed
   * panel replaces the chair questions and the price estimate, and the
   * submit button disables — the API refuses the value too, so a stale
   * tab or a deep link (?mobility=wheelchair, which the old wheelchair
   * page used to send) lands in this state rather than booking a vehicle
   * that does not exist. The transfer value is untouched by this flag.
   */
  const wheelchairClosed = mobility === 'wheelchair' && !wheelchairRidesOpen();

  /** Operator diagnostic: /request?debug_maps=1 says why suggestions are off. */
  const debugMaps = searchParams.get('debug_maps') === '1';

  /**
   * REAL driving miles, from Google's Routes API via /api/distance.
   *
   * Null is the normal starting state and a normal ending state: no Maps key,
   * an address typed rather than picked, Google slow, quota gone. The quote
   * engine falls back to a stretched straight line and labels it "about".
   *
   * ONE DISTANCE ON SCREEN (Block D1, 2026-11-16). The fallback figure and
   * Google's figure are two different numbers for the same route — on the
   * Winnie test route the panel read "about 8.6 miles" from the straight line
   * and "7.8 miles driving" once the lookup landed, at the same $79 price.
   * A customer who catches both concludes one of them is a lie, so the panel
   * now waits for the lookup for THESE two addresses to settle before it
   * prints any distance at all (see distancePending below). What it then
   * prints — the measured drive, or the "about" figure when the lookup
   * settled without an answer — is the one value the price on screen was
   * computed from, and it never changes under the reader. The engine is
   * untouched: same bands, same factors, same prices, here and on the server.
   */
  const [roadMiles, setRoadMiles] = useState<number | null>(null);
  /** Measured miles for the RETURN leg, only ever set when the way back has a stop of its own. */
  const [returnRoadMiles, setReturnRoadMiles] = useState<number | null>(null);
  /** The route the current distance answers (or non-answers) belong to. */
  const [roadMilesFor, setRoadMilesFor] = useState<string | null>(null);

  const pickupLat = pickupPlace?.lat ?? null;
  const pickupLng = pickupPlace?.lng ?? null;
  const dropoffLat = dropoffPlace?.lat ?? null;
  const dropoffLng = dropoffPlace?.lng ?? null;

  /**
   * The route a distance answer belongs to, at the same five-decimal precision
   * as the server's cache key (lib/road-distance.ts), so re-picking the same
   * place from the dropdown reads as the same route. A leg's stop is part of
   * the route: '-' when the leg has none, 'typed' when the rider typed a stop
   * but has not picked it (no measured route exists for it yet — the lookup
   * settles with no answer and the engine prices the detour from ZIP codes,
   * exactly as the server does).
   */
  const routeSegment = (lat: number | null, lng: number | null, active: boolean) =>
    !active ? '-' : lat !== null && lng !== null ? `${lat.toFixed(5)},${lng.toFixed(5)}` : 'typed';
  const distancePairKey =
    pickupLat !== null && pickupLng !== null && dropoffLat !== null && dropoffLng !== null
      ? [
          `${pickupLat.toFixed(5)},${pickupLng.toFixed(5)}`,
          routeSegment(stopLat, stopLng, stopActive),
          `${dropoffLat.toFixed(5)},${dropoffLng.toFixed(5)}`,
          routeSegment(returnStopLat, returnStopLng, returnStopActive),
        ].join('|')
      : null;

  /** True while the lookup for the CURRENT route has not settled either way. */
  const distancePending = distancePairKey !== null && roadMilesFor !== distancePairKey;

  useEffect(() => {
    if (
      pickupLat === null ||
      pickupLng === null ||
      dropoffLat === null ||
      dropoffLng === null
    ) {
      // One end just changed or was cleared. Drop the old numbers immediately:
      // a measured distance for the PREVIOUS address is worse than none.
      setRoadMiles(null);
      setReturnRoadMiles(null);
      setRoadMilesFor(null);
      return;
    }

    // The route this run of the effect is answering for — the same string as
    // distancePairKey, recomputed here where the four coords are narrowed
    // non-null.
    const pairKey = [
      `${pickupLat.toFixed(5)},${pickupLng.toFixed(5)}`,
      routeSegment(stopLat, stopLng, stopActive),
      `${dropoffLat.toFixed(5)},${dropoffLng.toFixed(5)}`,
      routeSegment(returnStopLat, returnStopLng, returnStopActive),
    ].join('|');

    // A stop that was typed but not picked has no point to measure through.
    // Settle with no measured miles: the engine prices the detour from ZIP
    // centroids, the server does the same, and the panel labels the price a
    // ZIP estimate — never a measured direct route wearing a stop fee.
    if ((stopActive && stopPlace === null) || (returnStopActive && returnStopPlace === null)) {
      setRoadMiles(null);
      setReturnRoadMiles(null);
      setRoadMilesFor(pairKey);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    // Short debounce. Picking from the dropdown can fire pickup and dropoff in
    // quick succession, and one billed call per route is the point.
    const timer = setTimeout(() => {
      fetch('/api/distance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // Pricing points (lib/road-distance.ts pricingPoint): an airport
          // end is measured as the canonical CLT terminal point, whichever
          // pin was picked for the airport's address — the same snap the
          // /api/distance route applies again server-side, so the estimate
          // on screen is the price the server will store.
          pickup: pricingPoint({ lat: pickupLat, lng: pickupLng }),
          dropoff: pricingPoint({ lat: dropoffLat, lng: dropoffLng }),
          ...(stopActive && stopPlace ? { stop: { lat: stopLat, lng: stopLng } } : {}),
          ...(returnStopActive && returnStopPlace
            ? { returnStop: { lat: returnStopLat, lng: returnStopLng } }
            : {}),
        }),
        signal: controller.signal,
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { miles?: number | null; returnMiles?: number | null } | null) => {
          if (cancelled) return;
          setRoadMiles(typeof data?.miles === 'number' ? data.miles : null);
          setReturnRoadMiles(typeof data?.returnMiles === 'number' ? data.returnMiles : null);
          setRoadMilesFor(pairKey);
        })
        .catch(() => {
          if (!cancelled) {
            setRoadMiles(null);
            setReturnRoadMiles(null);
            setRoadMilesFor(pairKey);
          }
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    pickupLat,
    pickupLng,
    dropoffLat,
    dropoffLng,
    stopLat,
    stopLng,
    returnStopLat,
    returnStopLng,
    stopActive,
    returnStopActive,
    stopPlace,
    returnStopPlace,
  ]);

  /**
   * A hotel zone price, asked of the server (/api/hotel-price) from the two picked places. No hotel
   * on every trip that is not a listed hotel <-> CLT Concierge ride. The server decides; this only
   * shows what it said and sends it back at submit so a stale number is refused.
   *
   * ONE PRICE ON SCREEN. The answer is keyed to the exact coordinates and leg it was worked out for.
   * Until the answer for the CURRENT trip is known (seeded from the server on /airport, or fetched),
   * a Concierge trip shows no price at all: the normal ladder says $109 for the same Uptown trip the
   * hotel price says $99, and a guest must never see both, not even for a moment.
   */
  type HotelAnswer = { key: string; hotel: { slug: string; chargedCents: number } | null };
  const hotelKeyFor = (a: { lat?: number | null; lng?: number | null }, b: { lat?: number | null; lng?: number | null }, back: boolean) =>
    `${a.lat},${a.lng}|${b.lat},${b.lng}|${back ? 'rt' : 'ow'}`;
  const [hotelAnswer, setHotelAnswer] = useState<HotelAnswer | null>(() =>
    hotelPrefill?.price
      ? {
          key: hotelKeyFor(hotelPrefill.pickup, hotelPrefill.dropoff, false),
          hotel: { slug: hotelPrefill.price.slug, chargedCents: hotelPrefill.price.chargedCents },
        }
      : null,
  );
  const hotelCheckApplies =
    service === 'concierge' &&
    mobility !== 'wheelchair' &&
    pickupLat !== null &&
    pickupLng !== null &&
    dropoffLat !== null &&
    dropoffLng !== null;
  const hotelKey = hotelCheckApplies
    ? hotelKeyFor({ lat: pickupLat!, lng: pickupLng! }, { lat: dropoffLat!, lng: dropoffLng! }, returnTrip)
    : null;
  const hotelCurrent = hotelKey !== null && hotelAnswer?.key === hotelKey ? hotelAnswer : null;
  const hotelPrice = hotelCurrent?.hotel ?? null;
  /** A Concierge trip whose hotel answer is not in yet: show no price rather than the ladder's. */
  const hotelPending = hotelCheckApplies && hotelCurrent === null;
  useEffect(() => {
    if (!hotelCheckApplies || hotelKey === null || hotelAnswer?.key === hotelKey) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch('/api/hotel-price', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceLine: service,
          mobility,
          returnTrip,
          pickup: { lat: pickupLat, lng: pickupLng },
          dropoff: { lat: dropoffLat, lng: dropoffLng },
        }),
        signal: controller.signal,
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { hotel?: { slug?: string } | null; chargedCents?: number } | null) => {
          if (cancelled) return;
          setHotelAnswer({
            key: hotelKey,
            hotel:
              data?.hotel?.slug && typeof data.chargedCents === 'number'
                ? { slug: data.hotel.slug, chargedCents: data.chargedCents }
                : null,
          });
        })
        .catch(() => {
          // Could not ask: fall back to the normal engine. The server still decides at submit.
          if (!cancelled) setHotelAnswer({ key: hotelKey, hotel: null });
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [hotelCheckApplies, hotelKey, hotelAnswer, service, mobility, returnTrip, pickupLat, pickupLng, dropoffLat, dropoffLng]);

  /**
   * A CLT airport flat price (lib/airport-price.ts), worked out locally from the two picked
   * places and the measured drive. Unlike the hotel price this needs no server round trip —
   * there is no database state in it — but the rule is the same: the server works it out
   * again at submit and refuses a booking whose price differs. Consulted only below the
   * hotel price and only once the distance has settled, so a guest never sees two prices
   * for one trip, and never a band read from a previous address's miles.
   */
  const airportPrice = useMemo(
    () =>
      airportQuote({
        serviceLine: service,
        mobility,
        // The RAW picked points: the snap test reads the pins the rider actually picked,
        // never the pricing points the distance lookup snaps them to.
        pickup:
          pickupLat !== null && pickupLng !== null ? { lat: pickupLat, lng: pickupLng } : null,
        dropoff:
          dropoffLat !== null && dropoffLng !== null
            ? { lat: dropoffLat, lng: dropoffLng }
            : null,
        roadMiles,
        returnTrip,
      }),
    [service, mobility, pickupLat, pickupLng, dropoffLat, dropoffLng, roadMiles, returnTrip],
  );

  const quoted = useMemo(() => {
    if (!estimatesEnabled) return null;
    // A stop takes the trip off the flat hotel price onto the normal card,
    // priced through the stop (the server does the same) — so while a stop
    // is on the trip, the hotel answer is not even consulted.
    if (hotelPending && !stopActive && !returnStopActive) return null;
    if (hotelPrice && !stopActive && !returnStopActive) {
      const flat = quoteFromHotelPrice(hotelPrice.chargedCents, returnTrip);
      return flat;
    }
    // ONE DISTANCE ON SCREEN (Block D1). While the measured drive for the
    // current pair is still being fetched, show no price panel at all: the
    // fallback would print a straight-line mileage now and swap in Google's
    // a moment later — two distances for one route. The hotel flat price
    // above prints no mileage, so it is never held up by this. Quote-only
    // lines never price off distance, so a lookup they do not use must not
    // hold them up either.
    if (distancePending && !isQuoteOnly(service, mobility)) return null;
    // A CLT airport flat price sits below the hotel price and above the ladder. A stop
    // takes the trip off it, exactly as it takes the trip off the hotel price — the flat
    // price prices the direct run to or from the terminal.
    if (airportPrice && !stopActive && !returnStopActive) {
      return quoteFromAirportPrice(airportPrice.chargedCents, returnTrip);
    }
    // PRICING POINTS (lib/road-distance.ts pricingPoint, Phil 2026-11-21).
    // The straight-line fallback inside estimateTrip must price an airport
    // end to the canonical CLT terminal point, exactly as the server does —
    // never to whichever pin was picked for the airport's address. With no
    // picked point these are null and the picked place passes through
    // untouched, so typed-address (ZIP) behaviour is unchanged. The hotel
    // check above deliberately keeps the RAW picked places: it is
    // radius-based already and decides a different price entirely.
    const pickupPricingPoint = pricingPoint(
      pickupLat !== null && pickupLng !== null ? { lat: pickupLat, lng: pickupLng } : null,
    );
    const dropoffPricingPoint = pricingPoint(
      dropoffLat !== null && dropoffLng !== null ? { lat: dropoffLat, lng: dropoffLng } : null,
    );
    return estimateTrip({
      serviceLine: service,
      roadMiles,
      // The stops, leg by leg (lib/stops.ts). The picked place plus the raw
      // text for the ZIP fallback — the same pairing the two ends use — and
      // the measured return route when the way back has a stop.
      stop: stopPlace,
      stopAddress: stopActive ? stopText : null,
      returnStop: returnStopPlace,
      returnStopAddress: returnStopActive ? returnStopText : null,
      returnRoadMiles,
      // The one detail answer that moves the price. The engine ignores it on
      // every line but Recovery, so switching service cannot carry $45 across.
      escort: details.escort === 'yes',
      // Treatment Day: its own flat round-trip card, Care only. The engine ignores
      // it everywhere else, so switching service cannot carry it across.
      treatmentDay: details.flat_round_trip === 'yes',
      pickup: pickupPricingPoint ?? pickupPlace,
      dropoff: dropoffPricingPoint ?? dropoffPlace,
      // The raw text matters even when a place was picked: with no Maps key
      // there is no place to pick, and the ZIP in what they typed is the only
      // thing that can produce a price. See lib/zip-centroids.ts.
      pickupAddress: pickupText,
      dropoffAddress: dropoffText,
      requestedAt: whenValue || (whenDate ? `${whenDate}T12:00` : ''),
      passengers,
      // Care only: the adult required to ride with a minor patient is not
      // an extra passenger. Derived from the same intake the submit sends,
      // with the same predicate the server applies (lib/care-intake.ts), so
      // the estimate on screen is the price that gets stored.
      accompaniedMinor: isAccompaniedMinor(care),
      returnTrip,
      mobility,
    });
  }, [
    estimatesEnabled,
    hotelPrice,
    hotelPending,
    airportPrice,
    distancePending,
    roadMiles,
    returnRoadMiles,
    stopPlace,
    stopText,
    stopActive,
    returnStopPlace,
    returnStopText,
    returnStopActive,
    details.escort,
    details.flat_round_trip,
    service,
    pickupPlace,
    dropoffPlace,
    pickupText,
    dropoffText,
    whenValue,
    whenDate,
    passengers,
    care,
    returnTrip,
    mobility,
  ]);

  /** Google's suggestions are loaded for both address fields, so an address CAN be picked. */
  const suggestionsOn = pickupSuggest && dropoffSuggest;

  // While suggestions work, a price built from ZIP codes is not shown on any line. The visitor
  // is asked to pick the address instead, so the price they see is the one that gets booked, and
  // the panel never offers a number the submit button then refuses. With suggestions off (no key,
  // blocked script) there is nothing to pick, and the ZIP estimate stays as the fallback.
  const estimate =
    quoted?.kind === 'estimate' && !(suggestionsOn && !quoted.exact) ? quoted : null;
  const estimateKind = estimate
    ? priceKind({
        exact: estimate.exact,
        range: estimate.lowCents !== estimate.highCents,
        text: formatRange(estimate),
      })
    : null;

  // BLACK FRIDAY (lib/promo.ts): the same offer the server applies at booking, shown on
  // the price panel while the window is open — firm prices only, never a hotel flat price
  // (flatLabel). Display only: the server recomputes from its own estimate and its own
  // clock, and the price that is stored and charged is the server's.
  const promo =
    estimate && estimate.exact && !estimate.flatLabel && blackFridayActive(new Date())
      ? blackFridayDiscount(estimate.lowCents)
      : null;
  // The promo amounts carry cents ($53.10, a $5.90 saving) where the panel's usual
  // formatter rounds to whole dollars — the price on screen must be the price that
  // gets charged, to the cent.
  const promoPrice = (cents: number) => `$${(cents / 100).toFixed(2)}`;

  /**
   * On every PRICED line (not Scholar, not a wheelchair quote) the address must be picked
   * from Google's list. A typed address has no coordinates, and often no ZIP, so the trip
   * cannot be priced and the customer is shown nothing. Only enforced while suggestions
   * are actually working: with no Maps key or a blocked script there is nothing to pick,
   * and the form must keep taking bookings (the server then marks the row for a price).
   */
  const mustPick = estimatesEnabled && !isQuoteOnly(service, mobility);

  /** An address is acceptable when it was picked, or is the facility's own, unchanged. */
  const addressOk = (place: ResolvedPlace | null, text: string, facilityPrefill: boolean) =>
    Boolean(place?.placeId) ||
    (facilityPrefill && Boolean(facility?.address) && text.trim() === facility!.address!.trim() && /\b\d{5}\b/.test(text));

  // The message goes away the moment the address is picked, not at the next submit.
  useEffect(() => {
    setErrors((current) => {
      let next = current;
      if (pickupPlace?.placeId && current.pickupAddress === PICK_ADDRESS_MESSAGE) {
        next = { ...next };
        delete next.pickupAddress;
      }
      if (dropoffPlace?.placeId && current.dropoffAddress === PICK_ADDRESS_MESSAGE) {
        next = { ...next };
        delete next.dropoffAddress;
      }
      if (stopPlace?.placeId && current.stopAddress === PICK_ADDRESS_MESSAGE) {
        next = { ...next };
        delete next.stopAddress;
      }
      if (returnStopPlace?.placeId && current.returnStopAddress === PICK_ADDRESS_MESSAGE) {
        next = { ...next };
        delete next.returnStopAddress;
      }
      return next;
    });
  }, [pickupPlace, dropoffPlace, stopPlace, returnStopPlace]);

    /** What a weekend or an early/late pickup adds on THIS service, asked of the price engine. */
  const undatedNote = (() => {
    const add = (when: string) => surchargesFor(when, service).reduce((sum, s) => sum + s.cents, 0);
    const weekend = add('2026-11-14T12:00'); // a Saturday at noon, not a holiday
    const offHours = add('2026-11-17T05:00'); // a Tuesday at 5 AM
    if (!weekend && !offHours) return null;
    return [
      'Weekday daytime price.',
      weekend ? `Weekends add ${formatUsd(weekend)}.` : '',
      offHours ? `Early morning and evening pickups add ${formatUsd(offHours)}.` : '',
      'Choose your date and time to see your exact price.',
    ]
      .filter(Boolean)
      .join(' ');
  })();

  /** Shown once a date is typed and before a time is chosen. */
  const untimedNote = (() => {
    const offHours = surchargesFor('2026-11-17T05:00', service).reduce((sum, s) => sum + s.cents, 0);
    return [
      'Daytime price for that date.',
      offHours ? `Early morning and evening pickups add ${formatUsd(offHours)}.` : '',
      'Choose your time to see your exact price.',
    ]
      .filter(Boolean)
      .join(' ');
  })();

  const scholarPlanChosen = service === 'scholar' ? planBySlug(searchParams.get('plan') ?? '') ?? null : null;

  const showWaitCopy = WAIT_TIME_LINES.includes(service);
  /**
   * The error summary: each problem ONCE, led by the name of the field it belongs to. Without
   * the name, two address errors read as the same sentence twice ("Pick your address from the
   * list ..." and "Pick your address from the list ...") and nobody knows which address.
   */
  const FIELD_LABELS: Record<string, string> = {
    serviceLine: 'Service',
    pickupAddress: 'Pickup address',
    dropoffAddress: 'Destination',
    stopAddress: 'Stop address',
    returnStopAddress: 'Stop on the way back',
    requestedAt: 'Date & time',
    returnAt: 'Return time',
    passengers: 'Passengers',
    mobility: 'Mobility',
    vehicleNotes: 'Notes',
    contactFirstName: 'First name',
    contactLastName: 'Last name',
    contactPhone: 'Phone',
    familyPhone1: 'Family number 1',
    familyPhone2: 'Family number 2',
    familyPermission: 'Family permission',
    contactEmail: 'Email',
    preferredContact: 'Preferred contact',
    facilityRef: 'Your reference',
    authorizedBy: 'Authorized by',
    'careIntake.payer': 'How the ride is paid',
    'careIntake.dob': 'Patient date of birth',
    'careIntake.medicaidBroker': 'Medicaid plan or broker',
    'careIntake.memberId': 'Member ID',
    'careIntake.authorizationNumber': 'Authorization number',
    'careIntake.hipaa': 'Privacy acknowledgement',
    'careIntake.transportConsent': 'Transport consent',
    'careIntake.signerName': 'Name to sign',
    'careIntake.accompaniedByAdult': 'Adult riding along',
    'careIntake.accompanyingAdultName': 'Adult riding along',
  };
  function summaryLabel(name: string): string {
    if (name.startsWith('details.')) {
      const key = name.slice('details.'.length);
      return detailsFor(service)?.fields.find((f) => f.key === key)?.label ?? key.replace(/_/g, ' ');
    }
    if (FIELD_LABELS[name]) return FIELD_LABELS[name]!;
    if (name === 'form') return '';
    return name.replace(/^careIntake\./, '').replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim();
  }
  const errorList = (() => {
    const seen = new Set<string>();
    const out: { name: string; text: string }[] = [];
    for (const [name, message] of Object.entries(errors)) {
      const label = summaryLabel(name);
      // "Species is required" already names its field; prefixing it would read "Species: Species is
      // required". Only prefix a message that does not start with the field's name.
      const text = !label || message.toLowerCase().startsWith(label.toLowerCase()) ? message : `${label}: ${message}`;
      if (seen.has(text)) continue;
      seen.add(text);
      out.push({ name, text });
    }
    return out;
  })();

  /** Wires a field to its label, its error, and its validity state. */
  function fieldProps(name: string) {
    const hasError = Boolean(errors[name]);
    return {
      id: name,
      name,
      'aria-invalid': hasError || undefined,
      'aria-describedby': hasError ? `${name}-error` : undefined,
      className: 'form-field',
    };
  }

  function FieldError({ name }: { name: string }) {
    if (!errors[name]) return null;
    return (
      <p id={`${name}-error`} className="form-error">
        {errors[name]}
      </p>
    );
  }

  /**
   * One leg's stop control (lib/stops.ts) — a plain render helper, not a
   * component, so the address picker inside it never remounts. Phil's
   * inviting line sits up front where every rider sees it, with the "Add a
   * stop" button beside it; opening it reveals the same address picker the
   * two ends use, the wait terms in small print, and a way back out. The
   * outbound control sits under the destination; the return leg's control
   * lives in the return-trip block, on the leg it belongs to.
   */
  function renderStopBlock(leg: StopLeg) {
    if (!stopsSupported) return null;
    const isReturn = leg === 'return';
    const name = isReturn ? 'returnStopAddress' : 'stopAddress';
    const open = isReturn ? returnStopOpen : stopOpen;
    const setOpen = isReturn ? setReturnStopOpen : setStopOpen;
    const setPlace = isReturn ? setReturnStopPlace : setStopPlace;
    const setText = isReturn ? setReturnStopText : setStopText;
    const setSuggest = isReturn ? setReturnStopSuggest : setStopSuggest;
    const removeStop = () => {
      setOpen(false);
      setPlace(null);
      setText('');
    };
    return (
      <div className="rounded-xl border border-line p-4" data-testid={isReturn ? 'return-stop-block' : 'stop-block'}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="serif text-base font-semibold">{stopHeading(leg)}</h3>
            <p className="ink-soft mt-1 text-sm">{stopIntro(service, leg)}</p>
          </div>
          {open ? (
            <button type="button" onClick={removeStop} className="shrink-0 text-sm underline">
              Remove stop
            </button>
          ) : (
            <button type="button" onClick={() => setOpen(true)} className="btn-call shrink-0">
              {stopButtonLabel(leg)}
            </button>
          )}
        </div>
        {open && (
          <div className="mt-3">
            <AddressAutocomplete
              name={name}
              label={
                isReturn ? 'Stop on the way back' : leg === 'outbound' ? 'Stop on the way there' : 'Stop address'
              }
              apiKey={googleMapsApiKey}
              autoComplete="street-address"
              hasError={Boolean(errors[name])}
              describedBy={errors[name] ? `${name}-error` : undefined}
              onResolve={setPlace}
              onText={setText}
              onSuggestionsReady={setSuggest}
              debug={debugMaps}
            />
            <FieldError name={name} />
            <p className="ink-soft mt-1.5 text-xs">{STOP_TERMS_LINE}</p>
          </div>
        )}
      </div>
    );
  }

    /**
   * A flagged field clears the moment it is corrected, not at the next submit (Muse F17: a
   * valid phone number kept its red message, so the customer could not tell the fix had worked).
   * Courtesy only: the full check still runs on submit and on the server.
   */
  function clearCorrected(event: React.FormEvent<HTMLFormElement>) {
    const el = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const raw = el.name || el.id || '';
    if (!raw) return;
    const id = el.id || '';
    const keys = new Set([raw, id, id.replace(/-time$/, ''), id.replace('-', '.'), raw.replace('-', '.')]);
    const value = el instanceof HTMLInputElement && el.type === 'checkbox' ? (el.checked ? 'on' : '') : String(el.value ?? '').trim();
    let fixed = value.length > 0;
    if (el instanceof HTMLInputElement && el.type === 'tel') fixed = value.replace(/\D/g, '').length >= 10;
    if (el instanceof HTMLInputElement && el.type === 'email') fixed = /^\S+@\S+\.\S+$/.test(value);
    if (!fixed) return;
    setErrors((current) => {
      let next = current;
      for (const key of keys) {
        // Address errors clear when the address is picked (see the effect above), not on typing.
        if (key === 'pickupAddress' || key === 'dropoffAddress' || key === 'stopAddress' || key === 'returnStopAddress') continue;
        if (key && next[key]) {
          if (next === current) next = { ...current };
          delete next[key];
        }
      }
      return next;
    });
  }

  function announce(next: Record<string, string>, message?: string) {
    setErrors(next);
    if (message) setFormError(message);
    // Let React paint the summary before moving focus into it.
    requestAnimationFrame(() => errorSummaryRef.current?.focus());
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const fd = new FormData(event.currentTarget);
    const payload = {
      serviceLine: String(fd.get('serviceLine') ?? ''),
      pickupAddress: String(fd.get('pickupAddress') ?? ''),
      dropoffAddress: String(fd.get('dropoffAddress') ?? ''),
      pickupUnit: String(fd.get('pickupUnit') ?? '') || null,
      dropoffUnit: String(fd.get('dropoffUnit') ?? '') || null,
      requestedAt: String(fd.get('requestedAt') ?? ''),
      returnTrip: fd.get('returnTrip') === 'on',
      returnAt: String(fd.get('returnAt') ?? '') || null,
      passengers: Math.max(1, Math.min(maxPassengersFor(String(fd.get('serviceLine') ?? '')), Number(fd.get('passengers')) || 1)),
      mobility: String(fd.get('mobility') ?? '') || null,
      vehicleNotes: String(fd.get('vehicleNotes') ?? '') || null,
      pickupPlaceId: String(fd.get('pickupAddressPlaceId') ?? '') || null,
      pickupLat: String(fd.get('pickupAddressLat') ?? '') || null,
      pickupLng: String(fd.get('pickupAddressLng') ?? '') || null,
      dropoffPlaceId: String(fd.get('dropoffAddressPlaceId') ?? '') || null,
      dropoffLat: String(fd.get('dropoffAddressLat') ?? '') || null,
      dropoffLng: String(fd.get('dropoffAddressLng') ?? '') || null,
      // The stops, leg by leg. Sent only when that leg's stop is on the trip;
      // the hidden place fields ride along exactly like the two ends'.
      stopAddress: stopActive ? stopText : null,
      stopPlaceId: stopActive ? String(fd.get('stopAddressPlaceId') ?? '') || null : null,
      stopLat: stopActive ? String(fd.get('stopAddressLat') ?? '') || null : null,
      stopLng: stopActive ? String(fd.get('stopAddressLng') ?? '') || null : null,
      returnStopAddress: returnStopActive ? returnStopText : null,
      returnStopPlaceId: returnStopActive
        ? String(fd.get('returnStopAddressPlaceId') ?? '') || null
        : null,
      returnStopLat: returnStopActive ? String(fd.get('returnStopAddressLat') ?? '') || null : null,
      returnStopLng: returnStopActive ? String(fd.get('returnStopAddressLng') ?? '') || null : null,
      // Only the FLAG. The server recomputes the amounts from the coordinates
      // it received — a price the browser could edit is not defensible.
      estimateShown: Boolean(estimate),
      // The hotel price on screen, when there is one. The server works it out again and refuses a
      // booking whose price differs. Null on every other ride.
      hotelQuotedCents: estimate?.flatLabel && hotelPrice ? hotelPrice.chargedCents : null,
      // The airport flat price on screen, when there is one. Same rule as the hotel price
      // above: the server works it out again and refuses a booking whose price differs.
      airportQuotedCents:
        estimate?.flatLabel === 'Flat airport price' && airportPrice
          ? airportPrice.chargedCents
          : null,
      // Which hotel's card or link brought the visitor here. Attribution only; the server ignores
      // anything that is not a listed hotel and never prices from it.
      sourceHotelSlug: searchParams?.get('hotel') ?? null,
      contactFirstName: String(fd.get('contactFirstName') ?? ''),
      contactLastName: String(fd.get('contactLastName') ?? ''),
      contactPhone: String(fd.get('contactPhone') ?? ''),
      contactEmail: String(fd.get('contactEmail') ?? '') || null,
      preferredContact: String(fd.get('preferredContact') ?? 'phone'),
      smsConsent: !facility && fd.get('smsConsent') === 'on',
      // Only sent when the feature is on and the box is ticked; the server ignores them otherwise.
      familyPhone1: familyFieldsShown ? String(fd.get('familyPhone1') ?? '').trim() || null : null,
      familyPhone2: familyFieldsShown ? String(fd.get('familyPhone2') ?? '').trim() || null : null,
      familyPermission: familyFieldsShown && fd.get('familyPermission') === 'on',
      hp_token: String(fd.get('hp_token') ?? ''),
      elapsedMs: Date.now() - renderedAtRef.current,
      // Raw strings. The server re-validates them against the same spec and
      // stores only what comes back from it.
      tripDetails: details,
      // Every Tassy Care ride (card today). Null on other lines, so those are unchanged.
      careIntake:
        !facility && String(fd.get('serviceLine') ?? '') === 'care'
          ? {
              payer: care.payer,
              medicaidBroker: care.medicaidBroker || null,
              memberId: care.memberId || null,
              authorizationNumber: care.authorizationNumber || null,
              dob: care.dob,
              hipaa: care.hipaa,
              transportConsent: care.transportConsent,
              signerName: care.signerName,
              accompaniedByAdult: care.accompaniedByAdult,
              accompanyingAdultName: care.accompanyingAdultName || null,
            }
          : null,
      source,
      // Staff marker, sent only when this session arrived on a signed staff
      // link. The server verifies the signature; a forged one is deleted
      // there and the booking is judged by the public rules.
      ...(staffExempt && staffMarker ? { staffMarker } : {}),
      // Facility extras. Sent ONLY on /facility/request. `facilityBooking` is
      // the explicit ask that makes the server read the session cookie — and if
      // that session has expired the server returns 401 rather than storing a
      // retail trip, because a patient must never be invoiced for a ride their
      // clinic agreed to cover.
      //
      // There is no facilityId here. The server takes it from the cookie.
      ...(facility
        ? {
            facilityBooking: true,
            facilityPatientId: facility.patient?.id ?? null,
            facilityRef: String(fd.get('facilityRef') ?? '') || null,
            authorizedBy: String(fd.get('authorizedBy') ?? '') || null,
            payer,
          }
        : {}),
    };

    // Client-side validation is a courtesy. The server re-runs this same schema
    // and is the authority.
    const check = tripRequestSchema.safeParse(payload);
    const detailCheck = validateDetails(payload.serviceLine, details, { passengers, mobility });
    // Same schema the route runs, for the same reason it is shared: the MRN
    // guard should catch a pasted record number here, in front of the person
    // who pasted it, rather than after a round trip. The server still enforces
    // it — this only moves the message earlier.
    const extrasCheck = facility
      ? facilityTripExtrasSchema.safeParse({
          facilityRef: String(fd.get('facilityRef') ?? '') || null,
          authorizedBy: String(fd.get('authorizedBy') ?? '') || null,
          payer,
        })
      : null;

    const careCheck = payload.careIntake ? careIntakeSchema.safeParse(payload.careIntake) : null;

    // Typed, not picked, while suggestions are working: no price can be shown. Only for an
    // address that has text; an empty one gets the schema's own "Enter a ..." message.
    const pickErrors: Record<string, string> = {};
    if (mustPick) {
      if (pickupSuggest && payload.pickupAddress.trim() && !addressOk(pickupPlace, payload.pickupAddress, true)) {
        pickErrors.pickupAddress = PICK_ADDRESS_MESSAGE;
      }
      if (dropoffSuggest && payload.dropoffAddress.trim() && !addressOk(dropoffPlace, payload.dropoffAddress, false)) {
        pickErrors.dropoffAddress = PICK_ADDRESS_MESSAGE;
      }
      // A stop is held to the same standard as the two ends: typed is not
      // priced. Only its own field's suggestions decide — a stop is optional,
      // so an empty one is never an error.
      if (stopActive && stopSuggest && !stopPlace?.placeId) {
        pickErrors.stopAddress = PICK_ADDRESS_MESSAGE;
      }
      if (returnStopActive && returnStopSuggest && !returnStopPlace?.placeId) {
        pickErrors.returnStopAddress = PICK_ADDRESS_MESSAGE;
      }
    }

    if (
      !check.success ||
      !detailCheck.ok ||
      (extrasCheck && !extrasCheck.success) ||
      (careCheck && !careCheck.success) ||
      Object.keys(pickErrors).length > 0
    ) {
      const next: Record<string, string> = {};
      if (careCheck && !careCheck.success) {
        for (const issue of careCheck.error.issues) {
          const key = `careIntake.${issue.path.join('.') || 'form'}`;
          if (!next[key]) next[key] = issue.message;
        }
      }
      if (!check.success) {
        for (const issue of check.error.issues) {
          const key = issue.path.join('.') || 'form';
          if (!next[key]) next[key] = issue.message;
        }
      }
      if (!detailCheck.ok) {
        for (const [key, message] of Object.entries(detailCheck.errors)) {
          next[`details.${key}`] = message;
        }
      }
      if (extrasCheck && !extrasCheck.success) {
        for (const issue of extrasCheck.error.issues) {
          const key = issue.path.join('.') || 'form';
          if (!next[key]) next[key] = issue.message;
        }
      }
      for (const [key, message] of Object.entries(pickErrors)) {
        if (!next[key]) next[key] = message;
      }
      announce(next);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const res = await fetch('/api/trip-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok || !json.ok) {
        announce(json.fieldErrors ?? {}, json.error ?? 'Something went wrong. Please call (704) 941-8508.');
        return;
      }

      // A null id means the server accepted the POST but stored nothing — the
      // bot path returns exactly that shape. This used to read
      // `setDone(json.id ?? 'received')`, so a dropped booking rendered
      // "Request received". It happened twice in production on 2026-09-25.
      // Success is having a row id. Nothing else counts.
      if (!json.id) {
        announce(
          {},
          'We could not save your request — please call (704) 941-8508 and we will take it over the phone.',
        );
        return;
      }

      // `requestedAt` is a naive Charlotte wall-clock string ("2026-10-09T10:00"); format the
      // parts directly so the browser's own time zone can never shift what the visitor typed.
      const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(payload.requestedAt);
      const when = m
        ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])).toLocaleString('en-US', {
            timeZone: 'UTC',
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          })
        : null;
      const price =
        json.price && typeof json.price.text === 'string'
          ? { text: String(json.price.text), exact: Boolean(json.price.exact), range: Boolean(json.price.range) }
          : null;
      const payNow =
        json.payNow && typeof json.payNow.url === 'string' && Number.isInteger(json.payNow.amountCents)
          ? { url: String(json.payNow.url), amountCents: json.payNow.amountCents as number }
          : null;
      setReceipt({
        tripNumber: typeof json.tripNumber === 'string' ? json.tripNumber : null,
        when,
        price,
        priceUnavailable: !price && json.priceUnavailable === true,
        outOfArea: json.outOfArea === true,
        payNow,
      });
      setDone(json.id);
    } catch {
      announce({}, 'We could not reach the server. Please call (704) 941-8508.');
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    const payNow = receipt?.payNow ?? null;
    const payAmount = payNow
      ? payNow.amountCents % 100 === 0
        ? `$${payNow.amountCents / 100}`
        : `$${(payNow.amountCents / 100).toFixed(2)}`
      : null;
    return (
      <div className="card-tile p-8 text-center" role="status" aria-live="polite">
        <CheckCircle2 className="mx-auto h-12 w-12 text-[color:var(--gold)]" aria-hidden="true" />
        <h2 className="serif text-2xl font-semibold mt-4">{payNow ? 'Your ride is booked' : 'Request received'}</h2>
        {receipt?.tripNumber || receipt?.when ? (
          <p className="ink-soft mt-3 text-sm">
            {receipt.tripNumber ? <>Reference <strong>{receipt.tripNumber}</strong></> : null}
            {receipt.tripNumber && receipt.when ? ' · ' : null}
            {receipt.when ? <>Pickup requested for <strong>{receipt.when}</strong> (Charlotte time)</> : null}
          </p>
        ) : null}
        {receipt?.outOfArea ? (
          /* Out-of-area pickup: this is not a confirmed booking, whatever price the
             trip itself worked out at — that number never included getting the car
             to the pickup. Say so plainly, and say what happens next. Checked before
             the price and the pay step: the server never charges these bookings
             (lib/pay-at-booking.ts refuses them), so there is no pay step to show. */
          <p className="mt-4 text-sm max-w-md mx-auto" data-testid="out-of-area">
            {OUT_OF_AREA_MESSAGE}
          </p>
        ) : receipt?.price ? (
          <div className="mt-4" data-testid="confirmed-price">
            <p className="ink-soft text-sm">{priceLabel(priceKind(receipt.price))}</p>
            <p className="serif text-3xl font-semibold text-[color:var(--gold)]">{receipt.price.text}</p>
            <p className="ink-soft mt-1 text-xs max-w-md mx-auto">
              {priceKind(receipt.price) === 'firm'
                ? 'This is the price you saw when you booked.'
                : priceKind(receipt.price) === 'range'
                  ? PRICE_RANGE_NOTE
                  : 'Based on the ZIP codes you entered. We confirm the exact price before anything is booked.'}
            </p>
          </div>
        ) : receipt?.priceUnavailable ? (
          /* The form promised a price and there is none. Say so, and say what happens next. */
          <p className="mt-4 text-sm max-w-md mx-auto" data-testid="price-pending">
            {PRICE_PENDING_MESSAGE}
          </p>
        ) : null}
        {payNow ? (
          /* Pay at booking: the trip is confirmed and the price above is the price.
             Paying is the step that holds the driver — say so, name the amount on
             the button, and carry the cancellation terms the rider is agreeing to.
             The same /pay address is in the confirmation email and stays valid
             until the trip, so leaving this page loses nothing. */
          <div className="mt-5" data-testid="pay-now">
            <p className="text-sm max-w-md mx-auto">
              One step left: pay {payAmount} now to hold your driver.
            </p>
            <a
              href={payNow.url}
              className="btn-gold mt-4 inline-flex min-h-[52px] items-center justify-center px-8 text-base"
            >
              Pay {payAmount} now
            </a>
            <p className="ink-soft mt-4 text-xs max-w-md mx-auto">
              {freeCancellationSentence()} Inside 2 hours of pickup, the full price is charged.
              If you leave this page, the same pay link is in your confirmation email — it stays
              valid until your trip.
            </p>
          </div>
        ) : (
          <p className="ink-soft mt-3 max-w-md mx-auto">{COPY.confirmation}</p>
        )}
        <p className="ink-soft text-sm mt-4">
          Need us sooner? Call{' '}
          <a className="underline tap-target" href="tel:+17049418508">
            (704) 941-8508
          </a>
          .
        </p>
      </div>
    );
  }

  const formBody = (
    <form onSubmit={onSubmit} onInput={clearCorrected} onChange={clearCorrected} noValidate className="space-y-6">
      {/*
        Honeypot — hidden from everyone, including screen readers.

        The name is deliberately meaningless. It used to be "company", which is
        an autofill CATEGORY: browsers and password managers fill it from the
        saved profile even here, off-screen and aria-hidden. Two real bookings
        were silently discarded that way on 2026-09-25. Do not rename this to
        anything that reads like a real field.
      */}
      <div aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="hp_token">Leave this field empty</label>
        <input
          id="hp_token"
          name="hp_token"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </div>

      {/*
        Error summary. role="alert" so it is announced the moment it appears;
        tabIndex={-1} so we can move focus here programmatically.
      */}
      <div
        ref={errorSummaryRef}
        data-testid="error-summary"
        tabIndex={-1}
        role="alert"
        aria-live="assertive"
        className={errorList.length || formError ? 'form-alert' : 'sr-only'}
      >
        {formError && <p className="font-medium">{formError}</p>}
        {errorList.length > 0 && (
          <>
            <p className="font-medium">
              {errorList.length === 1
                ? 'There is 1 problem with this form:'
                : `There are ${errorList.length} problems with this form:`}
            </p>
            <ul className="list-disc pl-5 mt-1 space-y-0.5">
              {errorList.map(({ name, text }) => (
                <li key={name}>
                  {/* A detail error is keyed `details.pet_name` but the input it
                      belongs to is `#details-pet_name`. Without this the link in
                      the summary scrolls nowhere, which is worse than no link —
                      a screen reader user is told where to go and then dropped. */}
                  <a href={`#${name.replace('details.', 'details-')}`} className="underline">
                    {text}
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div>
        {showServicePicker ? (
          <>
            <label className={labelCls} htmlFor="serviceLine">
              Service
            </label>
            <select
              {...fieldProps('serviceLine')}
              value={service}
              onChange={(e) => changeService(coerceServiceLine(e.target.value))}
            >
              {serviceOptions.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <FieldError name="serviceLine" />
          </>
        ) : (
          <>
            {/* The decision, stated. `serviceLine` still submits, from a hidden
                input, because the payload is read out of FormData. */}
            <input type="hidden" name="serviceLine" value={service} />
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="ink-soft">Booking:</span>
              <strong className="text-base">{serviceShortName(service)}</strong>
              <span className="ink-soft">{serviceTail(service)}</span>
              <button
                type="button"
                onClick={() => setShowServicePicker(true)}
                className="min-h-[44px] underline"
              >
                change
              </button>
            </p>
          </>
        )}
      </div>

      <div>
        <AddressAutocomplete
          name="pickupAddress"
          label="Pickup address"
          defaultValue={hotelPrefill?.pickup.address ?? facility?.address ?? ''}
          initialPlace={hotelPrefill?.pickup}
          apiKey={googleMapsApiKey}
          autoComplete="street-address"
          required
          hasError={Boolean(errors.pickupAddress)}
          describedBy={errors.pickupAddress ? 'pickupAddress-error' : undefined}
          onResolve={setPickupPlace}
          onText={setPickupText}
          onSuggestionsReady={setPickupSuggest}
          debug={debugMaps}
        />
        <FieldError name="pickupAddress" />
        <UnitField name="pickupUnit" />
      </div>

      <div>
        <AddressAutocomplete
          name="dropoffAddress"
          label="Destination"
          defaultValue={hotelPrefill?.dropoff.address ?? ''}
          initialPlace={hotelPrefill?.dropoff}
          apiKey={googleMapsApiKey}
          required
          hasError={Boolean(errors.dropoffAddress)}
          describedBy={errors.dropoffAddress ? 'dropoffAddress-error' : undefined}
          onResolve={setDropoffPlace}
          onText={setDropoffText}
          onSuggestionsReady={setDropoffSuggest}
          debug={debugMaps}
        />
        <FieldError name="dropoffAddress" />
        <UnitField name="dropoffUnit" />
      </div>

      {/* The outbound stop, on the leg it belongs to: under the destination,
          before the date. On a round trip it is the way-there stop. */}
      {renderStopBlock(returnTrip ? 'outbound' : 'single')}

      <div>
        <label className={labelCls} htmlFor="requestedAt" id="requestedAt-label">
          Date &amp; time <span aria-hidden="true">*</span>
          <span className="sr-only">(required)</span>
        </label>
        {/* Two plain fields, not one datetime-local: typed dates were corrupting the year. */}
        <DateTimeField
          name="requestedAt"
          value={whenValue}
          onChange={setWhenValue}
          onDateChange={setWhenDate}
          minDateTime={minDateTime}
          hasError={Boolean(errors.requestedAt)}
          describedBy={errors.requestedAt ? 'requestedAt-error requestedAt-help' : 'requestedAt-help'}
          required
        />
        <p id="requestedAt-help" className="ink-soft text-xs mt-1.5">
          {staffExempt
            ? 'Type the date as month, day, year, or tap the calendar, then choose a time. Staff booking — the 4-hour minimum does not apply. All times are Charlotte (Eastern) time.'
            : 'Type the date as month, day, year, or tap the calendar, then choose a time. Earliest pickup is 4 hours from now. All times are Charlotte (Eastern) time.'}
        </p>
        <FieldError name="requestedAt" />
      </div>

      <div>
        <label className="flex items-center gap-3 cursor-pointer select-none min-h-[44px]">
          <input
            type="checkbox"
            name="returnTrip"
            className="h-6 w-6 rounded border-line"
            checked={returnTrip}
            onChange={(e) => setReturnTrip(e.target.checked)}
          />
          <span className="text-sm font-medium">I need a return trip</span>
        </label>

        {returnTrip && (
          <div className="mt-3">
            <label className={labelCls} htmlFor="returnAt" id="returnAt-label">
              Return date &amp; time
            </label>
            <DateTimeField
              name="returnAt"
              minDateTime={minDateTime}
              hasError={Boolean(errors.returnAt)}
              describedBy={errors.returnAt ? 'returnAt-error returnAt-help' : 'returnAt-help'}
            />
            <p id="returnAt-help" className="ink-soft text-xs mt-1.5">
              All times are Charlotte (Eastern) time.
            </p>
            <FieldError name="returnAt" />
            {/* The return leg's stop lives here, with the return leg — the
                pharmacy stop on the way home, not merged into the way there. */}
            <div className="mt-4">{renderStopBlock('return')}</div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div>
          <label className={labelCls} htmlFor="passengers">
            {passengerLabelFor(service)}
          </label>
          <input
            {...fieldProps('passengers')}
            type="number"
            inputMode="numeric"
            min={1}
            max={maxPassengersFor(service)}
            value={passengersText}
            onChange={(e) => {
              // The count is a single digit (max 8), so the digit just
              // typed IS the new count — typing 3 over the standing 1 must
              // give 3, not "13" clamped to the max. Clamping waits for
              // blur; an emptied box simply stays empty until then.
              const digit = e.target.value.replace(/\D/g, '').slice(-1);
              setPassengersText(digit);
              const n = Number(digit);
              if (n >= 1) setPassengers(Math.min(n, maxPassengersFor(service)));
            }}
            onBlur={() => {
              const n = Math.max(1, Math.min(maxPassengersFor(service), Number(passengersText) || 1));
              setPassengers(n);
              setPassengersText(String(n));
            }}
          />
          <FieldError name="passengers" />
        </div>

        <div>
          <label className={labelCls} htmlFor="mobility">
            {mobilityLabelFor(service)}
          </label>
          <select
            {...fieldProps('mobility')}
            value={mobility}
            onChange={(e) => setMobility(e.target.value)}
          >
            {mobilityOptionsFor(service).map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          <FieldError name="mobility" />
        </div>
      </div>

      {/* Phil, 2026-12-09 (Spec 2): the closed panel. It replaces the chair
          questions and the price estimate for this mobility value, and the
          submit button below is disabled while it shows. No founding-offer
          wording here — the wheelchair page owns the offer. */}
      {wheelchairClosed && (
        <div
          data-testid="wheelchair-closed-panel"
          role="status"
          className="rounded-xl border border-line p-4"
        >
          <p className="serif text-lg font-semibold">{WHEELCHAIR_CLOSED_LINE}</p>
          <p className="ink-soft mt-2 text-sm">
            We are not taking rides where the rider stays in the wheelchair, and we have no
            opening date to give you.{' '}
            <a href={WHEELCHAIR_JOIN_HREF} className="underline">
              Join the wheelchair list
            </a>{' '}
            and we will contact you first when they start.
          </p>
          <p className="ink-soft mt-2 text-sm">{WHEELCHAIR_TRANSFER_LINE}</p>
          <p className="ink-soft mt-2 text-sm">
            If the rider can move to a vehicle seat on their own, choose &ldquo;Wheelchair, can
            move to a vehicle seat unaided&rdquo; above and book today. The driver does not help
            with the transfer.
          </p>
        </div>
      )}

      {/* Who or what is travelling. Swaps with the service line — a pet owner
          is asked about a breed, a parent about a school. See
          lib/trip-details.ts for why this is a spec rather than markup. */}
      <TripDetailsFields
        service={service}
        values={details}
        passengers={passengers}
        mobility={wheelchairClosed ? undefined : mobility}
        errors={detailErrors}
        onChange={(key, value) => setDetails((current) => ({ ...current, [key]: value }))}
      />

      <div>
        <label className={labelCls} htmlFor="vehicleNotes">
          Anything we should know to prepare the vehicle?
        </label>
        <textarea
          {...fieldProps('vehicleNotes')}
          rows={3}
          maxLength={VEHICLE_NOTES_MAX}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          aria-describedby={
            errors.vehicleNotes ? 'vehicleNotes-error vehicleNotes-help' : 'vehicleNotes-help'
          }
        />
        <p id="vehicleNotes-help" className="ink-soft text-xs mt-1.5">
          {COPY.medicalWarning}
        </p>
        <p className="ink-soft text-xs mt-1" aria-live="polite">
          {notes.length} of {VEHICLE_NOTES_MAX} characters used
        </p>
        <FieldError name="vehicleNotes" />
      </div>

      {service === 'care' && !facility ? (
        <CareIntakeFields
          values={care}
          errors={errors}
          onChange={(patch) => setCare((current) => ({ ...current, ...patch }))}
          payNote={payAtBookingLine('care', mobility) ? COPY.howYouPayAtBooking : COPY.howYouPay}
        />
      ) : null}

      {/* ── facility booking: the two questions an account adds ──────────────
          NOTE WHAT IS NOT ASKED HERE and keep it that way: no diagnosis, no
          procedure, no condition, no medication, no insurance member id, no
          date of birth. `facilityRef` is the facility's OWN job number and
          carries a server-side guard that rejects anything shaped like a
          medical record number (lib/facility.ts), because a free text box next
          to a patient's name is exactly where one gets pasted. The helper text
          below is the first line of that defence. */}
      {facility ? (
        <div className="border-t border-line pt-6 space-y-6">
          <div>
            <h2 className="serif text-lg font-semibold">On your account</h2>
            <p className="ink-soft mt-1 text-xs">
              Billed to {facility.name}. Optional, and only for your own records.
            </p>
            {facility.patient ? (
              <p className="mt-2 inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs"
                 style={{ background: 'rgba(200,169,106,.14)', color: 'var(--gold-warm)' }}>
                Booking for <strong>{facility.patient.name}</strong>
                {facility.patient.breed ? ` · ${facility.patient.breed}` : ''}
                {facility.patient.mobility ? ` · ${mobilityLabel(facility.patient.mobility)}` : ''}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="facilityRef">
                Your reference
              </label>
              <input
                {...fieldProps('facilityRef')}
                maxLength={80}
                defaultValue={facility.patient?.ref ?? ''}
              />
              <p className="ink-mute mt-1 text-xs">
                Your job number or shift code &mdash; e.g. DIAL-MWF or PO 4417. Please do not
                enter a medical record number.
              </p>
              <FieldError name="facilityRef" />
            </div>

            <div>
              <label className={labelCls} htmlFor="authorizedBy">
                Authorized by
              </label>
              <input {...fieldProps('authorizedBy')} maxLength={120} />
              <p className="ink-mute mt-1 text-xs">
                Who at {facility.name} approved this trip.
              </p>
              <FieldError name="authorizedBy" />
            </div>
          </div>

          <fieldset>
            <legend className={labelCls}>Who pays for this trip</legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['facility', `${facility.name} \u2014 on account`],
                  ['passenger', `The ${facility.passengerNoun} pays`],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className={`cursor-pointer rounded-lg border px-5 min-h-[44px] inline-flex items-center text-sm transition ${
                    payer === value
                      ? 'border-[color:var(--gold)] bg-[color:var(--gold)]/15 font-medium'
                      : 'border-line'
                  }`}
                >
                  <input
                    type="radio"
                    name="payer"
                    value={value}
                    className="sr-only"
                    checked={payer === value}
                    onChange={() => setPayer(value)}
                  />
                  {label}
                </label>
              ))}
            </div>
            <p className="ink-mute mt-2 text-xs">
              {payer === 'facility'
                ? 'Added to your weekly invoice. The ' +
                  facility.passengerNoun +
                  ' is not asked to pay and never sees your rate.'
                : 'We take payment from the ' +
                  facility.passengerNoun +
                  ' by secure link. It does not reach your invoice, and they never see your rate.'}
            </p>
          </fieldset>
        </div>
      ) : null}

      {/* THE HEADING IS THE FIX. Without it, "First name" sat directly under
          "How does your pet travel?" and read as a request for the dog's name.
          Say whose details these are, every time, on every service line. */}
      <div className="border-t border-line pt-6">
        <h2 className="serif text-lg font-semibold">Your contact details</h2>
        <p className="ink-soft mt-1 text-xs">
          {detailsFor(service)
            ? 'Yours — the person we call back, not the passenger above.'
            : 'The person we call back to confirm this trip.'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div>
          <label className={labelCls} htmlFor="contactFirstName">
            First name <span aria-hidden="true">*</span>
            <span className="sr-only">(required)</span>
          </label>
          <input {...fieldProps('contactFirstName')} autoComplete="given-name" defaultValue={facility?.contact?.firstName ?? ''} required />
          <FieldError name="contactFirstName" />
        </div>

        <div>
          <label className={labelCls} htmlFor="contactLastName">
            Last name <span aria-hidden="true">*</span>
            <span className="sr-only">(required)</span>
          </label>
          <input {...fieldProps('contactLastName')} autoComplete="family-name" defaultValue={facility?.contact?.lastName ?? ''} required />
          <FieldError name="contactLastName" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div>
          <label className={labelCls} htmlFor="contactPhone">
            Phone <span aria-hidden="true">*</span>
            <span className="sr-only">(required)</span>
          </label>
          <input {...fieldProps('contactPhone')} type="tel" autoComplete="tel" defaultValue={facility?.contact?.phone ?? ''} required />
          <FieldError name="contactPhone" />
        </div>

        <div>
          <label className={labelCls} htmlFor="contactEmail">
            Email
            {/* Required on a rider booking: the pay link and receipt go here.
                A facility booking is invoiced to the facility, so it stays
                optional there (the facility's email is prefilled below). */}
            {!facility && (
              <>
                {' '}
                <span aria-hidden="true">*</span>
                <span className="sr-only">(required)</span>
              </>
            )}
          </label>
          <input
            {...fieldProps('contactEmail')}
            type="email"
            autoComplete="email"
            defaultValue={facility?.contact?.email ?? ''}
            required={!facility}
          />
          <FieldError name="contactEmail" />
        </div>
      </div>

      <fieldset>
        <legend className={labelCls}>Preferred contact</legend>
        <div className="flex flex-wrap gap-2">
          {(['phone', 'text', 'email'] as const).map((opt) => (
            <label
              key={opt}
              className={`cursor-pointer rounded-lg border px-5 min-h-[44px] inline-flex items-center text-sm capitalize transition ${
                preferred === opt
                  ? 'border-[color:var(--gold)] bg-[color:var(--gold)]/15 font-medium'
                  : 'border-line'
              }`}
            >
              <input
                type="radio"
                name="preferredContact"
                value={opt}
                className="sr-only"
                checked={preferred === opt}
                onChange={() => setPreferred(opt)}
              />
              {opt}
            </label>
          ))}
        </div>
      </fieldset>

            {/* How you pay, in the same words on every line. Care carries it inside its own payment
          section (CareIntakeFields); a facility booking is invoiced to the facility. The words
          follow the flow the booking will actually take (lib/pay-at-booking.ts): firm-price
          lines pay when they book; Scholar and the review-first lines are confirmed first. */}
      {!facility && service !== 'care' && (
        <div className="rounded-lg border border-line p-4" data-testid="how-you-pay">
          <p className="text-sm font-medium">How you pay</p>
          <p className="ink-soft mt-1 text-sm">
            {service === 'scholar'
              ? COPY.howYouPayScholar
              : payAtBookingLine(service, mobility)
                ? COPY.howYouPayAtBooking
                : COPY.howYouPay}
          </p>
        </div>
      )}

      {/* Text updates opt-in. Unchecked by default and never required. Hidden on a facility booking,
          where the phone is the passenger's and a coordinator cannot consent for them. */}
      {!facility && (
        <div>
          <label className="flex items-start gap-3 cursor-pointer min-h-[44px]">
            <input
              type="checkbox"
              name="smsConsent"
              data-testid="sms-consent"
              className="mt-1 h-5 w-5 shrink-0"
              onChange={(e) => setSmsChecked(e.currentTarget.checked)}
            />
            <span className="text-sm">
              <span className="font-medium">{SMS_CONSENT_LABEL}</span>
              <span className="ink-soft block mt-1 text-xs leading-relaxed">
                {SMS_CONSENT_DISCLOSURE}
              </span>
              {/* Their own row, each at least 44px tall and wide: set inline at the end of the
                  paragraph they were 15px tall, too small to tap, and padding them in place
                  would have stolen taps from the text above. */}
              <span className="-ml-2 mt-1 flex gap-2">
                <a href="/privacy" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 text-xs underline">Privacy</a>
                <a href="/terms" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 text-xs underline">Terms</a>
              </span>
            </span>
          </label>
        </div>
      )}

      {/* "Where is my ride" family numbers. Only with the feature on and the text box ticked: they are
          texted the ride link on this booking's consent, never on their own. */}
      {familyFieldsShown && (
        <fieldset data-testid="family-phones">
          <legend className={labelCls}>Also text the ride link to family (optional)</legend>
          <p className="ink-soft text-xs mb-3">
            Up to two US mobile numbers. Each gets one text with a link to follow this ride while it is under way.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className={labelCls} htmlFor="familyPhone1">Family number 1</label>
              <input {...fieldProps('familyPhone1')} type="tel" autoComplete="off" />
              <FieldError name="familyPhone1" />
            </div>
            <div>
              <label className={labelCls} htmlFor="familyPhone2">Family number 2</label>
              <input {...fieldProps('familyPhone2')} type="tel" autoComplete="off" />
              <FieldError name="familyPhone2" />
            </div>
          </div>
          <label className="flex items-start gap-3 mt-4 text-sm">
            <input type="checkbox" name="familyPermission" data-testid="family-permission" className="mt-1" />
            <span>{FAMILY_PERMISSION_LABEL}</span>
          </label>
          <FieldError name="familyPermission" />
        </fieldset>
      )}

      {estimatesEnabled && !wheelchairClosed && (
        <div
          data-testid="trip-estimate"
          className="rounded-xl border border-line p-4"
          aria-live="polite"
        >
          {estimate ? (
            <>
              <p className="text-sm">
                <span className="ink-soft">{priceLabel(estimateKind!)}</span>{' '}
                <span className="serif text-2xl font-semibold text-[color:var(--gold)]">
                  {promo ? promoPrice(promo.agreedCents) : formatRange(estimate)}
                </span>
                {promo && (
                  <span className="ink-soft ml-2 align-middle text-base line-through">
                    {formatUsd(estimate.lowCents)}
                  </span>
                )}
              </p>
              {promo && (
                <p
                  className="mt-1.5 text-xs font-semibold text-[color:var(--gold)]"
                  data-testid="promo-line"
                >
                  Black Friday — 10% off applied. You save {promoPrice(promo.discountCents)} when
                  you book by Sunday, Nov 29.
                </p>
              )}
              <p className="ink-soft mt-1.5 text-xs">
                {/* "11.1 miles" when Google measured the drive, "about 10.6"
                    when it is a straight line stretched by a factor. A
                    customer checking our number against their own phone must
                    not find it short. */}
                {estimate.cardLabel} ·{' '}
                {estimate.flatLabel
                  ? `${estimate.flatLabel} · same price at any hour, any day`
                  : estimate.distanceMeasured
                    ? `${estimate.miles} miles driving`
                    : `about ${estimate.miles} miles`}
                {estimate.roundTrip ? ' · both legs included' : ''}
                {estimate.waitIncludedMin > 0
                  ? ` · includes ${estimate.waitIncludedMin} min on-site wait`
                  : ''}
                {estimate.escortCents > 0 ? ' · Tassy Escort included' : ''}
                {estimate.surcharges.length > 0
                  ? ` · includes ${estimate.surcharges.map((x) => `${x.label.toLowerCase()} +${formatUsd(x.cents)}`).join(' and ')}`
                  : ''}
              </p>
              {/* Each leg's stop fee as its own line. The fee is a separate
                  price component (lib/stops.ts), never blended into the band
                  price above — the rider sees exactly what the stop costs. */}
              {estimate.stopFeeCents > 0 && (
                <p className="ink-soft mt-1.5 text-xs" data-testid="stop-fee-line">
                  {stopFeeLine(estimate.roundTrip ? 'outbound' : 'single', estimate.stopFeeCents)}
                </p>
              )}
              {estimate.returnStopFeeCents > 0 && (
                <p className="ink-soft mt-1.5 text-xs" data-testid="return-stop-fee-line">
                  {stopFeeLine('return', estimate.returnStopFeeCents)}
                </p>
              )}
                            {/* Just over a rung's ceiling: say which rung, so 12.2 miles at the 13-17 price
                  does not look like an error (Muse F16). */}
              {estimate.distanceMeasured &&
                !estimate.flatLabel &&
                typeof estimate.bandOverMiles === 'number' &&
                typeof estimate.bandUpToMiles === 'number' &&
                estimate.bandOverMiles > 0 &&
                estimate.miles > estimate.bandOverMiles &&
                estimate.miles < estimate.bandOverMiles + 1 && (
                  <p className="ink-soft mt-2 text-xs" data-testid="band-note">
                    {estimate.miles} miles is over {estimate.bandOverMiles}, so the {estimate.bandOverMiles + 1} to{' '}
                    {estimate.bandUpToMiles} mile price applies.
                  </p>
                )}
              {/* No date yet: this is the weekday daytime price. Say so before a Saturday rider
                  plans around a number that is about to go up (Muse F19). The amounts are read
                  from the price engine for this service, never typed here. */}
              {!whenValue && !whenDate && !estimate.flatLabel && undatedNote && (
                <p className="mt-2 text-xs" data-testid="undated-note">
                  {undatedNote}
                </p>
              )}
              {/* A date and no time yet: the price already counts the day of the week. */}
              {!whenValue && whenDate && !estimate.flatLabel && (
                <p className="mt-2 text-xs" data-testid="untimed-note">
                  {untimedNote}
                </p>
              )}
              {/* A ZIP-derived price is a good estimate and a bad promise. Say which. */}
              {!estimate.exact && (
                <p className="ink-soft mt-2 text-xs">
                  Measured between{' '}
                  {estimate.measuredFrom ?? 'the ZIP codes you entered'} — add the full
                  street address for an exact figure.
                </p>
              )}
              <p className="ink-soft mt-2 text-xs" data-testid="price-note">
                {estimateKind === 'firm'
                  ? payAtBookingLine(service, mobility)
                    ? 'This is your price for the trip as entered, and you pay it when you book. If a toll, a longer wait or a change to the trip moves it, we tell you the new price before you agree to anything.'
                    : 'This is your price for the trip as entered. If a toll, a longer wait or a change to the trip moves it, we tell you the new price before you agree to anything.'
                  : estimateKind === 'range'
                    ? PRICE_RANGE_NOTE
                    : 'An estimate, not a final price. A dispatcher confirms the exact figure before your trip is booked.'}
              </p>
              {/* ON only (lib/wav.ts): the wheelchair card price can be booked at that price. */}
              {wavBookAndPayNote() && estimate.cardLabel === CARE_WAV.label && (
                <p className="ink-soft mt-2 text-xs" data-testid="wav-book-and-pay">
                  {wavBookAndPayNote()}
                </p>
              )}
            </>
          ) : hotelPending ? (
            <p className="ink-soft text-sm" data-testid="hotel-price-pending">Working out your price…</p>
          ) : quoted?.kind === 'quote-only' ? (
                        /* Measurable, but not a table lookup. Say which, and why. */
            <>
              {/* The plan the parent chose on /school or /pricing, with its published price
                  (Muse F22: the Scholar form showed no price even for the $850 plan). */}
                            {service === 'scholar' && (
                <p className="text-sm mb-2" data-testid="scholar-plan-price">
                  {scholarPlanChosen ? (
                    <>
                      <strong>{scholarPlanChosen.name}:</strong> {scholarPlanChosen.price}. {scholarPlanChosen.priceNote}.
                    </>
                  ) : (
                    <>
                      <strong>{SCHOOL_PLANS[0]!.name}:</strong> {SCHOOL_PLANS[0]!.price}. Weekly and after-school
                      plans are priced per route.
                    </>
                  )}{' '}
                  A dispatcher confirms your price before anything is booked or charged.
                </p>
              )}
              <p className="ink-soft text-sm">{quoted.message}</p>
            </>
          ) : distancePending ? (
            /* No distance until the distance has settled — see distancePending. */
            <p className="ink-soft text-sm" data-testid="distance-pending">
              Working out your price…
            </p>
          ) : (
            <p className="ink-soft text-sm">
              {/* Never a guess — but a picked suggestion or a ZIP is enough to
                  stop this being a dead end. The old copy asked only for a ZIP,
                  which reads as odd next to an address field that offers
                  suggestions, and left people typing a street with no ZIP and
                  no price. Name the faster route first. */}
              {suggestionsOn
                ? PICK_TO_SEE_PRICE
                : 'Type your address with its ZIP code to see your price.'}
            </p>
          )}
        </div>
      )}

      {showWaitCopy && (
        <p className="ink-soft text-sm rounded-lg border border-line p-4">{COPY.waitTime}</p>
      )}

      <button
        type="submit"
        className="btn-gold w-full justify-center min-h-[52px] text-base"
        disabled={submitting || wheelchairClosed}
      >
        {submitting ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Sending…
          </>
        ) : (
          COPY.submit
        )}
      </button>

      <p className="ink-soft text-sm">
        {payAtBookingLine(service, mobility) ? COPY.confirmationPayAtBooking : COPY.confirmation}
      </p>
      <p className="ink-soft text-sm" data-testid="refund-note">
        {freeCancellationSentence()} Late cancellations and no-shows can carry a fee.{' '}
        <a href={REFUNDS_PATH} className="inline-flex min-h-[44px] items-center underline">Cancellations &amp; refunds</a>
      </p>
    </form>
  );

  if (!withServicePanel) return formBody;

  /*
    Panel mode (/request only): the form card and the service panel sit side
    by side on desktop, panel stacked first on a phone. The panel is a
    SIBLING of the <form>, never inside it, so its switch buttons can never
    submit anything; they call changeService, the form's own switch path.
  */
  return (
    <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_370px] lg:items-start lg:gap-8">
      <div className="order-1 mb-6 lg:order-2 lg:mb-0 lg:sticky lg:top-24">
        <ServiceSidePanel
          service={service}
          options={serviceOptions.map((o) => o.value)}
          onSelect={changeService}
        />
      </div>
      <div className="card-tile order-2 p-6 sm:p-8 lg:order-1">{formBody}</div>
    </div>
  );
}

/**
 * The descriptive half of a service label, for the decided line.
 *
 * Labels read "Tassy Scholar — school and after-school", so the brand is the
 * <strong> and this is the rest. Returns '' for anything without the dash
 * rather than guessing, so a relabelled line degrades to just the name.
 */
function serviceTail(value: string): string {
  const label = SERVICE_LINES.find((s) => s.value === value)?.label ?? '';
  const i = label.indexOf('—');
  return i === -1 ? '' : label.slice(i).trim();
}
