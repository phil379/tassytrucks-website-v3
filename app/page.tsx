import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  HeartPulse, Sparkles, PawPrint, Droplets, Shield, GraduationCap,
  type LucideIcon,
} from 'lucide-react';
import { contact } from '@/lib/saas-links';
import { CONFIRMATION_PROMISE } from '@/lib/confirmation-promise';
import { partnerSignup } from '@/lib/partner-links';
import { request } from '@/lib/request-links';
import { TGIGS_LOGO_DATA_URI } from './tgigs-logo-data';
// Entry fares read from the rate cards, never typed. Three places quoted a
// wheelchair from-price of $119 on 2026-10-02 while lib/quote.ts had been repriced to
// $95 -- the same drift that had /pricing advertising $49 Winnie against a $69
// engine on 2026-09-30. A headline price is a promise; derive it.
import { CARE as CARE_CARD, dollars } from '@/lib/quote';

const CARE_FROM = dollars(CARE_CARD.bands[0].cents);
import CharlotteDayMap from '@/components/CharlotteDayMap';
import HowToBookVideo from '@/components/HowToBookVideo';

// MEGA_TASSY_PUBLISH_READY — self-canonical + explicit OG for the home page.
export const metadata: Metadata = {
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: '/',
    images: [{ url: '/opengraph-image', width: 1200, height: 630 }],
  },
};

type Vertical = {
  slug: string;
  name: string;
  blurb: string;
  bullets: string[];
  cta: string;
  /** Booking deep-link. Omitted for capability-only lines (School has no booking flow). */
  bookHref?: string;
  /** FIX_PROD_132 — semantic Lucide icon (replaces the placeholder letter chip). */
  Icon: LucideIcon;
  /** FIX_PROD_132 — per-service one-shot hover animation class (see globals.css). */
  anim: string;
  /** Illustration shown in place of the line icon (Phil's set, 2026-10-14). The
      lucide Icon stays as the typed fallback for any card without one. */
  image?: { src: string; alt: string; width: number; height: number };
};

const verticals: Vertical[] = [
  {
    slug: '/nemt', name: 'Tassy Care', Icon: HeartPulse, anim: 'svc-anim--heart',
    blurb: 'Dialysis, infusion, physical therapy, the specialist across town. Booked ahead, door to door, and you know the price before you book.',
    bullets: [
      `Flat rates from ${CARE_FROM}, one way`,
      'Wheelchair rides: not open yet, join the list',
    ],
    cta: 'Request a Tassy Care trip',
    bookHref: request.nemt,
    image: { src: '/brand/care-mascot.webp', alt: 'A heart with a steady heartbeat line', width: 960, height: 593 },
  },
  {
    slug: '/recover', name: 'Tassy Recovery', Icon: Shield, anim: 'svc-anim--shield',
    blurb: 'Most surgery centers will not discharge you without a responsible adult. We meet you at the desk, wait, and take you home — add a pharmacy stop on the way for $10.',
    bullets: ['From $135 — there, the wait, and home', 'Add a pharmacy stop for $10 — 15 minutes of waiting included'],
    cta: 'Book your ride home',
    bookHref: request.recover,
    image: { src: '/brand/recovery-mascot.webp', alt: 'A heart with crossed bandages', width: 960, height: 706 },
  },
  {
    slug: '/vip', name: 'Tassy Concierge', Icon: Sparkles, anim: 'svc-anim--spark',
    blurb: 'Airport at 5am, a round of golf, dinner, the client you are collecting. A reserved car and a professional driver, booked for a time you chose.',
    bullets: ['Flat rates from $89 — no surge, ever', 'Full-size SUV, room for luggage'],
    cta: 'Reserve a car',
    bookHref: request.vip,
    image: { src: '/brand/concierge-mascot.webp', alt: 'A plane, a golf flag and a martini glass', width: 960, height: 678 },
  },
  {
    slug: '/winnie', name: 'Winnie Ride', Icon: PawPrint, anim: 'svc-anim--paw',
    // Winnie herself, drawn from Phil's photo (2026-10-14).
    image: { src: '/brand/winnie-mascot.webp', alt: 'Winnie, the Tassy French bulldog, in reindeer antlers', width: 960, height: 1036 },
    blurb: 'Your pet gets there. You don’t have to leave work. Vet, groomer, daycare or boarding — we take them on their own and hand them over by name.',
    bullets: ['From $59 one way, $106 there and back', 'Carrier or harness included'],
    cta: 'Join the list',
    bookHref: request.winnie,
  },
  {
    slug: '/renew', name: 'Wellness & med-spa', Icon: Droplets, anim: 'svc-anim--drip',
    blurb: 'IV therapy, med-spa and aesthetic appointments. Concierge if you are fine to travel alone, Recovery if the procedure means you should not be driving.',
    bullets: ['Concierge from $89 one way', 'Recovery from $135 both ways'],
    cta: 'See which one you need',
    bookHref: request.renew,
    image: { src: '/brand/wellness-mascot.webp', alt: 'A lotus flower under a water drop', width: 960, height: 687 },
  },
  {
    slug: '/school', name: 'Tassy Scholar', Icon: GraduationCap, anim: 'svc-anim--cap',
    blurb: "Door-to-door school routes with the same driver every day, now forming — Park Road corridor first, starting with Charlotte Catholic. Reserve a seat and pay nothing until your route opens; families at Holy Trinity, Country Day, Latin and Providence Day can join the interest list. Tassy's founder ran alternative student transportation routes for districts in past school years as an EverDriven Technologies contractor.",
    bullets: [
      'Fixed morning and afternoon loop · same driver daily',
      'Price steps down as your route fills',
    ],
    cta: 'Reserve a seat',
    bookHref: '/school#reserve',
    image: { src: '/brand/scholar-mascot.webp', alt: 'A graduation cap over an open book', width: 960, height: 637 },
  },
];

export default function HomePage() {
  return (
    <>
      {/* ───────────── HERO ───────────── */}
      <section className="relative">
        <div className="mx-auto max-w-[90rem] px-6 lg:px-10 pt-20 pb-24 grid lg:grid-cols-[1fr_1.3fr] gap-10 xl:gap-14 items-center">
          <div>
            <div className="pill pill-vet mb-6">
              <span>★</span>
              <span>Veteran-Owned · SDVOSB Certified · Charlotte, NC</span>
            </div>

            {/* FIX_PROD_131 — motto elevated to the hero (Issue 2/6); one primary +
                one calm secondary CTA (Issue 3); phone lives in the nav. */}
            <h1 className="h-display">
              We Transport<br />
              <span className="serif italic font-normal gold-text">With Care.</span>
            </h1>

            <p className="mt-7 text-lg lg:text-xl ink-soft leading-relaxed max-w-xl">
              Medical, post-procedure, pet and school transport across Charlotte and
              Mecklenburg County. Flat rates by distance — you know the price before you
              book, and it does not move afterwards.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-5">
              <a href={request.ride} className="btn-gold">
                Request a Ride <ArrowRight size={16} />
              </a>
              <Link href="/#services" className="nav-link inline-flex items-center gap-1.5 text-base">
                Explore our services <ArrowRight size={15} />
              </Link>
            </div>

            <p className="mt-4 text-xs ink-mute flex items-center gap-2">
              <span className="dot" /> Request any time · {CONFIRMATION_PROMISE}
            </p>

            {/* Trust strip — FIX_PROD_131: unverified "15,000+ rides" / "4.9★ Google"
                removed from the hero (those specific claims are pending Phil's
                verification, task #222); credentials shown here are all documentable. */}
            {/* 2×2 until xl (Phil's iPad screenshot, 2026-11-23): at sm the four-across
                row squeezed into the hero's narrow left column at tablet widths and the
                words collided (SDVOSB into MBE · DBE, Charlotte into Veteran). Four
                across only where the column is genuinely wide. */}
            <div className="mt-10 pt-8 hairline grid grid-cols-2 xl:grid-cols-4 gap-6">
              {[
                ['SDVOSB',  'SBA-certified'],
                ['MBE · DBE', 'SBE certified'],
                ['Charlotte', 'NC based'],
                ['Veteran', 'Owned & operated'],
              ].map(([num, label]) => (
                <div key={label}>
                  <div className="serif text-3xl font-semibold">{num}</div>
                  <div className="text-xs ink-mute uppercase tracking-wider mt-1">{label}</div>
                </div>
              ))}
            </div>

            {/* Trust row (Phil, 2026-11-13: the medallion alone was too small to read). Phil's own badge
                files, unaltered and uncropped, so every word on them is readable on a phone: the
                HIRE Vets banner (840x439 = 2x of its 340-420px display) and the SBA certification
                badge (400x500 = 2x of 200px). No caption: the site adds no words beyond the badges'
                own, and neither image is a link. */}
            <div data-testid="trust-badges" className="mt-8 flex flex-wrap items-center gap-4">
              <img
                data-testid="hirevets-banner"
                src="/brand/hirevets-2023-gold-banner.webp"
                alt="2023 HIRE Vets Medallion Award Gold Winner -- U.S. Department of Labor, HIREVets.gov"
                width={840}
                height={439}
                className="block h-auto w-full max-w-[340px] sm:w-[360px] sm:max-w-none rounded-lg"
              />
              <img
                data-testid="sba-sdvosb-badge"
                src="/brand/sba-sdvosb-certified.webp"
                alt="U.S. Small Business Administration -- Service-Disabled Veteran-Owned Certified"
                width={400}
                height={500}
                className="block h-auto w-[200px] sm:w-[150px]"
              />
            </div>
          </div>

          {/* Hero visual */}
          <div className="relative">
            {/* The hero panel. Replaced a static gold gradient carrying a
                "LIVE TRIP BOARD · En route" card for trips that were not
                happening; see components/CharlotteDayMap.tsx. */}
            <CharlotteDayMap />
          </div>
        </div>
      </section>

      {/* ───────────── HOW TO BOOK ─────────────
          Phil, 2026-11-19 + 2026-11-25: the step-by-step booking video
          sits right under the hero, beside the booking story the hero's
          "Request a Ride" CTA starts — tight section, phone-width frame,
          nothing loads until the visitor presses play. */}
      <HowToBookVideo />

      {/* ───────────── SERVICES ───────────── */}
      <section id="services" className="bg-surface border-y border-line">
        <div className="container-x py-20">
          <div className="grid lg:grid-cols-3 gap-10 items-end mb-14">
            <div className="lg:col-span-2">
              <div className="eyebrow mb-3">What we move</div>
              <h2 className="h-section">
                One platform.<br />Six lines of care.
              </h2>
            </div>
            <p className="ink-soft text-lg">
              Pick the service that fits the moment. Same drivers, same standards, same accountability.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {verticals.map((v) => (
              <Link key={v.slug} href={v.slug} className="card-tile group">
                {/* FIX_PROD_132 — bare semantic icon + hairline gold accent (was a
                    placeholder letter chip). Per-service one-shot hover animation. */}
                {v.image ? (
                  <div className="svc-slot">
                    <Image
                      src={v.image.src}
                      alt={v.image.alt}
                      width={v.image.width}
                      height={v.image.height}
                      sizes="(min-width: 1024px) 280px, 240px"
                      className={`svc-icon svc-mascot ${v.image.width > v.image.height ? 'svc-mascot--wide' : ''} ${v.anim}`}
                      priority={false}
                    />
                  </div>
                ) : (
                  <v.Icon
                    size={32}
                    strokeWidth={1.75}
                    className={`text-[color:var(--gold)] svc-icon ${v.anim}`}
                    aria-hidden="true"
                  />
                )}
                <div className={`svc-underline mt-6 mb-6 ${v.anim}-line`} />
                <div className="eyebrow">Service line</div>
                <h3 className="serif text-xl font-semibold mt-1 mb-3">{v.name}</h3>
                <p className="ink-soft text-sm leading-relaxed mb-5 flex-grow">{v.blurb}</p>
                <ul className="text-xs ink-soft space-y-1 mb-5">
                  {v.bullets.map((b) => (
                    <li key={b}>· {b}</li>
                  ))}
                </ul>
                <div className="text-sm font-medium flex items-center gap-2 group-hover:text-[color:var(--gold)]">
                  {v.cta} <ArrowRight size={16} />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS lived here and was DELETED 2026-10-01, not rewritten.
          It promised four things the business does not do: a driver assigned
          "within minutes" (the honest answer, eighty lines below, was two
          hours), real-time tracking, pickup and dropoff alerts to family, and
          a driver photo by text. None of those exist. It was the pre-
          FIX_PROD_131 copy describing an Uber-shaped product, and it sat
          directly above a truthful version of the same three steps.

          Two "how it works" sections is a content bug. One of them being
          untrue is a promise a customer discovers is false after they have
          already trusted us with their mother. The truthful one survives, in
          the section below, which is where it always should have been. */}
      {/* ───────────── FACILITIES CTA (DARK) ───────────── */}
      <section id="facilities" className="bg-ink-section">
        <div className="container-x py-24 grid lg:grid-cols-2 gap-16 items-center">
          <div>
            <div className="eyebrow gold-text mb-3">For hospitals &amp; facilities</div>
            <h2 className="h-section mb-6">
              Discharge transport shouldn&apos;t be a daily fire drill.
            </h2>
            <p className="text-lg leading-relaxed mb-6 opacity-75">
              Your patient cannot be released until someone responsible is standing there.
              Tassy Recovery is that person — a named adult at the discharge desk, on a
              booking your coordinator made in advance, at a price they could quote the
              family before they made it.
            </p>
            <p className="text-lg leading-relaxed mb-8 opacity-75">
              Book on account, one invoice a week instead of chasing receipts. No card
              taken — every invoice on 7-day terms.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href={partnerSignup({ source: 'home-partners' })} className="btn-gold">
                Request a partnership call
              </Link>
              <a href={contact.salesEmail} className="btn-ghost" style={{ color: 'var(--cream-text)' }}>
                Email partnerships →
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-surface rounded-2xl p-6 text-cream-text">
              <div className="serif text-3xl font-semibold">20 min</div>
              <div className="text-xs ink-mute uppercase tracking-wider mt-1">Of discharge wait, in the price</div>
            </div>
            <div className="bg-surface rounded-2xl p-6 text-cream-text">
              <div className="serif text-3xl font-semibold">2 hrs</div>
              <div className="text-xs ink-mute uppercase tracking-wider mt-1">Driver assigned, in business hours</div>
            </div>
            <div className="bg-surface rounded-2xl p-6 col-span-2 text-cream-text">
              <div className="text-xs ink-mute uppercase tracking-wider mb-3">Certified for institutional procurement</div>
              <div className="flex flex-wrap gap-3 items-center">
                <span className="pill">SDVOSB</span>
                <span className="pill">MBE</span>
                <span className="pill">DBE</span>
                <span className="pill">SBE</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ───────────── HOW IT WORKS ─────────────
          Commented TESTIMONIALS until 2026-10-01 and containing no testimonial:
          it was the honest rewrite of the three steps, parked in the slot meant
          for customer voices. Renamed to what it is. The social-proof gap that
          mislabelling hid is real, and is NOT being filled with invented quotes
          -- see the placeholder below.

          id="how" MOVED HERE from the deleted block. Header.tsx links to /#how
          from both the desktop dropdown and the mobile menu; losing the anchor
          would have left "How it works" scrolling nowhere on every page. */}
      <section id="how" className="bg-cream">
        <div className="container-x py-24">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <div className="eyebrow mb-3">How it works</div>
            <h2 className="h-section">
              Three steps, and the price<br />is settled before step three.
            </h2>
            <p className="text-sm ink-mute mt-4">
              Veteran-owned · SDVOSB, MBE, DBE &amp; SBE certified · Charlotte &amp; Mecklenburg County
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                n: '01',
                h: 'Tell us the trip',
                b: 'Two addresses, a date and a time. The form shows your estimated price as you type — no call needed to find out roughly what it costs.',
              },
              {
                n: '02',
                h: 'We confirm your price and driver',
                b: `${CONFIRMATION_PROMISE} On firm-price rides you pay that price when you book — nothing is charged before you see the price and agree to it.`,
              },
              {
                n: '03',
                h: 'The price does not move',
                b: 'What you agreed is what you pay. Tolls and extra wait are quoted to you before they are charged — never added afterwards.',
              },
            ].map((t) => (
              <div key={t.n} className="card-tile">
                <div className="serif text-4xl font-semibold gold-text">{t.n}</div>
                <h3 className="serif text-xl font-semibold mt-3">{t.h}</h3>
                <p className="ink-soft leading-relaxed mt-2 flex-grow">{t.b}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ───────────── FOUNDER ───────────── */}
      <section id="founder" className="bg-surface border-y border-line">
        {/* grid-cols-1 (a 0-minimum track) so the one-column phone layout can shrink to a 320px
            screen; an auto track grew to the widest line and scrolled sideways by 33px. */}
        <div className="container-x py-24 grid grid-cols-1 lg:grid-cols-2 gap-14 items-center">
          <div className="relative aspect-square rounded-tile border border-line overflow-hidden">
            {/* MEGA_TASSY_PUBLISH_READY — real founder portrait (public/tassy-founder.png).
                Served through next/image (Nov 27, 2026 speed pass): the raw PNG is 1.5 MB;
                the optimizer serves a right-sized WebP instead (~90% lighter). */}
            <Image
              src="/tassy-founder.png"
              alt="Phil Tassy · Founder · Tassy Transportation"
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover object-top"
            />
          </div>
          <div>
            <div className="eyebrow mb-3">The founder</div>
            <h2 className="h-section">
              Built by a veteran.<br />Held to a higher standard.
            </h2>
            {/* FOUNDER BIO — official version approved by Phil, 2026-11-22.
                Source of truth: founder-bio-official-2026-11-22.md in the
                launch files. Replaces the FIX_PROD_138 text at Phil's direct
                instruction: corrected education arc (Cameroon master's in
                finance and accounting, Penn State IEP, second master's at
                UMGC), his units (4-27 FA Battalion; 15th Engineer Battalion,
                Grafenwöhr 2016–2019, then under the 18th Military Police
                Brigade; 86th ESB), the Army logistics foundation line, and
                two years as a corporate material supervisor. The old closing
                claim ("partner with hospitals, VA centers, and insurance
                brokers to serve hundreds of clients monthly") was REMOVED
                with Phil's approval of the new text — do not restore it
                without his word. No total years of service is stated: the
                FAQ says six, the host brochure says eight, Phil has not ruled. */}
            <p className="mt-6 ink-soft text-lg leading-relaxed max-w-2xl">
              Philippe &ldquo;Phil&rdquo; Tassy didn&rsquo;t take the easy road to get here &mdash; and that&rsquo;s
              exactly what makes Tassy Transportation different.
            </p>
            <p className="mt-4 ink-soft text-lg leading-relaxed max-w-2xl">
              Born and raised in Cameroon, Phil completed his education there in finance
              and accounting, earning a master&rsquo;s degree, before coming to the United
              States to study at Penn State through its Intensive English Program. He then
              enlisted in the U.S. Army. His first duty station was Fort Bliss, Texas, with
              the 4-27 FA Battalion, 2nd Brigade, 1st Armored Division. In Germany, he
              served with the 15th Engineer Battalion in Grafenwöhr, then under the 18th
              Military Police Brigade, and back at Fort Bliss he served as a supply
              sergeant for 86th ESB. While still in uniform, he began a second
              master&rsquo;s &mdash; and completed it after leaving the Army: a master&rsquo;s
              in acquisition and supply chain management from the University of Maryland
              Global Campus. He speaks French and English fluently. His story embodies
              what America is built on.
            </p>
            <p className="mt-4 ink-soft text-lg leading-relaxed max-w-2xl">
              That Army service is where Phil built his strong foundation in
              transportation, supply chain, and logistics. After the Army, he spent two
              years in corporate America as a material supervisor before founding his
              own company.
            </p>
            <p className="mt-4 ink-soft text-lg leading-relaxed max-w-2xl">
              Today, Phil leads Tassy Transportation in Charlotte, NC &mdash; a mission-driven
              company providing veterans, families, and those in need with dignified,
              reliable medical transport, private rides, and specialized services. Today,
              Phil personally drives every ride Tassy runs. Every
              ride reflects our Army values: on time, compliant, and caring.
            </p>
            <p className="mt-4 ink-soft text-lg leading-relaxed max-w-2xl">
              Off duty, Phil is crazy about soccer, technology, and family &mdash; and he
              loves to travel. He also loves the company of Winnie, the family&rsquo;s
              rescue French bulldog &mdash; the dog Winnie Ride is named after.
            </p>
            <p className="mt-5 serif italic text-lg max-w-2xl" style={{ color: 'var(--gold)' }}>
              Community-focused and here to serve those who need us most.
            </p>

            {/* TRACK RECORD. Phil's call, 2026-10-01: the ride COUNT only --
                no rating, no cancellation rate. One number, no clutter.

                15,000+ is BOTH halves of the business and that is why the
                earlier 7,847 was wrong. 7,847 is the Uber side alone, which is
                the half with a screenshot: the W-9 settings page shows entity
                type Business / TASSY TRUCKS LLC / company EIN, and the August
                2026 statement is headed TASSY TRUCKS LLC with 221 completed
                trips. The other half is the student-transport subcontract run
                since 2022 across five metros -- years of school runs, two legs
                a day per child -- and Phil is the one who has counted them.

                So this is the claim FIX_PROD_131 pulled, restored on the
                operator's own count rather than removed for lacking one.
                WORTH HAVING WRITTEN DOWN: the Uber half is evidenced on a
                statement; the student half is not, and a VR&E counsellor or a
                facility compliance officer asking "how do you know" is exactly
                who will ask for it.

                If it is ever refreshed, round DOWN. A number that drifts up
                without something behind it is how the unsourced version got
                onto this page the first time. */}
            <div className="mt-8 rounded-tile border border-line p-6 max-w-xl">
              {/* flex-wrap: on a 320px screen the label drops under the number instead of
                  pushing the card 8px past the edge. */}
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <div className="serif text-5xl font-semibold" style={{ color: 'var(--gold)' }}>
                  15,000+
                </div>
                <div className="text-xs ink-mute uppercase tracking-wider">
                  rides completed<br />since 2022
                </div>
              </div>
              <p className="ink-soft text-sm leading-relaxed mt-5">
                Medical runs, school routes and private trips across Charlotte and four other metros
                &mdash; years on the road before we ever asked anyone to trust us with a ride that mattered.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/pricing" className="btn-primary">See pricing</Link>
              <a href={contact.bookingEmail} className="btn-call">Talk to our team</a>
            </div>
          </div>
        </div>
      </section>

      {/* ───────────── FINAL CTA ───────────── */}
      <section className="bg-cream">
        <div className="container-x py-24 text-center">
          <h2 className="h-section">Ready when you are.</h2>
          <p className="mt-4 ink-soft max-w-xl mx-auto">
            Request a one-time ride or set up a recurring plan — upfront pricing, no surge, no booking fees.
          </p>
          {/* FIX_PROD_131 — one primary + one calm secondary (was 3 equal buttons) */}
          <div className="mt-8 flex justify-center items-center gap-5 flex-wrap">
            <a href={request.ride} className="btn-gold">Request a Ride <ArrowRight size={16} /></a>
            <Link href="/pricing" className="nav-link inline-flex items-center gap-1.5 text-base">
              See plans and pricing <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      {/* ───────────── SISTER SERVICE — T-GIGS (Phil, 2026-11-23) ─────────────
          T-Gigs is the gig-driver weekly-rental arm of the same company (Tassy
          Trucks LLC), and tgigs.app already links back here from its footer.
          This strip lets tassytrucks.com traffic find it without confusing
          riders: it sits below the final CTA, clearly labelled a sister
          service — it is not a seventh Tassy service line. Deep link to the
          weekly-rental page; copy invites drivers to look/apply and never
          promises a car is available today (that page shows live status).
          (Phil, 2026-12-10): this section now carries the footer band's
          fuller copy, and TgigsSisterBand no longer renders on the homepage —
          the two banners were stacking here; this is the only one left. */}
      <section className="bg-cream">
        <div className="container-x pb-24">
          <div className="rounded-tile border border-line p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-6 justify-between">
            <div className="max-w-xl">
              {/* T-Gigs logo (Phil, 2026-11-23): the sister service's own mark,
                  above the eyebrow so the card reads as T-Gigs at a glance. */}
              <img src={TGIGS_LOGO_DATA_URI} alt="T-Gigs" className="h-11 w-auto mb-4" />
              <div className="eyebrow gold-text">From our sister service · T-Gigs</div>
              <h3 className="serif text-2xl font-semibold mt-2">Need a car to drive for work?</h3>
              <p className="ink-soft text-sm leading-relaxed mt-2">
                Weekly car rentals for gig drivers — from $370/week, maintenance included, no
                credit check. Drive for Uber, Lyft, DoorDash and more across North Carolina.
              </p>
            </div>
            <a
              href="https://www.tgigs.app/rent/weekly-car-rental-charlotte"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary shrink-0 inline-flex items-center gap-1.5"
            >
              See weekly rentals <ArrowRight size={16} />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
