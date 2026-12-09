import Link from 'next/link';
import type { Metadata } from 'next';
import LandingPageShell from '@/components/seo/LandingPageShell';
import RateTable, { returnRows } from '@/components/pricing/RateTable';
import { CARE_WAV } from '@/lib/quote';
import { WAV_PARTNER_LINE, wavBookAndPayNote } from '@/lib/wav';
import { seoRequest } from '@/lib/request-links';
import { SERVICE_AREA } from '@/lib/copy';

export const metadata: Metadata = {
  title: 'Wheelchair Transportation in Charlotte NC',
  description:
    'Wheelchair transportation in Charlotte NC, in ramp-equipped vehicles from our partner network. Manual and power chairs, door-through-door. (704) 941-8508.',
  alternates: { canonical: '/charlotte/wheelchair-transport' },
  openGraph: { type: 'website', url: '/charlotte/wheelchair-transport', images: ['/og-image/wheelchair-transport'] },
};

const CTA_HREF = seoRequest('nemt', { source: 'seo-wc', mobility: 'wheelchair' });

/**
 * The price, on the page the rider actually lands on. Derived from CARE_WAV, never typed: reprice
 * in lib/quote.ts and this page follows with /pricing on the next build.
 */
const WAV_ROWS = returnRows(CARE_WAV);

export default function WheelchairTransportPage() {
  return (
    <LandingPageShell
      canonicalPath="/charlotte/wheelchair-transport"
      primaryKeyword="wheelchair transport charlotte nc"
      eyebrow="Wheelchair Transport · Charlotte, North Carolina"
      h1="Wheelchair Transport in Charlotte, NC — Accessible Rides, Door Through Door"
      heroSubtitle="Ramp-equipped vehicles from our partner network, and dispatch that asks the right questions before the van ever rolls."
      quickAnswer="Wheelchair transportation is a scheduled ride in a ramp-equipped vehicle, for riders who travel in their wheelchair. Tassy Transportation books wheelchair-accessible transport across Charlotte and Mecklenburg County, run in ramp-equipped vehicles from our partner network, with phone dispatch at (704) 941-8508. Tassy owns no wheelchair van: every wheelchair ride is run by a partner. Book at least 4 hours ahead. The price is agreed before we move, and dispatch assigns your driver within 2 hours during business hours."
      ctaText="Request a wheelchair ride"
      ctaHref={CTA_HREF}
      schemaServiceType="Wheelchair Accessible Transportation"
      sections={[
        {
          h2: 'What a wheelchair-accessible ride actually includes',
          body: (
            <>
              <p>
                A wheelchair-accessible ride is more than a van with a ramp. It
                means you board in your own chair and stay in it for the whole
                trip, with the driver helping you on and off at either end. You
                never transfer out of your chair unless you choose to.
              </p>
              <p>
                {WAV_PARTNER_LINE} We say that plainly because it matters:
                Tassy owns no wheelchair van. The vehicle that comes to your
                door belongs to a partner, and dispatch confirms one is
                available for your chair before your ride is confirmed.
                Tassy Transportation books these rides as a core part
                of our{' '}
                <Link href="/nemt" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  non-emergency medical transportation
                </Link>{' '}
                service. We are a Charlotte-based, Service-Disabled
                Veteran-Owned Small Business (SDVOSB), with a dispatch line at (704) 941-8508.
                The price is agreed before we move, and dispatch assigns your driver within 2 hours during business hours.
              </p>
            </>
          ),
        },
        {
          h2: 'Door-through-door, not curb-to-curb',
          body: (
            <>
              <p>
                Plenty of transport companies stop at the curb. We do not. Our
                drivers come to your door, help with thresholds, ramps, and
                tight entryways, and see you through the destination&rsquo;s
                front door — to the check-in desk, not the parking lot. On the
                return trip, the driver confirms the pickup point before
                leaving, so you are not waiting outside wondering.
              </p>
              <p>
                One thing we say plainly: drivers provide courtesy assistance —
                a steady hand, help with doors and small bags, careful
                navigation of steps and curb cuts — not medical care. If a trip
                requires clinical support, that belongs to your care team, and
                dispatch will tell you honestly if a request is outside what a
                driver can safely do.
              </p>
              <p>
                Requesting a ride for a parent or spouse who uses a wheelchair? You can
                arrange everything and receive the confirmations yourself — see{' '}
                <Link href="/charlotte/family-medical-rides" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  booking for a family member
                </Link>
                .
              </p>
            </>
          ),
        },
        {
          h2: 'Wheelchair van vs. ambulance vs. rideshare',
          body: (
            <>
              <p>
                Families often ask which service they actually need, so here is
                the honest breakdown. An ambulance is for emergencies and for
                patients who must travel on a stretcher with medical monitoring
                — it is the right call when a clinician says it is, and it is
                priced accordingly. A rideshare is fine for an ambulatory rider
                in a hurry, but standard rideshare vehicles cannot secure a
                wheelchair, and the driver is not expected to assist.
              </p>
              <p>
                Wheelchair transport sits in the practical middle: a scheduled,
                ramp-equipped vehicle with a driver who helps at the door,
                at a fraction of ambulance cost. For medical
                appointments, dialysis, therapy, and family events alike, it is
                usually the right tool. If your trips repeat on a schedule —
                dialysis is the classic case — our{' '}
                <Link href="/charlotte/dialysis-transport" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  dialysis transport page
                </Link>{' '}
                explains how we book recurring series, and our{' '}
                <Link href="/pricing" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  pricing page
                </Link>{' '}
                shows how costs work.
              </p>
            </>
          ),
        },
        {
          h2: 'Power chairs, manual chairs, and companions',
          body: (
            <>
              <p>
                Not every wheelchair fits every vehicle, and finding that out
                at the curb is the worst possible time. So when you book,
                dispatch asks the type of chair — power or manual — and its
                rough dimensions and weight. Power chairs are heavier and often
                wider, which determines which partner vehicle we can book.
                Manual chairs are simpler, but we still confirm, because
                planning the right vehicle is the whole point of asking.
              </p>
              <p>
                Companion riders are welcome at no drama and no surprise.
                A spouse, an adult child, or an aide can ride along in a
                standard seat — just mention it when you book so we plan the
                space. Many of our riders never travel alone, and the booking
                works exactly the same way.
              </p>
            </>
          ),
        },
        {
          h2: 'Where we drive in and around Charlotte',
          body: (
            <p>
              We serve {SERVICE_AREA} &mdash; Uptown, South End, University
              City, Steele Creek, Ballantyne.
              Appointments at major campuses like Atrium Health Carolinas
              Medical Center, Atrium Health Mercy or Novant Health
              Presbyterian, dialysis centers, neighborhood
              clinics, therapy offices, and family gatherings are all standard
              territory. For trips beyond that range, call (704) 941-8508 and
              dispatch will quote it straight.
            </p>
          ),
        },
      ]}
      beforeFaq={
        <section className="border-b border-line">
          <div className="container-x py-12">
            <h2 className="h-section max-w-2xl">What a wheelchair ride costs</h2>
            <p className="ink-soft mt-3 max-w-2xl leading-relaxed">
              Priced by distance, like every other Tassy line. You get the number before you
              book and it does not move afterwards &mdash; no meter, no surge, and no
              &ldquo;we&rsquo;ll quote you on the call&rdquo;.
            </p>
            <div className="mt-7 max-w-2xl">
              <RateTable
                id="wheelchair-pricing"
                heading="Tassy Care WAV"
                note={`${WAV_PARTNER_LINE} You stay in your chair for the whole trip. 20 minutes of on-site wait included.${wavBookAndPayNote() ? ` ${wavBookAndPayNote()}` : ''}`}
                colA="One way"
                colASub="ramp-equipped vehicle"
                colB="There and back"
                colBSub="20 min wait included"
                rows={WAV_ROWS}
                href={CTA_HREF}
                cta="Request a wheelchair ride"
              />
            </div>
            <p className="ink-mute mt-4 max-w-2xl text-sm">
              Longer trips, standing appointments and facility accounts are quoted on
              account &mdash;{' '}
              <Link className="underline" href="/pricing#wheelchair">
                see full pricing
              </Link>
              .
            </p>
          </div>
        </section>
      }
      faqs={[
        {
          q: 'Do I have to transfer out of my wheelchair during the ride?',
          a: 'No. You board and ride in your own chair. If you prefer to transfer to a vehicle seat and stow the chair, that works too — tell dispatch when you request the ride.',
        },
        {
          q: 'Can you transport power wheelchairs in Charlotte?',
          a: 'Yes. When you book, dispatch asks whether your chair is power or manual, plus approximate dimensions and weight, so we can match the ride to a partner vehicle that fits your chair.',
        },
        {
          q: 'Does Tassy own the wheelchair vans?',
          a: 'No. Tassy owns no wheelchair van. Wheelchair rides are run in ramp-equipped vehicles from our partner network: you book and pay through Tassy, and dispatch confirms a partner vehicle that fits your chair before your ride is confirmed.',
        },
        {
          q: 'Can a family member or aide ride along?',
          a: 'Yes — companion riders are welcome in a standard seat. Just mention the companion when you book so we plan the space. There is no special process; the booking works the same way.',
        },
        {
          q: 'Is wheelchair transport the same as an ambulance?',
          a: 'No. An ambulance is for emergencies and stretcher-bound patients needing medical monitoring. Wheelchair transport is a scheduled ride in a ramp-equipped vehicle with a driver who provides courtesy assistance, not medical care — and it costs far less.',
        },
        {
          q: 'How far in advance should I book a wheelchair ride in Charlotte?',
          a: 'At least 4 hours before pickup, and the day before is better so we can line up the right partner vehicle for your chair. Same-day requests are taken only when a partner vehicle is available — call (704) 941-8508 and dispatch will tell you honestly whether we can make your window.',
        },
      ]}
      relatedLinks={[
        { label: 'NEMT in Charlotte', href: '/charlotte/nemt-rides' },
        { label: 'Dialysis transport', href: '/charlotte/dialysis-transport' },
        { label: 'Request for a family member', href: '/charlotte/family-medical-rides' },
        { label: 'NEMT service overview', href: '/nemt' },
        { label: 'Pricing', href: '/pricing' },
        { label: 'Home', href: '/' },
      ]}
    />
  );
}
