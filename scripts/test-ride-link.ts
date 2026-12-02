import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  AFTER_TRIP_MS,
  bearerMatches,
  buildFamilyPhones,
  buildRideView,
  canShowMap,
  cleanPlate,
  firstNameOnly,
  generateRideToken,
  hardCapExpiry,
  hashRideToken,
  isAudience,
  isValidRideToken,
  lineHasLiveMap,
  loadRidePage,
  mintRideLink,
  normalizeUsPhone,
  parentRecipients,
  pickupStreetOnly,
  rideRecipients,
  rideStatusFrom,
  rideTrackingEnabled,
  rideUrlFor,
  tokenIsLive,
  vehicleLabel,
  type DriverLocation,
  type RideEvent,
  type RideLinkStore,
  type RidePageResult,
  type RideStudentRecord,
  type RideTripRecord,
} from '../lib/ride-link';
import RideStatusView, { NeutralRidePage } from '../components/ride/RideStatusView';
import ScholarRideStatusView from '../components/ride/ScholarRideStatusView';

// No database, no network, no texts: every test runs against the in-memory store below.

let n = 0;
async function t(name: string, fn: () => void | Promise<void>) {
  await fn();
  n++;
  console.log(`ok - ${name}`);
}

const TRIP_ID = '62ff9131-fb62-415c-821d-a68e6521294d';
const DRIVER_ID = '0b7c8a52-6a39-4a8e-9a43-0d6d1b2b6f11';
const VEHICLE_ID = '5e2d1c7b-1f0e-4a77-8d6f-2a9a5b3c4d22';
const STUDENT_ID = '7c1f9a2e-3b4d-4e5f-8a6b-7c8d9e0f1a2b';
const PARENT_PHONE = '(704) 555-0163';
const NOW = new Date('2026-11-10T18:00:00Z');
const RIDER_PHONE = '(704) 555-0142';
const DRIVER_PHONE = '980-555-0199';
const FAMILY_1 = '704-555-0177';
const FAMILY_2 = '+1 (828) 555-0123';

function trip(over: Partial<RideTripRecord> = {}): RideTripRecord {
  return {
    id: TRIP_ID,
    status: 'assigned',
    driverId: DRIVER_ID,
    vehicleId: VEHICLE_ID,
    pickupAddress: '1220 Tourmaline Rd, Apt 1910, Charlotte, NC 28202',
    dropoffAddress: '3100 Wilkinson Blvd, Charlotte, NC 28208',
    studentId: null,
    serviceLine: null,
    requestedAt: '2026-11-10T20:00:00Z',
    scheduledFor: '2026-11-10T20:00:00Z',
    completedAt: null,
    contactPhone: RIDER_PHONE,
    contactSmsConsent: true,
    tripDetails: {
      sms_consent: true,
      sms_consent_at: '2026-11-09T12:00:00Z',
      sms_consent_v: 'v1',
      sms_consent_phone: RIDER_PHONE,
      family_phone_1: '+17045550177',
      family_phone_2: '+18285550123',
      family_permission_confirmed: true,
    },
    ...over,
  };
}

type TokenRow = { id: string; tripId: string; tokenHash: string; expiresAt: string; revokedAt: string | null; audience: string };

/** In-memory RideLinkStore. Records every write, so "nothing was minted" is checkable. */
function memoryStore(opts: {
  trip?: RideTripRecord | null;
  events?: RideEvent[];
  location?: DriverLocation | null;
  student?: RideStudentRecord | null;
  photoUrl?: string | null;
  failOn?: keyof RideLinkStore;
} = {}) {
  const tokens: TokenRow[] = [];

  const urls: Array<{ tokenId: string; tripId: string; audience: string; url: string; expiresAt: string; revokedAt: string | null }> = [];

  let seq = 0;
  const tripRow = opts.trip === undefined ? trip() : opts.trip;
  const studentRow: RideStudentRecord | null =
    opts.student === undefined
      ? { firstName: 'Maya', parentPhone: PARENT_PHONE, parentSmsConsent: true }
      : opts.student;
  const fail = (name: keyof RideLinkStore) => {
    if (opts.failOn === name) throw new Error('db down');
  };
  const store: RideLinkStore = {
    async getTrip(id) {
      fail('getTrip');
      return tripRow && tripRow.id === id ? tripRow : null;
    },
    async getDriverFirstName(id) {
      fail('getDriverFirstName');
      // The real store reads first_name only; this fake hands over a messy value to prove the view cleans it.
      return id === DRIVER_ID ? 'Darnell Washington' : null;
    },
    async getVehicle(id) {
      fail('getVehicle');
      return id === VEHICLE_ID ? { color: 'Silver', make: 'Toyota', model: 'Sienna', plate: 'ABC1234' } : null;
    },
    async getVehicleWithPlate(id) {
      fail('getVehicleWithPlate');
      return id === VEHICLE_ID ? { color: 'Black', make: 'Chevrolet', model: 'Suburban', plate: 'ZM2821' } : null;
    },
    async getStudent(id) {
      fail('getStudent');
      return id === STUDENT_ID ? studentRow : null;
    },
    async getDriverPhotoUrl() {
      fail('getDriverPhotoUrl');
      return opts.photoUrl ?? null;
    },
    async getEvents() {
      fail('getEvents');
      return opts.events ?? [];
    },
    async getDriverLocation() {
      fail('getDriverLocation');
      return opts.location ?? null;
    },
    async insertToken(row) {
      fail('insertToken');
      const id = `tok-${++seq}`;
      tokens.push({ id, ...row, revokedAt: null });
      return { id };
    },
    async hasIssued(tripId, audience) {
      fail('hasIssued');
      return tokens.some((r) => r.tripId === tripId && r.audience === audience && !r.revokedAt);
    },
    async findTokenByHash(hash) {
      fail('findTokenByHash');
      const r = tokens.find((x) => x.tokenHash === hash);
      return r
        ? {
            id: r.id,
            tripId: r.tripId,
            expiresAt: r.expiresAt,
            revokedAt: r.revokedAt,
            audience: (r.audience === 'family' || r.audience === 'parent' ? r.audience : 'rider') as 'rider' | 'family' | 'parent',
          }
        : null;
    },
    async recordLinkUrl(row) {
      urls.push({ ...row, revokedAt: null });
    },
    async revokeIssued(tripId, audience) {
      for (const r of tokens) if (r.tripId === tripId && r.audience === audience && !r.revokedAt) r.revokedAt = NOW.toISOString();
      for (const u of urls) if (u.tripId === tripId && u.audience === audience && !u.revokedAt) u.revokedAt = NOW.toISOString();
    },
  };

  return { store, tokens, urls };

}

function tokenOf(url: string): string {
  return url.slice(url.lastIndexOf('/') + 1);
}

function render(result: RidePageResult): string {
  if (result.kind === 'ride') return renderToStaticMarkup(RideStatusView({ view: result.view }));
  if (result.kind === 'scholar') return renderToStaticMarkup(ScholarRideStatusView({ view: result.view }));
  return renderToStaticMarkup(NeutralRidePage());
}

async function mintFor(store: RideLinkStore, now = NOW) {
  const r = await mintRideLink({ store, tripId: TRIP_ID, enabled: true, now });
  assert.equal(r.kind, 'minted');
  return r as Extract<typeof r, { kind: 'minted' }>;
}

const PHONE_LIKE = /\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}/;
const MONEY = /\$\s?\d|\d+\s?(usd|dollars)|cents|price|fare|pay\b|paid|tip/i;

/* ───────────────────────────────────────────────────────────── flag */

await t('the flag is OFF unless RIDE_TRACKING_LINK_ENABLED is exactly "true"', () => {
  const before = process.env.RIDE_TRACKING_LINK_ENABLED;
  for (const v of [undefined, '', '1', 'TRUE', 'yes', 'true ']) {
    if (v === undefined) delete process.env.RIDE_TRACKING_LINK_ENABLED; else process.env.RIDE_TRACKING_LINK_ENABLED = v;
    assert.equal(rideTrackingEnabled(), false, `"${v}" is off`);
  }
  process.env.RIDE_TRACKING_LINK_ENABLED = 'true';
  assert.equal(rideTrackingEnabled(), true);
  if (before === undefined) delete process.env.RIDE_TRACKING_LINK_ENABLED; else process.env.RIDE_TRACKING_LINK_ENABLED = before;
});

await t('with the flag off nothing is minted and the page is the neutral page', async () => {
  const { store, tokens } = memoryStore();
  assert.deepEqual(await mintRideLink({ store, tripId: TRIP_ID, enabled: false, now: NOW }), { kind: 'disabled' });
  assert.equal(tokens.length, 0);
  // A real, live token still shows nothing while the flag is off.
  const minted = await mintFor(store);
  assert.deepEqual(await loadRidePage({ store, token: tokenOf(minted.url), enabled: false, now: NOW }), { kind: 'neutral' });
});

/* ─────────────────────────────────────────────────────────── token */

await t('the token is 32 random bytes in base64url, and only its sha256 is stored', async () => {
  const a = generateRideToken();
  assert.equal(Buffer.from(a, 'base64url').length, 32);
  assert.ok(isValidRideToken(a));
  assert.notEqual(a, generateRideToken());
  assert.match(hashRideToken(a), /^[0-9a-f]{64}$/);
  const { store, tokens } = memoryStore();
  const minted = await mintFor(store);
  const raw = tokenOf(minted.url);
  assert.equal(tokens.length, 1);
  assert.equal(tokens[0].tokenHash, hashRideToken(raw));
  assert.ok(!JSON.stringify(tokens).includes(raw), 'the raw token is never written to the token table (RLINK records the URL separately, for dispatch)');
});

await t('the URL carries no name, phone or trip number: just /ride/<token>', async () => {
  const { store } = memoryStore();
  const { url } = await mintFor(store);
  assert.match(url, /^https:\/\/[^/]+\/ride\/[A-Za-z0-9_-]{43}$/);
  assert.ok(!url.includes(TRIP_ID) && !/T-\d{8}/.test(url) && !/darnell|washington/i.test(url));
  assert.equal(rideUrlFor('x'.repeat(43)).endsWith('/ride/' + 'x'.repeat(43)), true);
});

await t('the internal endpoint secret is compared in constant time, and anything else is refused', () => {
  assert.equal(bearerMatches('Bearer s3cret', 's3cret'), true);
  for (const h of ['Bearer s3cre', 'Bearer s3cret ', 'bearer s3cret', 's3cret', '', null, undefined]) {
    assert.equal(bearerMatches(h as string | null, 's3cret'), false, String(h));
  }
  assert.equal(bearerMatches('Bearer ', ''), false, 'an unset secret never matches');
  const src = readFileSync('lib/ride-link.ts', 'utf8');
  assert.ok(/timingSafeEqual\(given, expected\)/.test(src));
});

/* ──────────────────────────────────── neutral page: expired = wrong */

await t('expired and wrong tokens show the same neutral page, with nothing that tells them apart', async () => {
  const { store } = memoryStore({ trip: trip({ status: 'completed', completedAt: '2026-11-10T21:00:00Z' }) });
  // Mint while the trip was still live, by pointing the store at an assigned trip first.
  const live = memoryStore();
  const minted = await mintFor(live.store);
  const realToken = tokenOf(minted.url);
  // Now the trip is completed and it is 2h01m later: expired.
  const completedStore: RideLinkStore = { ...live.store, getTrip: store.getTrip };
  const later = new Date(Date.parse('2026-11-10T21:00:00Z') + AFTER_TRIP_MS + 60_000);

  const expired = await loadRidePage({ store: completedStore, token: realToken, enabled: true, now: later });
  const wrong = await loadRidePage({ store: completedStore, token: generateRideToken(), enabled: true, now: later });
  const malformed = await loadRidePage({ store: completedStore, token: 'not-a-token', enabled: true, now: later });
  const pastCap = await loadRidePage({ store: live.store, token: realToken, enabled: true, now: new Date(Date.parse(minted.expiresAt) + 1) });

  for (const r of [expired, wrong, malformed, pastCap]) assert.deepEqual(r, { kind: 'neutral' });
  const html = new Set([expired, wrong, malformed, pastCap].map(render));
  assert.equal(html.size, 1, 'one identical page for every failure');
  const page = [...html][0];
  assert.ok(!/expired|invalid|wrong|not found|unknown/i.test(page), 'the page does not say WHY');

  // And the same token, still inside its window, does show the ride.
  const stillLive = await loadRidePage({ store: completedStore, token: realToken, enabled: true, now: new Date('2026-11-10T22:30:00Z') });
  assert.equal(stillLive.kind, 'ride');
});

await t('a revoked token, a cancelled or no-show trip and a database failure are the neutral page too', async () => {
  const { store, tokens } = memoryStore();
  const first = await mintFor(store);
  tokens[0]!.revokedAt = NOW.toISOString(); // ops or Phil revoked it
  const second = await mintFor(store);
  assert.deepEqual(await loadRidePage({ store, token: tokenOf(first.url), enabled: true, now: NOW }), { kind: 'neutral' }, 'a revoked link is neutral');
  assert.equal((await loadRidePage({ store, token: tokenOf(second.url), enabled: true, now: NOW })).kind, 'ride');

  const cancelled: RideLinkStore = { ...store, getTrip: async () => trip({ status: 'cancelled' }) };
  assert.deepEqual(await loadRidePage({ store: cancelled, token: tokenOf(second.url), enabled: true, now: NOW }), { kind: 'neutral' });
  const noShow: RideLinkStore = { ...store, getEvents: async () => [{ event: 'no_show', at: '2026-11-10T20:10:00Z' }] };
  assert.deepEqual(await loadRidePage({ store: noShow, token: tokenOf(second.url), enabled: true, now: NOW }), { kind: 'neutral' });

  for (const failOn of ['findTokenByHash', 'getTrip', 'getEvents', 'getDriverFirstName', 'getVehicle'] as const) {
    const broken: RideLinkStore = { ...store, [failOn]: async () => { throw new Error('db down'); } };
    const origError = console.error;
    console.error = () => {};
    try {
      assert.deepEqual(await loadRidePage({ store: broken, token: tokenOf(second.url), enabled: true, now: NOW }), { kind: 'neutral' }, failOn);
    } finally {
      console.error = origError;
    }
  }
});

/* ─────────────────────────────────────────────── no pay, no phone */

await t('the page leaks no pay or phone data, no full name and no house number — and shows the plate on purpose', async () => {
  // A trip row stuffed with everything the page must never show. The store maps only safe fields,
  // but this proves the view drops them even if they arrived.
  const loud = trip({
    tripDetails: { ...trip().tripDetails, quoted_cents: 8900, driver_pay_cents: 4200, agreed_cents: 8900 },
  });
  const { store } = memoryStore({ trip: loud, events: [{ event: 'en_route', at: '2026-11-10T19:30:00Z' }] });
  const minted = await mintFor(store);
  const result = await loadRidePage({ store, token: tokenOf(minted.url), enabled: true, now: NOW });
  assert.equal(result.kind, 'ride');
  const html = render(result);

  assert.ok(html.includes('Darnell'), 'first name is shown');
  assert.ok(html.includes('Silver Toyota Sienna'), 'vehicle color and type are shown');
  // Phil, 2026-11-21: the plate is part of the identification standard (first name, model, plate),
  // so it is shown on purpose — it is the one deliberate exception to this test's original no-plate pin.
  assert.ok(html.includes('Silver Toyota Sienna, plate ABC1234'), 'vehicle model and plate are shown');
  assert.ok(html.includes('Tourmaline Rd'), 'the pickup street is shown');
  assert.ok(html.includes('On the way'));

  assert.ok(!/Washington/.test(html), 'no last name');
  assert.ok(!PHONE_LIKE.test(html), 'no phone number of any shape');
  for (const p of [RIDER_PHONE, DRIVER_PHONE, FAMILY_1, FAMILY_2, '7045550142', '9805550199', '7045550177']) {
    assert.ok(!html.includes(p), p);
  }
  assert.ok(!MONEY.test(html), 'no price or pay wording');
  assert.ok(!/8900|4200|89\.00|42\.00/.test(html), 'no pay figures');
  assert.ok(!/1220|1910|Charlotte, NC|28202|\bNC\b|Apt/.test(html), 'no house number, unit, city, state or ZIP');
  assert.ok(!html.includes(TRIP_ID), 'no trip id');

  // The view object itself carries only the allowed keys.
  assert.deepEqual(Object.keys(result.view).sort(), ['driverFirstName', 'location', 'pickupStreet', 'premiumLine', 'scheduledLabel', 'showMap', 'status', 'statusLabel', 'vehicle']);

  // The real store never even reads the forbidden columns ON THE RIDER/FAMILY PATH. The plate
  // and the parent's phone exist only on the parent audience's own reads (getVehicleWithPlate,
  // getStudent), which the rider/family page and mint never call.
  const server = readFileSync('lib/ride-link.server.ts', 'utf8');
  assert.ok(/from\('drivers'\)\.select\('first_name'\)/.test(server), 'drivers: first_name only');

  // Pin updated 2026-11-21: the vehicles read now includes plate (and only plate) beyond color,
  // make and model, per Phil's identification standard. last_name and phone stay barred outright.
  assert.ok(/from\('vehicles'\)\.select\('color, make, model, plate'\)/.test(server), 'vehicles: color, make, model, plate');
  assert.ok(!/last_name'|'phone'/.test(server.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')));

});

await t('first name, vehicle and street are cleaned of anything that is not those things', () => {
  assert.equal(firstNameOnly('  Darnell  Washington '), 'Darnell');
  assert.equal(firstNameOnly('704-555-0142'), null, 'a phone typed into the name field is dropped');
  assert.equal(firstNameOnly("D'Andre"), "D'Andre");
  assert.equal(vehicleLabel({ color: 'Black', make: 'Ford', model: 'F-150' }), 'Black Ford F-150');
  assert.equal(vehicleLabel({ color: '7045550142', make: 'Honda', model: 'Odyssey' }), 'Honda Odyssey');
  assert.equal(vehicleLabel(null), null);
  assert.equal(vehicleLabel({ color: 'Silver', make: 'Toyota', model: 'Sienna', plate: 'ZM2821' }), 'Silver Toyota Sienna, plate ZM2821');
  assert.equal(vehicleLabel({ color: 'Silver', make: 'Toyota', model: 'Sienna', plate: null }), 'Silver Toyota Sienna', 'no plate on the record: no plate segment');
  assert.equal(vehicleLabel({ color: 'Silver', make: 'Toyota', model: 'Sienna', plate: '7045550142' }), 'Silver Toyota Sienna', 'a phone number in the plate field is dropped');
  assert.equal(vehicleLabel({ color: null, make: null, model: null, plate: 'ZM2821' }), 'plate ZM2821');

  assert.equal(pickupStreetOnly('1220 Tourmaline Rd, Apt 1910, Charlotte, NC 28202'), 'Tourmaline Rd');
  assert.equal(pickupStreetOnly('5501 Josh Birmingham Pkwy, Charlotte, NC 28208, USA'), 'Josh Birmingham Pkwy');
  assert.equal(pickupStreetOnly('12B Elm St #4'), 'Elm St');
  assert.equal(pickupStreetOnly('100-2 Main Street NC 28202'), 'Main Street');
  assert.equal(pickupStreetOnly('JW Marriott Charlotte, 600 S College St, Charlotte, NC'), 'JW Marriott Charlotte');
  assert.equal(pickupStreetOnly('123, Main St, Charlotte'), 'Main St');
  assert.equal(pickupStreetOnly(''), null);
  assert.equal(pickupStreetOnly(null), null);
});

/* ─────────────────────────────────────────────────── consent */

await t('no consent means no recipient is returned and nothing is sent — but the link still mints (RLINK)', async () => {
  const cases: Array<[string, Partial<RideTripRecord>]> = [
    ['never opted in', { tripDetails: { family_phone_1: '+17045550177' } }],
    ['opted in = false', { tripDetails: { sms_consent: false, sms_consent_phone: RIDER_PHONE, family_phone_1: '+17045550177' } }],
    ['the contact phone changed since consent', { contactPhone: '704-555-0100' }],
    ['the consent column was turned off', { contactSmsConsent: false }],
    ['no trip details at all', { tripDetails: null }],
    ['consent recorded with no phone', { tripDetails: { sms_consent: true, family_phone_1: '+17045550177' } }],
  ];
  for (const [label, over] of cases) {
    const row = trip(over);
    assert.deepEqual(rideRecipients(row), [], label);
    const { store, tokens, urls } = memoryStore({ trip: row });
    const r = await mintRideLink({ store, tripId: TRIP_ID, enabled: true, now: NOW });
    // RLINK (Phil, 2026-11-15): consent gates the TEXT, never the link. The link is minted at
    // every assignment and its URL recorded for dispatch; recipients [] is how ops knows to
    // text nobody. Before RLINK this returned { kind: 'no_recipients' } and minted nothing —
    // a rider who never opted into texts had no ride page at all.
    assert.equal(r.kind, 'minted', label);
    assert.deepEqual((r as { recipients: unknown[] }).recipients, [], label);
    assert.equal(tokens.length, 1, `${label}: the token is minted`);
    assert.equal(urls.length, 1, `${label}: the URL is recorded for dispatch`);
    assert.equal(urls[0]!.url, (r as { url: string }).url, label);
  }
  // The route answers a mint with the URL and whatever recipients consent allows, and sends nothing itself.
  const route = readFileSync('app/api/internal/ride-link/route.ts', 'utf8');
  assert.ok(/case 'minted':\s*return NextResponse\.json\(/.test(route));
  assert.ok(!/twilio|fetch\(/i.test(route), 'the endpoint never sends a text itself');
});

await t('RLINK: a mint records the URL for dispatch, and replace revokes the old link and mints a fresh one', async () => {
  const { store, tokens, urls } = memoryStore();
  const first = await mintFor(store);
  assert.equal(urls.length, 1);
  assert.equal(urls[0]!.url, first.url);
  assert.equal(urls[0]!.tokenId, tokens[0]!.id);
  assert.equal(urls[0]!.audience, 'rider');

  const second = await mintRideLink({ store, tripId: TRIP_ID, enabled: true, now: NOW, replace: true });
  assert.equal(second.kind, 'minted');
  const fresh = second as Extract<typeof second, { kind: 'minted' }>;
  assert.notEqual(fresh.url, first.url);
  assert.equal(tokens.length, 2);
  assert.ok(tokens[0]!.revokedAt, 'the old token is revoked');
  assert.equal(tokens[1]!.revokedAt, null);
  assert.equal(urls.length, 2);
  assert.ok(urls[0]!.revokedAt, 'the old URL row is marked revoked');
  assert.equal(urls[1]!.url, fresh.url);

  // The old link is dead and the new one shows the ride.
  assert.deepEqual(await loadRidePage({ store, token: tokenOf(first.url), enabled: true, now: NOW }), { kind: 'neutral' });
  assert.equal((await loadRidePage({ store, token: tokenOf(fresh.url), enabled: true, now: NOW })).kind, 'ride');
  // And a plain second call is still already_sent — replace is the only way past the one-link rule.
  assert.deepEqual(await mintRideLink({ store, tripId: TRIP_ID, enabled: true, now: NOW }), { kind: 'already_sent' });
});

await t('with consent: the rider, then up to two family numbers, de-duplicated, as +1 numbers', async () => {
  assert.deepEqual(rideRecipients(trip()), [
    { phone: '+17045550142', role: 'rider', sendWhen: 'any_hour' },
    { phone: '+17045550177', role: 'family', sendWhen: 'while_active' },
    { phone: '+18285550123', role: 'family', sendWhen: 'while_active' },
  ]);
  const dup = trip({ tripDetails: { ...trip().tripDetails, family_phone_1: '+17045550142', family_phone_2: 'junk' } });
  assert.deepEqual(rideRecipients(dup), [{ phone: '+17045550142', role: 'rider', sendWhen: 'any_hour' }]);
  // The rider's link (the default audience) goes to the rider only.
  const { store } = memoryStore();
  const minted = await mintFor(store);
  assert.deepEqual(minted.recipients.map((r) => r.role), ['rider']);
});

await t('family numbers: validated, normalised, blanks and repeats dropped', () => {
  assert.deepEqual(buildFamilyPhones(FAMILY_1, FAMILY_2, RIDER_PHONE, true), {
    ok: true,
    values: { family_permission_confirmed: true, family_phone_1: '+17045550177', family_phone_2: '+18285550123' },
  });
  assert.deepEqual(buildFamilyPhones('', '  ', RIDER_PHONE), { ok: true, values: {} });
  assert.deepEqual(buildFamilyPhones(RIDER_PHONE, FAMILY_1, RIDER_PHONE, true), { ok: true, values: { family_permission_confirmed: true, family_phone_1: '+17045550177' } });
  assert.deepEqual(buildFamilyPhones(FAMILY_1, FAMILY_1, RIDER_PHONE, true), { ok: true, values: { family_permission_confirmed: true, family_phone_1: '+17045550177' } });
  const bad = buildFamilyPhones('12345', '011 44 20 7946 0958', RIDER_PHONE);
  assert.equal(bad.ok, false);
  assert.deepEqual(Object.keys((bad as { errors: Record<string, string> }).errors).sort(), ['familyPhone1', 'familyPhone2']);
  assert.equal(normalizeUsPhone('1 (704) 555-0142'), '+17045550142');
  assert.equal(normalizeUsPhone('555-0142'), null);
  assert.equal(normalizeUsPhone(42 as unknown as string), null);
});

await t('the booking route stores family numbers only with the flag on and the text opt-in', () => {
  const route = readFileSync('app/api/trip-request/route.ts', 'utf8');
  assert.ok(/if \(rideTrackingEnabled\(\) && smsConsent\) \{/.test(route));
  assert.ok(/smsConsent \? \{ \.\.\.\(validatedDetails \?\? \{\}\), \.\.\.smsConsent, \.\.\.familyPhones \}/.test(route));
  const form = readFileSync('components/request/RequestForm.tsx', 'utf8');
  assert.ok(/const familyFieldsShown = rideTrackingEnabled && !facility && smsChecked;/.test(form));
  assert.ok(!/from '@\/lib\/ride-link'/.test(form), 'the client form does not import the server token module');
  for (const page of ['app/request/page.tsx', 'app/airport/page.tsx']) {
    assert.ok(/rideTrackingEnabled=\{rideTrackingEnabled\(\)\}/.test(readFileSync(page, 'utf8')), page);
  }
});

/* ─────────────────────────────────────────────────────── map */

await t('a completed trip hides the map, even with a driver location', async () => {
  const loc: DriverLocation = { lat: 35.2271, lng: -80.8431, at: '2026-11-10T19:55:00Z' };
  assert.equal(canShowMap('completed', loc), false);
  assert.equal(canShowMap('in_progress', loc), true, 'the ride is still active until drop-off');
  assert.equal(canShowMap('assigned', loc), false);
  assert.equal(canShowMap('on_the_way', loc), true);
  assert.equal(canShowMap('arrived', loc), true);
  assert.equal(canShowMap('on_the_way', null), false, 'no location, no map (which is every trip today)');

  const completedEvents: RideEvent[] = [
    { event: 'en_route', at: '2026-11-10T19:30:00Z' },
    { event: 'dropped_off', at: '2026-11-10T20:40:00Z' },
  ];
  // Since Dec 2, 2026 the map is premium-lines only, so this trip rides a premium line.
  const live = memoryStore({ location: loc, trip: trip({ serviceLine: 'concierge' }) });
  const minted = await mintFor(live.store);
  const store: RideLinkStore = { ...live.store, getEvents: async () => completedEvents };
  const result = await loadRidePage({ store, token: tokenOf(minted.url), enabled: true, now: new Date('2026-11-10T21:00:00Z') });
  assert.equal(result.kind, 'ride');
  if (result.kind !== 'ride') return;
  assert.equal(result.view.status, 'completed');
  assert.equal(result.view.showMap, false);
  assert.equal(result.view.location, null);
  const html = render(result);
  assert.ok(!html.includes('ride-map') && !/maps/i.test(html), 'no map markup');
  assert.ok(!html.includes('Tourmaline'), 'no pickup street after completion');

  // The same trip while on the way, with a location, does draw it.
  const onWay: RideLinkStore = { ...live.store, getEvents: async () => [completedEvents[0]] };
  const shown = await loadRidePage({ store: onWay, token: tokenOf(minted.url), enabled: true, now: NOW });
  assert.ok(shown.kind === 'ride' && shown.view.showMap && render(shown).includes('data-testid="ride-live-map"'));
});

/* ─────────────────────────────────────────────────── status, expiry */

await t('status comes from the latest event, falling back to trip_requests.status', () => {
  const at = (event: string, iso: string) => ({ event, at: iso });
  const base = { status: 'assigned', completedAt: null };
  assert.equal(rideStatusFrom(base, []), 'assigned');
  assert.equal(rideStatusFrom({ status: 'confirmed', completedAt: null }, []), 'none');
  assert.equal(rideStatusFrom(base, [at('assigned', '2026-11-10T18:00:00Z'), at('en_route', '2026-11-10T19:00:00Z')]), 'on_the_way');
  assert.equal(rideStatusFrom(base, [at('arrived', '2026-11-10T19:50:00Z'), at('note', '2026-11-10T19:55:00Z')]), 'arrived', 'a note does not move the ride');
  assert.equal(rideStatusFrom(base, [at('picked_up', '2026-11-10T20:00:00Z')]), 'in_progress');
  assert.equal(rideStatusFrom(base, [at('dropped_off', '2026-11-10T20:40:00Z')]), 'completed');
  assert.equal(rideStatusFrom(base, [at('completed', '2026-11-10T20:41:00Z')]), 'completed');
  assert.equal(rideStatusFrom(base, [at('cancelled', '2026-11-10T19:00:00Z')]), 'inactive');
  assert.equal(rideStatusFrom(base, [at('no_show', '2026-11-10T20:15:00Z')]), 'inactive');
  assert.equal(rideStatusFrom(base, [at('assigned', '2026-11-10T18:00:00Z'), at('unassigned', '2026-11-10T18:30:00Z')]), 'none');
  assert.equal(rideStatusFrom({ status: 'cancelled', completedAt: null }, [at('en_route', '2026-11-10T19:00:00Z')]), 'inactive');
  assert.equal(rideStatusFrom({ status: 'assigned', completedAt: '2026-11-10T20:40:00Z' }, [at('en_route', '2026-11-10T19:00:00Z')]), 'completed');
});

await t('expiry: 2h after the trip ends; until then valid, but never past pickup + 24h', () => {
  const cap = hardCapExpiry({ scheduledFor: '2026-11-10T20:00:00Z', requestedAt: null }, NOW);
  assert.equal(cap.toISOString(), '2026-11-11T20:00:00.000Z');
  // Minted long after the pickup: still at least 2h of life.
  const late = hardCapExpiry({ scheduledFor: '2026-11-01T20:00:00Z', requestedAt: null }, NOW);
  assert.equal(late.toISOString(), '2026-11-10T20:00:00.000Z');
  // Falls back to requested_at.
  assert.equal(hardCapExpiry({ scheduledFor: null, requestedAt: '2026-11-10T20:00:00Z' }, NOW).toISOString(), cap.toISOString());

  const tok = { expiresAt: cap.toISOString(), revokedAt: null };
  const end = Date.parse('2026-11-10T20:40:00Z');
  assert.equal(tokenIsLive(tok, null, new Date('2026-11-11T19:59:00Z')), true, 'not ended: valid up to the cap');
  assert.equal(tokenIsLive(tok, null, new Date('2026-11-11T20:00:00Z')), false, 'the cap is hard');
  assert.equal(tokenIsLive(tok, end, new Date(end + AFTER_TRIP_MS - 1)), true);
  assert.equal(tokenIsLive(tok, end, new Date(end + AFTER_TRIP_MS)), false);
  assert.equal(tokenIsLive({ ...tok, revokedAt: NOW.toISOString() }, null, NOW), false);
});

await t('a cancelled, completed or unknown trip gets no link', async () => {
  for (const row of [trip({ status: 'cancelled' }), trip({ status: 'completed' }), trip({ completedAt: '2026-11-10T17:00:00Z' })]) {
    const { store, tokens } = memoryStore({ trip: row });
    assert.deepEqual(await mintRideLink({ store, tripId: TRIP_ID, enabled: true, now: NOW }), { kind: 'not_active' });
    assert.equal(tokens.length, 0);
  }
  const { store } = memoryStore({ trip: null });
  assert.deepEqual(await mintRideLink({ store, tripId: TRIP_ID, enabled: true, now: NOW }), { kind: 'not_found' });
});

await t('the arrival estimate is the scheduled pickup in Charlotte time, labelled as scheduled', () => {
  const view = buildRideView({
    status: 'assigned',
    driverFirstName: 'Darnell',
    vehicle: null,
    pickupAddress: null,
    scheduledFor: '2026-11-10T20:00:00Z',
    requestedAt: '2026-11-10T19:00:00Z',
  });
  assert.equal(view.scheduledLabel, 'Tue, Nov 10, 3:00 PM');
  const html = renderToStaticMarkup(RideStatusView({ view }));
  assert.ok(html.includes('Scheduled pickup time') && html.includes('not a live estimate'));
  assert.equal(buildRideView({ ...view, status: 'in_progress', vehicle: null, pickupAddress: null, scheduledFor: null, requestedAt: '2026-11-10T20:00:00Z', driverFirstName: null }).scheduledLabel, null);
});

/* ─────────────────────────────────────────────── the endpoint door */

await t('POST /api/internal/ride-link: empty 404 with the flag off, 401 on a bad secret, 400 on a bad body', async () => {
  // Every case below returns before the database is touched.
  const saved = { flag: process.env.RIDE_TRACKING_LINK_ENABLED, secret: process.env.INTERNAL_NOTIFY_SECRET };
  process.env.INTERNAL_NOTIFY_SECRET = 'test-secret-do-not-use';
  const { POST } = await import('../app/api/internal/ride-link/route');
  const call = (auth: string | null, body: string) =>
    POST(new Request('http://localhost/api/internal/ride-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) },
      body,
    }));
  try {
    delete process.env.RIDE_TRACKING_LINK_ENABLED;
    const off = await call('Bearer test-secret-do-not-use', JSON.stringify({ tripId: TRIP_ID }));
    assert.equal(off.status, 404);
    assert.equal(await off.text(), '', 'nothing at all while the flag is off');

    process.env.RIDE_TRACKING_LINK_ENABLED = 'true';
    assert.equal((await call(null, JSON.stringify({ tripId: TRIP_ID }))).status, 401);
    assert.equal((await call('Bearer wrong', JSON.stringify({ tripId: TRIP_ID }))).status, 401);
    assert.equal((await call('Bearer test-secret-do-not-use', JSON.stringify({ tripId: 'T-20261110-0001' }))).status, 400);
    assert.equal((await call('Bearer test-secret-do-not-use', 'not json')).status, 400);
  } finally {
    if (saved.flag === undefined) delete process.env.RIDE_TRACKING_LINK_ENABLED; else process.env.RIDE_TRACKING_LINK_ENABLED = saved.flag;
    if (saved.secret === undefined) delete process.env.INTERNAL_NOTIFY_SECRET; else process.env.INTERNAL_NOTIFY_SECRET = saved.secret;
  }
});

await t('the migration is additive, server-only and stores a hash', () => {
  const sql = readFileSync('supabase/migrations/20261110T0200_ride_tracking_tokens.sql', 'utf8');
  assert.ok(/create table if not exists public\.ride_tracking_tokens/.test(sql));
  assert.ok(/references public\.trip_requests \(id\) on delete cascade/.test(sql));
  assert.ok(/create unique index if not exists ride_tracking_tokens_token_hash_key/.test(sql));
  assert.ok(/enable row level security/.test(sql));
  assert.ok(!/create policy/i.test(sql), 'no policies: service role only');
  assert.ok(!/\btoken\s+text\b/.test(sql), 'no raw token column');
});


/* ─────────────────────── Phil's decisions, 2026-11-12 */

await t('family numbers need the booker to confirm the people agreed; without it, nothing is stored', () => {
  for (const permission of [false, undefined, 'no', 1]) {
    const r = buildFamilyPhones(FAMILY_1, '', RIDER_PHONE, permission);
    assert.equal(r.ok, false, String(permission));
    assert.ok('familyPermission' in (r as { errors: Record<string, string> }).errors);
  }
  for (const permission of [true, 'true', 'on']) assert.equal(buildFamilyPhones(FAMILY_1, '', RIDER_PHONE, permission).ok, true);
  // Recorded numbers without the confirmation flag are never texted.
  const noFlag = trip({ tripDetails: { ...trip().tripDetails, family_permission_confirmed: undefined } });
  assert.deepEqual(rideRecipients(noFlag).map((r) => r.role), ['rider']);
  const form = readFileSync('components/request/RequestForm.tsx', 'utf8');
  assert.ok(/name="familyPermission"/.test(form) && /FAMILY_PERMISSION_LABEL/.test(form));
});

await t('family texts only while the ride is active; the rider at assignment, any hour', async () => {
  const assigned = memoryStore();
  assert.deepEqual(await mintRideLink({ store: assigned.store, tripId: TRIP_ID, enabled: true, audience: 'family', now: NOW }), { kind: 'not_active' });
  assert.equal(assigned.tokens.length, 0, 'nothing minted for family before the ride is active');
  for (const ev of ['en_route', 'arrived', 'picked_up']) {
    const active = memoryStore({ events: [{ event: ev, at: '2026-11-10T20:00:00Z' }] });
    const r = await mintRideLink({ store: active.store, tripId: TRIP_ID, enabled: true, audience: 'family', now: NOW });
    assert.equal(r.kind, 'minted', ev);
    assert.deepEqual((r as { recipients: { role: string; sendWhen: string }[] }).recipients.map((x) => `${x.role}:${x.sendWhen}`), ['family:while_active', 'family:while_active']);
  }
  const done = memoryStore({ events: [{ event: 'dropped_off', at: '2026-11-10T20:30:00Z' }] });
  assert.deepEqual(await mintRideLink({ store: done.store, tripId: TRIP_ID, enabled: true, audience: 'family', now: NOW }), { kind: 'not_active' });
  const rider = await mintRideLink({ store: memoryStore().store, tripId: TRIP_ID, enabled: true, audience: 'rider', now: NOW });
  assert.equal(rider.kind, 'minted');
  assert.equal((rider as { recipients: { sendWhen: string }[] }).recipients[0]!.sendWhen, 'any_hour');
});

await t('one text per ride: a second call for the same audience is "already_sent" and mints nothing', async () => {
  const { store, tokens } = memoryStore({ events: [{ event: 'en_route', at: '2026-11-10T20:00:00Z' }] });
  assert.equal((await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'rider', now: NOW })).kind, 'minted');
  assert.deepEqual(await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'rider', now: NOW }), { kind: 'already_sent' });
  assert.equal((await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'family', now: NOW })).kind, 'minted');
  assert.deepEqual(await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'family', now: NOW }), { kind: 'already_sent' });
  assert.equal(tokens.length, 2);
  const route = readFileSync('app/api/internal/ride-link/route.ts', 'utf8');
  assert.ok(/case 'already_sent':[\s\S]*status: 409/.test(route));
  const sql = readFileSync('supabase/migrations/20261110T0200_ride_tracking_tokens.sql', 'utf8');
  assert.ok(/unique index if not exists ride_tracking_tokens_one_per_audience[\s\S]*\(trip_id, audience\)[\s\S]*where revoked_at is null/.test(sql));
});

await t('the map shows only while the ride is active and stops at drop-off', () => {
  const loc = { lat: 35.22, lng: -80.84, at: '2026-11-10T20:00:00Z' };
  for (const st of ['on_the_way', 'arrived', 'in_progress'] as const) assert.equal(canShowMap(st, loc), true, st);
  for (const st of ['assigned', 'completed'] as const) assert.equal(canShowMap(st, loc), false, st);
});

/* ─────────────────────── the parent audience (Scholar, Feature 1) */

await t('parent is a valid audience; the plate cleaner keeps plates and drops phone-shaped runs', () => {
  assert.equal(isAudience('parent'), true);
  assert.equal(isAudience('booker'), false);
  assert.equal(cleanPlate('ZM2821'), 'ZM2821');
  assert.equal(cleanPlate('zm-2821'), 'zm-2821', 'one plate cleaner governs both pages: the stored format is preserved (merge, 2026-12-01)');
  assert.equal(cleanPlate('7045550142'), null, 'a phone number is not a plate');
  assert.equal(cleanPlate(''), null);
  assert.equal(cleanPlate(null), null);
});

await t('parent mint: the recipient comes from the STUDENT record, never the booking', async () => {
  // The booking's own consent names the RIDER's number; the parent mint must ignore it entirely.
  const { store, tokens, urls } = memoryStore({ trip: trip({ studentId: STUDENT_ID }) });
  const r = await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'parent', now: NOW });
  assert.equal(r.kind, 'minted');
  if (r.kind !== 'minted') return;
  assert.deepEqual(r.recipients, [{ phone: '+17045550163', role: 'parent', sendWhen: 'any_hour' }]);
  assert.equal(tokens.length, 1);
  assert.equal(tokens[0].audience, 'parent');
  // The URL is recorded where dispatch reads parent links back (ride_link_urls shape).
  assert.equal(urls.length, 1);
  assert.deepEqual(
    { tripId: urls[0].tripId, audience: urls[0].audience, url: urls[0].url, expiresAt: urls[0].expiresAt, revokedAt: urls[0].revokedAt },
    { tripId: TRIP_ID, audience: 'parent', url: r.url, expiresAt: r.expiresAt, revokedAt: null },
  );
  // parentRecipients on its own: the same answer, straight from the student record.
  assert.deepEqual(await parentRecipients(store, trip({ studentId: STUDENT_ID })), r.recipients);
});

await t('parent mint fails closed: no student, no consent, or no usable number mints nothing', async () => {
  const cases: Array<[string, ReturnType<typeof memoryStore>]> = [
    ['the trip has no student', memoryStore({ trip: trip({ studentId: null }) })],
    ['the student record is missing', memoryStore({ trip: trip({ studentId: '00000000-0000-4000-8000-000000000000' }) })],
    ['consent was never recorded', memoryStore({ trip: trip({ studentId: STUDENT_ID }), student: { firstName: 'Maya', parentPhone: PARENT_PHONE, parentSmsConsent: null } })],
    ['consent is false', memoryStore({ trip: trip({ studentId: STUDENT_ID }), student: { firstName: 'Maya', parentPhone: PARENT_PHONE, parentSmsConsent: false } })],
    ['the parent number is not a US number', memoryStore({ trip: trip({ studentId: STUDENT_ID }), student: { firstName: 'Maya', parentPhone: '555-0163', parentSmsConsent: true } })],
  ];
  for (const [label, { store, tokens }] of cases) {
    assert.deepEqual(await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'parent', now: NOW }), { kind: 'no_recipients' }, label);
    assert.equal(tokens.length, 0, `${label}: no token minted`);
  }
});

await t('parent mint is at assignment: before a driver is on the trip it is not_active; a repeat is already_sent', async () => {
  const unassigned = memoryStore({ trip: trip({ studentId: STUDENT_ID, status: 'confirmed', driverId: null }) });
  assert.deepEqual(await mintRideLink({ store: unassigned.store, tripId: TRIP_ID, enabled: true, audience: 'parent', now: NOW }), { kind: 'not_active' });
  assert.equal(unassigned.tokens.length, 0);

  const { store, tokens } = memoryStore({ trip: trip({ studentId: STUDENT_ID }) });
  assert.equal((await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'parent', now: NOW })).kind, 'minted');
  assert.deepEqual(await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'parent', now: NOW }), { kind: 'already_sent' });
  assert.equal(tokens.length, 1, 'one parent link per ride');
  // The rider audience on the same trip is unaffected by the parent mint.
  assert.equal((await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'rider', now: NOW })).kind, 'minted');
});

await t('the Scholar page: first names, photo, vehicle and plate, streets only, and the stage board', async () => {
  const events: RideEvent[] = [
    { event: 'assigned', at: '2026-11-10T18:05:00Z' },
    { event: 'en_route', at: '2026-11-10T19:30:00Z' },
    { event: 'arrived', at: '2026-11-10T19:52:00Z' },
  ];
  const { store } = memoryStore({
    trip: trip({ studentId: STUDENT_ID }),
    events,
    photoUrl: 'https://example.test/signed/driver-photo.jpg',
  });
  const minted = await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'parent', now: NOW });
  assert.equal(minted.kind, 'minted');
  if (minted.kind !== 'minted') return;
  const result = await loadRidePage({ store, token: tokenOf(minted.url), enabled: true, now: NOW });
  assert.equal(result.kind, 'scholar');
  if (result.kind !== 'scholar') return;
  const v = result.view;
  assert.equal(v.status, 'arrived');
  assert.equal(v.studentFirstName, 'Maya');
  assert.equal(v.driverFirstName, 'Darnell');
  assert.equal(v.driverPhotoUrl, 'https://example.test/signed/driver-photo.jpg');
  assert.equal(v.vehicle, 'Black Chevrolet Suburban');
  assert.equal(v.vehiclePlate, 'ZM2821');
  assert.equal(v.pickupStreet, 'Tourmaline Rd');
  assert.equal(v.dropoffStreet, 'Wilkinson Blvd');
  assert.deepEqual(
    v.stages.map((s) => `${s.key}:${s.done}`),
    ['assigned:true', 'en_route:true', 'arrived:true', 'picked_up:false', 'dropped_off:false'],
  );
  assert.equal(v.stages[0].timeLabel, '1:05 PM');

  const html = render(result);
  assert.ok(html.includes('ride-scholar'));
  assert.ok(html.includes('Maya') && html.includes('Darnell'));
  assert.ok(html.includes('ZM2821'), 'the plate shows for a parent (the published Scholar standard)');
  assert.ok(html.includes('driver-photo.jpg'), 'the signed photo URL renders');
  assert.ok(!/Washington/.test(html), 'no driver last name');
  assert.ok(!PHONE_LIKE.test(html), 'no phone number of any shape (the parent phone never renders)');
  assert.ok(!html.includes('5550163') && !html.includes('555-0163'), 'the parent number is nowhere');
  assert.ok(!/1220|1910|3100|Charlotte, NC|28202|28208|Apt/.test(html), 'no house number, unit, city, state or ZIP');
  assert.ok(!MONEY.test(html), 'no price or pay wording');
  // Dec 1 pinned "no map machinery: this is a stage board" here. Phil's Dec 2, 2026 ruling
  // supersedes it: Scholar parents get the live map too. This trip is 'arrived' with NO fix
  // in the store, so the page carries the promise state — and still no live marker.
  assert.ok(html.includes('ride-map-promise'), 'the map is promised before the first fix');
  assert.ok(!html.includes('ride-live-map'), 'no live marker without a real fix');
  assert.ok(!/google\.com\/maps/.test(html), 'no external maps link');
});

await t('the Scholar page without a photo falls back to initials; a cancelled trip shows the cancelled state', async () => {
  const { store } = memoryStore({ trip: trip({ studentId: STUDENT_ID }), photoUrl: null });
  const minted = await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'parent', now: NOW });
  assert.equal(minted.kind, 'minted');
  if (minted.kind !== 'minted') return;
  const live = await loadRidePage({ store, token: tokenOf(minted.url), enabled: true, now: NOW });
  assert.equal(live.kind, 'scholar');
  if (live.kind !== 'scholar') return;
  assert.equal(live.view.driverPhotoUrl, null);
  assert.equal(live.view.driverInitials, 'D');

  // The same token once the trip is cancelled: a state on the parent page, not the neutral page.
  const cancelledStore: RideLinkStore = { ...store, getTrip: async () => trip({ studentId: STUDENT_ID, status: 'cancelled' }) };
  const cancelled = await loadRidePage({ store: cancelledStore, token: tokenOf(minted.url), enabled: true, now: NOW });
  assert.equal(cancelled.kind, 'scholar');
  if (cancelled.kind !== 'scholar') return;
  assert.equal(cancelled.view.status, 'cancelled');
  assert.ok(render(cancelled).includes('cancelled'));
  // ...while a RIDER token for a cancelled trip stays the neutral page (unchanged behaviour).
  const rider = await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'rider', now: NOW });
  assert.equal(rider.kind, 'minted');
  if (rider.kind !== 'minted') return;
  assert.deepEqual(await loadRidePage({ store: cancelledStore, token: tokenOf(rider.url), enabled: true, now: NOW }), { kind: 'neutral' });
});

await t('the parent migration widens both audience checks without guessing a constraint name', () => {
  const sql = readFileSync('supabase/migrations/20261202T0300_ride_tracking_parent_audience.sql', 'utf8');
  assert.ok(/pg_constraint/.test(sql) && /pg_attribute/.test(sql), 'the live check is found, not named');
  assert.ok(/'rider', 'family', 'parent'/.test(sql), 'the widened audience set');
  assert.ok(/create table if not exists public\.ride_link_urls/.test(sql));
  assert.ok(/enable row level security/.test(sql));
  assert.ok(!/create policy/i.test(sql), 'no policies: service role only');
  assert.ok(!/alter table public\.ride_tracking_tokens\s+add column/.test(sql), 'no recipient columns are added to the token table');
});

/* ─────────────────────────────────── the live map gate (LIVE_MAP_01, Phil Dec 2, 2026) */

await t('the live map gate: premium lines only, fail-closed on everything else', () => {
  for (const line of ['scholar', 'winnie', 'pet', 'concierge', 'recovery']) {
    assert.equal(lineHasLiveMap(line), true, line);
  }
  for (const line of ['care', 'wellness', 'guardian', 'airport', '', null, undefined]) {
    assert.equal(lineHasLiveMap(line as string | null), false, String(line));
  }
  // Treatment Day is a flag on a care/recovery trip, wheelchair a mobility value: the gate
  // reads the line only, so a recovery Treatment Day trip maps and a care one does not.
  assert.equal(lineHasLiveMap('recovery'), true);
  assert.equal(lineHasLiveMap('care'), false);
});

await t('a Care trip never reads a location and never shows a map, even mid-ride', async () => {
  const loc: DriverLocation = { lat: 35.2271, lng: -80.8431, at: '2026-11-10T19:35:00Z' };
  // The store THROWS if a location is read: a Care page must not even ask.
  const { store } = memoryStore({
    trip: trip({ serviceLine: 'care' }),
    events: [{ event: 'en_route', at: '2026-11-10T19:30:00Z' }],
    location: loc,
    failOn: 'getDriverLocation',
  });
  const minted = await mintFor(store);
  const result = await loadRidePage({ store, token: tokenOf(minted.url), enabled: true, now: NOW });
  assert.equal(result.kind, 'ride');
  if (result.kind !== 'ride') return;
  assert.equal(result.view.status, 'on_the_way');
  assert.equal(result.view.premiumLine, false);
  assert.equal(result.view.showMap, false);
  assert.equal(result.view.location, null);
  const html = render(result);
  assert.ok(!html.includes('ride-live-map') && !html.includes('ride-map-promise'), 'no map, no promise, stages only');

  // And the builder itself refuses a location handed to a Care view by mistake.
  const view = buildRideView({
    status: 'on_the_way',
    driverFirstName: 'Darnell',
    vehicle: null,
    pickupAddress: '1220 Tourmaline Rd, Charlotte, NC',
    scheduledFor: null,
    requestedAt: null,
    location: loc,
    serviceLine: 'care',
  });
  assert.equal(view.showMap, false);
  assert.equal(view.location, null);
});

await t('a Winnie trip on the way shows the live map with the latest fix', async () => {
  const loc: DriverLocation = { lat: 35.2271, lng: -80.8431, at: '2026-11-10T19:35:00Z' };
  const { store } = memoryStore({
    trip: trip({ serviceLine: 'winnie' }),
    events: [{ event: 'en_route', at: '2026-11-10T19:30:00Z' }],
    location: loc,
  });
  const minted = await mintFor(store);
  const result = await loadRidePage({ store, token: tokenOf(minted.url), enabled: true, now: NOW });
  assert.equal(result.kind, 'ride');
  if (result.kind !== 'ride') return;
  assert.equal(result.view.premiumLine, true);
  assert.equal(result.view.showMap, true);
  assert.deepEqual(result.view.location, loc);
  assert.ok(render(result).includes('data-testid="ride-live-map"'));
});

await t('the Scholar parent page carries the live map while the ride is underway', async () => {
  const loc: DriverLocation = { lat: 35.31, lng: -80.84, at: '2026-11-10T19:35:00Z' };
  const events: RideEvent[] = [
    { event: 'assigned', at: '2026-11-10T18:05:00Z' },
    { event: 'en_route', at: '2026-11-10T19:30:00Z' },
  ];
  const { store } = memoryStore({ trip: trip({ studentId: STUDENT_ID, serviceLine: 'scholar' }), events, location: loc });
  const minted = await mintRideLink({ store, tripId: TRIP_ID, enabled: true, audience: 'parent', now: NOW });
  assert.equal(minted.kind, 'minted');
  if (minted.kind !== 'minted') return;
  const result = await loadRidePage({ store, token: tokenOf(minted.url), enabled: true, now: NOW });
  assert.equal(result.kind, 'scholar');
  if (result.kind !== 'scholar') return;
  assert.equal(result.view.showMap, true);
  assert.deepEqual(result.view.location, loc);
  assert.ok(render(result).includes('data-testid="ride-live-map"'));

  // Before the driver starts rolling there is no marker — only the stages and the promise.
  const early: RideLinkStore = { ...store, getEvents: async () => [events[0]] };
  const assigned = await loadRidePage({ store: early, token: tokenOf(minted.url), enabled: true, now: NOW });
  assert.equal(assigned.kind, 'scholar');
  if (assigned.kind !== 'scholar') return;
  assert.equal(assigned.view.showMap, false);
  assert.equal(assigned.view.location, null);
  const earlyHtml = render(assigned);
  assert.ok(earlyHtml.includes('ride-map-promise') && !earlyHtml.includes('ride-live-map'));
});

console.log(`\n${n} ride-link tests passed`);
