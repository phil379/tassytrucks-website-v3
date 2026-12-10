import { NextResponse } from 'next/server';
import {
  WHEELCHAIR_WAITLIST_STATUS,
  WHEELCHAIR_WAITLIST_TABLE,
  cleanWheelchairNeeds,
  wheelchairWaitlistSchema,
} from '@/lib/wheelchair-waitlist';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { looksLikeTestIdentity } from '@/lib/test-data';
import { notifyOperatorWheelchairWaitlist, notifyWheelchairJoiner } from '@/lib/notifications';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const REQUESTS_PER_IP_PER_HOUR = Number(process.env.WHEELCHAIR_WAITLIST_RATE_LIMIT) || 5;
/** A short form still takes a person a few seconds. Below this, it's a script. */
const MIN_FILL_MS = 3_000;

/**
 * POST /api/wheelchair-waitlist -- the wheelchair transportation join list.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * THIS ROUTE STORES A LEAD IN public.wheelchair_waitlist. IT DOES NOTHING ELSE.
 *
 * Wheelchair rides are not open: Tassy owns no wheelchair van and the
 * partner paperwork is not in yet (Phil, 2026-12-09 — the join-list flip,
 * mirroring Winnie's). This route never creates a trip request, never
 * touches Stripe, and never returns a price, driver, availability or
 * opening date.
 *
 * THE FOUNDING OFFER is decided by the database trigger in migration
 * 20261209T2100 — the first 10 real joiners get 5% off their first ride
 * when the service opens. This route NEVER sends the founding flag: it
 * inserts the lead and reads back what the trigger decided.
 *
 * STORAGE: the insert comes first and the notifications second, exactly
 * like /api/winnie-waitlist. Failure rule, same as Winnie's: if the
 * capture cannot happen, the route answers a failure. There is no success
 * shape reachable from an error. One exception, by design: an email that
 * is already on the list is not an error — the joiner is told their place
 * has not changed, and the existing row (including its founding status)
 * is never revealed or altered.
 * ─────────────────────────────────────────────────────────────────────────────
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Expected a JSON body.' }, { status: 400 });
  }

  const raw = (body ?? {}) as Record<string, unknown>;

  // Bot checks, same shape as /api/winnie-waitlist. 200 with a null
  // id so a script learns nothing -- and the CLIENT treats a null id as a
  // failure.
  const trippedHoneypot = typeof raw.hp_token === 'string' && raw.hp_token.trim() !== '';
  const elapsed = typeof raw.elapsedMs === 'number' ? raw.elapsedMs : null;
  const submittedTooFast = elapsed !== null && elapsed < MIN_FILL_MS;

  if (trippedHoneypot || submittedTooFast) {
    console.warn(
      `[wheelchair-waitlist] discarded as bot: honeypot=${trippedHoneypot} elapsedMs=${elapsed ?? 'absent'}`,
    );
    return NextResponse.json({ ok: true, id: null, stored: false });
  }

  const ip = clientIp(request.headers);
  const limit = rateLimit(`wheelchair-waitlist:${ip}`, REQUESTS_PER_IP_PER_HOUR, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { ok: false, error: 'Too many attempts. Please call us at (704) 941-8508.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  const parsed = wheelchairWaitlistSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return NextResponse.json({ ok: false, error: 'Please check the form.', fieldErrors }, { status: 400 });
  }

  const d = parsed.data;
  const needs = cleanWheelchairNeeds(d.ride_needs);
  if (needs.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Please check the form.',
        fieldErrors: { ride_needs: 'Please choose at least one kind of ride' },
      },
      { status: 400 },
    );
  }

  // The capture is this insert. If it cannot happen, the route answers a
  // failure below — there is no success shape reachable from an error.
  // The founding flag is NOT in this payload: the database trigger sets
  // it, and the select below only reads back what was decided.
  const { data: row, error } = await supabaseAdmin()
    .from(WHEELCHAIR_WAITLIST_TABLE)
    .insert({
      contact_name: d.contact_name,
      rider_relation: d.rider_relation,
      email: d.email,
      phone: d.phone?.trim() || null,
      pickup_zip: d.pickup_zip,
      chair_type: d.chair_type,
      ride_needs: needs,
      frequency: d.frequency,
      extra_notes: d.extra_notes?.trim() || null,
      consent_contact: true,
      is_test_data: looksLikeTestIdentity(d.email),
    })
    .select('id, founding_offer')
    .single();

  if (error || !row?.id) {
    // Already on the list (unique index on lower(email), real rows only):
    // a success shape, but one that reveals nothing about the stored row.
    if (error?.code === '23505') {
      return NextResponse.json({ ok: true, id: null, status: 'already_on_list' }, { status: 200 });
    }
    console.error('[wheelchair-waitlist] insert FAILED:', error?.message ?? 'no row returned');
    return NextResponse.json(
      { ok: false, error: 'We could not save your spot on the list. Please call (704) 941-8508.' },
      { status: 500 },
    );
  }

  const founding = row.founding_offer === true;
  const isTestData = looksLikeTestIdentity(d.email);

  // Past this line the lead is stored. Both notifications are awaited
  // (not fire-and-forget): a serverless function can be frozen on
  // respond. Neither ever throws — the operator alert is all-settled
  // inside, the joiner email catches its own failure — and each email
  // attempt leaves a notification_log row (lib/email-log.ts).
  await notifyOperatorWheelchairWaitlist({
    id: row.id,
    contactName: d.contact_name,
    riderRelation: d.rider_relation,
    email: d.email,
    phone: d.phone?.trim() || null,
    pickupZip: d.pickup_zip,
    chairType: d.chair_type,
    rideNeeds: needs,
    frequency: d.frequency,
    extraNotes: d.extra_notes?.trim() || null,
    founding,
    isTestData,
  });
  await notifyWheelchairJoiner({ id: row.id, email: d.email, founding });

  // No price, driver, availability or opening date -- by design. The
  // founding flag is the trigger's decision, read back, nothing more.
  return NextResponse.json(
    { ok: true, id: row.id, status: WHEELCHAIR_WAITLIST_STATUS, founding },
    { status: 200 },
  );
}
