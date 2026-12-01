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

/**
 * The comparison line under the prices. Figures are the schools' own published
 * 2026-27 bus fees: Charlotte Country Day $1,670–$1,785; MACS / Charlotte
 * Catholic $2,146; Charlotte Latin $1,900.
 */
export const BUS_FEE_LINE =
  'School buses charge $1,670–$2,146 a year for group stops and 6:15 a.m. pickups. Scholar is the door-to-door alternative — a different product, priced like one.';

/* ───────────────────────────────────────────────────────────────── routes */

export const ROUTES = [
  {
    id: 'route-1',
    name: 'Route 1',
    status: 'forming' as const,
    corridor: 'Park Road corridor',
    destination: 'Charlotte Catholic High School and Holy Trinity Catholic Middle School',
  },
  {
    id: 'route-2',
    name: 'Route 2',
    status: 'interest' as const,
    corridor: 'Charlotte Country Day corridor',
    destination: 'Charlotte Country Day School',
  },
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
  late_run: z.boolean({ error: 'Please tell us if you want a late or activity run' }),
  start_window: z.enum(['this_semester', 'next_school_year'], {
    error: 'Please choose when you would like to start',
  }),
  consent_contact: z.literal(true, {
    error: 'Please confirm we may contact you about this transportation request',
  }),
  hp_token: z.string().optional(),
  elapsedMs: z.number().optional(),
});

export type ReservationInput = z.infer<typeof reservationSchema>;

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
