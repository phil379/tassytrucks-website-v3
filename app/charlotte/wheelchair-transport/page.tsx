import Link from 'next/link';
import type { Metadata } from 'next';
import LandingPageShell from '@/components/seo/LandingPageShell';
import RateTable, { returnRows } from '@/components/pricing/RateTable';
import WheelchairWaitlistForm from '@/components/wheelchair/WheelchairWaitlistForm';
import { CARE_WAV } from '@/lib/quote';
import { WAV_PARTNER_LINE } from '@/lib/wav';
import {
  WHEELCHAIR_NOT_A_BOOKING,
  WHEELCHAIR_OFFER_FULL_LINE,
  WHEELCHAIR_OFFER_LINE,
  WHEELCHAIR_OFFER_TERMS,
  foundingOfferOpen,
} from '@/lib/wheelchair-waitlist';
import { SERVICE_AREA } from '@/lib/copy';

export const metadata: Metadata = {
  title: 'Wheelchair Transportation in Charlotte NC',
  description:
    'Wheelchair transportation in Charlotte NC is not open yet. Join the list: partner-network ramp vehicles, manual and power chairs. (704) 941-8508.',
  alternates: { canonical: '/charlotte/wheelchair-transport' },
  openGraph: { type: 'website', url: '/charlotte/wheelchair-transport', images: ['/og-image/wheelchair-transport'] },
};

export const revalidate = 300;

const CTA_HREF = '#join-list';

/**
 * The price, on the page the rider actually lands on. Derived from CARE_WAV, never typed: reprice
 * in lib/quote.ts and this page follows with /pricing on the next build.
 */
const WAV_ROWS = returnRows(CARE_WAV);

export default async function WheelchairTransportPage() {
  // The founding offer renders only while a place may still be open. The
  // count fails safe to "taken" (lib/wheelchair-waitlist.ts), so this page
  // can never promise a founding place that is already gone.
  const offerOpen = await foundingOfferOpen();
  const offerLine = offerOpen ? WHEELCHAIR_OFFER_LINE : WHEELCHAIR_OFFER_FULL_LINE;

  return (
    <LandingPageShell
      canonicalPath="/charlotte/wheelchair-transport"
      primaryKeyword="wheelchair transport charlotte nc"
      eyebrow="Wheelchair Transport · Charlotte, North Carolina"
      h1="Wheelchair Transport in Charlotte, NC — Accessible Rides, Door Through Door"
      heroSubtitle="Not open yet. Join the list and we will contact you first when wheelchair rides start, in ramp-equipped vehicles from our partner network."
      quickAnswer={`Wheelchair transportation is a scheduled ride in a ramp-equipped vehicle, for riders who travel in their wheelchair. Tassy Transportation is not taking wheelchair rides yet. Tassy owns no wheelchair van: when the service opens, every wheelchair ride will be run by a partner in our partner network, across Charlotte and Mecklenburg County. You can join the list today. ${offerLine} Joining the list is not a booking.`}
      ctaText="Join the wheelchair list"
      ctaHref={CTA_HREF}
      schemaServiceType="Wheelchair Accessible Transportation"
      afterHero={
        <section className="bg-surface border-b border-line" data-testid="wheelchair-not-open">
          <div className="container-x py-12">
            <h2 className="h-section max-w-2xl">Wheelchair rides are not open yet</h2>
            <p className="ink-soft mt-3 max-w-2xl leading-relaxed">
              We are not taking wheelchair bookings today, and we have no opening date to give
              you. Join the list and we will contact you first. {offerLine}{' '}
              {WHEELCHAIR_NOT_A_BOOKING} Can the rider walk to the vehicle with a cane, a
              walker or a steady arm? That ride is{' '}
              <Link href="/request?service=care" className="underline decoration-[color:var(--gold)] underline-offset-2">
                open today
              </Link>
              .
            </p>
          </div>
        </section>
      }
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
                Tassy owns no wheelchair van. When the service opens, the
                vehicle that comes to your door will belong to a partner, and
                dispatch will confirm one that fits your chair before any
                ride is confirmed.
                Tassy Transportation books these rides as a core part
                of our{' '}
                <Link href="/nemt" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  non-emergency medical transportation
                </Link>{' '}
                service. We are a Charlotte-based, Service-Disabled
                Veteran-Owned Small Business (SDVOSB), with a dispatch line at (704) 941-8508.
              </p>
            </>
          ),
        },
        {
          h2: 'Door-through-door, not curb-to-curb',
          body: (
            <>
              <p>
                This is how a wheelchair ride will work when the service
                opens. Plenty of transport companies stop at the curb. We do
                not. Our drivers come to your door, help with thresholds,
                ramps, and tight entryways, and see you through the
                destination&rsquo;s front door — to the check-in desk, not the
                parking lot. On the return trip, the driver confirms the
                pickup point before leaving, so you are not waiting outside
                wondering.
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
                Joining for a parent or spouse who uses a wheelchair? You can
                join the list on their behalf.
              </p>
            </>
          ),
        },
        {
          h2: 'Wheelchair van vs. ambulance vs. rideshare',
          body: (
            <>
              <p>
                This is how a wheelchair ride will work when the service
                opens. Families often ask which service they actually need, so
                here is the honest breakdown. An ambulance is for emergencies
                and for patients who must travel on a stretcher with medical
                monitoring — it is the right call when a clinician says it is,
                and it is priced accordingly. A rideshare is fine for an
                ambulatory rider in a hurry, but standard rideshare vehicles
                cannot secure a wheelchair, and the driver is not expected to
                assist.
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
                This is how a wheelchair ride will work when the service
                opens. Not every wheelchair fits every vehicle, and finding
                that out at the curb is the worst possible time. So when the
                service opens, dispatch will ask the type of chair — power or
                manual — and its rough dimensions and weight, before any ride
                is confirmed. Power chairs are heavier and often wider, which
                determines which partner vehicle can be booked. Manual chairs
                are simpler, but we still confirm, because planning the right
                vehicle is the whole point of asking.
              </p>
              <p>
                Companion riders are welcome at no drama and no surprise.
                A spouse, an adult child, or an aide can ride along in a
                standard seat — just mention it when the service opens and you
                book, so we plan the space. Many of our riders never travel
                alone, and it works exactly the same way.
              </p>
            </>
          ),
        },
        {
          h2: 'Where we drive in and around Charlotte',
          body: (
            <p>
              This is how a wheelchair ride will work when the service opens.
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
        <>
          <section className="border-b border-line">
            <div className="container-x py-12">
              <h2 className="h-section max-w-2xl">What a wheelchair ride will cost when it opens</h2>
              <p className="ink-soft mt-3 max-w-2xl leading-relaxed">
                Priced by distance, like every other Tassy line. You get the number before you
                book and it does not move afterwards &mdash; no meter, no surge, and no
                &ldquo;we&rsquo;ll quote you on the call&rdquo;.
              </p>
              <div className="mt-7 max-w-2xl">
                <RateTable
                  id="wheelchair-pricing"
                  heading="Tassy Care WAV"
                  note={`${WAV_PARTNER_LINE} These are the published prices for when the service opens. You stay in your chair for the whole trip.`}
                  colA="One way"
                  colASub="ramp-equipped vehicle"
                  colB="There and back"
                  colBSub="20 min wait included"
                  rows={WAV_ROWS}
                  href={CTA_HREF}
                  cta="Join the list"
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

          {/* JOIN LIST — the waitlist form, framed as registering interest */}
          <section id="join-list" className="bg-surface border-t border-line">
            <div className="container-x py-16">
              <div className="mx-auto max-w-2xl">
                <div className="eyebrow text-center">Join the list</div>
                <h2 className="h-section mt-3 text-center">Join the wheelchair list</h2>
                <p className="mt-3 text-center text-sm ink-mute leading-relaxed">{offerLine}</p>
                <p className="mt-2 text-center text-xs ink-mute leading-relaxed">
                  {WHEELCHAIR_OFFER_TERMS}
                </p>
                <div className="mt-10">
                  <WheelchairWaitlistForm />
                </div>
              </div>
            </div>
          </section>
        </>
      }
      faqs={[
        {
          q: 'Do I have to transfer out of my wheelchair during the ride?',
          a: 'No. You board and ride in your own chair. If you prefer to transfer to a vehicle seat and stow the chair, that works too — tell us when the service opens and you book.',
        },
        {
          q: 'Can you transport power wheelchairs in Charlotte?',
          a: 'Yes, when the service opens. The join form asks whether the chair is manual or power so we can plan for partner vehicles that fit.',
        },
        {
          q: 'Does Tassy own the wheelchair vans?',
          a: 'No. Tassy owns no wheelchair van. When the service opens, wheelchair rides will be run in ramp-equipped vehicles from our partner network, booked and paid through Tassy.',
        },
        {
          q: 'Can a family member or aide ride along?',
          a: 'Yes. When the service opens, a companion rides in a standard seat.',
        },
        {
          q: 'Is wheelchair transport the same as an ambulance?',
          a: 'No. An ambulance is for emergencies and stretcher-bound patients needing medical monitoring. Wheelchair transport is a scheduled ride in a ramp-equipped vehicle with a driver who provides courtesy assistance, not medical care — and it costs far less.',
        },
        {
          q: 'When will wheelchair rides open in Charlotte?',
          a: 'We do not have a date to give you, and we will not guess. Join the list and we will contact you first when the service opens.',
        },
        {
          q: 'What do the first 10 people on the list get?',
          a: `${offerLine} ${WHEELCHAIR_OFFER_TERMS}`,
        },
        {
          q: 'Is joining the list a booking?',
          a: 'No. It does not reserve a ride, a price or a date. It tells us you are waiting and how to reach you.',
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
