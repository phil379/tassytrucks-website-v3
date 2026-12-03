import { ImageResponse } from 'next/og';
import { LOGO_DATA_URI } from '../../og-logo-data';

export const runtime = 'edge';

// Winnie pages get the sage accent variant; everything else stays gold.
const WINNIE_SLUGS = new Set([
  'pet-transport',
  'vet-appointment-rides',
  'post-surgery-pet-transport',
  'pet-boarding-transport',
  'calm-pet-transport',
  'dog-grooming-pickup',
  'veterinary',
  'winnie-vs-uber-pet-vs-lyft-pet',
  'winnie',
]);

// Brand display names override per-word capitalization for whole slugs.
// Names match each page's own current branding (checked 2026-12-03):
// /recover is Tassy Recovery and /vip is Tassy Concierge — the retired
// "Tassy Guardian" / "VIP Concierge" names no longer appear on the site.
const BRAND_NAMES: Record<string, string> = {
  nemt: 'Tassy Care',
  renew: 'Tassy Wellness',
  recover: 'Tassy Recovery',
  school: 'Tassy Scholar',
  // MEGA_TASSY_PUBLISH_READY — service-page OG slugs
  vip: 'Tassy Concierge',
  winnie: 'Winnie Ride',
  pricing: 'Pricing & Subscriptions',
};

const prettify = (slug: string) =>
  BRAND_NAMES[slug] ??
  slug
    .split('-')
    .map((w) => (w === 'nemt' ? 'NEMT' : w === 'vs' ? 'vs' : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');

export async function GET(
  req: Request,
  { params }: { params: { slug: string } },
) {
  const { searchParams } = new URL(req.url);
  const title = searchParams.get('title') ?? prettify(params.slug);
  const accent = WINNIE_SLUGS.has(params.slug) ? '#7C9A5C' : '#C8932E'; // FIX_PROD_023 gold solid (was #E5A93B)

  // Share-card design (Phil, 2026-12-03): the card carries the real Tassy
  // logo — the oval emblem the site header itself renders — instead of the
  // generic gold "T" tile the old design used. The artwork comes from
  // og-logo-data.ts as an embedded data URI: fetching image assets at
  // render time produced an empty render in this deployment (2026-11-22).
  // The emblem sits in a black tile, the same treatment the site header
  // gives it, on the brand canvas.
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 64,
          background: '#0D1117',
          color: '#F4EFE0',
          fontFamily: 'Georgia, serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#000000',
              borderRadius: 20,
              border: '1px solid rgba(244,239,224,0.18)',
              padding: '14px 18px',
            }}
          >
            <img src={LOGO_DATA_URI} width={238} height={158} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 34, letterSpacing: 5, textTransform: 'uppercase' }}>
              Tassy Transportation
            </div>
            <div style={{ fontSize: 25, fontStyle: 'italic', color: accent }}>
              We Transport With Care
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
          <div style={{ width: 72, height: 7, background: accent }} />
          <div style={{ fontSize: 88, fontWeight: 600, lineHeight: 1.05, maxWidth: 1050 }}>
            {title}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, fontSize: 26, opacity: 0.85 }}>
          <div style={{ width: 64, height: 6, background: accent }} />
          <div>Charlotte, NC · SDVOSB · (704) 941-8508</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
