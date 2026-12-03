import Link from 'next/link';
import type { Metadata } from 'next';
import LandingPageShell from '@/components/seo/LandingPageShell';
import PawIcon from '@/components/seo/PawIcon';

export const metadata: Metadata = {
  title: { absolute: 'Dog Grooming Pickup Service in Charlotte NC | Winnie Ride' },
  description:
    'Dog grooming pickup and drop-off in Charlotte NC — the runs Winnie Ride is forming for when it opens. Join the list. Call (704) 941-8508.',
  alternates: { canonical: '/charlotte/dog-grooming-pickup' },
  openGraph: { type: 'website', url: '/charlotte/dog-grooming-pickup', images: ['/og-image/dog-grooming-pickup'] },
};

// Winnie Ride is join-list only until its first driver is in place (Phil,
// 2026-11-18 — phased launch): the CTA goes to the list on /winnie,
// not to the booking form.
const CTA_HREF = '/winnie#join-list';

const linkCls = 'underline decoration-winnie-sage underline-offset-2';

export default function DogGroomingPickupPage() {
  return (
    <LandingPageShell
      canonicalPath="/charlotte/dog-grooming-pickup"
      primaryKeyword="dog grooming pickup service"
      eyebrow="Winnie Ride · Charlotte, North Carolina"
      heroIcon={<PawIcon />}
      accent="sage"
      trustExtras={['Current rabies vaccination required', 'Charlotte-based']}
      h1="Dog Grooming Pickup Service in Charlotte — Your Dog Makes the Appointment, Even When You Can’t"
      heroSubtitle="Round-trip or one-way rides between your door and your groomer’s — on a recurring schedule that matches your standing appointment. Winnie Ride is forming now; join the list to be first when it opens."
      quickAnswer="Winnie Ride is a dog grooming pickup service being formed for Charlotte and Mecklenburg County — join-list only today. When it opens, it will drive your dog to the groomer and back — round-trip or one-way, on a recurring weekly or biweekly schedule. Current rabies vaccination required (plus DAPP for dogs). Join the list or call (704) 941-8508."
      ctaText="Join the Winnie list"
      ctaHref={CTA_HREF}
      schemaServiceType="Pet Transportation"
      sections={[
        {
          h2: 'The grooming appointment problem every Charlotte dog owner knows',
          body: (
            <>
              <p>
                It happens two ways. You have a standing grooming appointment —
                same chair, same time, every six weeks — and a work meeting lands
                right on top of it. Or the opposite: your groomer calls with a
                cancellation and can take your dog today, but you are across town
                and can&rsquo;t break away. Either way, the appointment you waited
                weeks for is about to slip.
              </p>
              <p>
                Winnie Ride is being built to close that gap. When it opens, we will pick your dog up at your door,
                deliver him to the groomer, and bring him home freshly trimmed —
                while you stay where you need to be. It is the same Charlotte-based{' '}
                <Link href="/charlotte/pet-transport" className={linkCls}>
                  pet transport service
                </Link>{' '}
                being formed for vet visits and daycare, pointed at the one errand that
                eats half a workday: the grooming run.
              </p>
            </>
          ),
        },
        {
          h2: 'Recurring grooming schedules, planned around your standing appointment',
          body: (
            <>
              <p>
                Winnie Ride is join-list only today, so there are no same-day trips yet —
                grooming runs start when the service opens. Join the list and your
                standing appointment is one of the first series we will set up.
              </p>
              <p>
                For standing appointments, the ride series will be set up once and matched
                to your grooming cadence — recurring weekly or biweekly slots, with
                the same pickup window each time. Request
                round-trip and we will handle both legs, including the wait-and-return
                coordination with your groomer&rsquo;s front desk. Request one-way if
                you can manage drop-off but not pickup — or the reverse. Frequent
                riders get the{' '}
                <Link href="/winnie" className={linkCls}>
                  Winnie Monthly discount
                </Link>
                : 10% off at four trips a month and 15% off at eight.
              </p>
            </>
          ),
        },
        {
          h2: 'What every grooming ride includes',
          body: (
            <>
              <p>
                This is not a rideshare with a towel on the seat. Winnie Ride is a
                direct relationship with a veteran-owned Charlotte carrier, and every grooming ride will follow the
                same standards as our vet and{' '}
                <Link href="/charlotte/pet-boarding-transport" className={linkCls}>
                  boarding transport
                </Link>{' '}
                trips. Current rabies vaccination will be required, plus DAPP for dogs
                — also what most Charlotte groomers require at check-in — and the
                pet&rsquo;s owner will confirm rabies status when booking.
              </p>
              <p>
                Vehicles will be climate-controlled — which matters twice on a grooming run, because
                your dog rides home freshly bathed and clipped. A hot car undoes a
                blowout fast; ours won&rsquo;t.
              </p>
            </>
          ),
        },
        {
          h2: 'Nervous about the ride? Winnie Ride is built for that',
          body: (
            <p>
              Plenty of dogs love the groomer and hate the car. If your dog is
              anxious, reactive, or getting older, the join list will capture his
              temperament and triggers, and drivers will be matched accordingly —
              unhurried handling, no blasting music, and never forcing a reluctant
              dog. That approach has its own page:{' '}
              <Link href="/charlotte/calm-pet-transport" className={linkCls}>
                calm pet transport in Charlotte
              </Link>
              . Mention anything we should know when you join and the right driver
              will show up prepared.
            </p>
          ),
        },
        {
          h2: 'For groomers: fill the chairs your clients can’t reach',
          body: (
            <>
              <p>
                If you run a grooming shop in Charlotte or elsewhere in Mecklenburg County, you know the math: a no-show because the owner got stuck
                at work is an empty chair you can&rsquo;t refill. A referral
                partnership with Winnie Ride will give your clients a transport option
                you can offer the moment they hesitate. Email{' '}
                <a href="mailto:book@tassytrucks.com" className={linkCls}>
                  book@tassytrucks.com
                </a>{' '}
                and we will set it up.
              </p>
              <p>
                Winnie Ride will serve all of Charlotte and Mecklenburg County. Heading out of town and need your dog moved
                to a boarding facility instead? That is a different trip with its
                own logistics — see our pet boarding transport page.
              </p>
            </>
          ),
        },
      ]}
      faqs={[
        {
          q: 'When can I book a grooming ride?',
          a: 'When Winnie Ride opens — it is join-list only today. Join the list and we will contact you when grooming runs start. Standing appointments will be set up as recurring series from day one.',
        },
        {
          q: 'Do you offer recurring rides for standing grooming appointments?',
          a: 'Yes — recurring weekly or biweekly slots are one of the main reasons owners are joining. The series will be set once, matched to your grooming cadence, with the same pickup window every time.',
        },
        {
          q: 'Is the ride round-trip or one-way?',
          a: 'Your choice. Round-trip will cover both legs, including coordinating the return pickup with your groomer’s front desk. One-way works when you can handle drop-off but not pickup, or the other way around.',
        },
        {
          q: 'What do you require before a grooming ride?',
          a: 'Current rabies vaccination required (plus DAPP for dogs). The pet\'s owner will confirm rabies status when booking. Most groomers require the same vaccines, so your records do double duty.',
        },
        {
          q: 'How do I know my dog is okay during the ride?',
          a: 'Your dog will ride in a climate-controlled vehicle, and this is a direct relationship with one Charlotte company — not a marketplace handing your dog to whoever accepts the job.',
        },
      ]}
      relatedLinks={[
        { label: 'Pet transport in Charlotte', href: '/charlotte/pet-transport' },
        { label: 'Pet boarding transport', href: '/charlotte/pet-boarding-transport' },
        { label: 'Calm pet transport', href: '/charlotte/calm-pet-transport' },
        { label: 'Winnie Ride overview', href: '/winnie' },
        { label: 'Veterinary partnerships', href: '/partners/veterinary' },
        { label: 'Home', href: '/' },
      ]}
    />
  );
}
