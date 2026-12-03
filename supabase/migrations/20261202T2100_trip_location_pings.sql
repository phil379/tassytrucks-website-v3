-- ============================================================================
-- trip location pings: the live map's storage (LIVE_MAP_01)
-- Project: knllznbdpejoaiexmdea (tassy-ops)
-- Additive only. Safe to re-run.
--
-- WHY.
--
-- Phil (Dec 2, 2026) made live vehicle location a premium feature:
-- dispatch sees every vehicle that is out, and the rider tracking link
-- carries a live map on the premium lines (Scholar, Winnie, Concierge,
-- Recovery) — never on Tassy Care. The driver's phone is the sensor: while
-- (and only while) his trip is underway it reports a browser geolocation
-- fix about every 15 seconds. This table is where those fixes land.
--
-- One row per fix:
--   trip_id / driver_id  the trip the fix belongs to and the driver whose
--                        phone reported it. The ingest (TassyOps
--                        recordMyLocationPing) re-checks both against
--                        trip_requests before every insert — a ping can
--                        never attach to a trip the driver is not running.
--   lat / lng            WGS84 degrees, checked to range here as well.
--   accuracy_m           the fix's own accuracy radius, when the browser
--                        reported one. Display code may distrust a fix;
--                        it may never invent a better one.
--   recorded_at          when the fix was taken (the phone's clock,
--                        clamped server-side to a sane window around the
--                        ingest time). created_at is when it landed.
--
-- READS. The dispatch map and the trip replay read through TassyOps
-- server functions (staff-gated); the public ride page reads ONLY the
-- latest fix for the one trip its token names, through the website's
-- service-role store — the same posture as every other ride-link read.
-- There is deliberately NO policy for anon or authenticated roles: RLS is
-- on and only the service role (which bypasses RLS) can touch the table.
-- Raw pings are never exposed to a public client directly.
--
-- RETENTION is a product decision for later; nothing here deletes. A fix
-- is ~100 bytes, so even a year of trips is small — the table is not the
-- cost of this feature.
--
-- ORDER: apply before the LIVE_MAP_01 code ships (Ops ingest + dispatch
-- map, website ride page). Every consumer fails soft without it: the
-- ingest answers "not switched on yet", dispatch reads everyone as
-- "not sharing", and the ride page simply shows no map.
-- ============================================================================

begin;

create table if not exists public.trip_location_pings (
  id          uuid primary key default gen_random_uuid(),
  trip_id     uuid not null references public.trip_requests (id) on delete cascade,
  driver_id   uuid not null references public.drivers (id) on delete cascade,
  lat         double precision not null check (lat >= -90 and lat <= 90),
  lng         double precision not null check (lng >= -180 and lng <= 180),
  accuracy_m  integer check (accuracy_m is null or accuracy_m >= 0),
  recorded_at timestamptz not null,
  created_at  timestamptz not null default now()
);

-- The two read shapes: "the path of one trip, in order" (replay + the
-- ride page's latest fix) and "what did this driver report, when"
-- (auditing a disputed track).
create index if not exists trip_location_pings_trip_time_idx
  on public.trip_location_pings (trip_id, recorded_at desc);

create index if not exists trip_location_pings_driver_time_idx
  on public.trip_location_pings (driver_id, recorded_at desc);

alter table public.trip_location_pings enable row level security;

comment on table public.trip_location_pings is
  'Driver-reported geolocation fixes, one row per fix, only while a trip is underway (LIVE_MAP_01). Server-only: RLS on, no policies — reads and writes go through service-role server code (TassyOps ingest/dispatch, the website ride-link store). Never expose raw pings to a public client.';

commit;

notify pgrst, 'reload schema';

-- ============================================================================
-- ROLLBACK (commented — run by hand only if this must be undone; it
-- destroys every recorded track, which is the point of no return — export
-- first if a track is evidence in a dispute):
--
-- begin;
-- drop table if exists public.trip_location_pings;
-- commit;
-- notify pgrst, 'reload schema';
-- ============================================================================
