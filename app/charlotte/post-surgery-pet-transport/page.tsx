import Link from 'next/link';
import type { Metadata } from 'next';
import LandingPageShell from '@/components/seo/LandingPageShell';
import PawIcon from '@/components/seo/PawIcon';

export const metadata: Metadata = {
  title: 'Post-Surgery Pet Transport Charlotte — Winnie Ride',
  description:
    'Post-surgery pet pickup in Charlotte NC — Winnie Ride’s honest answer: we will not carry sedated or post-surgery pets. Join the list. Call (704) 941-8508.',
  alternates: { canonical: '/charlotte/post-surgery-pet-transport' },
  openGraph: { type: 'website', url: '/charlotte/post-surgery-pet-transport', images: ['/og-image/post-surgery-pet-transport'] },
};

// Winnie Ride is join-list only until its insurance is in force and its
// first driver is in place: the CTA goes to the list on /winnie, not to
// the booking form. And post-surgery pets are not a trip Winnie will sell
// at all — the pet-care coverage planned for Winnie's opening excludes
// sickness and illness, and there is no
// sedated-pet handling protocol. This page says so, plainly (Dec 3, 2026).
const CTA_HREF = '/winnie#join-list';

const linkCls = 'underline decoration-[#7C9A5C] underline-offset-2';

export default function PostSurgeryPetTransportPage() {
  return (
    <LandingPageShell
      canonicalPath="/charlotte/post-surgery-pet-transport"
      primaryKeyword="dog pickup after surgery"
      eyebrow="Winnie Ride · Charlotte, North Carolina"
      heroIcon={<PawIcon />}
      accent="sage"
      trustExtras={['Current rabies vaccination required', 'Charlotte-based']}
      h1="Post-Surgery Pet Transport in Charlotte — The Honest Answer First"
      heroSubtitle="Winnie Ride is not open yet — and when it opens, it will not carry sedated or post-surgery pets. Here is why, what to ask your clinic instead, and the trips the list is forming for."
      quickAnswer="Winnie Ride by Tassy Transportation is join-list only today: it opens when its insurance is in force and its first driver is in place. One limit will not change when it opens — Winnie Ride will not carry a pet home from surgery. We have no sedated-pet handling protocol, and the pet-care coverage planned for Winnie's opening excludes sickness and illness, so a post-op pickup is not a trip we will sell. Join the list for the healthy-pet trips we are forming — routine vet visits, grooming, boarding and daycare runs — or call (704) 941-8508."
      ctaText="Join the Winnie list"
      ctaHref={CTA_HREF}
      schemaServiceType="Pet Transportation"
      sections={[
        {
          h2: 'Driving home with a sedated pet is a two-person job',
          body: (
            <>
              <p>
                Here is the moment this page exists for: your dog just had a spay,
                neuter, or dental, the clinic calls to say she&rsquo;s ready, and
                she&rsquo;s still groggy from sedation. You&rsquo;re supposed to
                drive, watch the road, and keep an eye on a wobbly, disoriented pet
                — all at once, alone. Most vets will tell you the same thing:
                that&rsquo;s not a safe setup for you or for her.
              </p>
              <p>
                It is exactly the trip people ask Winnie Ride about — and the
                honest answer is that we will not take it. Winnie Ride is the
                pet-transport division of Tassy Transportation, a Charlotte-based,
                Service-Disabled Veteran-Owned Small Business (SDVOSB). The pet-care
                coverage planned for Winnie's opening excludes sickness and
                illness, and carrying a pet who is
                still working off anesthesia takes a handling protocol we have
                not built. So this page will not sell you a post-op ride. What it
                can do is say so plainly — and point you to the trips Winnie Ride
                is forming for instead: everyday rides for healthy pets, on our
                main{' '}
                <Link href="/charlotte/pet-transport" className={linkCls}>
                  Charlotte pet transport page
                </Link>
                .
              </p>
            </>
          ),
        },
        {
          h2: 'Why Winnie Ride won’t carry a post-surgery pet',
          body: (
            <>
              <p>
                Two reasons, and neither is a launch detail that changes later.
                First, the insurance: the pet-care coverage planned for
                Winnie&rsquo;s opening excludes sickness and illness, and a pet
                coming home from a procedure is exactly that category. Second,
                the handling: a sedated dog or cat
                needs positioning, monitoring, and a plan for the things
                anesthesia can do on a car ride — and we have not built that
                protocol or trained anyone on it. A company that takes the trip
                anyway is asking you to carry the risk. We would rather lose the
                booking than do that.
              </p>
              <p>
                So ask your clinic what they recommend for the ride home — clinics
                manage discharge timing every day, and many will time a release so
                a family member or a second adult can be the one driving, or hold
                the pet a little longer until someone can. If your pet is healthy
                but simply anxious in cars, our{' '}
                <Link href="/charlotte/calm-pet-transport" className={linkCls}>
                  calm pet transport page
                </Link>{' '}
                covers the gentler trips Winnie Ride is forming for.
              </p>
            </>
          ),
        },
        {
          h2: 'After the procedure: follow your vet’s discharge instructions',
          body: (
            <>
              <p>
                We&rsquo;re drivers, not veterinarians, and we&rsquo;re careful
                about that line. The authority on your pet&rsquo;s recovery is
                your veterinarian&rsquo;s written discharge instructions —
                feeding, medication, activity limits, incision care, and what
                warrants a call back to the clinic. Read them before the ride if
                you can, and keep them handy for the first days home.
              </p>
              <p>
                In general terms only: most clinics ask owners to give a recovering
                pet a quiet, comfortable space, limit activity as directed, and
                watch for anything the discharge sheet tells you to watch for. If
                something seems off, call your vet — not us, and not the internet.
                For broader pet-owner guidance, the American Veterinary Medical
                Association maintains{' '}
                <a
                  href="https://www.avma.org/resources-tools/pet-owners"
                  className={linkCls}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  pet owner resources at avma.org
                </a>
                .
              </p>
            </>
          ),
        },
        {
          h2: 'The trips Winnie Ride is forming instead',
          body: (
            <>
              <p>
                Winnie Ride is being built as a direct relationship with one
                Charlotte company, not a marketplace handing your pet to whoever
                accepts the job: door-to-door runs for healthy pets, direct to
                the destination with no pooled stops and no other pets. The trips
                on the list are the everyday ones — routine vet checkups,
                grooming appointments, boarding drop-offs and pickups, and
                daycare runs across Charlotte and Mecklenburg County.
              </p>
              <p>
                Joining the list is not a booking: it does not charge you, reserve
                a ride, or promise a start date. It is how we learn how many pets
                are waiting, and how we reach you first when the service opens.
                If your pet has regular checkups ahead, our{' '}
                <Link href="/charlotte/vet-appointment-rides" className={linkCls}>
                  vet appointment rides
                </Link>{' '}
                page covers the routine round trip Winnie is forming for — and
                clinics that want to talk about a standing transport partnership
                can start at our{' '}
                <Link href="/partners/veterinary" className={linkCls}>
                  veterinary partnership page
                </Link>
                .
              </p>
            </>
          ),
        },
      ]}
      faqs={[
        {
          q: 'Can you pick up my dog from the vet after surgery if I am at work?',
          a: 'No — and we would rather lose the trip than pretend otherwise. Winnie Ride will not carry sedated or post-surgery pets: we have no handling protocol for a pet coming out of anesthesia, and the pet-care coverage planned for Winnie\'s opening excludes sickness and illness. Ask your clinic what they recommend for the ride home.',
        },
        {
          q: 'Will that change once Winnie Ride opens?',
          a: 'No. The exclusion is in the coverage planned for Winnie\'s opening, not a launch limit. When Winnie opens it will carry healthy pets on everyday trips — vet checkups, grooming, boarding, daycare — and post-surgery pickups will still not be on the list.',
        },
        {
          q: 'What will my pet need to ride with Winnie when it opens?',
          a: 'Current rabies vaccination (plus DAPP for dogs, FVRCP for cats). The pet\'s owner will confirm rabies status when booking opens.',
        },
        {
          q: 'How do I join the Winnie list?',
          a: 'Join at /winnie or call (704) 941-8508. Joining is not a booking — it does not charge you or promise a start date. We will contact you when Winnie Ride opens.',
        },
        {
          q: 'What areas will Winnie Ride cover when it opens?',
          a: 'All of Charlotte and Mecklenburg County.',
        },
      ]}
      relatedLinks={[
        { label: 'Pet transport in Charlotte', href: '/charlotte/pet-transport' },
        { label: 'Vet appointment rides', href: '/charlotte/vet-appointment-rides' },
        { label: 'Calm pet transport', href: '/charlotte/calm-pet-transport' },
        { label: 'Veterinary partnerships', href: '/partners/veterinary' },
        { label: 'Winnie Ride overview', href: '/winnie' },
        { label: 'Home', href: '/' },
      ]}
    />
  );
}
