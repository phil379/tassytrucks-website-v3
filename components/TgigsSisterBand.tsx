'use client';

import { Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { TGIGS_LOGO_DATA_URI } from '@/app/tgigs-logo-data';

/**
 * The T-Gigs sister-service band (Phil, 2026-11-23; rebuilt to standard
 * 2026-12-04): T-Gigs is the gig-driver weekly-rental arm of the same company
 * (Tassy Trucks LLC), and tgigs.app links back here — this is the reciprocal
 * link. Phil (2026-12-04, twice): neither the plain text list item nor a
 * miniature card squeezed into the footer column meets the standard — the
 * display must match the wide bordered card tgigs.app shows for Tassy above
 * its own footer: logo, eyebrow, headline, copy, and a gold button. So the
 * link lives here as a full-width band above the footer grid, on every page.
 * Deep link to the weekly-rental page, not the T-Gigs homepage, and no
 * availability promise: that page shows live status.
 *
 * ONE exception (Phil, 2026-12-07): hotel guest pages (/airport?hotel=…)
 * carry exactly one price — the hotel's fare. The band's "$370/week" is a
 * second price on a partner's page, so the band does not render there. That
 * is why this is a client component: the root layout (and so the Footer)
 * never sees the query string; the pathname + params are read here instead.
 *
 * SECOND exception (Phil, 2026-12-10): the homepage carries its own
 * sister-service section (app/page.tsx), so the two banners stacked there —
 * the band does not render on '/'. The homepage section now carries this
 * band's fuller copy; the band remains the T-Gigs link on every other page.
 */
function Band() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  if (pathname === '/') return null;
  if (pathname === '/airport' && searchParams.has('hotel')) return null;
  return (
          <div className="container-x pt-14">
            <div className="flex flex-col gap-6 rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-8 sm:px-10 sm:py-10 md:flex-row md:items-center md:justify-between">
              <div className="max-w-2xl">
                <span className="inline-block overflow-hidden rounded-lg bg-[#F4EFE0] px-4 py-2.5">
                  <img src={TGIGS_LOGO_DATA_URI} alt="T-Gigs" className="h-12 w-auto" loading="lazy" />
                </span>
                <div className="eyebrow mt-5" style={{ color: 'var(--gold)' }}>From our sister service · T-Gigs</div>
                <div className="serif mt-2 text-3xl font-semibold leading-tight sm:text-4xl">Need a car to drive for work?</div>
                <p className="mt-3 leading-relaxed opacity-75">
                  Weekly car rentals for gig drivers — from $370/week, maintenance included, no
                  credit check. Drive for Uber, Lyft, DoorDash and more across North Carolina.
                </p>
              </div>
              <a
                href="https://www.tgigs.app/rent/weekly-car-rental-charlotte"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-gold shrink-0"
              >
                See weekly rentals <ArrowRight className="ml-2 inline" size={18} />
              </a>
            </div>
          </div>
  );
}

export default function TgigsSisterBand() {
  return (
    <Suspense fallback={null}>
      <Band />
    </Suspense>
  );
}
