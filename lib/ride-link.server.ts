import type { SupabaseClient } from '@supabase/supabase-js';
import { TRIP_REQUESTS_TABLE } from '@/lib/supabase-admin';
import type { RideLinkStore, RideTripRecord } from '@/lib/ride-link';

/**
 * SERVER ONLY. The Supabase-backed store for lib/ride-link.ts.
 *
 * Reads are deliberately narrow: drivers -> first_name only (never last_name or phone), vehicles ->
 * color, make, model and plate only (the plate joined the page under Phil's 2026-11-21
 * identification standard — first name, vehicle model, plate; nothing else about the vehicle is
 * read). The trip row is mapped to RideTripRecord immediately, so no
 * price, pay or contact field travels any further than this function. Every failure throws, and the
 * callers turn a throw into the neutral page (the public page) or a 503 (the internal endpoint).
 *
 * The PARENT (Scholar) audience has its own, separate reads, used only on that path: the student
 * record (first_name, parent_phone, parent_sms_consent — the mint's recipient source), the vehicle
 * WITH its plate, and the driver's headshot as a short-lived signed URL. The published Scholar
 * standard promises a parent the driver's name, photo, vehicle make and plate before pickup; the
 * rider/family reads above keep their stricter limits and are not widened by any of this.
 */

export const RIDE_TOKENS_TABLE = 'ride_tracking_tokens';
/** RLINK_01: the raw URL of each minted link, kept for TassyOps dispatch (service role only). */
export const RIDE_LINK_URLS_TABLE = 'ride_link_urls';

/** The private bucket drivers.photo_url paths live in (migration 20261202T0200, tassy-ops project). */
export const DRIVER_PHOTOS_BUCKET = 'driver_photos';
/** A preview/link mint, not a durable address — the same 5 minutes TassyOps uses. */
const PHOTO_URL_SECONDS = 300;

type Row = Record<string, unknown>;

function str(v: unknown): string | null {
  return typeof v === 'string' && v ? v : null;
}

function toTrip(r: Row): RideTripRecord {
  const details = r.trip_details;
  return {
    id: String(r.id),
    status: str(r.status),
    driverId: str(r.driver_id),
    vehicleId: str(r.vehicle_id),
    pickupAddress: str(r.pickup_address),
    dropoffAddress: str(r.dropoff_address),
    studentId: str(r.student_id),
    requestedAt: str(r.requested_at),
    scheduledFor: str(r.scheduled_for),
    completedAt: str(r.completed_at),
    contactPhone: str(r.contact_phone),
    serviceLine: str(r.service_line),
    // The column exists in production (TassyOps), not in this repo's migrations: absent reads as null.
    contactSmsConsent: typeof r.contact_sms_consent === 'boolean' ? r.contact_sms_consent : null,
    tripDetails: details && typeof details === 'object' && !Array.isArray(details) ? (details as Record<string, unknown>) : null,
  };
}

export function supabaseRideStore(db: SupabaseClient): RideLinkStore {
  return {
    async getTrip(tripId) {
      // `*` rather than a column list: contact_sms_consent is not in every environment's schema, and
      // naming a missing column fails the whole query. toTrip() keeps only the fields listed above.
      const { data, error } = await db.from(TRIP_REQUESTS_TABLE).select('*').eq('id', tripId).maybeSingle();
      if (error) throw new Error(`trip lookup: ${error.message}`);
      return data ? toTrip(data as Row) : null;
    },

    async getDriverFirstName(driverId) {
      const { data, error } = await db.from('drivers').select('first_name').eq('id', driverId).maybeSingle();
      if (error) throw new Error(`driver lookup: ${error.message}`);
      return str((data as Row | null)?.first_name);
    },

    async getVehicle(vehicleId) {
      const { data, error } = await db.from('vehicles').select('color, make, model, plate').eq('id', vehicleId).maybeSingle();
      if (error) throw new Error(`vehicle lookup: ${error.message}`);
      if (!data) return null;
      const r = data as Row;
      return { color: str(r.color), make: str(r.make), model: str(r.model), plate: str(r.plate) };
    },

    async getVehicleWithPlate(vehicleId) {
      // Parent audience only (see the header): the Scholar page shows the plate.
      const { data, error } = await db.from('vehicles').select('color, make, model, plate').eq('id', vehicleId).maybeSingle();
      if (error) throw new Error(`vehicle lookup: ${error.message}`);
      if (!data) return null;
      const r = data as Row;
      return { color: str(r.color), make: str(r.make), model: str(r.model), plate: str(r.plate) };
    },

    async getStudent(studentId) {
      const { data, error } = await db
        .from('students')
        .select('first_name, parent_phone, parent_sms_consent')
        .eq('id', studentId)
        .maybeSingle();
      if (error) throw new Error(`student lookup: ${error.message}`);
      if (!data) return null;
      const r = data as Row;
      return {
        firstName: str(r.first_name),
        parentPhone: str(r.parent_phone),
        parentSmsConsent: typeof r.parent_sms_consent === 'boolean' ? r.parent_sms_consent : null,
      };
    },

    async getDriverPhotoUrl(driverId) {
      // Fails soft by design: no photo on file, a missing photo_url column (migration
      // 20261202T0200 unapplied) or a missing bucket all read as "no photo" — the page
      // falls back to initials and must never turn neutral over a headshot.
      try {
        const { data, error } = await db.from('drivers').select('photo_url').eq('id', driverId).maybeSingle();
        if (error || !data) return null;
        const path = str((data as Row).photo_url);
        if (!path) return null;
        const signed = await db.storage.from(DRIVER_PHOTOS_BUCKET).createSignedUrl(path, PHOTO_URL_SECONDS);
        if (signed.error) return null;
        return str(signed.data?.signedUrl);
      } catch {
        return null;
      }
    },

    async getEvents(tripId) {
      const { data, error } = await db
        .from('trip_events')
        .select('event, at')
        .eq('trip_id', tripId)
        .order('at', { ascending: true })
        .limit(200);
      if (error) throw new Error(`events lookup: ${error.message}`);
      return ((data ?? []) as Row[]).map((r) => ({ event: String(r.event), at: String(r.at) }));
    },

    async getDriverLocation(tripId) {
      // LIVE_MAP_01: the latest fix the driver's phone reported for THIS trip — the token's
      // trip only, never another trip's, never the driver's wider history. Fails soft by
      // design: before the migration lands the table does not exist, and a ride page must
      // show its stages without a map rather than turn neutral over a missing fix. Callers
      // gate on the service line before ever calling this (premium lines only).
      try {
        const { data, error } = await db
          .from('trip_location_pings')
          .select('lat, lng, recorded_at')
          .eq('trip_id', tripId)
          .order('recorded_at', { ascending: false })
          .limit(1);
        if (error || !data || data.length === 0) return null;
        const r = data[0] as Row;
        const lat = typeof r.lat === 'number' ? r.lat : null;
        const lng = typeof r.lng === 'number' ? r.lng : null;
        const at = str(r.recorded_at);
        if (lat === null || lng === null || !at) return null;
        return { lat, lng, at };
      } catch {
        return null;
      }
    },

    async insertToken(row) {
      const { data, error } = await db
        .from(RIDE_TOKENS_TABLE)
        .insert({ trip_id: row.tripId, token_hash: row.tokenHash, expires_at: row.expiresAt, audience: row.audience })
        .select('id')
        .single();
      if (error || !data) throw new Error(`token insert: ${error?.message ?? 'no row'}`);
      return { id: String((data as Row).id) };
    },

    async hasIssued(tripId, audience) {
      const { data, error } = await db
        .from(RIDE_TOKENS_TABLE)
        .select('id')
        .eq('trip_id', tripId)
        .eq('audience', audience)
        .is('revoked_at', null)
        .limit(1);
      if (error) throw new Error(`token issued lookup: ${error.message}`);
      return Array.isArray(data) && data.length > 0;
    },

    async recordLinkUrl(row) {
      const { error } = await db.from(RIDE_LINK_URLS_TABLE).insert({
        token_id: row.tokenId,
        trip_id: row.tripId,
        audience: row.audience,
        url: row.url,
        expires_at: row.expiresAt,
      });
      if (error) throw new Error(`link url insert: ${error.message}`);
    },

    async revokeIssued(tripId, audience) {
      // The token half is load-bearing — a failure must stop the replace, so it throws (the
      // caller turns that into a 503 and nothing is minted).
      const { error } = await db
        .from(RIDE_TOKENS_TABLE)
        .update({ revoked_at: new Date().toISOString() })
        .eq('trip_id', tripId)
        .eq('audience', audience)
        .is('revoked_at', null);
      if (error) throw new Error(`token revoke: ${error.message}`);
      // The URL half is bookkeeping. Before RLINK_01 is applied the table does not exist and
      // there are no URL rows to mark; if it does exist, this stamps the same rows the token
      // update just revoked, so TassyOps stops offering the dead link. A failure here is logged,
      // never fatal: worst case the trip page offers a link the ride page itself answers with
      // the neutral page, and a fresh replace fixes it.
      const { error: urlError } = await db
        .from(RIDE_LINK_URLS_TABLE)
        .update({ revoked_at: new Date().toISOString() })
        .eq('trip_id', tripId)
        .eq('audience', audience)
        .is('revoked_at', null);
      if (urlError) console.error('[ride-link] link url revoke skipped:', urlError.message);
    },

    async findTokenByHash(tokenHash) {
      const { data, error } = await db
        .from(RIDE_TOKENS_TABLE)
        .select('id, trip_id, expires_at, revoked_at, audience')
        .eq('token_hash', tokenHash)
        .maybeSingle();
      if (error) throw new Error(`token lookup: ${error.message}`);
      if (!data) return null;
      const r = data as Row;
      const aud = str(r.audience);
      return {
        id: String(r.id),
        tripId: String(r.trip_id),
        expiresAt: String(r.expires_at),
        revokedAt: str(r.revoked_at),
        audience: aud === 'family' || aud === 'parent' ? aud : ('rider' as const),
      };
    },

  };
}
