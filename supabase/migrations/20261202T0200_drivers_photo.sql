-- ============================================================================
-- drivers: a headshot for every driver, so a Scholar parent can see who is
-- coming — and who replaced him when the driver changes
-- Project: knllznbdpejoaiexmdea (tassy-ops)
-- Additive only. Safe to re-run.
--
-- WHY.
--
-- The published Scholar standard promises that before pickup the parent sees
-- the driver's name, photo, vehicle make and license plate. The name, vehicle
-- and plate all exist; the photo did not — the tassy-ops drivers table has
-- never had a photo column. (The legacy project had drivers.profile_photo_url
-- and a driver_photos bucket, but that project is dead and its data is not
-- this table's.)
--
-- This adds the column and the bucket together (Feature 4 of the Scholar Ops
-- build):
--
--   * photo_url stores the storage PATH inside the driver_photos bucket
--     (e.g. "drivers/<driver id>/photo-1733000000000.jpg") — never a public
--     URL and never a signed URL. Anything that shows the photo (the driver
--     admin page today, the parent tracking page next) resolves a
--     short-lived signed URL server-side from the path, so a photo link
--     cannot be forwarded around and cannot outlive its minting.
--   * The bucket is PRIVATE (public = false) and this migration adds NO
--     policies on storage.objects for it, matching this schema's posture
--     everywhere else (RLS on, no permissive policies): only the service
--     role — the TassyOps server — can read or write a photo. No browser
--     ever touches the bucket directly.
--   * A driver with no photo on file is a normal state, not an error: the
--     tracking page falls back to initials. Photo upload lives on the
--     driver admin page (TassyOps src/lib/driver-photo.functions.ts).
--
-- ORDER: apply before the TassyOps Feature 4 code ships. The Ops code reads
-- photo_url fail-soft (a missing column reads as "no photo on file"), so
-- applying it after is safe too.
-- ============================================================================

begin;

alter table public.drivers
  add column if not exists photo_url text;

comment on column public.drivers.photo_url is
  'Storage PATH of the driver''s headshot inside the private driver_photos '
  'bucket (never a URL). Server-side only: surfaces resolve a short-lived '
  'signed URL from the path when they need to show the photo (driver admin '
  'page; the Scholar parent tracking page). NULL means no photo on file — '
  'the tracking page falls back to initials.';

insert into storage.buckets (id, name, public)
values ('driver_photos', 'driver_photos', false)
on conflict (id) do nothing;

commit;

notify pgrst, 'reload schema';

-- ============================================================================
-- ROLLBACK (commented — run by hand only if this must be undone):
--
-- begin;
-- alter table public.drivers
--   drop column if exists photo_url;
-- -- The bucket delete refuses while objects remain; empty driver_photos in
-- -- the dashboard first if this ever has to go.
-- delete from storage.buckets where id = 'driver_photos';
-- commit;
-- notify pgrst, 'reload schema';
-- ============================================================================
