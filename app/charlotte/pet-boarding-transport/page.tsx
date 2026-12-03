import Link from 'next/link';
import type { Metadata } from 'next';
import LandingPageShell from '@/components/seo/LandingPageShell';
import PawIcon from '@/components/seo/PawIcon';

export const metadata: Metadata = {
  title: 'Pet Boarding Pickup & Drop-Off in Charlotte NC',
  description:
    'Pet boarding pickup service in Charlotte NC — the runs Winnie Ride is forming for when it opens. Join the list. Call (704) 941-8508.',
  alternates: { canonical: '/charlotte/pet-boarding-transport' },
  openGraph: { type: 'website', url: '/charlotte/pet-boarding-transport', images: ['/og-image/pet-boarding-transport'] },
};

// Winnie Ride is join-list only until its first driver is in place (Phil,
// 2026-11-18 — phased launch): the CTA goes to the list on /winnie,
// not to the booking form.
const CTA_HREF = '/winnie#join-list';

const linkCls = 'underline decoration-[#7C9A5C] underline-offset-2';

export default function PetBoardingTransportPage() {
  return (
    <LandingPageShell
      canonicalPath="/charlotte/pet-boarding-transport"
      primaryKeyword="pet boarding pickup service"
      eyebrow="Winnie Ride · Charlotte, North Carolina"
      heroIcon={<PawIcon />}
      accent="sage"
      trustExtras={['Current rabies vaccination required', 'Charlotte-based']}
      h1="Pet Boarding Pickup & Drop-Off in Charlotte — Kennel Runs Scheduled Around Your Flights"
      heroSubtitle="When Winnie Ride opens, we will take your dog or cat to the boarding facility before you fly and bring them home when you land — no favors to ask, no second car to coordinate. Join the list to be first in line."
      quickAnswer="Winnie Ride by Tassy Transportation is a pet boarding pickup service being formed for Charlotte and Mecklenburg County — join-list only today. When it opens, it will handle home-to-kennel drop-offs, boarding-to-home returns, and daily daycare runs, scheduled around your travel. Current rabies vaccination required (plus DAPP for dogs, FVRCP for cats). Join the list or call (704) 941-8508."
      ctaText="Join the Winnie list"
      ctaHref={CTA_HREF}
      schemaServiceType="Pet Transportation"
      sections={[
        {
          h2: 'The kennel run nobody can cover',
          body: (
            <>
              <p>
                The trip is booked, the boarding reservation is confirmed, and
                then the math stops working: your flight leaves at 7 a.m. and the
                kennel opens at 8. Or you land at 11 p.m. Tuesday and pickup hours
                end at 6. So you start texting neighbors, bargaining with
                coworkers, or paying for two extra nights of boarding just to
                cover the gap.
              </p>
              <p>
                Winnie Ride is being built to close that gap. We&rsquo;re the pet-transport
                division of Tassy Transportation — a Charlotte-based, Service-Disabled
                Veteran-Owned Small Business (SDVOSB) — and boarding runs are one of the
                trips the first routes are forming around. When service opens, your dog
                gets to the facility on time, you
                make your flight, and nobody owes anybody a favor. For the full
                picture of what Winnie Ride will drive, start with our{' '}
                <Link href="/charlotte/pet-transport" className={linkCls}>
                  Charlotte pet transport page
                </Link>
                .
              </p>
            </>
          ),
        },
        {
          h2: 'Home to kennel, kennel to home — built around your itinerary',
          body: (
            <>
              <p>
                Both directions will work the same way. For drop-offs, we will pick your pet
                up at home, secure them in a carrier in a climate-controlled
                vehicle, and deliver them to the boarding facility during its
                check-in window. For returns, we will collect your
                pet when the facility releases them and have them home waiting for
                you, or arriving right after you do.
              </p>
              <p>
                Give us your flight times when you join and we will schedule around them, not
                the other way around. The same service will work for daycare: a
                standing morning drop-off and evening pickup during a heavy work
                stretch, with the Winnie Monthly discount (10% off at four trips a month and 15% off at eight) for families who run these trips regularly. And if your traveling pet also needs a
                bath before you get back, our{' '}
                <Link href="/charlotte/dog-grooming-pickup" className={linkCls}>
                  dog grooming pickup service
                </Link>{' '}
                is being built on the same model.
              </p>
            </>
          ),
        },
        {
          h2: 'How we keep boarding transport safe',
          body: (
            <>
              <p>
                Boarding facilities require current vaccine records at check-in —
                and so do we. Current rabies vaccination is required (plus DAPP
                for dogs, FVRCP for cats), and the pet&rsquo;s owner will confirm
                rabies status when booking.
              </p>
              <p>
                Pets will ride secured in carriers, in climate-controlled vehicles,
                direct to the facility with no pooled stops. Winnie Ride is a
                direct relationship with one Charlotte company, not a marketplace
                listing — and rides for nervous travelers are covered on our{' '}
                <Link href="/charlotte/vet-appointment-rides" className={linkCls}>
                  vet appointment rides page
                </Link>{' '}
                too, if your trip includes a pre-boarding checkup.
              </p>
            </>
          ),
        },
        {
          h2: 'For boarding facilities and kennels: let us drive your clients',
          body: (
            <>
              <p>
                If you run a boarding facility, kennel, or daycare in the
                Charlotte area, transport is probably your most common
                no-show reason: the client who can&rsquo;t make your pickup
                window, the reservation that cancels because nobody could do the
                drive. A referral relationship with Winnie Ride is meant to fix that — you
                recommend us, we will get your clients&rsquo; pets to your door, and
                your occupancy stops depending on their schedules.
              </p>
              <p>
                Partner facilities will get access to our facility portal with weekly
                invoicing, so transport arranged on a client&rsquo;s behalf is
                billed cleanly instead of handled ride by ride. Start at our{' '}
                <Link href="/partners/veterinary" className={linkCls}>
                  partnership page
                </Link>{' '}
                or email{' '}
                <a href="mailto:book@tassytrucks.com" className={linkCls}>
                  book@tassytrucks.com
                </a>{' '}
                and we&rsquo;ll set up a conversation.
              </p>
            </>
          ),
        },
        {
          h2: 'Joining the list, and service area',
          body: (
            <p>
              Join the list in about two minutes or call (704) 941-8508. Joining is
              not a booking — it does not charge you, reserve a ride, or promise a
              start date. Boarding runs will be booked as soon as your travel is
              confirmed so your preferred windows are locked in. We will cover all
              of Charlotte and Mecklenburg County — and if your kennel sits just
              beyond that, longer trips will be quoted case by case. For
              everything else Winnie Ride is forming, see the{' '}
              <Link href="/winnie" className={linkCls}>
                Winnie Ride overview
              </Link>
              .
            </p>
          ),
        },
      ]}
      faqs={[
        {
          q: 'Can you pick up my dog from boarding while I am still traveling?',
          a: 'That is one of the first trips Winnie Ride is forming for. When service opens, with your authorization we will coordinate the release with the facility and bring your dog home — to you, or to a trusted adult you authorize to receive them.',
        },
        {
          q: 'What if my flight is delayed and the pickup time changes?',
          a: 'Call (704) 941-8508 and the window will move with you. Boarding runs will be scheduled around flights, so a shifted arrival is a normal adjustment, not a problem.',
        },
        {
          q: 'What vaccines does my pet need for boarding transport?',
          a: 'Current rabies vaccination required (plus DAPP for dogs, FVRCP for cats). The pet\'s owner will confirm rabies status when booking. Boarding facilities require the same records at check-in, so have them ready.',
        },
        {
          q: 'Can you do recurring daycare drop-offs and pickups?',
          a: 'Yes — standing daycare runs are part of the plan: same windows, same driver approach, every time — and families who use pet transport regularly get 10% off at four trips a month and 15% off at eight through Winnie Monthly.',
        },
        {
          q: 'How do boarding facilities partner with Winnie Ride?',
          a: 'It will be a referral relationship: you recommend us to clients who need transport, and partner facilities will get access to our facility portal with weekly invoicing. Start at our veterinary partnership page or email book@tassytrucks.com.',
        },
      ]}
      relatedLinks={[
        { label: 'Pet transport in Charlotte', href: '/charlotte/pet-transport' },
        { label: 'Dog grooming pickup', href: '/charlotte/dog-grooming-pickup' },
        { label: 'Vet appointment rides', href: '/charlotte/vet-appointment-rides' },
        { label: 'Winnie Ride overview', href: '/winnie' },
        { label: 'Facility partnerships', href: '/partners/veterinary' },
        { label: 'Home', href: '/' },
      ]}
    />
  );
}
