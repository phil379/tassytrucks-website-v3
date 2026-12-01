import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Phone } from 'lucide-react';
import { contact } from '@/lib/saas-links';
import RouteReservationForm from '@/components/school/RouteReservationForm';
import {
  BUS_FEE_LINE,
  ROUTES,
  ROUTE_OPENS_AT_FAMILIES,
  SCHOLAR_LADDER,
  SCHOLAR_RATES,
  SIBLING_DISCOUNT_PERCENT,
  usd,
} from '@/lib/school-routes';

export const metadata: Metadata = {
  title: { absolute: 'Tassy Scholar — school routes now forming' },
  description:
    'Tassy Scholar: daily school transport, door to door, same driver every day. Now forming routes for Charlotte Catholic and Holy Trinity on the Park Road corridor. Reserve a seat — no charge until your route opens.',
  alternates: { canonical: '/school' },
  openGraph: { type: 'website', url: '/school', images: ['/og-image/school'] },
};

/**
 * Tassy Scholar — NOW FORMING ROUTES (Phil, 2026-12-01).
 *
 * Replaces the 2026-11-17 "coming soon" page. Scholar sells seats on fixed
 * school routes, not one-off rides. A family reserves a seat on a forming
 * route, pays nothing until that route is confirmed to open, and the page
 * promises no start date.
 *
 * Two boundaries that did not move:
 *   1. Insurance for this line is still being placed, so the page sells route
 *      FORMATION, not confirmed service, and makes no insurance or coverage
 *      claim anywhere.
 *   2. Screening and safety language keeps the careful register ("standards we
 *      state as our practice, nothing more").
 *
 * The prices live in lib/school-routes.ts. The district / EverDriven section
 * at the bottom is real, separate contract work and is not part of this offer.
 */

const STANDARDS = [
  ['Curb-to-curb', 'Picked up and dropped at the door — never left to find their own way.'],
  ['5-minute no-show', 'Driver waits, then calls you — your child is never abandoned at a curb.'],
  ['Hygiene', 'Clean, climate-controlled vehicles maintained on our medical-fleet schedule.'],
  ['Trusted handoff', 'Released only to an approved adult or school staff on your list.'],
  ['Professional conduct', 'Driver screening and onboarding requirements apply before service assignment.'],
  ['Safety practices', 'Safety practices and vehicle procedures are designed to support a secure ride experience.'],
  ['Consistent driver assignments', 'We aim to provide consistent driver assignments whenever operationally possible.'],
  ['Live tracking link', 'On ride day, parents get a live tracking link to follow the route.'],
  ['Code-word handoff', 'Your family sets a code word, and the driver uses it at handoff.'],
  ['Pickup and drop-off texts', 'A text at pickup and a text at drop-off, every ride.'],
];

const STEPS = [
  ['Reserve a seat', 'Choose your school and tell us your area. Reserving costs nothing.'],
  ['Watch your route fill', 'Your price steps down automatically as more families on your route reserve.'],
  [
    'Your route opens',
    `Once ${ROUTE_OPENS_AT_FAMILIES}+ families on the corridor have reserved and our service checks are complete, we confirm your schedule, you sign the family agreement, and the first month is charged.`,
  ],
  ['Ride', 'Live tracking, pickup and drop-off texts, and a code-word handoff every day.'],
];

const ROUTE_FACTS = [
  'One driver runs the same morning and afternoon loop every school day.',
  'If a substitute ever runs your route, you are told who it is — name and photo — before pickup.',
  'Door to door: pickup at your home, not a group stop.',
  'Students are released only to the authorized adults on your family’s list.',
  'Report an absence in the morning and the route adjusts.',
  'Every pickup and drop-off is logged.',
];

const GAP = [
  [
    'Charlotte Country Day',
    'Its own buses serve two neighborhoods, seven stops in all. Seats are first-come and fill quickly, no changes are allowed from June 5 to the first week of September, and the one late bus is restricted to one neighborhood’s annual pass holders.',
  ],
  [
    'Charlotte Catholic and Holy Trinity (MACS)',
    'Earliest pickups are 6:15–6:20 a.m. Stops are group stops, and MACS’s own packet says parents must stay with their children until the bus arrives because the stops are unsupervised. Holy Trinity students ride through the high-school stop, up to about 75 minutes on the bus.',
  ],
  [
    'Charlotte Latin',
    'All bus routes use central church or club stops, and activity buses go to only three central stops.',
  ],
];

const RATE_CARDS = [
  {
    name: 'Shared route, round trip',
    price: usd(SCHOLAR_RATES.sharedSchoolYear),
    detail: 'a month on the school-year plan (10 monthly payments)',
    alt: `${usd(SCHOLAR_RATES.sharedMonthToMonth)} a month, month to month`,
  },
  {
    name: 'One way',
    price: usd(SCHOLAR_RATES.oneWay),
    detail: 'a month, mornings or afternoons',
    alt: null,
  },
  {
    name: 'Dedicated',
    price: usd(SCHOLAR_RATES.dedicated),
    detail: 'a month, one family, solo',
    alt: 'Limited availability',
  },
];

export default function SchoolPage() {
  const maxLadder = Math.max(...SCHOLAR_LADDER.map((l) => l.price));

  return (
    <>
      {/* HERO — now forming routes */}
      <section className="border-b border-line">
        <div className="container-x py-16 lg:py-24">
          <div className="eyebrow gold-text">Service line · Now forming routes</div>
          <h1 className="h-display mt-4 max-w-3xl">
            Daily school transport, door to door.{' '}
            <span className="serif italic gold-text">Same driver every day.</span>
          </h1>
          <p className="mt-5 text-xl lg:text-2xl ink-soft serif max-w-2xl">
            Tassy Scholar is forming its first routes for Charlotte Catholic and Holy Trinity on the
            Park Road corridor. Reserve a seat — no charge until your route opens.
          </p>
          <div className="mt-9 flex gap-3 flex-wrap">
            <a href="#reserve" className="btn-gold">Reserve a seat <ArrowRight size={16} /></a>
            <a href="#pricing" className="btn-call">See pricing</a>
            <a href={contact.phone} className="btn-call"><Phone size={15} /> Call {contact.phoneDisplay}</a>
          </div>
          {/* MEGA_TASSY_PUBLISH_READY — brand motto on every service-line hero */}
          <p className="mt-8 serif italic text-lg ink-soft">
            We Transport With Care<span className="gold-text">.</span>
          </p>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="border-b border-line">
        <div className="container-x py-16 lg:py-20">
          <div className="eyebrow">How it works</div>
          <h2 className="h-section mt-3 max-w-2xl">Seats on a fixed route, not one-off rides.</h2>
          <ol className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-8">
            {STEPS.map(([title, body], i) => (
              <li key={title} className="flex gap-3">
                <span className="number-bullet shrink-0">{i + 1}</span>
                <div>
                  <h3 className="serif text-lg font-semibold">{title}</h3>
                  <p className="mt-1 text-sm ink-soft leading-relaxed">{body}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-8 max-w-2xl text-sm ink-soft leading-relaxed">
            A route opens only when it fills and our service checks are complete, so we do not
            promise a start date. You pay nothing until your route is confirmed to open.
          </p>
        </div>
      </section>

      {/* THE ROUTES */}
      <section id="routes" className="bg-cream border-b border-line">
        <div className="container-x py-16 lg:py-20">
          <div className="eyebrow">The routes</div>
          <h2 className="h-section mt-3 max-w-2xl">Where we are forming first.</h2>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            {ROUTES.map((r) => (
              <div key={r.id} className="card-tile">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="serif text-xl font-semibold">{r.name}</h3>
                  <span className="eyebrow gold-text">
                    {r.status === 'forming' ? 'Forming now' : 'Interest list'}
                  </span>
                </div>
                <p className="mt-2 text-sm ink-soft leading-relaxed">
                  <strong>{r.corridor}</strong> → {r.destination}.
                </p>
                <p className="mt-3 text-sm ink-soft leading-relaxed">
                  {r.status === 'forming'
                    ? `Opens when ${ROUTE_OPENS_AT_FAMILIES} families on the corridor have reserved.`
                    : 'Interest list only for now. Reserve a seat and we will tell you as families join.'}
                </p>
              </div>
            ))}
          </div>

          <h3 className="serif mt-12 text-2xl font-semibold">What every route looks like</h3>
          <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-5 text-base ink-soft leading-relaxed">
            {ROUTE_FACTS.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* PRICING */}
      <section id="pricing" className="border-b border-line">
        <div className="container-x py-16 lg:py-20">
          <div className="eyebrow">Pricing</div>
          <h2 className="h-section mt-3 max-w-2xl">Per student, per month.</h2>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
            {RATE_CARDS.map((c) => (
              <div key={c.name} className="card-tile" data-testid="scholar-rate-card">
                <h3 className="serif text-lg font-semibold">{c.name}</h3>
                <p className="mt-3 serif text-4xl font-semibold">{c.price}</p>
                <p className="mt-1 text-sm ink-soft">{c.detail}</p>
                {c.alt && <p className="mt-3 text-sm ink-soft">{c.alt}</p>}
              </div>
            ))}
          </div>

          {/* STEP-DOWN LADDER */}
          <div className="mt-12 card-tile" data-testid="scholar-ladder">
            <h3 className="serif text-xl font-semibold">Your price steps down as your route fills.</h3>
            <p className="mt-2 text-sm ink-soft">
              Founding families recruit, everyone saves. Shared route, per student, per month.
            </p>
            <ul className="mt-6 space-y-4" aria-label="Price by number of seats reserved on your route">
              {SCHOLAR_LADDER.map((step) => (
                <li key={step.seats} className="grid grid-cols-[5.5rem_1fr] items-center gap-3 sm:grid-cols-[7rem_1fr]">
                  <span className="text-sm font-medium">{step.seats}</span>
                  <div className="flex items-center gap-3">
                    <div
                      className="h-8 rounded bg-gold"
                      style={{ width: `${Math.round((step.price / maxLadder) * 100)}%` }}
                      aria-hidden="true"
                    />
                    <span className="serif text-lg font-semibold whitespace-nowrap">{usd(step.price)} each</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm ink-soft leading-relaxed">
            <p>
              <strong className="text-current">Late or activity run:</strong> +{usd(SCHOLAR_RATES.lateRunMonthly)} a
              month (up to 3 afternoons a week) or {usd(SCHOLAR_RATES.lateRunPerRide)} per ride.
            </p>
            <p>
              <strong className="text-current">Siblings:</strong> {SIBLING_DISCOUNT_PERCENT}% off the second child’s seat.
            </p>
            <p>
              <strong className="text-current">Cancellation:</strong> free until 24 hours before pickup.
            </p>
          </div>

          <p className="mt-8 max-w-3xl text-base ink-soft serif leading-relaxed">{BUS_FEE_LINE}</p>
        </div>
      </section>

      {/* THE GAP — what the school buses can't do */}
      <section className="bg-cream border-b border-line">
        <div className="container-x py-16 lg:py-20">
          <div className="eyebrow">Why door to door</div>
          <h2 className="h-section mt-3 max-w-2xl">What the school buses are built to do — and what they are not.</h2>
          <p className="mt-4 max-w-3xl text-sm ink-soft leading-relaxed">
            School buses do their job well for the families they fit. Scholar fills the gaps:
            door-to-door pickup, later pickups, mid-year starts and late runs. What follows comes
            from the schools’ own published 2026–27 transportation material.
          </p>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
            {GAP.map(([school, body]) => (
              <div key={school} className="card-tile">
                <h3 className="serif text-lg font-semibold">{school}</h3>
                <p className="mt-2 text-sm ink-soft leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* MEET YOUR DRIVER */}
      <section className="border-b border-line">
        <div className="container-x py-16 lg:py-20 grid grid-cols-1 md:grid-cols-[16rem_1fr] gap-10 items-center">
          <div className="relative aspect-square w-full max-w-[16rem] rounded-tile border border-line overflow-hidden">
            <Image
              src="/tassy-founder.png"
              alt="Phil Tassy, founder of Tassy Transportation"
              fill
              sizes="256px"
              className="object-cover object-top"
            />
          </div>
          <div>
            <div className="eyebrow">Meet your driver</div>
            <h2 className="h-section mt-3 max-w-2xl">Route 1 is driven by Phil, personally.</h2>
            <p className="mt-4 max-w-2xl text-base ink-soft leading-relaxed">
              Phil Tassy is the founder of Tassy Transportation, a U.S. Army veteran, and a Charlotte
              Catholic dad — his son Frank graduated from Catholic.
            </p>
          </div>
        </div>
      </section>

      {/* 10 STANDARDS */}
      <section className="bg-ink-section">
        <div className="container-x py-16 lg:py-20">
          <div className="eyebrow opacity-70 text-current">How every ride will work</div>
          <h2 className="h-section mt-3 max-w-2xl">Ten standards on every school ride.</h2>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-7">
            {STANDARDS.map(([title, body], i) => (
              <div key={title} className="flex gap-3">
                <span className="number-bullet shrink-0">{i + 1}</span>
                <div>
                  <h3 className="serif text-lg font-semibold">{title}</h3>
                  <p className="mt-1 text-sm opacity-75 leading-relaxed">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* RESERVE A SEAT */}
      <section id="reserve" className="bg-cream border-b border-line">
        <div className="container-x py-16 lg:py-20">
          <div className="mx-auto max-w-2xl">
            <h2 className="serif text-3xl font-semibold text-center">Reserve a seat</h2>
            <p className="mt-3 text-center text-sm ink-soft">
              Reserve a seat — no charge until your route opens. Reserving is not a booking: it does
              not charge you, and we promise no start date. We contact you as your route fills.
            </p>
            <div className="mt-10">
              <RouteReservationForm />
            </div>
          </div>
        </div>
      </section>

      {/* DISTRICT WORK — operating today, and a different product from the family routes */}
      <article>
        <section className="bg-cream">
          <div className="container-x py-14 lg:py-16">
            <div className="h-1 w-12 bg-gold mb-5" />
            <h2 className="serif text-3xl lg:text-4xl font-semibold tracking-tight2 max-w-3xl">
              The school routes we already run
            </h2>
            <div className="mt-5 max-w-3xl space-y-4 text-base leading-relaxed ink-soft">
              <p>
                Alongside our family routes, Tassy already runs alternative student
                transportation — the small-vehicle, high-accountability service for students an
                IEP, McKinney-Vento status, foster placement, or out-of-zone address keeps off the
                yellow bus. We&rsquo;ve operated these routes since 2022, today as a subcontractor
                to EverDriven Technologies, who hold the district relationships and dispatch the work.
              </p>
              <p>
                The division of labor is clean: EverDriven manages district compliance and routing;
                Tassy is the local vehicle and driver provider that executes every pickup and
                drop-off safely, on time, and on protocol — four-plus years of mornings where the
                vehicle showed up and the school day started the way it was supposed to.
              </p>
              <p>
                Coordinating routes or alternative student transport for a district? Reach our
                team directly at{' '}
                <a href={contact.bookingEmail} className="underline underline-offset-2">book@tassytrucks.com</a>{' '}
                or {contact.phoneDisplay}.
              </p>
            </div>
            <p className="mt-10 text-sm">
              <Link href="/" className="inline-block py-2 underline underline-offset-2 opacity-75 hover:opacity-100">
                Back to all six lines of care
              </Link>
            </p>
          </div>
        </section>
      </article>
    </>
  );
}
