import { mintStaffMarker } from '@/lib/staff-booking.server';

/**
 * The staff door into the Winnie booking form.
 *
 * Winnie Ride is not taking public bookings: /request?service=winnie (and the
 * legacy ?service=pet alias) redirects to /winnie and its join list. The one
 * exception is staff — a signed marker in the `staff` query parameter is
 * verified server-side (lib/staff-booking.server.ts) and falls through to the
 * form. Specs that exercise the Winnie FORM therefore arrive the way Liz's
 * "Book a ride for a caller" link does: with a marker.
 *
 * The secret is the known test value playwright.config.ts sets on the 3941
 * and 3947 servers ('pw-staff-secret'). The mint runs in THIS process, so the
 * same value is defaulted here when the environment does not already carry
 * one — the config loads .env.local into the test process, and a real secret
 * there would mint markers the test servers cannot verify.
 */
if (!process.env.STAFF_BOOKING_SECRET) {
  process.env.STAFF_BOOKING_SECRET = 'pw-staff-secret';
}

/** A freshly minted staff URL for the Winnie booking form. */
export function staffWinnieUrl(): string {
  const marker = mintStaffMarker();
  if (!marker) {
    throw new Error('mintStaffMarker returned null — STAFF_BOOKING_SECRET is not set in the test process');
  }
  return `/request?service=winnie&staff=${marker}`;
}
