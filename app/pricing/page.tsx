import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { request, seoRequest } from '@/lib/request-links';
import {
  CARE, CARE_WAV, CONCIERGE as CONCIERGE_CARD, RECOVERY, TREATMENT_DAY, WINNIE as WINNIE_CARD,
  ESCORT_CENTS, SURCHARGES,
  bandLabel, dollars, overBandLabel, roundTripCents,
} from '@/lib/quote';
import RateTable, { pairRows, returnRows, type Row } from '@/components/pricing/RateTable';
import { AirportRates } from '@/components/pricing/PriceTable';
import { buildPriceTable } from '@/lib/price-table';
import { WAV_PARTNER_LINE } from '@/lib/wav';
import { WHEELCHAIR_JOIN_HREF, WHEELCHAIR_TRANSFER_LINE } from '@/lib/wheelchair-waitlist';
import { SCHOLAR_LADDER, SCHOLAR_RATES, usd } from '@/lib/school-routes';
import { TREATMENT_DAY_DRIVER } from '@/lib/copy';

/** Wait rates, read from the rate cards (not typed), for the lines that include some on-site wait. */
const WAIT_LINES = [
  { label: 'Tassy Care', card: CARE },
  { label: 'Tassy Recovery', card: RECOVERY },
  { label: 'Winnie Ride', card: WINNIE_CARD },
  { label: 'Tassy Care WAV', card: CARE_WAV },
]
  .filter((w) => w.card.waitIncludedMin > 0)
  .map((w) => ({ label: w.label, cents: w.card.waitOverage }));

/**
 * The "from" prices in the description are GENERATED from lib/price-table.ts (which
 * derives them from lib/quote.ts), never typed: this description used to carry its own
 * hand-typed copies, the last typed prices on the page.
 */
const PRICE_TABLE = buildPriceTable();
const FROM_BY_KEY = Object.fromEntries(PRICE_TABLE.lines.map((l) => [l.key, l.from]));

export const metadata: Metadata = {
  title: 'Pricing — flat rates by distance in Charlotte',
  description: `Charlotte medical, pet and premium transport priced by distance. Tassy Care from ${FROM_BY_KEY.care}, Recovery from ${FROM_BY_KEY.recovery}, Concierge from ${FROM_BY_KEY.concierge}, Winnie Ride from ${FROM_BY_KEY.winnie}. No surge.`,
  alternates: { canonical: '/pricing' },
  openGraph: { type: 'website', url: '/pricing', images: ['/og-image/pricing'] },
};

/**
 * DERIVED, not typed. These tables were hand-written copies of the rate cards
 * until 2026-09-30, when Winnie was repriced in lib/quote.ts and this page kept
 * advertising the old fare — the engine said $69, the pricing page said $49,
 * and the pricing page is the one the customer reads. Two sources of truth for
 * a price is not a style problem; it is a promise the business cannot keep.
 *
 * RateTable and these row builders moved to components/pricing/RateTable.tsx on
 * 2026-10-02 so /charlotte/wheelchair-transport can print the same numbers
 * without a second copy of them. Reprice in lib/quote.ts and every surface
 * follows on the next build.
 */
const MEDICAL: Row[] = pairRows(CARE, RECOVERY);
const CONCIERGE: Row[] = returnRows(CONCIERGE_CARD);
const WINNIE: Row[] = returnRows(WINNIE_CARD);
const WAV: Row[] = returnRows(CARE_WAV);
// Treatment Day beside two ordinary Care legs, both read from lib/quote.ts: the
// premium is visible and cannot drift from what the request form charges.
const TREATMENT_ROWS: Row[] = [
  ...TREATMENT_DAY.bands.map((band, i) => ({
    band: bandLabel(TREATMENT_DAY.bands, i),
    a: dollars(roundTripCents(CARE, CARE.bands[i]!.cents)),
    b: dollars(band.cents),
  })),
  { band: overBandLabel(TREATMENT_DAY.bands), a: 'Call us', b: 'Call us' },
];
const TREATMENT_HREF = seoRequest('nemt', { source: 'pricing', flat: '1' });

const PLANS = [
  {
    name: 'Standing Ride Plan',
    save: '15% off',
    body: 'Your standing appointment, the same driver at the same time every week. Minimum eight legs a month, each ride billed after the ride, priority over one-off bookings.',
  },
  {
    name: 'Care Pack 10',
    save: '10% off',
    body: 'Ten rides paid up front, good for a year. For treatment cycles and follow-ups that do not fall on a fixed day.',
  },
  {
    name: 'Facility Account',
    save: 'On account',
    body: 'Clinics and surgery centers book on account — no card taken — and get one weekly invoice (Net 7).',
  },
];

export default function PricingPage() {
  return (
    <>
      <section className="border-b border-line">
        <div className="container-x py-16">
          <div className="eyebrow">Pricing</div>
          <h1 className="serif mt-3 text-4xl md:text-5xl font-semibold max-w-3xl leading-[1.08]">
            Know your price before you book.
          </h1>
          <p className="ink-soft mt-5 max-w-2xl text-lg leading-relaxed">
            Flat rates by distance across Charlotte and Mecklenburg County. No meter
            running, no surge, no surprise at the end. Your exact price is shown
            before you book, and it does not move afterward.
          </p>
          <Link href={request.ride} className="btn-gold mt-7 inline-flex items-center gap-2">
            Get your price <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="bg-surface border-b border-line">
        <div className="container-x py-14">
          <h2 className="h-section max-w-2xl">Medical transport</h2>
          <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <RateTable
              heading="Tassy Care &amp; Tassy Recovery"
              note="Tassy Care is one way, for appointments you get yourself to and from. Tassy Recovery is the ride home after a procedure — it covers the trip there, the wait, and the trip home. Ask your facility first whether they will discharge to a paid escort — some will, some require a family member, and it is better to know before the day."
              colA="Tassy Care"
              colASub="one way"
              colB="Tassy Recovery"
              colBSub="there and back · 20 min wait"
              rows={MEDICAL}
              href={request.nemt}
              cta="Request a medical ride"
            />
            <div className="flex flex-col gap-6">
              {/* Published from 2026-09-30. This card used to say "we quote your route on
                  the call rather than print a rate we cannot hold to" — which made the one
                  passenger least able to chase a phone call the only one who had to. The
                  vehicles come from the partner network either way; the number is now a
                  commitment Tassy holds by subcontract instead of a callback. */}
              <RateTable
                id="treatment-day"
                heading="Tassy Care &mdash; Treatment Day"
                note={`One flat price for the round trip to recurring visits, in a late-model SUV that is wiped down before your ride. Your driver takes you there and comes back when you call. Treatment Day is $11 more than two one-way Care rides: that covers the late-model SUV and a driver ${TREATMENT_DAY_DRIVER}, with no wait charges however long the day runs. A companion rides free. Add-ons for early mornings, nights, weekends and holidays are shown before you book.`}
                colA="Two Care rides"
                colASub="there, then back"
                colB="Treatment Day"
                colBSub="round trip, one flat price"
                rows={TREATMENT_ROWS}
                href={TREATMENT_HREF}
                cta="Set up flat-price rides"
              />
              <RateTable
                id="wheelchair"
                heading="Tassy Care WAV &mdash; wheelchair (not open yet)"
                note={`${WAV_PARTNER_LINE} These are the published prices for when the service opens. ${WHEELCHAIR_TRANSFER_LINE}`}
                colA="One way"
                colASub="ramp-equipped vehicle"
                colB="There and back"
                colBSub="20 min wait included"
                rows={WAV}
                href={WHEELCHAIR_JOIN_HREF}
                cta="Join the wheelchair list"
              />
              <div className="card-tile">
                <h3 className="serif text-xl font-semibold">Tassy Scholar</h3>
                {/* Scholar family routes are FORMING (Phil, 2026-12-01): seats on fixed
                    school routes, per student per month. The figures come from
                    lib/school-routes.ts, the same source /school reads. A parent
                    reserves a seat and pays nothing until the route opens. No
                    insurance or coverage claim belongs on this card. */}
                <p className="ink-soft mt-2 text-sm leading-relaxed">
                  <strong className="text-cream-text">Now forming routes.</strong> Seats on a fixed
                  morning and afternoon route, door to door, same driver daily. Per student, per month:
                </p>
                <ul className="ink-soft mt-3 space-y-1 text-sm leading-relaxed">
                  <li>
                    <strong className="text-cream-text">Shared route, round trip:</strong>{' '}
                    {usd(SCHOLAR_RATES.sharedSchoolYear)} on the school-year plan (10 monthly payments),{' '}
                    {usd(SCHOLAR_RATES.sharedMonthToMonth)} month to month
                  </li>
                  <li>
                    <strong className="text-cream-text">One way:</strong> {usd(SCHOLAR_RATES.oneWay)}
                  </li>
                  <li>
                    <strong className="text-cream-text">Dedicated:</strong> {usd(SCHOLAR_RATES.dedicated)}{' '}
                    (limited availability)
                  </li>
                </ul>
                <p className="ink-soft mt-3 text-sm leading-relaxed">
                  Your price steps down as your route fills:{' '}
                  {SCHOLAR_LADDER.map((l) => `${l.seats} ${usd(l.price)} each`).join(' · ')}. Reserve a
                  seat — no charge until your route opens.
                </p>
                <p className="ink-soft mt-3 text-sm leading-relaxed">
                  Scholar prices can rise only at a term reset — in August or January — set from
                  that day’s seat count, and only with 30 days’ written notice.
                </p>
                <p className="ink-soft mt-3 text-sm leading-relaxed">
                  Schools, districts and case managers: daily routes are a different product,
                  priced per leg by how many stops the route has rather than by the mile, and
                  quoted on account.
                </p>
                <Link href="/school#reserve" className="btn-gold mt-5 inline-flex items-center gap-2">
                  Reserve a seat <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="container-x py-14">
          <h2 className="h-section max-w-2xl">Premium and pet transport</h2>
          <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <RateTable
              heading="Tassy Concierge"
              note="Airport, golf, dinner, events, collecting a client from their hotel. A reserved vehicle and a professional driver, booked for a time you chose. Nothing medical — a round trip is two reserved legs, and the driver is released in between. If you need the car to wait for you, book Tassy Recovery instead."
              colA="One way"
              colASub="reserved for your time"
              colB="Round trip"
              colBSub="two reserved legs"
              rows={CONCIERGE}
              href={request.vip}
              cta="Reserve a car"
            />
            <RateTable
              heading="Winnie Ride — pet transport (not open yet)"
              note="Winnie Ride is forming now; booking opens when the service launches. These are the published prices for when it opens. Dedicated pet transport to the vet, groomer, daycare or boarding — and you do not travel with them. We collect your animal, hand them over by name, and bring them back. There-and-back includes 20 minutes of wait. Second pet $15."
              colA="One way"
              colASub="you stay at work"
              colB="There and back"
              colBSub="20 min wait included"
              rows={WINNIE}
              href={request.winnie}
              cta="Join the Winnie list"
            />
          </div>
          {/* One airport row group, from the same PriceTable data as /airport
              (lib/price-table.ts via lib/airport-price.ts) — never typed here. */}
          <div className="mt-6" data-testid="airport-flat-rates">
            <AirportRates />
          </div>
        </div>
      </section>

      <section className="bg-surface border-b border-line">
        <div className="container-x py-14">
          <h2 className="h-section max-w-2xl">
            If you ride with us often, stop paying per ride.
          </h2>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {PLANS.map((p) => (
              <div key={p.name} className="card-tile">
                <h3 className="serif text-lg font-semibold">{p.name}</h3>
                <div className="mt-1 text-lg font-bold text-[color:var(--gold)]">{p.save}</div>
                <p className="ink-soft mt-2 text-sm leading-relaxed">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="container-x py-14">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h2 className="serif text-2xl font-semibold">What can change the price</h2>
              {/* Every amount below renders from lib/quote.ts (SURCHARGES, the cards,
                  ESCORT_CENTS) — the values are the engine's, only the words are typed. */}
              <ul className="ink-soft mt-4 space-y-2 text-sm leading-relaxed">
                <li>
                  Before 6am: <strong className="text-cream-text">+{dollars(SURCHARGES.afterHours)}</strong>
                  {' '}(not on Tassy Concierge — and never on Tassy Recovery: an early
                  Recovery pickup is the flat price)
                </li>
                <li>
                  From 8pm on: <strong className="text-cream-text">+{dollars(SURCHARGES.afterHours)}</strong>
                  {' '}(not on Tassy Concierge)
                </li>
                <li>Weekends: <strong className="text-cream-text">+{dollars(SURCHARGES.weekend)}</strong></li>
                <li>
                  New Year&apos;s Day, Memorial Day, July 4, Labor Day, Thanksgiving and Christmas Day:{' '}
                  <strong className="text-cream-text">+{dollars(SURCHARGES.holiday)}</strong>, in place of the weekend charge
                </li>
                <li>
                  Airport trips: the flat price to or from Charlotte Douglas carries{' '}
                  <strong className="text-cream-text">no surcharges</strong> — no weekend,
                  holiday or after-hours charge.
                </li>
                <li>
                  Extra passenger: <strong className="text-cream-text">+{dollars(CARE.perExtra)}</strong> on Tassy Care.
                  Recovery and Tassy Concierge have no per-person charge: the price covers everyone
                  riding with you (Concierge seats up to 6; larger groups, call us).
                </li>
                <li>
                  Tassy Escort on Recovery: <strong className="text-cream-text">+{dollars(ESCORT_CENTS)}</strong> — your
                  driver comes in 15 minutes early and walks them out to the car
                </li>
                <li>
                  Wait beyond what is included, per 30 minutes:{' '}
                  {WAIT_LINES.map((w, i) => (
                    <span key={w.label}>
                      {i > 0 ? ', ' : ''}
                      {w.label} <strong className="text-cream-text">{dollars(w.cents)}</strong>
                    </span>
                  ))}
                  . It is quoted to you <strong className="text-cream-text">before</strong> it is charged, never after
                </li>
              </ul>
              <p className="ink-soft mt-4 text-sm leading-relaxed">
                Surcharges are charged once per dispatch, not once per leg. A round trip is
                one driver on one day.
              </p>
            </div>
            <div>
              <h2 className="serif text-2xl font-semibold">The small print, in plain words</h2>
              <p className="ink-soft mt-4 text-sm leading-relaxed">
                Prices are for Charlotte and Mecklenburg County and are confirmed by a
                dispatcher before your trip is booked. Tolls and extra wait are quoted in
                advance. Tassy Transportation provides transportation and passenger
                assistance — it is not an ambulance service and does not provide emergency
                care, home health, medication administration, diagnosis or treatment. In an
                emergency, call 911.
              </p>
              <Link
                href={request.ride}
                className="btn-gold mt-6 inline-flex items-center gap-2"
              >
                Get your price <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
