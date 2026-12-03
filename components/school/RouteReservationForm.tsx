'use client';

import { useState } from 'react';
import {
  GRADE_BANDS,
  MAX_RESERVATION_CHILDREN,
  RESERVATION_CONFIRMATION_BODY,
  RESERVATION_CONFIRMATION_TITLE,
  RESERVATION_DIRECTIONS,
  RESERVATION_SCHOOLS,
  RESERVATION_START_WINDOWS,
} from '@/lib/school-routes';

const field =
  'w-full rounded-lg border border-[color:var(--line)] bg-[#0f141a] px-3 py-3 text-base text-[color:var(--ink)] outline-none focus-visible:outline-3 focus-visible:outline-[color:var(--gold-warm)]';
const label = 'block text-sm font-medium mb-1.5';
const err = 'mt-1.5 text-sm text-[#f87171]';

/**
 * Reserve a seat on a forming Scholar route.
 *
 * Collects a lead. It does not book, charge, subscribe or quote, and nothing on
 * this screen may suggest it does: no price here, no promised driver, route or
 * start date. The family is told: reserved, not booked; no charge until the
 * route opens; we contact them as the route fills.
 *
 * Success is a real id from the server and nothing else. A null id (the bot
 * filter's answer), an error payload or a network failure all stay on the form.
 */
export default function RouteReservationForm() {
  const [startedAt] = useState(() => Date.now());
  const [guardian, setGuardian] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [school, setSchool] = useState('');
  const [area, setArea] = useState('');
  const [childCount, setChildCount] = useState(1);
  const [direction, setDirection] = useState<'am' | 'pm' | 'round_trip'>('round_trip');
  const [gradeBand, setGradeBand] = useState('');
  const [earlyPickup, setEarlyPickup] = useState<'' | 'yes' | 'no'>('');
  // Campaign attribution: the utm_source of the URL the family arrived on,
  // read once at first render. No cookie, no storage, no third-party call —
  // and the server cleans it to a slug before storing it (default 'website').
  const [campaignSource] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('utm_source') ?? '';
  });
  const [lateRun, setLateRun] = useState<'' | 'yes' | 'no'>('');
  const [startWindow, setStartWindow] = useState('');
  const [consent, setConsent] = useState(false);
  const [hp, setHp] = useState('');

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [doneId, setDoneId] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    setFieldErrors({});
    try {
      const res = await fetch('/api/school-route-reservation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guardian_name: guardian,
          email,
          phone,
          school,
          area,
          child_count: childCount,
          direction,
          grade_band: gradeBand,
          // Afternoons-only families are never asked the 6:40 AM question.
          early_pickup_ok:
            direction === 'pm' || earlyPickup === '' ? undefined : earlyPickup === 'yes',
          campaign_source: campaignSource || undefined,
          late_run: lateRun === '' ? undefined : lateRun === 'yes',
          start_window: startWindow,
          consent_contact: consent ? true : false,
          hp_token: hp,
          elapsedMs: Date.now() - startedAt,
        }),
      });
      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.ok || typeof json?.id !== 'string' || json.id.length === 0) {
        if (json?.fieldErrors) setFieldErrors(json.fieldErrors as Record<string, string>);
        setFormError(json?.error ?? 'We could not save your reservation. Please call (704) 941-8508.');
        return;
      }
      setDoneId(json.id);
    } catch {
      setFormError('We could not reach the server, and your reservation was not saved. Please call (704) 941-8508.');
    } finally {
      setBusy(false);
    }
  }

  if (doneId) {
    return (
      <div className="card-tile p-6 sm:p-8" role="status" data-testid="reservation-confirmation">
        <h3 className="serif text-2xl font-semibold">{RESERVATION_CONFIRMATION_TITLE}</h3>
        <p className="mt-3 text-sm text-[color:var(--ink-soft)]">{RESERVATION_CONFIRMATION_BODY}</p>
      </div>
    );
  }

  const fe = (k: string) => (fieldErrors[k] ? <p className={err}>{fieldErrors[k]}</p> : null);

  return (
    <form onSubmit={onSubmit} className="card-tile space-y-8 p-6 sm:p-8" noValidate data-testid="reservation-form">
      {formError && (
        <p role="alert" className="rounded-lg border border-[#f87171] px-3 py-2.5 text-sm text-[#f87171]">
          {formError}
        </p>
      )}

      <fieldset className="space-y-4">
        <legend className="serif mb-1 text-lg font-semibold">About you</legend>
        <div>
          <label className={label} htmlFor="rr-name">Parent or guardian name</label>
          <input id="rr-name" className={field} autoComplete="name" value={guardian} onChange={(e) => setGuardian(e.target.value)} />
          {fe('guardian_name')}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="rr-email">Email</label>
            <input id="rr-email" type="email" className={field} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            {fe('email')}
          </div>
          <div>
            <label className={label} htmlFor="rr-phone">Mobile number</label>
            <input id="rr-phone" type="tel" className={field} autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            {fe('phone')}
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="serif mb-1 text-lg font-semibold">Your route</legend>
        <div>
          <label className={label} htmlFor="rr-school">School</label>
          <select id="rr-school" className={field} value={school} onChange={(e) => setSchool(e.target.value)}>
            <option value="">Choose a school</option>
            {RESERVATION_SCHOOLS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          {fe('school')}
        </div>
        <div>
          <label className={label} htmlFor="rr-area">Home neighborhood or area</label>
          <input id="rr-area" className={field} autoComplete="off" value={area} onChange={(e) => setArea(e.target.value)} />
          <p className="mt-1.5 text-xs text-[color:var(--ink-mute)]">
            Routes form by corridor, so a neighborhood or main road is enough. No street address needed. Please do not
            include medical details, diagnoses or school records.
          </p>
          {fe('area')}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="rr-count">How many children?</label>
            <select id="rr-count" className={field} value={childCount} onChange={(e) => setChildCount(Number(e.target.value))}>
              {Array.from({ length: MAX_RESERVATION_CHILDREN }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            {fe('child_count')}
          </div>
          <div>
            <label className={label} htmlFor="rr-direction">When do you need rides?</label>
            <select
              id="rr-direction"
              className={field}
              value={direction}
              onChange={(e) => setDirection(e.target.value as typeof direction)}
            >
              {RESERVATION_DIRECTIONS.map((d) => (
                <option key={d.key} value={d.key}>{d.label}</option>
              ))}
            </select>
            {fe('direction')}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="rr-grades">Children&rsquo;s grade band</label>
            <select id="rr-grades" className={field} value={gradeBand} onChange={(e) => setGradeBand(e.target.value)}>
              <option value="">Choose a grade band</option>
              {GRADE_BANDS.map((b) => (
                <option key={b.key} value={b.key}>{b.label}</option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-[color:var(--ink-mute)]">
              One choice per family — if your children are in different bands, choose the youngest.
            </p>
            {fe('grade_band')}
          </div>
          {direction !== 'pm' && (
            <div>
              <label className={label} htmlFor="rr-early">Is a 6:40 AM first pickup acceptable?</label>
              <select id="rr-early" className={field} value={earlyPickup} onChange={(e) => setEarlyPickup(e.target.value as typeof earlyPickup)}>
                <option value="">Choose</option>
                <option value="yes">Yes</option>
                <option value="no">No</option>
              </select>
              <p className="mt-1.5 text-xs text-[color:var(--ink-mute)]">
                The earliest a morning route can reach its first home. It helps us tell whether one
                morning run can serve your area.
              </p>
              {fe('early_pickup_ok')}
            </div>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="rr-late">Interested in a late or activity run?</label>
            <select id="rr-late" className={field} value={lateRun} onChange={(e) => setLateRun(e.target.value as typeof lateRun)}>
              <option value="">Choose</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
            {fe('late_run')}
          </div>
          <div>
            <label className={label} htmlFor="rr-start">When would you like to start?</label>
            <select id="rr-start" className={field} value={startWindow} onChange={(e) => setStartWindow(e.target.value)}>
              <option value="">Choose</option>
              {RESERVATION_START_WINDOWS.map((w) => (
                <option key={w.key} value={w.key}>{w.label}</option>
              ))}
            </select>
            {fe('start_window')}
          </div>
        </div>
      </fieldset>

      {/* Honeypot. Named hp_token, never an autofill category. Off-screen, not display:none. */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
        <label htmlFor="rr-hp">Leave this empty</label>
        <input id="rr-hp" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} />
      </div>

      <div>
        <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm" htmlFor="rr-consent">
          <input id="rr-consent" type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            I am the parent or legal guardian of the child or children above, and I agree that Tassy Transportation may contact
            me about this transportation request. This is not a sign-up for text messages.
          </span>
        </label>
        <p className="ml-7 text-xs text-[color:var(--ink-mute)]">
          We use what you enter only to form routes and reply to you. See our{' '}
          <a href="/privacy" className="inline-flex min-h-[44px] items-center underline">Privacy Policy</a>{' '}
          and{' '}
          <a href="/terms" className="inline-flex min-h-[44px] items-center underline">Terms</a>.
        </p>
        {fe('consent_contact')}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[color:var(--ink-mute)]">
          Reserve a seat — no charge until your route opens.
        </p>
        <button type="submit" disabled={busy} className="btn-primary min-h-[44px] disabled:opacity-40">
          {busy ? 'Sending…' : 'Reserve my seat'}
        </button>
      </div>
    </form>
  );
}
