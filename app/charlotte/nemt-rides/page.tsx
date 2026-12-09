import Link from 'next/link';
import type { Metadata } from 'next';
import LandingPageShell from '@/components/seo/LandingPageShell';
import { seoRequest } from '@/lib/request-links';
import RateTable, { returnRows } from '@/components/pricing/RateTable';
import { CARE } from '@/lib/quote';
import { SERVICE_AREA } from '@/lib/copy';

export const metadata: Metadata = {
  title: 'NEMT in Charlotte NC — Non-Emergency Medical Transportation',
  description:
    'Non-emergency medical transportation (NEMT) in Charlotte NC: doctor visits, therapy, imaging, dialysis. Private pay, firm price first. Call (704) 941-8508.',
  alternates: { canonical: '/charlotte/nemt-rides' },
  openGraph: { type: 'website', url: '/charlotte/nemt-rides', images: ['/og-image/nemt-rides'] },
};

const CTA_HREF = seoRequest('nemt', { source: 'seo-nemt' });

/** Derived from the Care rate card in lib/quote.ts, never typed: reprice there and this follows. */
const CARE_ROWS = returnRows(CARE);

export default function NemtRidesPage() {
  return (
    <LandingPageShell
      canonicalPath="/charlotte/nemt-rides"
      primaryKeyword="nemt charlotte nc"
      eyebrow="NEMT · Charlotte, North Carolina"
      h1="NEMT in Charlotte, NC — Medical Rides You Can Set Your Watch By"
      heroSubtitle="Non-emergency medical transportation for Charlotte patients and the families who coordinate their care — bookable tonight, on the road tomorrow."
      quickAnswer="NEMT (non-emergency medical transportation) gets you to medical appointments when you can't drive yourself — doctor visits, therapy, imaging, dialysis and other recurring treatments. Tassy Transportation provides ambulatory NEMT, and books wheelchair-accessible NEMT in partner-network vehicles, across Charlotte and Mecklenburg County, with phone dispatch at (704) 941-8508. Rides are private pay. Book at least 4 hours ahead. The price is agreed before we move, and dispatch assigns your driver within 2 hours during business hours."
      ctaText="Request a medical ride"
      ctaHref={CTA_HREF}
      schemaServiceType="Non-Emergency Medical Transportation"
      sections={[
        {
          h2: 'What NEMT actually is — in plain English',
          body: (
            <>
              <p>
                NEMT stands for non-emergency medical transportation. It is not an
                ambulance and it is not a rideshare. It is a scheduled ride, in a
                clean and properly insured vehicle, with a driver who is trained to
                help passengers who are older, recovering, or living with limited
                mobility get from their front door to their appointment — and back.
              </p>
              <p>
                The &ldquo;non-emergency&rdquo; part matters. If someone is having a
                medical emergency, call 911. NEMT is for everything else: the
                cardiology follow-up, the three-times-a-week dialysis session, the
                physical therapy block, the infusion appointment that leaves you too
                tired to drive home.
              </p>
              <p>
                Tassy Transportation is a Charlotte-based, Service-Disabled Veteran-Owned
                Small Business (SDVOSB). Medical transport is not a side business for us — it is the
                core of what we do.
              </p>
            </>
          ),
        },
        {
          h2: 'Who uses NEMT in Charlotte',
          body: (
            <>
              <p>
                Most of our riders fall into a few groups. Seniors who no longer
                drive but still have a full calendar of appointments. Adults
                recovering from surgery whose care team told them not to get behind
                the wheel. Dialysis and infusion patients who need the same ride,
                the same days, every week. And family caregivers — often a daughter
                or son in another city — booking dependable transport for a parent
                in Charlotte, Matthews, or Huntersville.
              </p>
              <p>
                We also work directly with discharge planners and facility
                coordinators at hospitals, skilled nursing facilities, and dialysis
                centers across Mecklenburg County who need a transport partner that
                shows up on time, every time. If that is you, our{' '}
                <Link href="/partners" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  facility partnership page
                </Link>{' '}
                explains how contracting works.
              </p>
            </>
          ),
        },
        {
          h2: 'The appointments we drive to',
          body: (
            <>
              <p>
                NEMT is the catch-all for every medical trip that is not an
                emergency. In practice that means four kinds of ride.
              </p>
              <p>
                <strong>Doctor and specialist appointments.</strong> Primary
                care, cardiology, eye exams, dental work, pre-op visits and
                follow-ups. One way or there and back.
              </p>
              <p>
                <strong>Therapy.</strong> Physical, occupational and speech
                therapy, usually two or three visits a week for a set number
                of weeks. We book the whole run at once.
              </p>
              <p>
                <strong>Imaging and lab work.</strong> MRI, CT, X-ray,
                mammograms and blood draws, where the appointment is short and
                the timing is fixed.
              </p>
              <p>
                <strong>Recurring treatments.</strong>{' '}
                <Link href="/charlotte/dialysis-transport" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  Dialysis
                </Link>
                ,{' '}
                <Link href="/charlotte/chemotherapy-transport" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  infusion and radiation
                </Link>
                , and wound care, on the same days every week. If you were
                sedated for a procedure, you need a different ride: see{' '}
                <Link href="/charlotte/post-surgery-transport" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  post-surgery transport
                </Link>
                .
              </p>
            </>
          ),
        },
        {
          h2: 'Private pay today, and where Medicaid stands',
          body: (
            <>
              <p>
                Tassy Care is private pay. You see a firm price before you
                book, it is agreed before we move, and you pay by card on a
                secure payment page. There is no meter and no surge.
              </p>
              <p>
                We are not a Medicaid or Medicare provider today, so we cannot
                bill either one for your ride. Our NC Medicaid provider
                enrollment is in progress: we submitted the application on
                December 4, 2026, and it is now in the state&rsquo;s screening
                step. Until the state approves it, nothing changes and every
                ride stays private pay. If you have Medicaid
                transportation benefits, your plan arranges those rides through
                its own broker, and that is the number to call for a covered
                trip. If you would rather pay for a ride you can schedule
                yourself, that is what we do.
              </p>
            </>
          ),
        },
        {
          h2: 'Ambulatory and wheelchair-accessible rides',
          body: (
            <>
              <p>
                Ambulatory NEMT is for riders who can walk to and from the vehicle,
                possibly with a cane or a walker and a steady arm to hold. Our
                drivers meet you at the door, not the curb, and they wait to confirm
                you are checked in before leaving.
              </p>
              <p>
                Wheelchair-accessible NEMT is for riders who use a wheelchair
                full-time or can&rsquo;t safely transfer to a standard seat, and
                it is run in ramp-equipped vehicles from our partner network. If
                you are not sure which you need, call us — dispatch will ask a
                few questions and plan the right vehicle.
                You can read more on our{' '}
                <Link href="/charlotte/wheelchair-transport" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  wheelchair transport page
                </Link>
                .
              </p>
            </>
          ),
        },
        {
          h2: 'How booking works',
          body: (
            <>
              <p>
                Request a ride through our two-minute form, or call (704) 941-8508.
                The price is agreed before we move, and dispatch assigns your driver within 2 hours during business hours. Tell us the
                pickup address, the appointment time, and any mobility needs. We
                schedule the pickup so you arrive early, not breathless. For
                recurring trips like dialysis, we set the whole series at once so
                you never have to request it again.
              </p>
              <p>
                Need a ride for a parent or spouse instead of yourself? That works
                too — see{' '}
                <Link href="/charlotte/family-medical-rides" className="underline decoration-[color:var(--gold)] underline-offset-2">
                  booking for a family member
                </Link>
                . You get the confirmation and the driver updates, they get the
                ride.
              </p>
            </>
          ),
        },
        {
          h2: 'Where we drive',
          body: (
            <p>
              We serve {SERVICE_AREA} &mdash; Uptown, South End, University
              City, Steele Creek, Ballantyne. That includes the major
              hospital campuses at Atrium Health Carolinas Medical Center,
              Atrium Health Mercy and Novant Health Presbyterian, and the
              clinics, imaging centers, therapy offices and dialysis centers
              around them. For a trip beyond the county, call (704) 941-8508
              and dispatch will quote it case by case.
            </p>
          ),
        },
      ]}
      beforeFaq={
        <section className="border-b border-line">
          <div className="container-x py-12">
            <h2 className="h-section max-w-2xl">What an NEMT ride costs</h2>
            <p className="ink-soft mt-3 max-w-2xl leading-relaxed">
              Priced by distance, private pay. You get the number before you book and it does
              not move afterwards &mdash; no meter and no surge.
            </p>
            <div className="mt-7 max-w-2xl">
              <RateTable
                id="nemt-pricing"
                heading="Tassy Care"
                note="For riders who walk to the vehicle, with a cane, a walker or a steady arm. Add-ons for early mornings, nights, weekends and holidays are shown before you book."
                colA="One way"
                colASub="door to door"
                colB="There and back"
                colBSub="same day"
                rows={CARE_ROWS}
                href={CTA_HREF}
                cta="Request a medical ride"
              />
            </div>
            <p className="ink-mute mt-4 max-w-2xl text-sm">
              Wheelchair rides, Treatment Day and the ride home after a procedure are priced
              on their own tables &mdash;{' '}
              <Link className="underline" href="/pricing">
                see full pricing
              </Link>
              .
            </p>
          </div>
        </section>
      }
      faqs={[
        {
          q: 'How far in advance do I need to book a NEMT ride in Charlotte?',
          a: 'At least 4 hours before pickup, and the day before is better for routine appointments. For a same-day ride inside that window, call (704) 941-8508 and dispatch will tell you honestly whether we can make it.',
        },
        {
          q: 'Does Tassy Transportation accept Medicaid for NEMT rides?',
          a: 'Not at this time. Tassy Care is private pay: we confirm your price first, then you pay by card through a secure link, or your facility is invoiced under a direct agreement. We are not a Medicaid or Medicare provider today and cannot bill Medicaid yet. Our NC Medicaid provider enrollment is in progress: the application was submitted on December 4, 2026, and is in screening. Call us and we will tell you the price before you commit.',
        },
        {
          q: 'Will the driver help me to the door?',
          a: 'Yes. Door-to-door is our standard, not curb-to-curb. Drivers help with entryways, steps, and getting checked in, and they confirm your return pickup before they leave.',
        },
        {
          q: 'Can I schedule recurring rides for dialysis or therapy?',
          a: 'Yes — recurring scheduling is one of the main reasons patients switch to us. We book the full series (for example, Monday-Wednesday-Friday dialysis) in one call, with the same pickup window each visit.',
        },
        {
          q: 'What areas around Charlotte do you serve?',
          a: `We serve ${SERVICE_AREA}. For trips beyond that range, call us — longer-distance medical transport is quoted case by case.`,
        },
      ]}
      relatedLinks={[
        { label: 'Dialysis transport', href: '/charlotte/dialysis-transport' },
        { label: 'Wheelchair transport', href: '/charlotte/wheelchair-transport' },
        { label: 'Request for a family member', href: '/charlotte/family-medical-rides' },
        { label: 'NEMT service overview', href: '/nemt' },
        { label: 'Pricing', href: '/pricing' },
        { label: 'Home', href: '/' },
      ]}
    />
  );
}
