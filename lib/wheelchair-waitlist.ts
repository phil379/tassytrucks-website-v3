import { z } from 'zod';

/**
 * Wheelchair transportation — the JOIN LIST.
 *
 * DECIDED (Phil, 2026-12-09): wheelchair rides do not open as a bookable
 * service. Tassy owns no wheelchair van, and the partner paperwork and
 * insurance are not in yet (see lib/wav.ts), so — the same flip Winnie Ride
 * got on 2026-11-18 — the public wheelchair page became a join list. The
 * form collects a lead. It does not book, charge, quote a confirmed ride,
 * or promise an opening date, and nothing in this file may suggest it
 * does. The published WAV rates stay visible on the page as what the
 * service will cost when it opens; the list itself promises nothing but
 * first contact.
 *
 * THE FOUNDING OFFER (Phil, 2026-12-09): the first 10 people who join get
 * 5% off their first wheelchair ride when the service opens — one booking
 * (one way or round trip), no stacking, no expiry. The flag is decided in
 * the database by the migration's trigger (20261209T2100_wheelchair_waitlist);
 * this code never sends it and never computes it. The offer lives OUTSIDE
 * lib/discounts.ts on purpose: wheelchair trips are never discount-eligible
 * there (final 2026-10-15), and Phil's ruling governs this list only. The
 * wording lives in the constants below and nowhere else — render them,
 * never retype them.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * STORAGE — POST /api/wheelchair-waitlist inserts the lead into
 * public.wheelchair_waitlist FIRST (migration 20261209T2100) and only then
 * sends the notifications, exactly like the Winnie route. The insert is
 * the capture: if it fails, the route answers a failure — there is no
 * success shape reachable from an error.
 * ─────────────────────────────────────────────────────────────────────────
 */

/** The table the join list writes to (migration 20261209T2100). */
export const WHEELCHAIR_WAITLIST_TABLE = 'wheelchair_waitlist';

/** Status word the API returns for a captured lead. Not a booking status. */
export const WHEELCHAIR_WAITLIST_STATUS = 'waitlist' as const;

/** How many real joiners get the founding offer, and what it is worth. */
export const FOUNDING_SPOTS = 10;
export const FOUNDING_PCT = 5;

/** Phil's term, 2026-12-09. Render this; never retype it. */
export const WHEELCHAIR_OFFER_LINE =
  'The first 10 people who join get 5% off their first wheelchair ride when the service opens.';
export const WHEELCHAIR_OFFER_FULL_LINE =
  'The first 10 places with 5% off have been taken. The list is still open.';
export const WHEELCHAIR_OFFER_TERMS =
  'The 5% comes off the price of the first wheelchair ride for the rider you joined for: one booking, one way or round trip. It cannot be combined with another discount or exchanged for cash. We have no opening date to give you, and if the service does not open there is no ride to discount.';
export const WHEELCHAIR_NOT_A_BOOKING =
  'Joining the list is not a booking. It does not reserve a ride, a price or a date.';

export const WHEELCHAIR_CONFIRM_FOUNDING_TITLE = "You're on the wheelchair list, in the first 10.";
export const WHEELCHAIR_CONFIRM_FOUNDING_BODY =
  'You will get 5% off your first wheelchair ride when the service opens. We are sending this to your email so you have it in writing. Joining the list is not a booking, and we have no opening date to give you. We will contact you first when wheelchair rides start.';
export const WHEELCHAIR_CONFIRM_TITLE = "You're on the wheelchair list.";
export const WHEELCHAIR_CONFIRM_BODY =
  'The first 10 places with 5% off were already taken, so the discount does not apply to you. We will still contact you when wheelchair rides start. Joining the list is not a booking, and we have no opening date to give you.';
export const WHEELCHAIR_CONFIRM_DUPLICATE =
  'This email is already on the list. Your place has not changed.';

/**
 * ─────────────────────────────────────────────────────────────────────────
 * THE CLOSURE (Phil, 2026-12-09 — Spec 2). Wheelchair rides are closed on
 * every surface: the booking form, the API and every page that used to
 * describe them as bookable. This constant is the switch, and it is NOT
 * lib/wav.ts's NEXT_PUBLIC_WAV_LIVE (that switch changes no booking
 * behaviour and a PR never changes it). Reopening is a PR, on Phil's
 * ruling, when the partner paperwork and insurance are in.
 *
 * The ambulatory door stays open: a rider who uses a wheelchair and can
 * move to a vehicle seat UNAIDED rides today on Tassy Care (mobility
 * value 'wheelchair_transfer' in lib/trip-request.ts). Phil ruled
 * 2026-12-09: the driver does NOT help with the transfer — stowing the
 * folded chair is handling the chair, not assisting the transfer, and
 * stays. Power chairs and scooters cannot use the transfer option (they
 * do not fold into an SUV); those riders get the join list.
 * ─────────────────────────────────────────────────────────────────────────
 */

/** Phil, 2026-12-09: wheelchair rides are closed on every surface. Reopening is a PR, on Phil's ruling. */
export function wheelchairRidesOpen(): boolean {
  return false;
}

/** Where every closed wheelchair surface sends the reader. */
export const WHEELCHAIR_JOIN_HREF = '/charlotte/wheelchair-transport#join-list';

export const WHEELCHAIR_CLOSED_LINE = 'Wheelchair rides are not open yet.';
export const WHEELCHAIR_CLOSED_SHORT =
  'Rides where the rider stays in the wheelchair are not open yet. Join the list and we will contact you first when they start.';
/** Addendum wording (Phil's no-driver-help ruling, 2026-12-09): the rider moves on their own. */
export const WHEELCHAIR_TRANSFER_LINE =
  'A rider who uses a wheelchair and can move to a vehicle seat on their own rides today on Tassy Care. The driver does not help with the move — the folding chair rides in the back.';
export const WHEELCHAIR_FORM_CLOSED_ERROR =
  'Rides where the rider stays in the wheelchair are not open yet. Join the list on our wheelchair page, or choose "Wheelchair, can move to a vehicle seat unaided" if that fits the rider.';
export const WHEELCHAIR_POWER_ERROR =
  'A power chair or scooter cannot ride in our vehicles today. Join the wheelchair list and we will contact you first when those rides open.';

/** Who the list is for. The key is stored; the label is what the joiner reads. */
export const WHEELCHAIR_RELATIONS = [
  { key: 'self', label: 'Me' },
  { key: 'family', label: 'A family member' },
  { key: 'caregiver', label: 'Someone I care for' },
] as const;

export type WheelchairRelation = (typeof WHEELCHAIR_RELATIONS)[number]['key'];

export const WHEELCHAIR_CHAIR_TYPES = [
  { key: 'manual', label: 'Manual' },
  { key: 'power', label: 'Power' },
  { key: 'not_sure', label: 'Not sure' },
] as const;

export type WheelchairChairType = (typeof WHEELCHAIR_CHAIR_TYPES)[number]['key'];

/**
 * The rides a joiner can say they are waiting for. The key is what the
 * operator sees; the label is what the joiner reads. Order is screen order.
 */
export const WHEELCHAIR_NEEDS = [
  { key: 'dialysis', label: 'Dialysis' },
  { key: 'doctor_therapy', label: 'Doctor or therapy visits' },
  { key: 'hospital_discharge', label: 'Hospital discharge' },
  { key: 'family_everyday', label: 'Family and everyday trips' },
  { key: 'other', label: 'Something else' },
] as const;

export type WheelchairNeed = (typeof WHEELCHAIR_NEEDS)[number]['key'];

const NEED_KEYS = WHEELCHAIR_NEEDS.map((s) => s.key) as readonly string[];

/** Keep only needs we know, once each, in screen order. Unknown values are dropped. */
export function cleanWheelchairNeeds(input: unknown): WheelchairNeed[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set(input.filter((v): v is string => typeof v === 'string'));
  return WHEELCHAIR_NEEDS.filter((s) => seen.has(s.key) && NEED_KEYS.includes(s.key)).map((s) => s.key);
}

export const WHEELCHAIR_FREQUENCIES = [
  { key: 'one_time', label: 'One time' },
  { key: 'few_per_month', label: 'A few times a month' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'several_per_week', label: 'Several times a week' },
] as const;

export type WheelchairFrequency = (typeof WHEELCHAIR_FREQUENCIES)[number]['key'];

/**
 * The lead as the server accepts it. Shape only: nothing here books,
 * charges or reserves anything.
 */
export const wheelchairWaitlistSchema = z.object({
  contact_name: z.string().trim().min(2, 'Please add your name').max(120),
  rider_relation: z.enum(['self', 'family', 'caregiver'], { error: 'Please tell us who the rider is' }),
  email: z.string().trim().email('Please check the email address').max(200),
  phone: z.string().trim().max(40).optional().nullable(),
  pickup_zip: z
    .string()
    .trim()
    .regex(/^[0-9]{5}$/, 'Please add the 5-digit ZIP code for pickup'),
  chair_type: z.enum(['manual', 'power', 'not_sure'], { error: 'Please choose the chair type' }),
  ride_needs: z.array(z.string()).max(10).default([]),
  frequency: z.enum(['one_time', 'few_per_month', 'weekly', 'several_per_week'], {
    error: 'Please tell us how often rides are needed',
  }),
  extra_notes: z.string().trim().max(500).optional().nullable(),
  consent_contact: z.literal(true, { error: 'Please confirm we may contact you when wheelchair rides open' }),
  hp_token: z.string().optional(),
  elapsedMs: z.number().optional(),
});

export type WheelchairWaitlistInput = z.infer<typeof wheelchairWaitlistSchema>;

/**
 * Are any of the 10 founding places still open? Server-only: the count
 * reads public.wheelchair_waitlist through the service-role client.
 *
 * FAIL-SAFE BY DESIGN: any problem — no database configured, the table
 * not applied yet, a query error — answers FALSE, so the page renders
 * WHEELCHAIR_OFFER_FULL_LINE and never promises a place that may already
 * be gone. The import is dynamic and window-guarded because this module
 * is also imported by the client form (for the wording constants), and
 * lib/supabase-admin.ts must never enter a browser bundle.
 */
export async function foundingOfferOpen(): Promise<boolean> {
  if (typeof window !== 'undefined') return false;
  try {
    const { supabaseAdmin } = await import('@/lib/supabase-admin');
    const { count, error } = await supabaseAdmin()
      .from(WHEELCHAIR_WAITLIST_TABLE)
      .select('id', { count: 'exact', head: true })
      .eq('founding_offer', true);
    if (error || count === null) return false;
    return count < FOUNDING_SPOTS;
  } catch {
    return false;
  }
}
