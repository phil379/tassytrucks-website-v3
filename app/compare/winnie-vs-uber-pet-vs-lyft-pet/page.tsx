import Link from 'next/link';
import type { Metadata } from 'next';
import { Check, Minus } from 'lucide-react';
import LandingPageShell from '@/components/seo/LandingPageShell';
import PawIcon from '@/components/seo/PawIcon';
import { SERVICE_AREA, WINNIE_LEAD_HOURS } from '@/lib/copy';

export const metadata: Metadata = {
  title: 'Winnie Ride vs Uber Pet vs Lyft Pet — Compared',
  description:
    'Honest Charlotte pet transport comparison: rabies vaccination, sedated pets, unaccompanied rides. Where rideshare works and where it does not.',
  alternates: { canonical: '/compare/winnie-vs-uber-pet-vs-lyft-pet' },
  openGraph: { type: 'website', url: '/compare/winnie-vs-uber-pet-vs-lyft-pet', images: ['/og-image/winnie-vs-uber-pet-vs-lyft-pet'] },
};

// Winnie Ride is join-list only until its first driver is in place (Phil,
// 2026-11-18 — phased launch): the CTA goes to the list on /winnie,
// not to the booking form.
const CTA_HREF = '/winnie#join-list';

const yes = <Check size={18} className="inline" style={{ color: '#7C9A5C' }} aria-label="Yes" />;
const no = <Minus size={18} className="inline opacity-40" aria-label="No" />;

type Row = { label: string; winnie: React.ReactNode; uber: React.ReactNode; lyft: React.ReactNode };

const rows: Row[] = [
  { label: 'Current rabies vaccination required', winnie: <>{yes} Owner will confirm at booking</>, uber: no, lyft: no },
  {
    label: 'Sedated / post-op pets accepted',
    winnie: <>{no} Not a trip Winnie Ride will take</>,
    uber: 'Not designed for this',
    lyft: 'Not designed for this',
  },
  {
    label: 'Carrier guidance',
    winnie: 'Required for cats and small dogs; guidance before the ride',
    uber: 'Rider’s responsibility',
    lyft: 'Rider’s responsibility',
  },
  { label: 'Pet rides without the owner in the car', winnie: <>{yes} The core service, once open</>, uber: 'No — you ride along', lyft: 'No — you ride along' },
  { label: 'Recurring scheduling', winnie: <>{yes} Weekly grooming, daycare runs</>, uber: no, lyft: no },
  {
    label: 'Same-day booking',
    winnie: `When it opens, same-day requests when vehicles are available (${WINNIE_LEAD_HOURS}-hr lead on routine rides)`,
    uber: 'On-demand',
    lyft: 'On-demand, select cities',
  },
  {
    label: 'Service area',
    winnie: SERVICE_AREA,
    uber: 'Most major markets',
    lyft: 'Select cities',
  },
  {
    label: 'Cost transparency',
    winnie: 'Published flat rates; 10–15% off for regulars',
    uber: 'Metered fare + pet fee',
    lyft: 'Metered fare + pet fee',
  },
];

function ComparisonTable() {
  return (
    <section className="bg-surface border-y border-line">
      <div className="container-x py-14">
        <h2 className="serif text-3xl lg:text-4xl font-semibold tracking-tight2">
          Side by side
        </h2>
        <p className="mt-3 ink-mute max-w-2xl text-sm">
          Based on publicly available information about each service as of December 2026.
          Uber Pet and Lyft Pets policies vary by city — verify current rules in the
          respective apps.
        </p>
        <div className="mt-8 overflow-x-auto" data-testid="comparison-table">
          <table className="w-full min-w-[640px] text-sm border-collapse">
            <thead>
              <tr className="text-left border-b-2 border-[color:var(--ink)]">
                <th scope="col" className="py-3 pr-4 font-semibold"> </th>
                <th scope="col" className="py-3 pr-4 font-semibold">Winnie Ride</th>
                <th scope="col" className="py-3 pr-4 font-semibold">Uber Pet</th>
                <th scope="col" className="py-3 font-semibold">Lyft Pets</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-b border-line align-top">
                  <th scope="row" className="py-3.5 pr-4 font-medium">{r.label}</th>
                  <td className="py-3.5 pr-4 ink-soft">{r.winnie}</td>
                  <td className="py-3.5 pr-4 ink-soft">{r.uber}</td>
                  <td className="py-3.5 ink-soft">{r.lyft}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export default function WinnieComparePage() {
  return (
    <LandingPageShell
      canonicalPath="/compare/winnie-vs-uber-pet-vs-lyft-pet"
      primaryKeyword="winnie ride vs uber pet vs lyft pet"
      eyebrow="Comparison · Charlotte Pet Transport"
      heroIcon={<PawIcon />}
      accent="sage"
      trustExtras={['Current rabies vaccination required', 'Charlotte-based']}
      h1="Winnie Ride vs Uber Pet vs Lyft Pet — Charlotte Pet Transport Compared"
      heroSubtitle="The honest version: when a rideshare pet option is fine, and when your pet needs a service built for pets."
      quickAnswer="Uber Pet and Lyft Pets let you bring your pet along on your own ride for an added fee — good for quick trips with a calm, well-socialized dog when you're in the car too. Winnie Ride is a dedicated Charlotte pet transport service being built to move your pet when you can't be there, with current rabies vaccination required (plus DAPP for dogs, FVRCP for cats). The pet's owner will confirm rabies status when booking. Winnie Ride is not open yet — joining the list is not a booking."
      ctaText="Join the Winnie list"
      ctaHref={CTA_HREF}
      schemaServiceType="Pet Transportation"
      publishedDate="December 3, 2026"
      beforeFaq={<ComparisonTable />}
      sections={[
        {
          h2: 'The fundamental difference: who is in the car',
          body: (
            <>
              <p>
                Uber Pet and Lyft Pets are options on your own ride — you book a
                trip for yourself and pay an extra fee to bring your pet along.
                Neither platform transports unaccompanied pets. If you can&rsquo;t
                leave work to get your dog to the groomer, a rideshare pet option
                doesn&rsquo;t solve your problem at all.
              </p>
              <p>
                Winnie Ride, the pet transport vertical of Charlotte-based Tassy
                Transportation, is being built for exactly that gap: when it
                opens, we will pick your pet up and drive them where they need
                to go. See{' '}
                <Link href="/charlotte/pet-transport" className="underline underline-offset-2" style={{ textDecorationColor: '#7C9A5C' }}>
                  how our pet transport works
                </Link>
                .
              </p>
            </>
          ),
        },
        {
          h2: 'Where Uber Pet and Lyft Pets win',
          body: (
            <>
              <p>
                If you are riding anyway, the trip is short, and your dog is calm,
                crate-trained or seatbelt-comfortable, the rideshare pet options are
                cheap and instant. A car is minutes away in most of Charlotte, and
                for a quick run to the park with a well-socialized dog, that
                convenience is real.
              </p>
              <p>
                They are also the only sensible option outside our service area —
                we cover Charlotte and Mecklenburg County, while the platforms cover
                most major markets.
              </p>
            </>
          ),
        },
        {
          h2: 'Where Winnie Ride wins',
          body: (
            <>
              <p>
                Everything that makes pet transport genuinely safe is on our side
                of the table. Current rabies vaccination will be required before
                every ride, and the pet&rsquo;s owner will confirm rabies status
                when booking — a standing requirement rideshare pet options do
                not set. Our service is being built for pets who travel without
                you, which matters enormously for{' '}
                <Link href="/charlotte/calm-pet-transport" className="underline underline-offset-2" style={{ textDecorationColor: '#7C9A5C' }}>
                  anxious or reactive pets
                </Link>{' '}
                and for standing vet, grooming and daycare runs.
              </p>
              <p>
                And because we&rsquo;re a direct service rather than a marketplace,
                recurring scheduling is built in — the same Tuesday grooming run
                every week — and a Charlotte dispatch line at (704) 941-8508
                where a person answers.
              </p>
            </>
          ),
        },
        {
          h2: 'When to choose which',
          body: (
            <>
              <p>
                Choose Uber Pet or Lyft Pets when you are riding along, the trip is
                short and low-stakes, and your dog handles car rides easily.
              </p>
              <p>
                Choose Winnie Ride when your pet travels without you, has a vet or
                grooming appointment you can&rsquo;t make, is anxious, reactive,
                or senior, or needs a standing weekly ride. Winnie Ride is
                forming now — join the list to be first when it opens. For
                veterinary clinics and boarding facilities, our{' '}
                <Link href="/partners/veterinary" className="underline underline-offset-2" style={{ textDecorationColor: '#7C9A5C' }}>
                  partnership program
                </Link>{' '}
                adds referral codes for your front desk.
              </p>
            </>
          ),
        },
      ]}
      faqs={[
        {
          q: 'Can Uber or Lyft transport my dog without me in the car?',
          a: 'No. Uber Pet and Lyft Pets are add-ons to your own ride — both platforms require you to accompany your pet. Winnie Ride is being built to transport pets unaccompanied as its core service; it is not open yet, so join the list to be first when it opens.',
        },
        {
          q: 'Is Winnie Ride more expensive than Uber Pet?',
          a: 'For a short ride where you are in the car anyway, yes — rideshare is cheaper. You would be paying for a different service: a current rabies vaccination requirement and a pet that travels safely without you. Regulars will get 10% off at four trips a month and 15% off at eight.',
        },
        {
          q: 'Why do vaccines matter for a car ride?',
          a: 'It protects your pet and every pet that rides after them. Current rabies vaccination required (plus DAPP for dogs, FVRCP for cats). The pet\'s owner will confirm rabies status when booking.',
        },
        {
          q: 'Can Winnie Ride take a sedated pet home after surgery?',
          a: 'No — and we would rather lose the trip than pretend otherwise. Winnie Ride will not carry sedated or post-surgery pets: we have no sedated-pet handling protocol, and the pet-care coverage planned for Winnie\'s opening excludes sickness and illness. Ask your clinic what they recommend for the ride home.',
        },
        {
          q: 'Is this comparison up to date?',
          a: 'It reflects publicly available information as of the published date on this page (December 3, 2026). Uber Pet and Lyft Pets policies and availability vary by city and change over time — check the apps for current rules.',
        },
      ]}
      relatedLinks={[
        { label: 'Pet transport Charlotte', href: '/charlotte/pet-transport' },
        { label: 'Post-surgery pet transport', href: '/charlotte/post-surgery-pet-transport' },
        { label: 'Calm pet transport', href: '/charlotte/calm-pet-transport' },
        { label: 'Veterinary partnerships', href: '/partners/veterinary' },
        { label: 'Winnie Ride overview', href: '/winnie' },
        { label: 'Home', href: '/' },
      ]}
    />
  );
}
