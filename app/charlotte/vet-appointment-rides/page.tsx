import Link from 'next/link';
import type { Metadata } from 'next';
import LandingPageShell from '@/components/seo/LandingPageShell';
import PawIcon from '@/components/seo/PawIcon';

export const metadata: Metadata = {
  title: 'Rides to the Vet in Charlotte — Winnie Ride',
  description:
    'Stuck at work during clinic hours? Winnie Ride is forming now — join the list for rides to the vet in Charlotte NC. Call (704) 941-8508.',
  alternates: { canonical: '/charlotte/vet-appointment-rides' },
  openGraph: { type: 'website', url: '/charlotte/vet-appointment-rides', images: ['/og-image/vet-appointment-rides'] },
};

// Winnie Ride is join-list only until its first driver is in place (Phil,
// 2026-11-18 — phased launch): the CTA goes to the list on /winnie,
// not to the booking form.
const CTA_HREF = '/winnie#join-list';

const linkCls = 'underline decoration-[#7C9A5C] underline-offset-2';

export default function VetAppointmentRidesPage() {
  return (
    <LandingPageShell
      canonicalPath="/charlotte/vet-appointment-rides"
      primaryKeyword="rides to the vet charlotte"
      eyebrow="Winnie Ride · Charlotte, North Carolina"
      heroIcon={<PawIcon />}
      accent="sage"
      trustExtras={['Current rabies vaccination required', 'Charlotte-based']}
      h1="Rides to the Vet in Charlotte — Pet Transport for Appointments You Can't Make"
      heroSubtitle="Your clinic closes at 5 and your job doesn't — Winnie Ride is being built to pick up your pet, handle the appointment trip, and bring them home while you stay at work. Join the list to be first when it opens."
      quickAnswer="Winnie Ride is join-list only today. When it opens, it will run scheduled rides to the vet across Charlotte and Mecklenburg County for owners who can't leave work — pickup at home, drop-off at the clinic, and the ride home after. Current rabies vaccination required (plus DAPP for dogs, FVRCP for cats). Join the list or call (704) 941-8508."
      ctaText="Join the Winnie list"
      ctaHref={CTA_HREF}
      schemaServiceType="Pet Transportation"
      sections={[
        {
          h2: 'The 3 p.m. vet appointment problem',
          body: (
            <>
              <p>
                Most veterinary clinics in Charlotte run on business hours. So does
                your job. When the only open slot is Tuesday at 3 p.m., you are
                left choosing between burning a half day of PTO, pushing the
                appointment another two weeks, or asking someone for a favor they
                can&rsquo;t really spare. Meanwhile your dog is still due for his
                annual exam, or your cat is still overdue for her booster shots.
              </p>
              <p>
                And rescheduling has a cost beyond the calendar. A skipped checkup
                becomes a problem found late instead of early. An overdue vaccine
                becomes a boarding
                facility turning your dog away the week you travel. Getting your
                pet seen on time is not a luxury — it is the cheapest version of
                the problem.
              </p>
              <p>
                Winnie Ride is being built for exactly this gap. When it opens, we will pick up your pet from
                home, get them to the clinic on time, and bring them home after —
                you never leave your desk. It is{' '}
                <Link href="/charlotte/pet-transport" className={linkCls}>
                  professional pet transport
                </Link>{' '}
                from Tassy Transportation, a veteran-owned, Charlotte-based company — not a stranger from an app with a
                towel on the back seat.
              </p>
            </>
          ),
        },
        {
          h2: 'What a vet ride will look like, start to finish',
          body: (
            <>
              <p>
                <strong>You will request.</strong> When booking opens, requesting will take about two minutes online, or by phone at
                (704) 941-8508. You will tell us the pickup address,
                the clinic, and the appointment time. Routine rides will need a minimum
                of four hours&rsquo; lead time; more notice will make your preferred
                window easier to hold.
              </p>
              <p>
                <strong>Before the ride.</strong> The pet&rsquo;s owner will confirm rabies
                status when booking, so everything is settled before a wheel
                turns. We will coordinate with your
                clinic on drop-off and pickup timing so your pet is not sitting in
                a lobby longer than necessary.
              </p>
              <p>
                <strong>Pickup.</strong> Your driver will secure your dog or cat in a
                climate-controlled vehicle.
              </p>
              <p>
                <strong>Appointment and the ride home.</strong> We will deliver your pet
                to the clinic, stay reachable while they are seen, and bring them
                home when the visit wraps. You get your evening back, and your pet
                got seen this week instead of next month.
              </p>
            </>
          ),
        },
        {
          h2: 'Current rabies vaccination required',
          body: (
            <>
              <p>
                Current rabies vaccination will be required for every pet that rides
                with us, plus DAPP for dogs and FVRCP for cats. These are the core
                vaccines recommended by the{' '}
                <a
                  href="https://www.avma.org/resources-tools/pet-owners/petcare/vaccinations"
                  className={linkCls}
                >
                  American Veterinary Medical Association
                </a>
                , and they protect your pet and every other pet who shares our
                vehicles. The pet&rsquo;s owner will confirm rabies status when
                booking.
              </p>
              <p>
                Keep your pet&rsquo;s records handy for when booking opens. If your pet
                is overdue, that is worth knowing anyway — and conveniently, you
                already have a ride to the vet coming.
              </p>
            </>
          ),
        },
        {
          h2: 'Not just routine checkups',
          body: (
            <>
              <p>
                Annual exams and vaccine boosters are the bread and butter, but vet
                trips come in more flavors than that. If your dog or cat is coming
                home after a procedure, that is a trip Winnie Ride will not take — our{' '}
                <Link href="/charlotte/post-surgery-pet-transport" className={linkCls}>
                  post-surgery pet transport
                </Link>{' '}
                page explains why, honestly — we have no sedated-pet handling protocol, and the pet-care coverage planned for Winnie's opening excludes sickness and illness. If your pet panics
                at the sight of a carrier, our{' '}
                <Link href="/charlotte/calm-pet-transport" className={linkCls}>
                  calm pet transport
                </Link>{' '}
                approach is built to slow the whole trip down for them.
              </p>
              <p>
                Veterinary clinics: if no-shows from transportation problems are
                eating your schedule, our{' '}
                <Link href="/partners/veterinary" className={linkCls}>
                  veterinary partner program
                </Link>{' '}
                will give your front desk a transport option to recommend by name when the service opens.
              </p>
            </>
          ),
        },
        {
          h2: 'Where we will drive',
          body: (
            <>
              <p>
                Winnie Ride will cover all of Charlotte and Mecklenburg County. Home on one side of the county, clinic on the other?
                Cross-town vet runs are most of what the service is being built for. If your clinic is
                farther out, trips will be quoted case by case.
              </p>
              <p>
                If your pet has a standing rhythm of vet visits, grooming, or
                daycare, the{' '}
                <Link href="/winnie" className={linkCls}>
                  Winnie Monthly discount
                </Link>{' '}
                takes 10% off at four trips a month and 15% off at eight.
              </p>
              <p>
                Joining the list takes about two minutes: your pet, your clinic, and the
                rhythm of visits you expect. Call (704) 941-8508 to talk it through —
                we will contact you when Winnie Ride opens.
              </p>
            </>
          ),
        },
      ]}
      faqs={[
        {
          q: 'Can you take my pet to the vet while I am at work?',
          a: 'That is the core of the service Winnie Ride is being built for. When it opens, we will pick up your dog or cat from home, deliver them to the clinic, coordinate timing with the front desk, and bring them home after the appointment. Join the list to be first in line.',
        },
        {
          q: 'How much notice will a vet ride need?',
          a: 'A minimum of four hours for routine rides, once booking opens. Joining the list today is how you hold your place for the first routes.',
        },
        {
          q: 'Does my pet need vaccines to ride?',
          a: 'Current rabies vaccination required (plus DAPP for dogs, FVRCP for cats). The pet\'s owner will confirm rabies status when booking.',
        },
        {
          q: 'Who is actually driving my pet?',
          a: 'A Tassy Transportation driver, in a climate-controlled company vehicle. We are not a marketplace — the company you join with is the company that will drive.',
        },
        {
          q: 'What if the vet keeps my pet longer than expected?',
          a: 'Appointments run long — the service is being designed for it. Dispatch will stay in contact with you and coordinate the return pickup around when your pet is actually ready, not a guess made that morning.',
        },
      ]}
      relatedLinks={[
        { label: 'Pet transport in Charlotte', href: '/charlotte/pet-transport' },
        { label: 'Post-surgery pet transport', href: '/charlotte/post-surgery-pet-transport' },
        { label: 'Calm pet transport', href: '/charlotte/calm-pet-transport' },
        { label: 'Veterinary partners', href: '/partners/veterinary' },
        { label: 'Winnie Ride overview', href: '/winnie' },
        { label: 'Home', href: '/' },
      ]}
    />
  );
}
