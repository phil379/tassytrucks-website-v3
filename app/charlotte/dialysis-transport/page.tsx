import Link from 'next/link';
import type { Metadata } from 'next';
import LandingPageShell from '@/components/seo/LandingPageShell';
import { seoRequest } from '@/lib/request-links';
import { partnerSignup } from '@/lib/partner-links';
import RateTable, { type Row } from '@/components/pricing/RateTable';
import { CARE, TREATMENT_DAY, bandLabel, dollars, overBandLabel, roundTripCents } from '@/lib/quote';
import { SERVICE_AREA, TREATMENT_DAY_DRIVER } from '@/lib/copy';
import {
  WHEELCHAIR_CLOSED_SHORT,
  WHEELCHAIR_JOIN_HREF,
  WHEELCHAIR_TRANSFER_LINE,
} from '@/lib/wheelchair-waitlist';

export const metadata: Metadata = {
  title: 'Dialysis Transportation in Charlotte NC',
  description:
    'Dialysis transportation in Charlotte NC. Standing M-W-F or T-Th-Sa rides set up in one call, flat round-trip price, door-to-door help. Call (704) 941-8508.',
  alternates: { canonical: '/charlotte/dialysis-transport' },
  openGraph: { type: 'website', url: '/charlotte/dialysis-transport', images: ['/og-image/dialysis-transport'] },
};

const CTA_HREF = seoRequest('nemt', { source: 'seo-dialysis', recurring: '1' });

/**
 * The price, on the page the rider lands on. Derived from lib/quote.ts exactly as /pricing does
 * it (two Care legs beside the Treatment Day flat round trip), never typed: reprice there and
 * this table follows on the next build.
 */
const TREATMENT_ROWS: Row[] = [
  ...TREATMENT_DAY.bands.map((band, i) => ({
    band: bandLabel(TREATMENT_DAY.bands, i),
    a: dollars(roundTripCents(CARE, CARE.bands[i]!.cents)),
    b: dollars(band.cents),
  })),
  { band: overBandLabel(TREATMENT_DAY.bands), a: 'Call us', b: 'Call us' },
];

export default function DialysisTransportPage() {
  return (
    <LandingPageShell
      canonicalPath="/charlotte/dialysis-transport"
      primaryKeyword="dialysis transport charlotte"
      eyebrow="Dialysis Transport · Charlotte, North Carolina"
      h1="Dialysis Transport in Charlotte — Rides That Match Your Treatment Schedule"
      heroSubtitle="Recurring, door-to-door rides for Charlotte dialysis patients — booked once as a series, with the same pickup window and a driver who knows your routine."
      quickAnswer="Dialysis transportation is scheduled, recurring transport to and from dialysis treatment — typically three days a week, every week. Tassy Transportation books the entire Monday-Wednesday-Friday or Tuesday-Thursday-Saturday series in one call, with door-to-door service across Charlotte and Mecklenburg County and phone dispatch at (704) 941-8508. Book at least 4 hours ahead. The price is agreed before we move, and dispatch assigns your driver within 2 hours during business hours."
      ctaText="Set up recurring rides"
      ctaHref={CTA_HREF}
      schemaServiceType="Dialysis Patient Transportation"
      sections={[
        {
          h2: 'Why dialysis rides are not ordinary rides',
          body: (
            <>
              <p>
                Dialysis is not one appointment. It is the same appointment,
                three times a week, for as long as treatment lasts. Miss a
                session because a ride fell through and the consequences are
                real — rescheduling is hard, and skipping is not an option your
                care team wants on the table. That is why dialysis transport is
                its own discipline inside{' '}
                <Link href="/nemt" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  non-emergency medical transportation
                </Link>
                , not just another trip on the schedule.
              </p>
              <p>
                The ride home matters as much as the ride there. After three to
                four hours in the chair, most patients are tired — sometimes
                lightheaded, sometimes just drained. A driver who knows that,
                waits without being chased down, and walks you to your own front
                door is the difference between transport that works and
                transport you have to manage.
              </p>
              <p>
                Tassy Transportation is a Charlotte-based, Service-Disabled
                Veteran-Owned Small Business (SDVOSB). Recurring medical rides are the core of
                what we do, not an add-on.
              </p>
            </>
          ),
        },
        {
          h2: 'Request the whole series once — M-W-F or T-Th-Sa',
          body: (
            <>
              <p>
                Most Charlotte dialysis patients run on one of two rhythms:
                Monday-Wednesday-Friday or Tuesday-Thursday-Saturday. We set up
                the entire recurring series in a single call or booking — same
                pickup window, same destination, every treatment day. You never
                re-book, and you never wonder whether tomorrow&rsquo;s ride
                exists.
              </p>
              <p>
                If your treatment time changes, one call updates the whole
                series. If you have a one-off conflict — a holiday shift at the
                center, a doctor visit on an off day — dispatch adjusts that
                single trip without touching the rest of your schedule. You can
                reach dispatch at (704) 941-8508. The price is agreed before we move, and dispatch assigns your driver within 2 hours during business hours.
              </p>
              <p>
                Recurring riders also get pricing that reflects the commitment.
                See our{' '}
                <Link href="/pricing" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  pricing page
                </Link>{' '}
                or ask dispatch to quote your exact route.
              </p>
            </>
          ),
        },
        {
          h2: 'Chair time, and an honest return window',
          body: (
            <>
              <p>
                A dialysis session usually runs three to four hours, and the
                end time moves. A late start, a slow needle site, a blood
                pressure check before you are cleared to stand: none of it is
                in your control, and none of it should cost you a ride.
              </p>
              <p>
                So we do not promise a return pickup to the minute, and you
                should be wary of anyone who does. On a Treatment Day booking
                your driver takes you in, then comes back when you or the
                center staff call to say you are off the machine. There are no
                wait charges however long the day runs. When you call, dispatch
                tells you the real arrival time for your driver, not a guess
                made that morning.
              </p>
              <p>
                If your sessions end at a steady time, you can also book two
                ordinary Care rides with a fixed return pickup. The table
                below shows both prices side by side so you can choose.
              </p>
            </>
          ),
        },
        {
          h2: 'Same driver, small courtesies, no surprises',
          body: (
            <>
              <p>
                Whenever schedules allow, we assign the same driver to a
                recurring dialysis series. Familiarity is not a luxury here — a
                driver who already knows your building, your walker, and your
                preferred door makes every pickup faster and calmer, and it
                gives family members one consistent face to recognize.
              </p>
              <p>
                Our drivers also learn the small things that matter to dialysis
                patients. If you have a fistula or graft in one arm, the driver
                will offer a steadying arm on your non-access side as a simple
                courtesy. To be clear about what that is and is not: our drivers
                provide courtesy assistance — an arm to hold, help with doors
                and steps, carrying a small bag — not medical care. Anything
                clinical stays with your care team at the center.
              </p>
              <p>
                {WHEELCHAIR_CLOSED_SHORT} {WHEELCHAIR_TRANSFER_LINE}{' '}
                <Link href={WHEELCHAIR_JOIN_HREF} className="underline decoration-[color:var(--gold)] underline-offset-2">
                  Join the list on our wheelchair transport page.
                </Link>
              </p>
            </>
          ),
        },
        {
          h2: 'For family caregivers and dialysis center social workers',
          body: (
            <>
              <p>
                A lot of dialysis transport is arranged by someone other than
                the patient. If you are a son or daughter coordinating rides for
                a parent in Charlotte, Matthews, or Huntersville, you can book
                the series on their behalf and receive the confirmations and
                driver updates yourself — they just get the ride.
              </p>
              <p>
                If you are a social worker or scheduler at a dialysis center,
                you know the cost of a transport no-show: a missed chair, a
                scrambled schedule, a patient who falls behind on treatment. We
                work with facility coordinators across Mecklenburg County
                through direct partnerships and a booking portal built for
                recurring patients. Our{' '}
                <Link href="/partners" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  facility partnership page
                </Link>{' '}
                explains how to set that up. You can also{' '}
                <Link href={partnerSignup({ source: 'dialysis-page' })} className="underline decoration-[color:var(--gold)] underline-offset-2">
                  set up your facility account
                </Link>{' '}
                directly, or email book@tassytrucks.com and we will walk you
                through it.
              </p>
            </>
          ),
        },
        {
          h2: 'Where we drive dialysis patients',
          body: (
            <p>
              We serve {SERVICE_AREA}. That covers the dialysis centers
              Charlotte patients use most, including Fresenius Kidney Care on
              Freedom Drive and DaVita Charlotte Dialysis on West Morehead
              Street, the neighborhood clinics in University City and east
              Charlotte, and the hospital campuses at Atrium Health Carolinas
              Medical Center, Atrium Health Mercy and Novant Health
              Presbyterian. We name these centers so you can see your route
              is covered; Tassy Transportation is an independent transport
              company and is not affiliated with any dialysis provider. If you
              live just outside our standard range, call — recurring dialysis
              routes are exactly the kind of trip we quote case by case.
            </p>
          ),
        },
      ]}
      beforeFaq={
        <section className="border-b border-line">
          <div className="container-x py-12">
            <h2 className="h-section max-w-2xl">What a dialysis ride costs</h2>
            <p className="ink-soft mt-3 max-w-2xl leading-relaxed">
              Priced by distance, private pay. You get the number before you book and it does
              not move afterwards &mdash; no meter and no surge.
            </p>
            <div className="mt-7 max-w-2xl">
              <RateTable
                id="dialysis-pricing"
                heading="Tassy Care &mdash; Treatment Day"
                note={`One flat price for the round trip. Your driver takes you there and comes back when you call. Treatment Day is $11 more than two one-way Care rides: that covers the late-model SUV and a driver ${TREATMENT_DAY_DRIVER}, with no wait charges however long the day runs. A companion rides free. Add-ons for early mornings, nights, weekends and holidays are shown before you book.`}
                colA="Two Care rides"
                colASub="there, then back"
                colB="Treatment Day"
                colBSub="round trip, one flat price"
                rows={TREATMENT_ROWS}
                href={CTA_HREF}
                cta="Set up recurring rides"
              />
            </div>
            <p className="ink-mute mt-4 max-w-2xl text-sm">
              Wheelchair rides are not open yet &mdash;{' '}
              <Link className="underline" href={WHEELCHAIR_JOIN_HREF}>
                join the list
              </Link>
              . Full price list on our{' '}
              <Link className="underline" href="/pricing">
                pricing page
              </Link>
              .
            </p>
          </div>
        </section>
      }
      faqs={[
        {
          q: 'Which Charlotte dialysis centers do you drive to?',
          a: 'Any center in Charlotte and Mecklenburg County, including Fresenius Kidney Care on Freedom Drive, DaVita Charlotte Dialysis on West Morehead Street, and the hospital-based units. We are an independent transport company, not affiliated with any dialysis provider.',
        },
        {
          q: 'How does the ride home work when my treatment runs long?',
          a: 'On a Treatment Day booking your driver comes back when you or the center staff call to say you are finished, and there are no wait charges however long the day runs. We do not promise a return pickup to the minute, because chair time moves. Dispatch gives you the real arrival time when you call.',
        },
        {
          q: 'How far ahead do I need to book a dialysis ride?',
          a: 'At least 4 hours before pickup. A standing series is best set up a few days before your first session, in one call to (704) 941-8508 or through the request form, so the same pickup window is held for every treatment day.',
        },
        {
          q: 'Can I set up a standing Monday-Wednesday-Friday dialysis ride in Charlotte?',
          a: 'Yes — that is the most common booking we take. We schedule the entire recurring series at once, M-W-F or T-Th-Sa, with the same pickup window each treatment day. One call to (704) 941-8508 sets it up; one call changes it.',
        },
        {
          q: 'Will I have the same driver for every dialysis trip?',
          a: 'Whenever scheduling allows, yes. We assign a consistent driver to recurring dialysis series so pickups stay fast and familiar. If your regular driver is out, dispatch briefs the substitute on your routine before the pickup.',
        },
        {
          q: 'What if I feel weak or tired after my treatment?',
          a: 'That is normal after dialysis, and our drivers plan for it. They wait for you at the center, offer a steadying arm on your non-access side, and walk you to your own door — not the curb. Drivers provide courtesy assistance, not medical care; if you feel unwell beyond the usual fatigue, tell the center staff before leaving.',
        },
        {
          q: 'Can I get a wheelchair ride to dialysis?',
          a: 'Not yet, if you need to stay in your chair for the ride: that service is not open, and you can join the list on our wheelchair page. If you can move to a vehicle seat on your own, you ride today on Tassy Care and your folding chair rides in the back. The driver does not help with the transfer.',
        },
        {
          q: 'How do dialysis centers partner with Tassy Transportation?',
          a: 'Social workers and schedulers can set up a facility partnership with portal access for booking recurring patients. Email book@tassytrucks.com or call (704) 941-8508 and ask for facility partnerships — we serve centers across Charlotte and Mecklenburg County.',
        },
      ]}
      relatedLinks={[
        { label: 'NEMT in Charlotte', href: '/charlotte/nemt-rides' },
        { label: 'Wheelchair transport', href: '/charlotte/wheelchair-transport' },
        { label: 'NEMT service overview', href: '/nemt' },
        { label: 'Facility partnerships', href: '/partners' },
        { label: 'Pricing', href: '/pricing' },
        { label: 'Home', href: '/' },
      ]}
    />
  );
}
