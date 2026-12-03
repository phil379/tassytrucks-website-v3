import Link from 'next/link';
import type { Metadata } from 'next';
import LandingPageShell from '@/components/seo/LandingPageShell';
import PawIcon from '@/components/seo/PawIcon';
import PagePhoto from '@/components/seo/PagePhoto';
import WinniePortrait from '@/components/seo/WinniePortrait';

export const metadata: Metadata = {
  title: 'Pet Transport in Charlotte NC — Winnie Ride',
  description:
    'Pet transport in Charlotte NC to the vet, groomer, and boarding. Winnie Ride is forming now — join the list. Current rabies vaccination required. Veteran-owned. Call (704) 941-8508.',
  alternates: { canonical: '/charlotte/pet-transport' },
  openGraph: { type: 'website', url: '/charlotte/pet-transport', images: ['/og-image/pet-transport'] },
};

// Winnie Ride is join-list only until its first driver is in place (Phil,
// 2026-11-18 — phased launch): the CTA goes to the list on /winnie,
// not to the booking form.
const CTA_HREF = '/winnie#join-list';

const linkCls = 'underline decoration-[#7C9A5C] underline-offset-2';

export default function PetTransportPage() {
  return (
    <LandingPageShell
      canonicalPath="/charlotte/pet-transport"
      primaryKeyword="pet transport charlotte nc"
      eyebrow="Winnie Ride · Charlotte, North Carolina"
      heroIcon={<PawIcon />}
      accent="sage"
      trustExtras={['Current rabies vaccination required', 'Charlotte-based']}
      afterHero={
        <PagePhoto
          stem="pet-transport-french-bulldog"
          widths={[480, 800, 1125]}
          width={1125}
          height={1406}
          alt="French bulldog resting on a cream pet bed"
          sizes="min(28rem, calc(100vw - 3rem))"
        />
      }
      h1="Pet Transport in Charlotte, NC — Rides Your Dog or Cat Actually Deserves"
      heroSubtitle="Winnie Ride is the door-to-door pet transport Charlotte families are joining the list for — to the vet, the groomer, or boarding — run by a local company you can call, not an app you hope shows up. It opens when its insurance is in force and its first driver is in place."
      quickAnswer="Winnie Ride is the pet transport service being built by Tassy Transportation, a veteran-owned Charlotte company. It is join-list only today: when it opens, dogs and cats will ride door-to-door in climate-controlled vehicles across Charlotte and Mecklenburg County. Current rabies vaccination required (plus DAPP for dogs, FVRCP for cats). Join the list or call (704) 941-8508."
      ctaText="Join the Winnie list"
      ctaHref={CTA_HREF}
      schemaServiceType="Pet Transportation"
      sections={[
        {
          h2: 'What professional pet transport actually is',
          body: (
            <>
              <p>
                Professional pet transport is a scheduled, door-to-door ride for
                your pet — with a driver, a climate-controlled vehicle, and
                a process built around animals instead of bolted onto a people
                service. It is not a rideshare driver who happens to tolerate dogs,
                and it is not asking a neighbor for one more favor. Your dog or cat
                travels secured, comfortable, and accounted for from your front
                door to the destination and back.
              </p>
              <p>
                Who joins the list? Charlotte pet parents who work during clinic hours.
                Families heading out of town at dawn with a dog who still needs to
                get to boarding. Households where the only car leaves at 7 a.m.
                Seniors who no longer drive but whose cat still has a standing
                appointment. If you have ever rearranged an entire workday around
                a twenty-minute vet visit, this service is being built for you.
              </p>
              <p>
                Winnie Ride is operated by Tassy Transportation, a Charlotte-based,
                Service-Disabled Veteran-Owned Small Business (SDVOSB). We are a real transportation
                company — the same standards we hold for
                medical transport will apply to the seat your pet rides in.
              </p>
              <p>
                That matters because most &ldquo;pet taxi&rdquo; options in
                Charlotte are marketplaces: an app matches you with a stranger, and
                nobody owns the outcome. With Winnie Ride, the company you join
                with is the company that will drive your pet. Direct
                relationship, direct accountability.
              </p>
            </>
          ),
        },
        {
          h2: 'Meet Winnie',
          body: (
            <>
              <figure className="text-center">
                <WinniePortrait
                  alt="Winnie, the rescue French bulldog Winnie Ride is named for, resting on a cream pet bed"
                  className="mx-auto w-64 sm:w-80 h-auto rounded-card border border-line"
                />
                <figcaption className="mt-2 text-sm ink-soft">
                  Winnie — the dog behind the name.
                </figcaption>
              </figure>
              <p>
                Winnie is a rescue French bulldog, and she is the reason this
                service has a name.
              </p>
              <p>
                We adopted her during the moving years. The Army took our family
                from place to place, and every new duty station meant starting
                over. Then someone in our family fell into a depression that
                made even ordinary days heavy. Winnie did what dogs somehow know
                how to do — she stayed close. She was a reason to get up, get
                outside, and keep going on the days when that was not easy. She
                helped carry our family through some of the toughest times we
                have known, as a family and one person at a time.
              </p>
              <p>
                So when we built a pet transport service, there was never a
                question about what to call it. This is her legacy. Every pet
                who will ride with us is somebody&rsquo;s Winnie — the one who shows
                up for them every day. We will drive them like it.
              </p>
            </>
          ),
        },
        {
          h2: 'What makes Winnie Ride different',
          body: (
            <>
              <p>
                Every Winnie Ride trip — every single one — will include the same
                non-negotiables:
              </p>
              <p>
                <strong>Current rabies vaccination required.</strong> Plus DAPP for
                dogs and FVRCP for cats — the core vaccines recommended by the{' '}
                <a
                  href="https://www.avma.org/resources-tools/pet-owners/petcare/vaccinations"
                  className={linkCls}
                >
                  American Veterinary Medical Association
                </a>
                . The pet&rsquo;s owner will confirm rabies status when booking. It
                protects your pet, every other pet in our vehicles, and our
                drivers.
              </p>
              <p>
                <strong>Climate-controlled vehicles.</strong> Every vehicle will be
                climate-controlled — Charlotte summers are not a place for
                guesswork.
              </p>
            </>
          ),
        },
        {
          h2: 'One service, every trip your pet takes',
          body: (
            <>
              <p>
                Think of this page as the front door. Depending on the trip your
                pet needs, we are building a dedicated service — and a dedicated page that
                explains exactly how it will work:
              </p>
              <p>
                <strong>Vet appointments.</strong> You are at work, the clinic
                closes at 5, and your dog needs to be seen. Our{' '}
                <Link href="/charlotte/vet-appointment-rides" className={linkCls}>
                  rides to the vet
                </Link>{' '}
                will handle pickup, drop-off, clinic coordination, and the trip home —
                without you burning PTO.
              </p>
              <p>
                <strong>After surgery.</strong> A pet coming out of anesthesia
                needs a quiet, careful ride home — and that is a trip Winnie Ride
                will not take. Our{' '}
                <Link href="/charlotte/post-surgery-pet-transport" className={linkCls}>
                  post-surgery pet transport
                </Link>{' '}
                page explains why, honestly.
              </p>
              <p>
                <strong>Boarding and daycare.</strong> Heading to the airport at 6
                a.m.? Our{' '}
                <Link href="/charlotte/pet-boarding-transport" className={linkCls}>
                  pet boarding transport
                </Link>{' '}
                will get your dog or cat checked in — and picked up when you land.
              </p>
              <p>
                <strong>Anxious riders.</strong> Some pets shake the moment the
                carrier comes out. Our{' '}
                <Link href="/charlotte/calm-pet-transport" className={linkCls}>
                  calm pet transport
                </Link>{' '}
                approach is built to slow everything down for pets who need a gentler trip.
              </p>
              <p>
                <strong>Grooming day.</strong> With{' '}
                <Link href="/charlotte/dog-grooming-pickup" className={linkCls}>
                  dog grooming pickup
                </Link>
                , your dog will go out scruffy and come home fresh while you get on
                with your day.
              </p>
            </>
          ),
        },
        {
          h2: 'For Charlotte veterinary clinics and pet businesses',
          body: (
            <>
              <p>
                If you run a veterinary practice, you already know the no-show
                math: the client who could not leave work is the appointment that
                did not happen. Run a veterinary clinic, groomer or boarding
                facility in Charlotte? Talk to us about a partner program.
              </p>
              <p>
                Our{' '}
                <Link href="/partners/veterinary" className={linkCls}>
                  veterinary partner program
                </Link>{' '}
                covers how referrals, scheduling, and coordination will work for
                practices, groomers, and boarding facilities. One conversation now, and
                your clients will have a transport option you can vouch for when the service opens.
              </p>
            </>
          ),
        },
        {
          h2: 'Where we will drive, and how the list works',
          body: (
            <>
              <p>
                We are based in Charlotte and will cover all of Mecklenburg County. If your vet is on one side of the county and your home is on the other, that is the normal run Winnie Ride is being built for.
              </p>
              <p>
                Joining the list takes about two minutes online, or call (704) 941-8508.
                Joining is not a booking: it does not charge you, reserve a ride, or
                promise a start date — we will contact you when Winnie Ride opens.
                Have your pet&rsquo;s vaccine records handy for when booking opens;
                after that, we will keep them on file.
              </p>
              <p>
                If your pet will ride regularly — weekly grooming, recurring vet
                visits, daycare — the{' '}
                <Link href="/winnie" className={linkCls}>
                  Winnie Monthly discount
                </Link>{' '}
                takes 10% off at four trips a month and 15% off at eight.
              </p>
              <p>
                One more thing worth saying plainly: you will never be guessing
                who has your pet. Every Winnie Ride trip will have a driver who answers
                to our dispatch — not an algorithm — a person accountable for it,
                and a Charlotte phone number behind it.
              </p>
            </>
          ),
        },
      ]}
      faqs={[
        {
          q: 'When does Winnie Ride start?',
          a: 'Winnie Ride opens when its insurance is in force and its first driver is in place. Join the list and we will contact you when it opens — joining does not promise a start date. Once rides open, routine trips will need a minimum of four hours\' notice.',
        },
        {
          q: 'What vaccines does my pet need to ride?',
          a: 'Current rabies vaccination required (plus DAPP for dogs, FVRCP for cats). The pet\'s owner will confirm rabies status when booking.',
        },
        {
          q: 'How do I know my pet is safe during the ride?',
          a: 'Every vehicle will be climate-controlled, and the company you join with is the company that will drive your pet.',
        },
        {
          q: 'Is Winnie Ride an app or a marketplace?',
          a: 'Neither. Winnie Ride is operated directly by Tassy Transportation, a veteran-owned Charlotte transportation company. The company you join with is the company that will drive your pet — no third-party matching.',
        },
        {
          q: 'What areas around Charlotte do you cover?',
          a: 'All of Charlotte and Mecklenburg County. When service opens, trips beyond that range will be quoted case by case — call us to talk it through.',
        },
      ]}
      relatedLinks={[
        { label: 'Rides to the vet', href: '/charlotte/vet-appointment-rides' },
        { label: 'Post-surgery pet transport', href: '/charlotte/post-surgery-pet-transport' },
        { label: 'Pet boarding transport', href: '/charlotte/pet-boarding-transport' },
        { label: 'Calm pet transport', href: '/charlotte/calm-pet-transport' },
        { label: 'Dog grooming pickup', href: '/charlotte/dog-grooming-pickup' },
        { label: 'Veterinary partners', href: '/partners/veterinary' },
        { label: 'Winnie Ride overview', href: '/winnie' },
      ]}
    />
  );
}
