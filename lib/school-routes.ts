import { z } from 'zod';

/**
 * Tassy Scholar — route formation and seat reservations (Phil, 2026-12-01).
 *
 * Scholar sells SEATS ON FIXED SCHOOL ROUTES, not one-off rides. A family
 * reserves a seat on a forming route, pays nothing until that route is
 * confirmed to open, and the page promises no start date.
 *
 * Two boundaries that stay exactly as they are:
 *   1. Insurance for this line is still being placed. Nothing here, or on any
 *      page that reads from here, may make an insurance or coverage claim.
 *   2. A reservation is a LEAD. It never creates a student, a standing order,
 *      a trip, a Stripe object or a charge.
 *
 * The prices below are the published figures from Phil's 2026-12-01 memo. This
 * file is the one place the Scholar family prices live; the /school page, the
 * /pricing card and the tests read them from here.
 */

/* ───────────────────────────────────────────────────────────────── prices */

/** Per student, per month. */
export const SCHOLAR_RATES = {
  sharedSchoolYear: 575, // round trip, 10 monthly payments
  sharedMonthToMonth: 625, // round trip
  oneWay: 375, // mornings OR afternoons
  dedicated: 1195, // one family, solo — limited availability
  lateRunMonthly: 175, // up to 3 afternoons a week
  lateRunPerRide: 30,
} as const;

/** What each family on a forming route pays, by how many seats the route has. */
export const SCHOLAR_LADDER = [
  { seats: '2 seats', price: 795 },
  { seats: '3 seats', price: 675 },
  { seats: '4+ seats', price: 575 },
] as const;

/** Families on one corridor needed before a route opens. */
export const ROUTE_OPENS_AT_FAMILIES = 3;

export const SIBLING_DISCOUNT_PERCENT = 15;

export const usd = (n: number) => `$${n.toLocaleString('en-US')}`;

/* ───────────────────────────────────────────────────────────────── routes */

export const ROUTES = [
  {
    id: 'route-1',
    name: 'Route 1',
    status: 'forming' as const,
    corridor: 'Park Road corridor',
    destination: 'Charlotte Catholic High School',
    note: 'Starting with Charlotte Catholic — the first school this route serves.',
  },
] as const;

/**
 * Schools where families can register interest today (Phil / Claude, 2026-12-03).
 * Interest is not a route and promises nothing: no pairing with Route 1, no
 * one-driver coverage, no start date. It tells us where families want a
 * route next, and a route forms only when enough families on one corridor
 * confirm.
 */
export const INTEREST_SCHOOLS = [
  'Holy Trinity Catholic Middle School',
  'Charlotte Country Day School',
  'Charlotte Latin',
  'Providence Day',
] as const;

/* ──────────────────────────────────────────────────── the reservation form */

export const RESERVATION_SCHOOLS = [
  'Charlotte Catholic',
  'Holy Trinity',
  'Charlotte Country Day',
  'Charlotte Latin',
  'Providence Day',
  'Ardrey Kell',
  'Myers Park',
  'Other',
] as const;

export const RESERVATION_DIRECTIONS = [
  { key: 'round_trip', label: 'Both mornings and afternoons' },
  { key: 'am', label: 'Mornings only' },
  { key: 'pm', label: 'Afternoons only' },
] as const;

export const RESERVATION_START_WINDOWS = [
  { key: 'this_semester', label: 'This semester' },
  { key: 'next_school_year', label: 'Next school year' },
] as const;

export const MAX_RESERVATION_CHILDREN = 8;

/* ──────────────────────────────── the waitlist campaign fields (2026-12-03) */

/**
 * Grade bands for the Scholar waitlist campaign. ONE band per reservation:
 * it is the qualification signal the 30-day count runs on (which grades a
 * forming route would carry), not a per-child record. The per-child jsonb
 * repeats the band label so a reviewer sees it wherever children render,
 * and the migration's grade_band column carries the key for counting.
 */
export const GRADE_BANDS = [
  { key: 'k_2', label: 'Kindergarten – 2nd grade' },
  { key: '3_5', label: '3rd – 5th grade' },
  { key: '6_8', label: '6th – 8th grade' },
  { key: '9_12', label: '9th – 12th grade' },
] as const;

export type GradeBandKey = (typeof GRADE_BANDS)[number]['key'];

export function gradeBandLabel(key: GradeBandKey): string {
  return GRADE_BANDS.find((b) => b.key === key)?.label ?? key;
}

/** Where a waitlist submission came from when its URL carried no tag. */
export const DEFAULT_CAMPAIGN_SOURCE = 'website';

/**
 * A campaign source tag arrives in a URL anyone can edit, so it is never
 * stored as free text: lowercase slug characters only, 40 characters at
 * most, and anything unusable becomes the default. (Same posture as the
 * trip-request entry point — an attribution value is a slug, never raw
 * URL text. It is read from the page URL once; no cookie, no storage.)
 */
export function cleanCampaignSource(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_CAMPAIGN_SOURCE;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || DEFAULT_CAMPAIGN_SOURCE;
}

export const reservationSchema = z.object({
  guardian_name: z.string().trim().min(2, 'Please add your name').max(120),
  email: z.string().trim().email('Please check the email address').max(200),
  phone: z.string().trim().min(7, 'Please add a mobile number we can reach you on').max(40),
  school: z.enum(RESERVATION_SCHOOLS, { error: "Please choose your child's school" }),
  area: z
    .string()
    .trim()
    .min(3, 'Please tell us your neighborhood or area — routes form by corridor')
    .max(200),
  child_count: z
    .number()
    .int()
    .min(1, 'Please tell us how many children')
    .max(MAX_RESERVATION_CHILDREN),
  direction: z.enum(['am', 'pm', 'round_trip'], { error: 'Please choose mornings, afternoons or both' }),
  grade_band: z.enum(['k_2', '3_5', '6_8', '9_12'], {
    error: "Please choose your children's grade band",
  }),
  // Asked only when the family needs mornings (direction am or round_trip);
  // the superRefine below makes it required exactly then.
  early_pickup_ok: z.boolean().optional(),
  // Hidden attribution tag from the arrival URL (utm_source). Cleaned by
  // cleanCampaignSource before it is stored; absent means 'website'.
  campaign_source: z.string().trim().max(120).optional(),
  late_run: z.boolean({ error: 'Please tell us if you want a late or activity run' }),
  start_window: z.enum(['this_semester', 'next_school_year'], {
    error: 'Please choose when you would like to start',
  }),
  consent_contact: z.literal(true, {
    error: 'Please confirm we may contact you about this transportation request',
  }),
  hp_token: z.string().optional(),
  elapsedMs: z.number().optional(),
}).superRefine((v, ctx) => {
  // The 6:40 AM question exists only for families who need a morning ride.
  // An afternoons-only family is never asked it and never blocked by it.
  if (v.direction !== 'pm' && v.early_pickup_ok === undefined) {
    ctx.addIssue({
      code: 'custom',
      path: ['early_pickup_ok'],
      message: 'Please tell us whether a 6:40 AM first pickup could work for your family',
    });
  }
});

export type ReservationInput = z.infer<typeof reservationSchema>;

/**
 * The scholar_household_requests row a route reservation writes, split in
 * two on purpose:
 *
 *   base     — every column the table has had since 20261013T2100. The
 *              campaign answers are ALSO written into schedule_notes (the
 *              route's established pattern: a reviewer reads one text), so
 *              a base-only insert loses nothing.
 *   campaign — the three columns the 2026-12-03 migration adds (grade_band,
 *              early_pickup_ok, campaign_source). The route tries the full
 *              row first and falls back to base alone if the migration has
 *              not been applied yet, so a lagging migration can never turn
 *              a family's reservation into a 500.
 *
 * status and source stay with the route: they are the inbox discriminators
 * (HOUSEHOLD_REQUEST_STATUS / RESERVATION_SOURCE), not form data.
 */
export function buildReservationRow(
  d: ReservationInput,
  opts: { desiredStart: string; isTestData: boolean },
) {
  const campaignSource = cleanCampaignSource(d.campaign_source);
  const asksMorning = d.direction !== 'pm';
  const earlyPickupOk = asksMorning ? (d.early_pickup_ok ?? null) : null;

  const base = {
    guardian_name: d.guardian_name,
    email: d.email,
    phone: d.phone,
    // The form asks for a neighborhood or area (routes form by corridor), not a street address.
    home_address: d.area,
    child_count: d.child_count,
    children: Array.from({ length: d.child_count }, () => ({
      school_name: d.school,
      grade_or_age: gradeBandLabel(d.grade_band),
    })),
    direction: d.direction,
    desired_start: opts.desiredStart,
    schedule_notes: [
      'Route seat reservation.',
      `School: ${d.school}.`,
      `Area: ${d.area}.`,
      `Rides: ${directionLabel(d.direction)}.`,
      `Grade band: ${gradeBandLabel(d.grade_band)}.`,
      ...(asksMorning
        ? [`6:40 AM first pickup: ${earlyPickupOk ? 'acceptable' : 'not acceptable'}.`]
        : []),
      `Late or activity run: ${d.late_run ? 'yes' : 'no'}.`,
      `Wants to start: ${startWindowLabel(d.start_window)}.`,
      `Campaign source: ${campaignSource}.`,
    ].join(' '),
    friday_differs: false,
    friday_schedule: null,
    extra_notes: null,
    reasons: [] as string[],
    plan_interest: null,
    consent_contact: true,
    is_test_data: opts.isTestData,
  };

  const campaign = {
    grade_band: d.grade_band,
    early_pickup_ok: earlyPickupOk,
    campaign_source: campaignSource,
  };

  return { base, campaign };
}

/** Stored in scholar_household_requests.source so a person can tell the two inboxes apart. */
export const RESERVATION_SOURCE = 'school:route-reservation';

/**
 * scholar_household_requests.desired_start is a NOT NULL date, and the
 * reservation form asks for a window, not a date. These anchors only keep the
 * row valid and sortable for the reviewer; the family's real answer is written
 * into schedule_notes. They are never shown to a parent and promise nothing.
 */
export const START_WINDOW_ANCHOR = {
  this_semester: 'today',
  next_school_year: '2027-08-01',
} as const;

export function startWindowLabel(key: ReservationInput['start_window']): string {
  return RESERVATION_START_WINDOWS.find((w) => w.key === key)?.label ?? key;
}

export function directionLabel(key: ReservationInput['direction']): string {
  return RESERVATION_DIRECTIONS.find((d) => d.key === key)?.label ?? key;
}

/** Exactly what the parent is shown after submitting. */
export const RESERVATION_CONFIRMATION_TITLE = 'Your seat is reserved — not booked.';
export const RESERVATION_CONFIRMATION_BODY =
  'You will not be charged anything until your route is confirmed to open. We will contact you as your route fills.';
