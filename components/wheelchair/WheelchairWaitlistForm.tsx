'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  WHEELCHAIR_CHAIR_TYPES,
  WHEELCHAIR_CONFIRM_BODY,
  WHEELCHAIR_CONFIRM_DUPLICATE,
  WHEELCHAIR_CONFIRM_FOUNDING_BODY,
  WHEELCHAIR_CONFIRM_FOUNDING_TITLE,
  WHEELCHAIR_CONFIRM_TITLE,
  WHEELCHAIR_FREQUENCIES,
  WHEELCHAIR_NEEDS,
  WHEELCHAIR_NOT_A_BOOKING,
  WHEELCHAIR_RELATIONS,
  type WheelchairChairType,
  type WheelchairFrequency,
  type WheelchairNeed,
  type WheelchairRelation,
} from '@/lib/wheelchair-waitlist';

const field =
  'w-full rounded-lg border border-[color:var(--line)] bg-[#0f141a] px-3 py-3 text-base text-[color:var(--ink)] outline-none focus-visible:outline-3 focus-visible:outline-[color:var(--gold-warm)]';
const label = 'block text-sm font-medium mb-1.5';
const err = 'mt-1.5 text-sm text-[#f87171]';

type Confirmation = 'founding' | 'standard' | 'duplicate';

/**
 * The wheelchair transportation join list.
 *
 * Collects a lead. It does not book, charge or quote, and nothing on this
 * screen may suggest it does: no booking language, no promised driver,
 * price or opening date. (The published rates live on the page around it,
 * framed as what the service will cost when it opens.)
 *
 * The founding flag comes from the server's response and from nowhere
 * else: the database decides the first 10, and this form only shows
 * which confirmation the server's answer earns. A null id without the
 * duplicate status (the bot filter's answer), an error payload or a
 * network failure all stay on the form — same contract as the Winnie
 * household forms.
 */
export default function WheelchairWaitlistForm() {
  const [startedAt] = useState(() => Date.now());
  const [name, setName] = useState('');
  const [relation, setRelation] = useState<WheelchairRelation>('self');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [zip, setZip] = useState('');
  const [chairType, setChairType] = useState<WheelchairChairType>('manual');
  const [needs, setNeeds] = useState<WheelchairNeed[]>([]);
  const [frequency, setFrequency] = useState<WheelchairFrequency>('one_time');
  const [extraNotes, setExtraNotes] = useState('');
  const [consent, setConsent] = useState(false);
  const [hp, setHp] = useState('');

  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  function toggleNeed(key: WheelchairNeed) {
    setNeeds((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    setFieldErrors({});
    try {
      const res = await fetch('/api/wheelchair-waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contact_name: name,
          rider_relation: relation,
          email,
          phone: phone || null,
          pickup_zip: zip,
          chair_type: chairType,
          ride_needs: needs,
          frequency,
          extra_notes: extraNotes || null,
          consent_contact: consent ? true : false,
          hp_token: hp,
          elapsedMs: Date.now() - startedAt,
        }),
      });
      const json = await res.json().catch(() => null);

      // Already on the list is a success shape of its own: the place is
      // kept, and the stored row's founding status is never revealed.
      if (res.ok && json?.ok && json?.status === 'already_on_list') {
        setConfirmation('duplicate');
        return;
      }

      if (!res.ok || !json?.ok || typeof json?.id !== 'string' || json.id.length === 0) {
        if (json?.fieldErrors) setFieldErrors(json.fieldErrors as Record<string, string>);
        setFormError(
          json?.error ?? 'We could not save your place on the list. Please call (704) 941-8508.',
        );
        return;
      }
      setConfirmation(json.founding === true ? 'founding' : 'standard');
    } catch {
      setFormError('We could not reach the server, and your place on the list was not saved. Please call (704) 941-8508.');
    } finally {
      setBusy(false);
    }
  }

  if (confirmation) {
    const title =
      confirmation === 'founding' ? WHEELCHAIR_CONFIRM_FOUNDING_TITLE : WHEELCHAIR_CONFIRM_TITLE;
    const body =
      confirmation === 'founding'
        ? WHEELCHAIR_CONFIRM_FOUNDING_BODY
        : confirmation === 'duplicate'
          ? WHEELCHAIR_CONFIRM_DUPLICATE
          : WHEELCHAIR_CONFIRM_BODY;
    return (
      <div className="card-tile p-6 sm:p-8" role="status" data-testid="wheelchair-waitlist-confirmation">
        <h2 className="serif text-2xl font-semibold">{title}</h2>
        <p className="mt-3 text-sm text-[color:var(--ink-soft)]">{body}</p>
        <p className="mt-3 text-sm text-[color:var(--ink-soft)]">{WHEELCHAIR_NOT_A_BOOKING}</p>
        <div className="mt-8">
          <Link href="/charlotte/wheelchair-transport" className="btn-primary inline-flex min-h-[44px] items-center">
            Back to wheelchair transport
          </Link>
        </div>
      </div>
    );
  }

  const fe = (k: string) => (fieldErrors[k] ? <p className={err}>{fieldErrors[k]}</p> : null);

  return (
    <form onSubmit={onSubmit} className="card-tile space-y-8 p-6 sm:p-8" noValidate data-testid="wheelchair-waitlist-form">
      {formError && (
        <p role="alert" className="rounded-lg border border-[#f87171] px-3 py-2.5 text-sm text-[#f87171]">
          {formError}
        </p>
      )}

      <fieldset className="space-y-4">
        <legend className="serif mb-1 text-lg font-semibold">About you</legend>
        <div>
          <label className={label} htmlFor="wcw-name">Your name</label>
          <input id="wcw-name" className={field} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          {fe('contact_name')}
        </div>
        <div>
          <label className={label} htmlFor="wcw-relation">Who is the rider?</label>
          <select id="wcw-relation" className={field} value={relation} onChange={(e) => setRelation(e.target.value as WheelchairRelation)}>
            {WHEELCHAIR_RELATIONS.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
          {fe('rider_relation')}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="wcw-email">Email</label>
            <input id="wcw-email" type="email" className={field} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            {fe('email')}
          </div>
          <div>
            <label className={label} htmlFor="wcw-phone">Mobile <span className="text-[color:var(--ink-mute)]">(optional)</span></label>
            <input id="wcw-phone" type="tel" className={field} autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            {fe('phone')}
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="serif mb-1 text-lg font-semibold">The rides you are waiting for</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={label} htmlFor="wcw-zip">Pickup ZIP code</label>
            <input id="wcw-zip" className={field} autoComplete="postal-code" inputMode="numeric" value={zip} onChange={(e) => setZip(e.target.value)} />
            {fe('pickup_zip')}
          </div>
          <div>
            <label className={label} htmlFor="wcw-chair">Chair</label>
            <select id="wcw-chair" className={field} value={chairType} onChange={(e) => setChairType(e.target.value as WheelchairChairType)}>
              {WHEELCHAIR_CHAIR_TYPES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
            {fe('chair_type')}
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-medium">Rides needed</p>
          <p className="text-xs text-[color:var(--ink-mute)]">Choose any that fit — it tells us what to be ready for first.</p>
          {WHEELCHAIR_NEEDS.map((s) => (
            <label key={s.key} htmlFor={`wcw-need-${s.key}`} className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm">
              <input id={`wcw-need-${s.key}`} type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={needs.includes(s.key)} onChange={() => toggleNeed(s.key)} />
              <span>{s.label}</span>
            </label>
          ))}
          {fe('ride_needs')}
        </div>
        <div>
          <label className={label} htmlFor="wcw-frequency">How often</label>
          <select id="wcw-frequency" className={field} value={frequency} onChange={(e) => setFrequency(e.target.value as WheelchairFrequency)}>
            {WHEELCHAIR_FREQUENCIES.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
          {fe('frequency')}
        </div>
        <div>
          <label className={label} htmlFor="wcw-extra">Anything else</label>
          <textarea id="wcw-extra" rows={3} maxLength={500} className={field} value={extraNotes} onChange={(e) => setExtraNotes(e.target.value)} />
          <p className="mt-1.5 text-xs text-[color:var(--ink-mute)]">Please do not include medical details.</p>
          {fe('extra_notes')}
        </div>
      </fieldset>

      {/* Honeypot. Named hp_token, never an autofill category. Off-screen, not display:none. */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
        <label htmlFor="wcw-hp">Leave this empty</label>
        <input id="wcw-hp" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} />
      </div>

      <div>
        <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-sm" htmlFor="wcw-consent">
          <input id="wcw-consent" type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            You may contact me when wheelchair rides open. I understand joining the list is not a booking and
            does not reserve a ride, a price or a date. This is not a sign-up for text messages.
          </span>
        </label>
        <p className="ml-7 text-xs text-[color:var(--ink-mute)]">
          We use what you enter only to contact you about wheelchair rides. See our{' '}
          <a href="/privacy" className="inline-flex min-h-[44px] items-center underline">Privacy Policy</a>{' '}
          and{' '}
          <a href="/terms" className="inline-flex min-h-[44px] items-center underline">Terms</a>.
        </p>
        {fe('consent_contact')}
      </div>

      <div className="flex items-center justify-end gap-3">
        <button type="submit" disabled={busy} className="btn-primary min-h-[44px] disabled:opacity-40">
          {busy ? 'Joining…' : 'Join the list'}
        </button>
      </div>
      <p className="text-xs text-[color:var(--ink-mute)]">{WHEELCHAIR_NOT_A_BOOKING}</p>
      <p className="text-xs text-[color:var(--ink-mute)]">
        Your confirmation tells you whether you are in the first 10.
      </p>
    </form>
  );
}
