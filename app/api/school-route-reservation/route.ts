import { NextResponse } from 'next/server';
import { HOUSEHOLD_REQUESTS_TABLE, HOUSEHOLD_REQUEST_STATUS } from '@/lib/school-household';
import {
  RESERVATION_SOURCE,
  START_WINDOW_ANCHOR,
  directionLabel,
  reservationSchema,
  startWindowLabel,
} from '@/lib/school-routes';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { looksLikeTestIdentity } from '@/lib/test-data';
import { notifyOperatorRouteReservation } from '@/lib/notifications';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const REQUESTS_PER_IP_PER_HOUR = Number(process.env.SCHOOL_HOUSEHOLD_RATE_LIMIT) || 5;
/** Below this, it's a script. */
const MIN_FILL_MS = 5_000;

/** Today's date in Charlotte (America/New_York), as YYYY-MM-DD. */
function todayEastern(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/**
 * POST /api/school-route-reservation -- a seat reservation on a forming Scholar route.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * THIS ROUTE STORES A LEAD. IT DOES NOTHING ELSE.
 *
 * It writes ONE row to scholar_household_requests with status 'pending_review'
 * and source 'school:route-reservation'. It never creates a student, a standing
 * order or a trip request, never touches Stripe (no customer, no subscription,
 * no charge, no price lookup), and never returns a price, driver, route,
 * availability or start date. A family reserves a seat; nothing is booked and
 * nothing is charged until the route is confirmed to open.
 *
 * Same failure rule as /api/school-household-request: a failed write returns a
 * failure. There is no fallback and no success shape reachable from an error.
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

  // Bot checks. 200 with a null id so a script learns nothing -- and the
  // CLIENT treats a null id as a failure.
  const trippedHoneypot = typeof raw.hp_token === 'string' && raw.hp_token.trim() !== '';
  const elapsed = typeof raw.elapsedMs === 'number' ? raw.elapsedMs : null;
  const submittedTooFast = elapsed !== null && elapsed < MIN_FILL_MS;

  if (trippedHoneypot || submittedTooFast) {
    console.warn(
      `[route-reservation] discarded as bot: honeypot=${trippedHoneypot} elapsedMs=${elapsed ?? 'absent'}`,
    );
    return NextResponse.json({ ok: true, id: null, stored: false });
  }

  const ip = clientIp(request.headers);
  const limit = rateLimit(`school-reservation:${ip}`, REQUESTS_PER_IP_PER_HOUR, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { ok: false, error: 'Too many attempts. Please call us at (704) 941-8508.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  const parsed = reservationSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return NextResponse.json({ ok: false, error: 'Please check the form.', fieldErrors }, { status: 400 });
  }

  const d = parsed.data;
  const anchor = START_WINDOW_ANCHOR[d.start_window];
  const desiredStart = anchor === 'today' ? todayEastern() : anchor;

  const { data: row, error } = await supabaseAdmin()
    .from(HOUSEHOLD_REQUESTS_TABLE)
    .insert({
      status: HOUSEHOLD_REQUEST_STATUS,
      guardian_name: d.guardian_name,
      email: d.email,
      phone: d.phone,
      // The form asks for a neighborhood or area (routes form by corridor), not a street address.
      home_address: d.area,
      child_count: d.child_count,
      children: Array.from({ length: d.child_count }, () => ({
        school_name: d.school,
        grade_or_age: 'Not collected on the route reservation',
      })),
      direction: d.direction,
      desired_start: desiredStart,
      schedule_notes: [
        'Route seat reservation.',
        `School: ${d.school}.`,
        `Area: ${d.area}.`,
        `Rides: ${directionLabel(d.direction)}.`,
        `Late or activity run: ${d.late_run ? 'yes' : 'no'}.`,
        `Wants to start: ${startWindowLabel(d.start_window)}.`,
      ].join(' '),
      friday_differs: false,
      friday_schedule: null,
      extra_notes: null,
      reasons: [],
      plan_interest: null,
      consent_contact: true,
      is_test_data: looksLikeTestIdentity(d.email),
      source: RESERVATION_SOURCE,
    })
    .select('id')
    .single();

  if (error || !row?.id) {
    console.error('[route-reservation] insert FAILED:', error?.message ?? 'no row returned');
    return NextResponse.json(
      { ok: false, error: 'We could not save your reservation. Please call (704) 941-8508.' },
      { status: 500 },
    );
  }

  // Past this line the reservation is stored. Nothing below may change the
  // status code -- a dead alert is a delivery problem, not a lost lead.
  await notifyOperatorRouteReservation({
    id: row.id,
    guardianName: d.guardian_name,
    email: d.email,
    phone: d.phone,
    school: d.school,
    area: d.area,
    childCount: d.child_count,
    direction: directionLabel(d.direction),
    lateRun: d.late_run,
    startWindow: startWindowLabel(d.start_window),
  });

  // No price, driver, route, availability or start date -- by design.
  return NextResponse.json({ ok: true, id: row.id, status: HOUSEHOLD_REQUEST_STATUS }, { status: 200 });
}
