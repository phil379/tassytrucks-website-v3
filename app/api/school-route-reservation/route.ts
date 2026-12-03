import { NextResponse } from 'next/server';
import { HOUSEHOLD_REQUESTS_TABLE, HOUSEHOLD_REQUEST_STATUS } from '@/lib/school-household';
import {
  RESERVATION_SOURCE,
  START_WINDOW_ANCHOR,
  buildReservationRow,
  directionLabel,
  gradeBandLabel,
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
 * True when an insert failed ONLY because the 2026-12-03 campaign columns
 * (grade_band / early_pickup_ok / campaign_source) are not in the table yet.
 * PostgREST reports that as PGRST204 ("could not find the … column … in the
 * schema cache"); the message check covers the same failure in other shapes.
 * Anything else is a real insert failure and must not be retried away.
 */
function isMissingCampaignColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === 'PGRST204') return true;
  return /grade_band|early_pickup_ok|campaign_source/.test(error.message ?? '');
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

  // The row is built in lib (buildReservationRow) in two parts: the columns
  // the table has always had, and the three campaign columns the 2026-12-03
  // migration adds. Try the full row first; if the migration has not been
  // applied yet, PostgREST answers with a missing-column error and we retry
  // with the base row alone — the campaign answers are in schedule_notes
  // either way, so the lead is never lost and never a 500 over a lagging
  // migration. Any other error is a real failure, handled below as before.
  const { base, campaign } = buildReservationRow(d, {
    desiredStart,
    isTestData: looksLikeTestIdentity(d.email),
  });
  const baseRow = { status: HOUSEHOLD_REQUEST_STATUS, ...base, source: RESERVATION_SOURCE };

  const insertOnce = (rowToInsert: Record<string, unknown>) =>
    supabaseAdmin().from(HOUSEHOLD_REQUESTS_TABLE).insert(rowToInsert).select('id').single();

  let { data: row, error } = await insertOnce({ ...baseRow, ...campaign });
  if (error && isMissingCampaignColumn(error)) {
    console.warn(
      '[route-reservation] campaign columns not in the schema yet — storing the lead without them (answers are in schedule_notes):',
      error.message,
    );
    ({ data: row, error } = await insertOnce(baseRow));
  }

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
    gradeBand: gradeBandLabel(d.grade_band),
    earlyPickupOk: campaign.early_pickup_ok,
    campaignSource: campaign.campaign_source,
    lateRun: d.late_run,
    startWindow: startWindowLabel(d.start_window),
  });

  // No price, driver, route, availability or start date -- by design.
  return NextResponse.json({ ok: true, id: row.id, status: HOUSEHOLD_REQUEST_STATUS }, { status: 200 });
}
