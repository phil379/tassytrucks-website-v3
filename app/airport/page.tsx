import type { Metadata } from 'next';
import { Suspense } from 'react';
import RequestForm from '@/components/request/RequestForm';
import { BOOKINGS_PAUSED_MESSAGE, bookingsPaused } from '@/lib/bookings-paused';
import { rideTrackingEnabled } from '@/lib/ride-link';
import { hotelBySlug, hotelQuote } from '@/lib/hotel-price';
import { hotelQuoteServer } from '@/lib/hotel-price.server';
import { CLT_TERMINAL } from '@/lib/hotel-zones';
import { markTextLinkOpened } from '@/lib/text-to-book-db.server';
import { textToBookActive } from '@/lib/text-to-book';
import { formatUsd } from '@/lib/quote';
import { AirportRates } from '@/components/pricing/PriceTable';

/**
 * /airport?hotel=<slug> — the landing page for a hotel's guests.
 *
 * Not indexed: it exists for a link or a card a concierge hands out, not for search. NO PRICE IS
 * PRINTED ANYWHERE ELSE (cards, PDFs), so the number can change without reprinting; this page
 * asks the quote engine for it on every load and never types a dollar amount.
 *
 * `?hotel=` only names the hotel and pre-fills its address. The price is decided on the server
 * from the two addresses when the guest books (app/api/trip-request), so adding `?hotel=` to any
 * link changes nothing about what a ride costs.
 */
export const metadata: Metadata = {
  title: 'Airport ride from your hotel',
  description: 'A reserved luxurious SUV between your Charlotte hotel and the airport.',
  robots: { index: false, follow: false },
  alternates: { canonical: '/airport' },
};

// The introductory price depends on the date and on rides already booked, and the Maps key is
// read at request time (same reason as /request).
export const dynamic = 'force-dynamic';

export default async function AirportPage({
  searchParams,
}: {
  searchParams: { hotel?: string; dir?: string; ttb?: string };
}) {
  // A link from a text-to-book reply: note that it was opened, ONLY while TEXT_TO_BOOK_MODE is on.
  // With the mode off this page behaves exactly as before: no database write, no time prefill.
  const textLinks = textToBookActive();
  if (textLinks) await markTextLinkOpened(searchParams.ttb);
  const hotel = hotelBySlug(searchParams.hotel);
  const fromAirport = searchParams.dir === 'from';
  const googleMapsApiKey = process.env.GOOGLE_MAPS_API_KEY;

  const hotelPlace = hotel
    ? { address: hotel.address, placeId: hotel.placeId, lat: hotel.lat, lng: hotel.lng }
    : null;
  const airportPlace = {
    address: `${CLT_TERMINAL.label}, ${CLT_TERMINAL.address}`,
    placeId: CLT_TERMINAL.placeId,
    lat: CLT_TERMINAL.lat,
    lng: CLT_TERMINAL.lng,
  };
  const pickup = fromAirport ? airportPlace : hotelPlace;
  const dropoff = fromAirport ? hotelPlace : airportPlace;

  // The confirmed price, from the engine. One way; the form shows the round trip when ticked.
  const quote =
    hotel && pickup && dropoff
      ? await hotelQuoteServer({ serviceLine: 'concierge', pickup, dropoff })
      : null;
  // Same rules without the database, if it could not be reached.
  const shown = quote ?? (hotel && pickup && dropoff ? hotelQuote({ serviceLine: 'concierge', pickup, dropoff, introRidesUsed: 0 }) : null);

  return (
    <div className="bg-cream">
      <section className="container-x py-10 sm:py-14">
        <div className="max-w-2xl mx-auto">
          <p className="eyebrow">Tassy Concierge</p>
          <h1 className="h-display serif mt-2">
            {hotel
              ? fromAirport
                ? `Airport to ${hotel.label}`
                : `${hotel.label} to the airport`
              : 'Airport rides in Charlotte'}
          </h1>
          <p className="ink-soft mt-4 text-lg">
            A reserved luxurious SUV and a professional driver, booked for the time you choose.
          </p>

          {hotel && shown && (
            <div className="card-tile mt-6 p-5" data-testid="hotel-flat-price">
              <p className="ink-soft text-sm">
                {fromAirport ? 'Airport to your hotel' : 'Your hotel to the airport'}, one way
              </p>
              <p className="serif text-4xl mt-1">{formatUsd(shown.oneWayChargedCents)}</p>
              <p className="ink-soft text-sm mt-1">
                Flat price, any hour. Weekends, holidays and early mornings cost the same.
              </p>
            </div>
          )}

          {/* The airport flat bands, generated from the quote engine (PriceTable /
              lib/price-table.ts) — never a typed number. Shown ONLY when no hotel price
              is on the page: a listed hotel's flat price and the airport table's Uptown
              band are different numbers for similar trips, and the two never appear
              side by side. */}
          {!hotel && (
            <div className="mt-6" data-testid="airport-flat-rates">
              <h2 className="serif text-xl font-semibold">
                Flat price to and from CLT, quoted at booking
              </h2>
              <div className="mt-4">
                <AirportRates />
              </div>
            </div>
          )}

          <div className="card-tile mt-6 p-6 sm:p-8">
            {bookingsPaused() ? (
              // The pause switch (lib/bookings-paused.ts): same notice as
              // /request — this page embeds the same public booking form.
              <p className="text-lg">{BOOKINGS_PAUSED_MESSAGE}</p>
            ) : (
              <Suspense fallback={<p className="ink-mute">Loading the form…</p>}>
                <RequestForm
                  initialService="concierge"
                  servicePreselected
                  textLinkPrefill={textLinks}
                  googleMapsApiKey={googleMapsApiKey}
                  rideTrackingEnabled={rideTrackingEnabled()}
                  hotelPrefill={
                    pickup && dropoff
                      ? {
                          pickup,
                          dropoff,
                          // The server's price, so the form opens on it and never shows the normal ladder's.
                          price: shown ? { slug: shown.slug, chargedCents: shown.chargedCents } : undefined,
                        }
                      : undefined
                  }
                />
              </Suspense>
            )}
          </div>

          <p className="ink-soft text-sm mt-6 text-center">
            Prefer to talk to someone?{' '}
            <a className="underline tap-target" href="tel:+17049418508">
              (704) 941-8508
            </a>
          </p>
        </div>
      </section>
    </div>
  );
}
