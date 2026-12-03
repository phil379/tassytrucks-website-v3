import Link from 'next/link';
import type { Metadata } from 'next';
import LandingPageShell from '@/components/seo/LandingPageShell';
import PawIcon from '@/components/seo/PawIcon';

export const metadata: Metadata = {
  title: 'Calm Pet Transport in Charlotte NC | Winnie Ride',
  description:
    'Calm pet transport in Charlotte NC for anxious, fearful, and senior pets — the way Winnie Ride is being built. Join the list. (704) 941-8508.',
  alternates: { canonical: '/charlotte/calm-pet-transport' },
  openGraph: { type: 'website', url: '/charlotte/calm-pet-transport', images: ['/og-image/calm-pet-transport'] },
};

// Winnie Ride is join-list only until its first driver is in place (Phil,
// 2026-11-18 — phased launch): the CTA goes to the list on /winnie,
// not to the booking form.
const CTA_HREF = '/winnie#join-list';

const linkCls = 'underline decoration-winnie-sage underline-offset-2';

export default function CalmPetTransportPage() {
  return (
    <LandingPageShell
      canonicalPath="/charlotte/calm-pet-transport"
      primaryKeyword="calm pet transport charlotte"
      eyebrow="Winnie Ride · Charlotte, North Carolina"
      heroIcon={<PawIcon />}
      accent="sage"
      trustExtras={['Current rabies vaccination required', 'Charlotte-based']}
      h1="Calm Pet Transport in Charlotte for Anxious, Fearful, and Senior Pets"
      heroSubtitle="A quiet, climate-controlled ride with a driver matched to your pet’s temperament — the standard Winnie Ride is being built to, for pets who shouldn’t have to ride in a stranger’s car. Join the list to be first when it opens."
      quickAnswer="Calm pet transport means a quiet, climate-controlled vehicle and a pace set by your pet rather than the clock. Winnie Ride by Tassy Transportation is join-list only today; when it opens, drivers will be matched to your pet's temperament across Charlotte and Mecklenburg County, from the triggers and handling notes you give us when you join."
      ctaText="Join the Winnie list"
      ctaHref={CTA_HREF}
      schemaServiceType="Pet Transportation"
      sections={[
        {
          h2: 'Why car rides stress some pets — and what a calm setup looks like',
          body: (
            <>
              <p>
                For a lot of pets, the car only ever means one thing: something
                unfamiliar is about to happen. Add engine noise, sliding around on a
                seat, a hot interior, and a stranger reaching for them, and you have
                a recipe for panting, drooling, whining, or a dog who plants all
                four feet at the curb and refuses to move.
              </p>
              <p>
                A calm setup is not complicated — it is just deliberate. Your
                pet&rsquo;s carrier will be secured so it doesn&rsquo;t shift in turns.
                The cabin is climate-controlled and held at a stable, comfortable
                temperature. There is no blasting music and no hurried handling at
                either end of the trip. The driver moves at your pet&rsquo;s pace,
                not the schedule&rsquo;s. These are common-sense practices, and they
                are the standard Winnie Ride is being built around — they only happen
                when the person behind the wheel does them every single time.
              </p>
              <p>
                That is the core difference between Winnie Ride and the
                pet-friendly rideshare option. A rideshare is a stranger&rsquo;s
                car with no pet handling training and no idea what your pet needs.
                Winnie Ride is a direct relationship with a Charlotte-based,
                veteran-owned carrier — our{' '}
                <Link href="/charlotte/pet-transport" className={linkCls}>
                  pet transport service
                </Link>{' '}
                will require current rabies vaccination (plus DAPP for dogs, FVRCP for
                cats). The pet&rsquo;s owner will confirm rabies status when booking.
              </p>
            </>
          ),
        },
        {
          h2: 'Reactive and fearful dogs: we plan around triggers',
          body: (
            <>
              <p>
                If your dog is reactive to other dogs, wary of men in hats, or
                terrified of slamming doors, you already manage those triggers
                every day. Your dog&rsquo;s ride should manage them too. When you
                join the list, you can tell us exactly what sets your dog off, and trips will be planned
                around it — which driver is assigned, how the approach at
                pickup happens, and how much time is built in.
              </p>
              <p>
                One rule will never bend: we will never force a frightened pet. If your dog
                needs a few extra minutes at the door, the driver will take a few extra
                minutes. Veterinary medicine has moved in the same direction —
                programs like Fear Free (fearfreepets.com) have raised awareness of
                low-stress handling across clinics nationwide, and owners in
                Charlotte increasingly expect that standard everywhere their pet
                goes, including the ride to the appointment. Many of the{' '}
                <Link href="/charlotte/vet-appointment-rides" className={linkCls}>
                  vet appointment rides
                </Link>{' '}
                Winnie is forming are for exactly these dogs.
              </p>
            </>
          ),
        },
        {
          h2: 'Senior pets: slower pace, steadier hands',
          body: (
            <>
              <p>
                Older pets need a different kind of care. Arthritic joints
                don&rsquo;t do well with a quick boost into a tall vehicle. Hearing
                or vision loss means sudden movement is more startling than it used
                to be. Our drivers will take lifts, steps, and thresholds slowly, support
                your dog&rsquo;s weight properly, and never rush a senior pet who
                needs an extra moment to find footing.
              </p>
              <p>
                For families keeping a healthy senior pet on schedule — routine
                wellness exams and preventive visits are exactly the trips calm
                transport is being built for. Recovery after a procedure is the
                exception, and it is a
                hard one: Winnie Ride will not carry a pet home from surgery: we
                have no sedated-pet handling protocol, and the pet-care coverage
                planned for Winnie's opening excludes sickness and illness. Our{' '}
                <Link href="/charlotte/post-surgery-pet-transport" className={linkCls}>
                  post-surgery pet transport
                </Link>{' '}
                page explains that plainly.
              </p>
            </>
          ),
        },
        {
          h2: 'Cats: carrier-first, always',
          body: (
            <>
              <p>
                Cats are not small dogs, and we don&rsquo;t treat them like small
                dogs. Every cat will ride carrier-first: the carrier stays secured and
                level, is carried smoothly rather than swung, and is never
                opened in transit. The cabin stays quiet, because a cat who can
                hear the road but not see a threat does better without a radio
                competing for attention.
              </p>
              <p>
                If your cat hides at the sight of the carrier, tell us when you join.
                Pickup windows will be scheduled with enough margin that you are not
                wrestling your cat into a carrier with a driver idling outside. As
                with every Winnie Ride trip, current rabies vaccination will be required
                (plus FVRCP for cats), and the pet&rsquo;s owner will confirm rabies
                status when booking.
              </p>
            </>
          ),
        },
        {
          h2: 'How the list captures your pet’s temperament',
          body: (
            <>
              <p>
                Joining the list asks about temperament directly — anxious,
                fearful, reactive, senior, or easygoing — along with specific
                triggers and handling notes. That information is not a courtesy
                field; it will determine which driver is assigned to your trip when
                service opens. A dog
                who panics around other dogs will get a driver and a plan that keep the
                route and pickup clear of them. An anxious first-timer will get the
                unhurried treatment from the first knock.
              </p>
              <p>
                Joining the list takes about two minutes online, or you can call
                (704) 941-8508 and talk it through with a person.
                We will serve all of Charlotte and Mecklenburg County when the service opens. If your pet will ride with us regularly, the{' '}
                <Link href="/winnie" className={linkCls}>
                  Winnie Monthly discount
                </Link>{' '}
                takes 10% off at four trips a month and 15% off at eight. Veterinary clinics looking for a calm-transport
                partner can learn more on our{' '}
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
          q: 'What makes a pet transport ride "calm"?',
          a: 'A secured carrier, a stable cabin temperature, no loud music, and unhurried handling at pickup and drop-off — delivered by a driver who knows your pet’s temperament before arriving. We capture triggers and handling notes when you join the list, so the right driver shows up prepared when service opens.',
        },
        {
          q: 'Can you transport a reactive or fearful dog in Charlotte?',
          a: 'That is the plan the service is being built around. Tell us your dog’s triggers when you join and trips will be planned around them, from driver assignment to how the pickup approach happens. We will never force a frightened pet — if your dog needs extra time, the driver will take extra time.',
        },
        {
          q: 'Do you sedate pets for transport?',
          a: 'No. Sedation decisions belong to you and your veterinarian. If your vet has prescribed a pre-ride calming medication for travel anxiety, tell us when you join. A pet who is sedated from a procedure is different — Winnie Ride will not carry post-surgery pets at all.',
        },
        {
          q: 'What do you require before a calm pet transport ride?',
          a: 'Current rabies vaccination required (plus DAPP for dogs, FVRCP for cats). The pet\'s owner will confirm rabies status when booking.',
        },
        {
          q: 'What areas around Charlotte do you cover for anxious-pet transport?',
          a: 'All of Charlotte and Mecklenburg County. Join the list and we will contact you when service opens.',
        },
      ]}
      relatedLinks={[
        { label: 'Pet transport in Charlotte', href: '/charlotte/pet-transport' },
        { label: 'Vet appointment rides', href: '/charlotte/vet-appointment-rides' },
        { label: 'Post-surgery pet transport', href: '/charlotte/post-surgery-pet-transport' },
        { label: 'Winnie Ride overview', href: '/winnie' },
        { label: 'Veterinary partnerships', href: '/partners/veterinary' },
        { label: 'Home', href: '/' },
      ]}
    />
  );
}
