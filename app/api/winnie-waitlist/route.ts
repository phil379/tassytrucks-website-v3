import { NextResponse } from 'next/server';
import {
  WINNIE_WAITLIST_STATUS,
  WINNIE_WAITLIST_TABLE,
  cleanWinnieServices,
  winnieWaitlistSchema,
} from '@/lib/winnie-waitlist';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { looksLikeTestIdentity } from '@/lib/test-data';
import { notifyOperatorWinnieWaitlist } from '@/lib/notifications';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const REQUESTS_PER_IP_PER_HOUR = Number(process.env.WINNIE_WAITLIST_RATE_LIMIT) || 5;
/** A short form still takes a person a few seconds. Below this, it's a script. */
const MIN_FILL_MS = 3_000;

/**
 * POST /api/winnie-waitlist -- the Winnie Ride join list.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * THIS ROUTE STORES A LEAD IN public.winnie_waitlist. IT DOES NOTHING ELSE.
 *
 * Winnie Ride is not taking bookings until a real Winnie driver exists
 * (Phil, 2026-11-18 — the phased launch; the same flip Scholar got in
 * PR #111). This route never creates a trip request, never touches Stripe,
 * and never returns a price, driver, availability or start date.
 *
 * STORAGE: the insert comes first and the operator notification second,
 * exactly like /api/school-household-request (Phil approved the table
 * 2026-12-06; migration 20261206T2315_winnie_waitlist). Before the table
 * landed, the lead's only record was the notification email — joins from
 * that era live in the operator mailbox, not this table.
 *
 * Failure rule, same as the household route: if the capture cannot happen,
 * the route answers a failure. There is no success shape reachable from an
 * error.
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

  // Bot checks, same shape as /api/school-household-request. 200 with a null
  // id so a script learns nothing -- and the CLIENT treats a null id as a
  // failure.
  const trippedHoneypot = typeof raw.hp_token === 'string' && raw.hp_token.trim() !== '';
  const elapsed = typeof raw.elapsedMs === 'number' ? raw.elapsedMs : null;
  const submittedTooFast = elapsed !== null && elapsed < MIN_FILL_MS;

  if (trippedHoneypot || submittedTooFast) {
    console.warn(
      `[winnie-waitlist] discarded as bot: honeypot=${trippedHoneypot} elapsedMs=${elapsed ?? 'absent'}`,
    );
    return NextResponse.json({ ok: true, id: null, stored: false });
  }

  const ip = clientIp(request.headers);
  const limit = rateLimit(`winnie-waitlist:${ip}`, REQUESTS_PER_IP_PER_HOUR, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { ok: false, error: 'Too many attempts. Please call us at (704) 941-8508.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  const parsed = winnieWaitlistSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return NextResponse.json({ ok: false, error: 'Please check the form.', fieldErrors }, { status: 400 });
  }

  const d = parsed.data;
  const services = cleanWinnieServices(d.services);
  if (services.length === 0) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Please check the form.',
        fieldErrors: { services: 'Please choose at least one kind of ride' },
      },
      { status: 400 },
    );
  }

  // The capture is this insert. If it cannot happen, the route answers a
  // failure below — there is no success shape reachable from an error.
  const { data: row, error } = await supabaseAdmin()
    .from(WINNIE_WAITLIST_TABLE)
    .insert({
      owner_name: d.owner_name,
      email: d.email,
      phone: d.phone,
      pet_name: d.pet_name,
      pet_type: d.pet_type,
      pet_basics: d.pet_basics,
      services,
      extra_notes: d.extra_notes?.trim() || null,
      consent_contact: true,
      is_test_data: looksLikeTestIdentity(d.email),
    })
    .select('id')
    .single();

  if (error || !row?.id) {
    console.error('[winnie-waitlist] insert FAILED:', error?.message ?? 'no row returned');
    return NextResponse.json(
      { ok: false, error: 'We could not save your spot on the list. Please call (704) 941-8508.' },
      { status: 500 },
    );
  }

  // Past this line the lead is stored. The notification is awaited (not
  // fire-and-forget): a serverless function can be frozen on respond.
  // notifyOperatorWinnieWaitlist never throws; its legs are all-settled
  // inside, and each email attempt leaves a notification_log row
  // (lib/email-log.ts), so a dead leg is traceable, not silent.
  await notifyOperatorWinnieWaitlist({
    id: row.id,
    ownerName: d.owner_name,
    email: d.email,
    phone: d.phone,
    petName: d.pet_name,
    petType: d.pet_type,
    petBasics: d.pet_basics,
    services,
    extraNotes: d.extra_notes?.trim() || null,
    isTestData: looksLikeTestIdentity(d.email),
  });

  // No price, driver, availability or start date -- by design.
  return NextResponse.json({ ok: true, id: row.id, status: WINNIE_WAITLIST_STATUS }, { status: 200 });
}
