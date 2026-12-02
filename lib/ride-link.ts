import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { OPERATING_TIME_ZONE } from '@/lib/time';

/**
 * "Where is my ride": a private, no-login page at /ride/<token> that the rider (and up to two family
 * numbers listed on the booking) are texted when a trip is assigned.
 *
 * WHO SENDS THE TEXT: not this site. TassyOps assigns the trip, calls POST /api/internal/ride-link
 * with { tripId }, gets back { url, recipients } and sends the texts itself (consent, quiet hours,
 * STOP and dry-run all live there). This site only mints the link and shows the page.
 *
 * THE THIRD AUDIENCE, 'parent' (Scholar, Feature 1): a school trip is materialised from a standing
 * order, so there is no booking consent to ride on. The parent's number and SMS consent live on the
 * STUDENT record (students.parent_phone / parent_sms_consent) and the mint resolves the recipient
 * from there — never from anything the caller supplies. The parent link is minted at assignment
 * (like the rider's, not "only while active" like family's), and its page is the Scholar variant
 * built by buildScholarRideView(): the child's first name, a stage timeline, and the driver's first
 * name, photo, vehicle AND plate — the published Scholar standard ("before pickup the parent sees
 * the driver's name, photo, vehicle make and license plate"). The rider/family page above keeps
 * its stricter limits (no plate, ever) untouched.
 *
 * THE TOKEN: 32 random bytes (256 bits), base64url, 43 characters. Only its sha256 is stored, in
 * public.ride_tracking_tokens, bound to one trip. Nothing in the URL is a name, a phone number or a
 * trip number.
 *
 * RLINK (Phil, 2026-11-15): the hash-only rule above made a minted link unrecoverable — dispatch
 * could never see it, copy it, or give it to a rider who lost the text, and because minting was
 * gated on SMS consent, a rider who never opted into texts got no link at all. Two changes, both
 * in this file: (1) minting no longer depends on consent — the link is minted at every assignment
 * and the recipient list only decides who gets TEXTED it (ops still applies every SMS rule);
 * (2) at mint time the full URL is also recorded in public.ride_link_urls (RLINK_01), a table with
 * RLS on and no policies, readable only by service-role server functions, so TassyOps dispatch —
 * behind its staff gate — can view, copy and replace the link. ride_tracking_tokens itself stays
 * hash-only; the raw URL lives only in that staff-only table and in messages to the rider.
 *
 * EXPIRY: the link dies 2 hours after the trip ends (completed_at, or the dropped_off / completed
 * event when completed_at was never stamped). Until the trip ends the link stays valid, but never
 * past a hard cap stored on the row: the scheduled pickup + 24 hours (and at least 2 hours from the
 * moment it was minted, so a link minted late still works for a while).
 *
 * WHAT THE PAGE MAY SHOW, and nothing else: the driver's FIRST name, the vehicle's color, make,
 * model and plate number, the status, the pickup STREET (no house number, city, state or ZIP) and
 * the scheduled pickup time. Never a phone number, a full name, a price or any pay figure.
 * Everything the page renders goes through buildRideView() below, which only copies those fields.
 *
 * THE PLATE (Phil, 2026-11-21): the plate started out excluded on purpose — "no plate, ever" —
 * even though the rider texts TassyOps sends carried it. Phil replaced that with ONE
 * identification standard for every surface that names the driver to the rider: the driver's
 * first name, the vehicle model and the plate number, so the rider can be sure the car at the
 * curb is theirs. The plate is the ONLY field that standard adds here; every other exclusion in
 * this file stands, and a vehicle record with no plate simply shows no plate segment.
 *
 * Everything in this file is pure or takes its data access as an argument, so the tests run with
 * no database and no network. The Supabase-backed store is lib/ride-link.server.ts.
 */

/* ───────────────────────────────────────────────────────────── the flag */

/** RIDE_TRACKING_LINK_ENABLED=true turns this on. Anything else (unset, "1", "TRUE") is off. */
export function rideTrackingEnabled(): boolean {
  return process.env.RIDE_TRACKING_LINK_ENABLED === 'true';
}

/* ─────────────────────────────────────────────────────────── the token */

export const RIDE_TOKEN_BYTES = 32;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function generateRideToken(): string {
  return randomBytes(RIDE_TOKEN_BYTES).toString('base64url');
}

export function isValidRideToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_RE.test(value);
}

/** What is stored. The raw token exists only in the text message and the rider's address bar. */
export function hashRideToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function siteBase(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://tassytrucks-website-v3.vercel.app').replace(/\/+$/, '');
}

export function rideUrlFor(token: string): string {
  return `${siteBase()}/ride/${token}`;
}

/**
 * Constant-time check of an `Authorization: Bearer <secret>` header. Both sides are hashed first so
 * the comparison is always over 32 bytes and leaks neither the content nor the length of the secret.
 */
export function bearerMatches(header: string | null | undefined, secret: string | null | undefined): boolean {
  if (!secret || typeof header !== 'string') return false;
  const m = /^Bearer (.+)$/.exec(header);
  if (!m) return false;
  const given = createHash('sha256').update(m[1], 'utf8').digest();
  const expected = createHash('sha256').update(secret, 'utf8').digest();
  return timingSafeEqual(given, expected);
}

/* ─────────────────────────────────────────────────────────── expiry */

const HOUR_MS = 60 * 60 * 1000;
/** The link stays alive this long after the trip ends. */
export const AFTER_TRIP_MS = 2 * HOUR_MS;
/** Hard cap: never valid past the scheduled pickup plus this, even if the trip is never closed. */
export const HARD_CAP_AFTER_PICKUP_MS = 24 * HOUR_MS;
/** A link minted late (pickup already long past) still lives at least this long. */
export const MIN_LIFETIME_MS = 2 * HOUR_MS;

function ms(value: string | null | undefined): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

/** The hard cap stored on the token row at mint time. */
export function hardCapExpiry(
  trip: { scheduledFor: string | null; requestedAt: string | null },
  now: Date,
): Date {
  const pickup = ms(trip.scheduledFor) ?? ms(trip.requestedAt) ?? now.getTime();
  return new Date(Math.max(pickup + HARD_CAP_AFTER_PICKUP_MS, now.getTime() + MIN_LIFETIME_MS));
}

/** When the trip ended, or null while it has not. */
export function tripEndedAt(trip: { completedAt: string | null }, events: readonly RideEvent[]): number | null {
  const completed = ms(trip.completedAt);
  if (completed !== null) return completed;
  let latest: number | null = null;
  for (const e of events) {
    if (e.event !== 'dropped_off' && e.event !== 'completed') continue;
    const at = ms(e.at);
    if (at !== null && (latest === null || at > latest)) latest = at;
  }
  return latest;
}

/** Is a token row still good right now? Revoked, past its hard cap, or 2h after the trip ended: no. */
export function tokenIsLive(
  token: { expiresAt: string; revokedAt: string | null },
  tripEnd: number | null,
  now: Date,
): boolean {
  if (token.revokedAt) return false;
  const cap = ms(token.expiresAt);
  if (cap === null || now.getTime() >= cap) return false;
  if (tripEnd !== null && now.getTime() >= tripEnd + AFTER_TRIP_MS) return false;
  return true;
}

/* ─────────────────────────────────────────────────────────── status */

export type RideEvent = { event: string; at: string };

export type RideStatus = 'assigned' | 'on_the_way' | 'arrived' | 'in_progress' | 'completed';

export const RIDE_STATUS_LABEL: Record<RideStatus, string> = {
  assigned: 'Driver assigned',
  on_the_way: 'On the way',
  arrived: 'Arrived',
  in_progress: 'In progress',
  completed: 'Completed',
};

/** Events that move the ride along. created / confirmed / note say nothing about where the driver is. */
const EVENT_STATUS: Record<string, RideStatus | 'inactive' | 'none'> = {
  assigned: 'assigned',
  unassigned: 'none',
  en_route: 'on_the_way',
  arrived: 'arrived',
  picked_up: 'in_progress',
  dropped_off: 'completed',
  completed: 'completed',
  no_show: 'inactive',
  cancelled: 'inactive',
};

/**
 * The status the page shows, or 'inactive' (cancelled / no-show: the neutral page) or 'none' (no
 * driver on the trip right now: also the neutral page). The latest movement event wins; with none,
 * trip_requests.status decides. A cancelled or completed trip row overrides a stale event trail.
 */
export function rideStatusFrom(
  trip: { status: string | null; completedAt: string | null },
  events: readonly RideEvent[],
): RideStatus | 'inactive' | 'none' {
  const rowStatus = (trip.status ?? '').toLowerCase();
  if (rowStatus === 'cancelled') return 'inactive';
  if (trip.completedAt || rowStatus === 'completed' || rowStatus === 'closed') return 'completed';

  let latest: { status: RideStatus | 'inactive' | 'none'; at: number } | null = null;
  for (const e of events) {
    const mapped = EVENT_STATUS[e.event];
    const at = ms(e.at);
    if (!mapped || at === null) continue;
    // `>=` so that of two events stamped the same instant, the later row wins.
    if (latest === null || at >= latest.at) latest = { status: mapped, at };
  }
  if (latest) return latest.status;
  return rowStatus === 'assigned' ? 'assigned' : 'none';
}

/**
 * The map is drawn only while the ride is ACTIVE (on the way, arrived, in progress) and only with a
 * location the driver app actually reported. It stops at drop-off: never on assigned or completed
 * (Phil, 2026-11-12).
 */
export const ACTIVE_STATUSES: readonly RideStatus[] = ['on_the_way', 'arrived', 'in_progress'];

export function isActiveRide(status: RideStatus | 'none' | 'inactive'): boolean {
  return (ACTIVE_STATUSES as readonly string[]).includes(status);
}

export function canShowMap(status: RideStatus, location: DriverLocation | null | undefined): boolean {
  if (!isActiveRide(status)) return false;
  return !!location && Number.isFinite(location.lat) && Number.isFinite(location.lng);
}

/**
 * The live map is a PREMIUM-line feature (Phil, Dec 2, 2026): Scholar, Winnie, Concierge and
 * Recovery tracking links carry it; Tassy Care does not — a positioning decision, not a cost
 * one. The gate keys on the trip's service_line ONLY and fails closed: an unknown, retired or
 * missing line ('care', 'wellness', 'guardian', null…) never gets a map and never triggers a
 * location read. 'pet' is the retired alias of 'winnie' and maps with it.
 *
 * Treatment Day is NOT a service line — it is a flat-round-trip flag on a care or recovery
 * trip (trip_details.flat_round_trip) — so a Treatment Day trip follows its underlying line:
 * recovery-backed ones carry the map, care-backed ones do not. Wheelchair is a mobility value,
 * not a line, and changes nothing here.
 */
export const MAP_SERVICE_LINES: readonly string[] = ['scholar', 'winnie', 'pet', 'concierge', 'recovery'];

export function lineHasLiveMap(serviceLine: string | null | undefined): boolean {
  if (typeof serviceLine !== 'string') return false;
  return MAP_SERVICE_LINES.includes(serviceLine.trim().toLowerCase());
}

/* ─────────────────────────────────────────────────── privacy-safe text */

/** First name only: the first word, letters and name punctuation only, so a phone typed into the field never shows. */
export function firstNameOnly(raw: string | null | undefined): string | null {
  const word = String(raw ?? '').trim().split(/\s+/)[0] ?? '';
  const clean = word.replace(/[^\p{L}'’.-]/gu, '').slice(0, 30);
  return /\p{L}/u.test(clean) ? clean : null;
}

function cleanVehicleText(raw: string | null | undefined): string | null {
  const v = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 30);
  // A run of 7+ digits is not a color or a model; it is a phone number or a VIN typed in the wrong box.
  if (!v || /\d[\d\s().-]{6,}\d/.test(v)) return null;
  return v;
}

/**
 * The plate as it may be shown: letters, digits, spaces and dashes only, and never a run of 7+
 * digits — the same phone/VIN-in-the-wrong-box guard as cleanVehicleText. Anything else, and a
 * record with no plate at all, shows no plate segment rather than a cleaned-up guess.
 */
export function cleanPlate(raw: string | null | undefined): string | null {
  const v = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 12);
  if (!v || /[^A-Za-z0-9 -]/.test(v) || /\d{7,}/.test(v)) return null;
  return v;
}

/**
 * "Silver Toyota Sienna, plate ZM2821" — the same identification the rider texts carry (Phil,
 * 2026-11-21: first name, vehicle model and plate wherever the driver is named to the rider).
 * A vehicle record with no usable plate simply drops the plate segment.
 */
export function vehicleLabel(
  v: { color: string | null; make: string | null; model: string | null; plate?: string | null } | null,
): string | null {
  if (!v) return null;
  const parts = [cleanVehicleText(v.color), cleanVehicleText(v.make), cleanVehicleText(v.model)].filter(Boolean);
  const plate = cleanPlate(v.plate);
  const base = parts.length ? parts.join(' ') : null;
  if (!plate) return base;
  return base ? `${base}, plate ${plate}` : `plate ${plate}`;
}

const HOUSE_NUMBER = /^\s*(?:\d+[A-Za-z]?(?:[-/]\d+[A-Za-z]?)?|\d+\s+\d\/\d)\s+/;
const UNIT_TAIL = /\s*(?:#\s*\S+|\b(?:apt|apartment|unit|ste|suite|bldg|building|fl|floor|rm|room|lot)\b\.?\s*\S*)\s*$/i;
const STATE_ZIP_TAIL = /\s+(?:[A-Z]{2}\s+)?\d{5}(?:-\d{4})?\s*$/;

/**
 * The pickup STREET and nothing else: "1220 Tourmaline Rd, Apt 1910, Charlotte, NC 28202" becomes
 * "Tourmaline Rd". The first part before a comma is the street line; the house number, any unit,
 * the city, state and ZIP are all dropped. A place name ("Charlotte Douglas Airport") passes as is.
 */
export function pickupStreetOnly(address: string | null | undefined): string | null {
  const segments = String(address ?? '').split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
  for (const seg of segments) {
    let s = seg.replace(STATE_ZIP_TAIL, '').replace(UNIT_TAIL, '').replace(HOUSE_NUMBER, '').trim();
    s = s.replace(/^\d+\s*$/, ''); // a segment that was only a house number
    if (/\p{L}/u.test(s)) return s.slice(0, 80);
  }
  return null;
}

/** "Tue, Nov 10, 3:00 PM" in Charlotte time. */
export function formatScheduled(iso: string | null | undefined): string | null {
  const t = ms(iso);
  if (t === null) return null;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: OPERATING_TIME_ZONE,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(t));
}

/* ─────────────────────────────────────────────────────────── the view */

export type DriverLocation = { lat: number; lng: number; at: string };

/** Everything the page can render. Built only by buildRideView, which copies nothing else. */
export type RideView = {
  status: RideStatus;
  statusLabel: string;
  driverFirstName: string | null;
  vehicle: string | null;
  pickupStreet: string | null;
  /** The arrival estimate. Today always the scheduled pickup time, labelled as scheduled. */
  scheduledLabel: string | null;
  showMap: boolean;
  location: DriverLocation | null;
  /** True when this trip's line carries the live map at all (premium lines) — the page can
   *  promise the map before the driver starts rolling. Always false for Care. */
  premiumLine: boolean;
};

export function buildRideView(input: {
  status: RideStatus;
  driverFirstName: string | null;
  vehicle: { color: string | null; make: string | null; model: string | null; plate?: string | null } | null;
  pickupAddress: string | null;
  scheduledFor: string | null;
  requestedAt: string | null;
  location?: DriverLocation | null;
  serviceLine?: string | null;
}): RideView {
  const premiumLine = lineHasLiveMap(input.serviceLine);
  // The line gate is applied HERE as well as at the fetch: a location handed to a Care trip
  // (a caller bug, a stale store) still never reaches the page.
  const showMap = premiumLine && canShowMap(input.status, input.location);
  // An estimate only means something before pickup.
  const wantsEstimate = input.status === 'assigned' || input.status === 'on_the_way';
  return {
    status: input.status,
    statusLabel: RIDE_STATUS_LABEL[input.status],
    driverFirstName: firstNameOnly(input.driverFirstName),
    vehicle: vehicleLabel(input.vehicle),
    pickupStreet: input.status === 'completed' ? null : pickupStreetOnly(input.pickupAddress),
    scheduledLabel: wantsEstimate ? formatScheduled(input.scheduledFor ?? input.requestedAt) : null,
    showMap,
    location: showMap ? input.location ?? null : null,
    premiumLine,
  };
}

/* ─────────────────────────────────────────────── phones and consent */

/** A US number as +1XXXXXXXXXX, or null. */
export function normalizeUsPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let d = raw.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  if (d.length !== 10 || /^[01]/.test(d)) return null;
  return `+1${d}`;
}

export const FAMILY_PHONE_ERROR = 'Enter a 10-digit US mobile number, or leave it blank';

/**
 * The family numbers to merge into trip_details, as flat primitives. Blank fields are dropped; a
 * number that repeats the rider's or the other family number is dropped; anything that is not a
 * US number is an error. Only called when the flag is on and the booking opted into texts.
 */
export { FAMILY_PERMISSION_LABEL } from '@/lib/ride-link-copy';
export const FAMILY_PERMISSION_ERROR = 'Please confirm these family members agreed to get ride texts, or clear the numbers';

export type FamilyPhoneValues = { family_phone_1?: string; family_phone_2?: string; family_permission_confirmed?: true };

export function buildFamilyPhones(
  raw1: unknown,
  raw2: unknown,
  contactPhone: string,
  permission: unknown = false,
): { ok: true; values: FamilyPhoneValues } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const rider = normalizeUsPhone(contactPhone);
  const kept: string[] = [];
  ([['familyPhone1', raw1], ['familyPhone2', raw2]] as const).forEach(([key, raw]) => {
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (!text) return;
    const phone = text.length <= 40 ? normalizeUsPhone(text) : null;
    if (!phone) {
      errors[key] = FAMILY_PHONE_ERROR;
      return;
    }
    if (phone !== rider && !kept.includes(phone)) kept.push(phone);
  });
  if (Object.keys(errors).length) return { ok: false, errors };
  if (kept.length === 0) return { ok: true, values: {} };
  // A family number is stored only with the booker's confirmation that the person agreed.
  if (permission !== true && permission !== 'true' && permission !== 'on') {
    return { ok: false, errors: { familyPermission: FAMILY_PERMISSION_ERROR } };
  }
  const values: FamilyPhoneValues = { family_permission_confirmed: true };
  if (kept[0]) values.family_phone_1 = kept[0];
  if (kept[1]) values.family_phone_2 = kept[1];
  return { ok: true, values };
}

/**
 * Who gets a ride text, and when (Phil, 2026-11-12):
 *   rider   the booker, at assignment, at any hour            -> sendWhen 'any_hour'
 *   family  up to two numbers, ONLY with the booker's confirmed permission, and only while the
 *           ride is active (on the way, arrived, in progress)  -> sendWhen 'while_active'
 * One text per audience per ride; nothing to a number after it texted STOP (TassyOps' STOP list).
 */
export type RideAudience = 'rider' | 'family' | 'parent';
export type RideRecipient = { phone: string; role: RideAudience; sendWhen: 'any_hour' | 'while_active' };

/**
 * Who may be texted the link. Consent is recorded per booking: trip_details.sms_consent === true,
 * the number it was given for (sms_consent_phone) still equals the contact phone, and the
 * contact_sms_consent column has not been set to false. Without all three, NOBODY is returned:
 * not the rider, and not the family numbers either, because they ride on the booking's consent.
 */
export function rideRecipients(trip: {
  contactPhone: string | null;
  contactSmsConsent: boolean | null;
  tripDetails: Record<string, unknown> | null;
}): RideRecipient[] {
  const d = trip.tripDetails ?? {};
  if (d.sms_consent !== true) return [];
  if (trip.contactSmsConsent === false) return [];
  const rider = normalizeUsPhone(trip.contactPhone);
  const consented = normalizeUsPhone(d.sms_consent_phone);
  if (!rider || !consented || rider !== consented) return [];

  const out: RideRecipient[] = [{ phone: rider, role: 'rider', sendWhen: 'any_hour' }];
  // Family numbers only when the booker confirmed, on the form, that these people agreed to the texts.
  if (d.family_permission_confirmed !== true) return out;
  for (const key of ['family_phone_1', 'family_phone_2'] as const) {
    const phone = normalizeUsPhone(d[key]);
    if (phone && !out.some((r) => r.phone === phone)) out.push({ phone, role: 'family', sendWhen: 'while_active' });
  }
  return out;
}

/**
 * Who gets the PARENT link: the parent named on the trip's student record, and only when that
 * record carries ride-text consent (students.parent_sms_consent === true — anything else, a
 * missing student, a missing or unusable number, fails closed to nobody). The number comes from
 * the student record ONLY: the mint API accepts no recipient, so a caller can never aim a child's
 * tracking link at a number of its choosing. One recipient, at assignment, any hour.
 */
export async function parentRecipients(store: RideLinkStore, trip: RideTripRecord): Promise<RideRecipient[]> {
  if (!trip.studentId) return [];
  const student = await store.getStudent(trip.studentId);
  if (!student || student.parentSmsConsent !== true) return [];
  const phone = normalizeUsPhone(student.parentPhone);
  return phone ? [{ phone, role: 'parent', sendWhen: 'any_hour' }] : [];
}

/* ─────────────────────────────────────────── data access, injected */

export type RideTripRecord = {
  id: string;
  status: string | null;
  driverId: string | null;
  vehicleId: string | null;
  pickupAddress: string | null;
  dropoffAddress: string | null;
  requestedAt: string | null;
  scheduledFor: string | null;
  completedAt: string | null;
  contactPhone: string | null;
  contactSmsConsent: boolean | null;
  tripDetails: Record<string, unknown> | null;
  /** The Scholar student this trip carries (standing-order trips), or null on every other line. */
  studentId: string | null;
  /** The trip's service line — the live-map gate keys on it (premium lines only, fail-closed). */
  serviceLine: string | null;
};

/** The slice of a student record the parent audience needs. Nothing else about the child is read. */
export type RideStudentRecord = {
  firstName: string | null;
  parentPhone: string | null;
  /** Ride-text consent recorded on the student record; only an exact true counts. */
  parentSmsConsent: boolean | null;
};

export type RideTokenRecord = { id: string; tripId: string; expiresAt: string; revokedAt: string | null; audience: RideAudience };

/** What the logic below needs from the database. lib/ride-link.server.ts is the real one. */
export interface RideLinkStore {
  getTrip(tripId: string): Promise<RideTripRecord | null>;
  getDriverFirstName(driverId: string): Promise<string | null>;

  getVehicle(vehicleId: string): Promise<{ color: string | null; make: string | null; model: string | null; plate: string | null } | null>;
  /** Parent audience: the Scholar page's vehicle read — plate included, per the published standard. */
  getVehicleWithPlate(vehicleId: string): Promise<{ color: string | null; make: string | null; model: string | null; plate: string | null } | null>;
  getStudent(studentId: string): Promise<RideStudentRecord | null>;
  /** Parent audience only: a short-lived signed URL for the driver's headshot, or null (initials fallback). Fails soft. */
  getDriverPhotoUrl(driverId: string): Promise<string | null>;

  getEvents(tripId: string): Promise<RideEvent[]>;
  /** Nothing stores a driver's position today, so the real store always answers null. */
  getDriverLocation(tripId: string): Promise<DriverLocation | null>;
  insertToken(row: { tripId: string; tokenHash: string; expiresAt: string; audience: RideAudience }): Promise<{ id: string }>;
  /** True when a not-revoked link was already issued for this trip and audience (one text per ride). */
  hasIssued(tripId: string, audience: RideAudience): Promise<boolean>;
  findTokenByHash(tokenHash: string): Promise<RideTokenRecord | null>;
  /**

   * RLINK: remember the raw URL of a just-minted link in public.ride_link_urls, where TassyOps
   * dispatch (service role, staff gate) can recover it. Optional: a store without it still mints —
   * the link simply stays unrecoverable, the pre-RLINK behaviour. mintRideLink treats a failure
   * here as non-fatal for the same reason.
   */
  recordLinkUrl?(row: { tokenId: string; tripId: string; audience: RideAudience; url: string; expiresAt: string }): Promise<void>;
  /**
   * RLINK: revoke every live link for one trip + audience (the staff "replace" action). Optional:
   * without it, a replace request falls back to the one-link rule and answers 'already_sent'.
   */
  revokeIssued?(tripId: string, audience: RideAudience): Promise<void>;

}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isTripId(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export type MintResult =
  | { kind: 'disabled' }
  | { kind: 'not_found' }
  | { kind: 'not_active' }
  | { kind: 'already_sent' }
  | { kind: 'no_recipients' }
  | { kind: 'minted'; url: string; recipients: RideRecipient[]; expiresAt: string; audience: RideAudience };

export function isAudience(value: unknown): value is RideAudience {
  return value === 'rider' || value === 'family' || value === 'parent';
}

/**
 * Mint the link for one AUDIENCE of a trip (Phil, 2026-11-12; RLINK changes Phil, 2026-11-15):
 *   'rider'   the booker, once the trip is assigned or active; ops may text it at any hour.
 *   'family'  the confirmed family numbers, only while the ride is active (on the way, arrived,
 *             in progress); 'not_active' otherwise.
 *   'parent'  the Scholar student's parent, from the student record and only with its SMS
 *             consent; at assignment (status assigned or active), like the rider.
 * ONE link per audience per ride: a second call returns 'already_sent' and mints nothing, so ops
 * never texts the same people twice.
 *
 * RLINK: consent no longer decides WHETHER the link exists. The link is minted at every
 * assignment; `recipients` (possibly empty) only tells ops who may be TEXTED it, and ops applies
 * every SMS rule itself, exactly as before. A rider who never opted into texts gets a link that
 * dispatch can see, copy and email — they simply receive no text.
 *
 * `replace` is the staff recovery action from the TassyOps trip page: the audience's live link is
 * revoked and a fresh one minted, so a rider holding the old link sees the neutral page. The trip
 * status rules above still apply — a finished or cancelled trip gets no link, replace or not.
 * Throws only on a database failure; the route turns that into a 503.
 */
export async function mintRideLink(opts: {
  store: RideLinkStore;
  tripId: string;
  enabled: boolean;
  audience?: RideAudience;
  now?: Date;
  token?: string;
  replace?: boolean;
}): Promise<MintResult> {
  if (!opts.enabled) return { kind: 'disabled' };
  const audience: RideAudience = opts.audience ?? 'rider';
  const now = opts.now ?? new Date();
  const trip = await opts.store.getTrip(opts.tripId);
  if (!trip) return { kind: 'not_found' };

  const events = await opts.store.getEvents(trip.id);
  const status = rideStatusFrom(trip, events);
  if (status === 'inactive' || status === 'completed') return { kind: 'not_active' };
  if (audience === 'family' && !isActiveRide(status)) return { kind: 'not_active' };
  // The parent link is minted at assignment, like the rider's: before a driver is on the trip
  // there is nothing to follow, so 'none' (no driver right now) is refused the same way.
  if (audience === 'parent' && status === 'none') return { kind: 'not_active' };

  const recipients =
    audience === 'parent' ? await parentRecipients(opts.store, trip) : rideRecipients(trip).filter((r) => r.role === audience);
  // The parent audience stays fail-closed on consent: no student record, or no SMS consent on
  // it, mints NOTHING (the RLINK mint-at-every-assignment rule governs rider/family only — a
  // parent who never consented gets no link, and ops pre-checks the same consent before it
  // ever asks). The route answers 200 with url null, like any no-consent booking.
  if (audience === 'parent' && recipients.length === 0) return { kind: 'no_recipients' };
  if (opts.replace && opts.store.revokeIssued) {
    await opts.store.revokeIssued(trip.id, audience);
  } else if (await opts.store.hasIssued(trip.id, audience)) {
    return { kind: 'already_sent' };
  }

  const token = opts.token ?? generateRideToken();
  const expiresAt = hardCapExpiry(trip, now).toISOString();
  const { id } = await opts.store.insertToken({ tripId: trip.id, tokenHash: hashRideToken(token), expiresAt, audience });
  const url = rideUrlFor(token);
  // RLINK: record the raw URL where dispatch can recover it (public.ride_link_urls, RLINK_01).
  // Best-effort on purpose: the link itself is minted and valid either way — a missing URL row
  // (above all before RLINK_01 is applied) only means dispatch cannot copy this one, never that
  // the rider's link breaks.
  if (opts.store.recordLinkUrl) {
    try {
      await opts.store.recordLinkUrl({ tokenId: id, tripId: trip.id, audience, url, expiresAt });
    } catch (e) {
      console.error('[ride-link] link URL not recorded:', (e as Error).message);
    }
  }
  return { kind: 'minted', url, recipients, expiresAt, audience };
}

/* ─────────────────────────────────────── the Scholar (parent) view */

/** "3:04 PM" in Charlotte time — the hour a stage happened, for the parent timeline. */
export function formatStageTime(iso: string | null | undefined): string | null {
  const t = ms(iso);
  if (t === null) return null;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: OPERATING_TIME_ZONE,
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(t));
}

export type ScholarStageKey = 'assigned' | 'en_route' | 'arrived' | 'picked_up' | 'dropped_off';

export type ScholarStage = {
  key: ScholarStageKey;
  label: string;
  /** ISO time of the latest event for this stage, or null while it has not happened. */
  at: string | null;
  timeLabel: string | null;
  done: boolean;
};

const SCHOLAR_STAGE_DEFS: Array<{ key: ScholarStageKey; event: string; label: string }> = [
  { key: 'assigned', event: 'assigned', label: 'Driver assigned' },
  { key: 'en_route', event: 'en_route', label: 'On the way' },
  { key: 'arrived', event: 'arrived', label: 'Arrived' },
  { key: 'picked_up', event: 'picked_up', label: 'Picked up' },
  { key: 'dropped_off', event: 'dropped_off', label: 'Dropped off' },
];

/** The stage board: one row per stage, done when its event exists on the trip timeline. */
export function buildScholarStages(events: readonly RideEvent[]): ScholarStage[] {
  return SCHOLAR_STAGE_DEFS.map((def) => {
    let at: string | null = null;
    for (const e of events) {
      if (e.event !== def.event) continue;
      const t = ms(e.at);
      if (t !== null && (at === null || t >= ms(at)!)) at = e.at;
    }
    return { key: def.key, label: def.label, at, timeLabel: formatStageTime(at), done: at !== null };
  });
}

/**
 * Everything the Scholar variant of /ride/<token> can render — and nothing else. Built only by
 * buildScholarRideView, which copies only these fields: the student's FIRST name, the driver's
 * FIRST name and photo, the vehicle and its plate (the published Scholar standard), street-level
 * pickup and dropoff, and the stage timeline. No last names, no phone numbers, no full addresses,
 * no price or pay figure, no other student's data (the page is per-trip, per-child).
 */
export type ScholarRideView = {
  status: RideStatus | 'cancelled';
  statusLabel: string;
  studentFirstName: string | null;
  driverFirstName: string | null;
  /** Short-lived signed URL for the driver's headshot, resolved server-side; null = initials. */
  driverPhotoUrl: string | null;
  driverInitials: string | null;
  vehicle: string | null;
  vehiclePlate: string | null;
  pickupStreet: string | null;
  dropoffStreet: string | null;
  scheduledLabel: string | null;
  stages: ScholarStage[];
  /** The live map (Phil, Dec 2, 2026 — Scholar parents get the map too; this supersedes the
   *  Dec 1 stage-board-only ruling). showMap is true only while the ride is active AND a real
   *  driver-reported fix exists; location is that fix, and nothing else about the driver. */
  showMap: boolean;
  location: DriverLocation | null;
};

export function buildScholarRideView(input: {
  status: RideStatus | 'cancelled';
  studentFirstName: string | null;
  driverFirstName: string | null;
  driverPhotoUrl: string | null;
  vehicle: { color: string | null; make: string | null; model: string | null; plate: string | null } | null;
  pickupAddress: string | null;
  dropoffAddress: string | null;
  scheduledFor: string | null;
  requestedAt: string | null;
  events: readonly RideEvent[];
  location?: DriverLocation | null;
}): ScholarRideView {
  const driver = firstNameOnly(input.driverFirstName);
  const wantsEstimate = input.status === 'assigned' || input.status === 'on_the_way';
  return {
    status: input.status,
    statusLabel: input.status === 'cancelled' ? 'Cancelled' : RIDE_STATUS_LABEL[input.status],
    studentFirstName: firstNameOnly(input.studentFirstName),
    driverFirstName: driver,
    driverPhotoUrl: input.driverPhotoUrl,
    driverInitials: driver ? driver.charAt(0).toUpperCase() : null,
    // The Scholar view carries the plate as its own field (the component renders it); the
    // shared vehicleLabel would fold it into the label as well, showing it twice.
    vehicle: vehicleLabel(input.vehicle ? { ...input.vehicle, plate: null } : null),
    vehiclePlate: cleanPlate(input.vehicle?.plate),
    pickupStreet: pickupStreetOnly(input.pickupAddress),
    dropoffStreet: pickupStreetOnly(input.dropoffAddress),
    scheduledLabel: wantsEstimate ? formatScheduled(input.scheduledFor ?? input.requestedAt) : null,
    stages: buildScholarStages(input.events),
    showMap: input.status !== 'cancelled' && canShowMap(input.status, input.location),
    location: input.status !== 'cancelled' && canShowMap(input.status, input.location) ? input.location ?? null : null,
  };

}

export type RidePageResult = { kind: 'neutral' } | { kind: 'ride'; view: RideView } | { kind: 'scholar'; view: ScholarRideView };

const NEUTRAL: RidePageResult = { kind: 'neutral' };

/**
 * What /ride/<token> shows. A wrong token, an expired or revoked one, a cancelled trip, a database
 * error and the flag being off all come back as the SAME neutral result, so the page cannot be used
 * to tell a real link from a made-up one. Never throws.
 */
export async function loadRidePage(opts: {
  store: RideLinkStore;
  token: unknown;
  enabled: boolean;
  now?: Date;
}): Promise<RidePageResult> {
  if (!opts.enabled || !isValidRideToken(opts.token)) return NEUTRAL;
  const now = opts.now ?? new Date();
  try {
    const row = await opts.store.findTokenByHash(hashRideToken(opts.token));
    if (!row) return NEUTRAL;
    const trip = await opts.store.getTrip(row.tripId);
    if (!trip) return NEUTRAL;
    const events = await opts.store.getEvents(trip.id);
    if (!tokenIsLive(row, tripEndedAt(trip, events), now)) return NEUTRAL;

    const status = rideStatusFrom(trip, events);

    // The parent audience gets the Scholar variant. A cancelled trip is a STATE on this page
    // (the parent was already texted the cancellation) rather than the neutral page; a trip
    // with no driver on it right now is still neutral, like every other audience.
    if (row.audience === 'parent') {
      if (status === 'none') return NEUTRAL;
      // Scholar is a premium line: the parent's page carries the live map (Phil, Dec 2, 2026).
      // The fix is read only while the ride is active — before the driver starts rolling there
      // is nothing to show, and after drop-off the map is gone by design (canShowMap).
      const [student, driverFirstName, vehicle, driverPhotoUrl, location] = await Promise.all([
        trip.studentId ? opts.store.getStudent(trip.studentId) : Promise.resolve(null),
        trip.driverId ? opts.store.getDriverFirstName(trip.driverId) : Promise.resolve(null),
        trip.vehicleId ? opts.store.getVehicleWithPlate(trip.vehicleId) : Promise.resolve(null),
        trip.driverId ? opts.store.getDriverPhotoUrl(trip.driverId) : Promise.resolve(null),
        status !== 'inactive' && isActiveRide(status) ? opts.store.getDriverLocation(trip.id) : Promise.resolve(null),
      ]);
      return {
        kind: 'scholar',
        view: buildScholarRideView({
          status: status === 'inactive' ? 'cancelled' : status,
          studentFirstName: student?.firstName ?? null,
          driverFirstName,
          driverPhotoUrl,
          vehicle,
          pickupAddress: trip.pickupAddress,
          dropoffAddress: trip.dropoffAddress,
          scheduledFor: trip.scheduledFor,
          requestedAt: trip.requestedAt,
          events,
          location,
        }),
      };
    }

    if (status === 'inactive' || status === 'none') return NEUTRAL;

    // The live map is premium-lines only (Phil, Dec 2, 2026): on any other line — Care above
    // all — the location is never even read, so it cannot leak into a view by accident.
    const mapLine = lineHasLiveMap(trip.serviceLine);
    const [driverFirstName, vehicle, location] = await Promise.all([
      trip.driverId ? opts.store.getDriverFirstName(trip.driverId) : Promise.resolve(null),
      trip.vehicleId ? opts.store.getVehicle(trip.vehicleId) : Promise.resolve(null),
      mapLine && isActiveRide(status) ? opts.store.getDriverLocation(trip.id) : Promise.resolve(null),
    ]);

    return {
      kind: 'ride',
      view: buildRideView({
        status,
        driverFirstName,
        vehicle,
        pickupAddress: trip.pickupAddress,
        scheduledFor: trip.scheduledFor,
        requestedAt: trip.requestedAt,
        location,
        serviceLine: trip.serviceLine,
      }),
    };
  } catch (e) {
    console.error('[ride-link] page lookup failed:', (e as Error).message);
    return NEUTRAL;
  }
}
