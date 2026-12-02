-- ============================================================================
-- ride tracking: a third audience, "parent" — the Scholar parent's own link
-- Project: knllznbdpejoaiexmdea (tassy-ops)
-- Additive only. Safe to re-run.
--
-- WHY.
--
-- The "where is my ride" system (20261110T0200) knows two audiences: the
-- rider (the booker, texted at assignment) and family (numbers the booker
-- vouched for, texted only while the ride is active). A Scholar trip has
-- neither: it is materialised from a standing order, and the person who
-- needs the link is the child's parent, whose number and SMS consent live
-- on the student record (students.parent_phone / parent_sms_consent), not
-- on the booking. Feature 1 of the Scholar Ops build adds that audience:
--
--   * ride_tracking_tokens.audience widens to ('rider', 'family', 'parent').
--     The parent link is minted at ASSIGNMENT (like the rider's — a parent
--     needs it before the morning run, not only while the ride is active),
--     one live link per (trip, 'parent') — the existing unique index
--     already enforces that per audience. The website mint resolves the
--     recipient from the student record and only when
--     students.parent_sms_consent is true; the caller cannot supply a
--     number. Only the sha256 of the token is stored, exactly as before.
--   * public.ride_link_urls (RLINK_01) gains the same widening, and is
--     created here if it is somehow absent, so the mint can record the
--     parent link's full URL where dispatch surfaces read it
--     (TassyOps currentRiderLink / parentRideLinkUrl: newest not-revoked,
--     not-yet-expired row per trip + audience). The URL is a bearer
--     credential: server-only table, never written to any audit log.
--
-- NO recipient columns are added anywhere. The token row deliberately
-- stores no phone number today and this change keeps it that way: the
-- recipient is resolved from the student record at mint time and returned
-- to TassyOps in the mint response; nothing about the parent is persisted
-- on the token.
--
-- THE CONSTRAINT NAME IS NOT GUESSED. The 20261110 migration wrote the
-- audience CHECK inline, so its live name is whatever Postgres generated.
-- The DO block below finds every CHECK constraint that involves the
-- audience column on either table (via pg_constraint + pg_attribute, not
-- a name), drops what it finds, and the widened constraint is then added
-- under the canonical name — only if that name is not already taken.
--
-- ORDER: apply after 20261202T0200_drivers_photo and before the Feature 1
-- code ships (website mint + page, then the TassyOps caller). The code
-- fails soft without it (parent mint is refused by the old CHECK; the
-- Ops caller treats that as "website unavailable" and sends nothing).
-- ============================================================================

begin;

-- ride_link_urls (RLINK_01): the recorded full URL per trip + audience.
-- Created only if absent; if it already exists live, this is a no-op and
-- the widening below still applies to its audience CHECK.
create table if not exists public.ride_link_urls (
  id          uuid primary key default gen_random_uuid(),
  trip_id     uuid not null references public.trip_requests (id) on delete cascade,
  audience    text not null default 'rider',
  url         text not null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  revoked_at  timestamptz
);

create index if not exists ride_link_urls_trip_audience_idx
  on public.ride_link_urls (trip_id, audience, created_at desc);

alter table public.ride_link_urls enable row level security;

comment on table public.ride_link_urls is
  'The full URL of each minted ride-tracking link, per trip and audience, so dispatch can re-show it. The URL is a bearer credential: server-only (RLS on, no policies), never written to audit_log.';

-- Widen the audience CHECK on both tables, whatever the live constraints
-- are named: drop every CHECK that constrains the audience column, then
-- re-add the widened rule under the canonical name.
do $$
declare
  r record;
begin
  for r in
    select c.conname, c.conrelid
      from pg_constraint c
      join pg_attribute a
        on a.attrelid = c.conrelid
       and a.attname = 'audience'
     where c.contype = 'c'
       and c.conrelid in ('public.ride_tracking_tokens'::regclass,
                          'public.ride_link_urls'::regclass)
       and a.attnum = any (c.conkey)
  loop
    execute format('alter table %s drop constraint %I',
                   r.conrelid::regclass, r.conname);
  end loop;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'ride_tracking_tokens_audience_check'
       and conrelid = 'public.ride_tracking_tokens'::regclass
  ) then
    alter table public.ride_tracking_tokens
      add constraint ride_tracking_tokens_audience_check
      check (audience in ('rider', 'family', 'parent'));
  end if;

  if not exists (
    select 1 from pg_constraint
     where conname = 'ride_link_urls_audience_check'
       and conrelid = 'public.ride_link_urls'::regclass
  ) then
    alter table public.ride_link_urls
      add constraint ride_link_urls_audience_check
      check (audience in ('rider', 'family', 'parent'));
  end if;
end $$;

comment on column public.ride_tracking_tokens.audience is
  'rider = the booker (texted at assignment, any hour); family = confirmed family numbers (texted only while the ride is active); parent = a Scholar student''s parent (recipient + consent from the student record, texted at assignment).';

commit;

notify pgrst, 'reload schema';

-- ============================================================================
-- ROLLBACK (commented — run by hand only if this must be undone; it refuses
-- while any 'parent' rows exist, which is the point — delete or revoke
-- those rows first, deliberately):
--
-- begin;
-- alter table public.ride_tracking_tokens
--   drop constraint if exists ride_tracking_tokens_audience_check;
-- alter table public.ride_tracking_tokens
--   add constraint ride_tracking_tokens_audience_check
--   check (audience in ('rider', 'family'));
-- alter table public.ride_link_urls
--   drop constraint if exists ride_link_urls_audience_check;
-- alter table public.ride_link_urls
--   add constraint ride_link_urls_audience_check
--   check (audience in ('rider', 'family'));
-- -- Only if this migration created the table (it did not, where RLINK_01
-- -- was already applied): drop table if exists public.ride_link_urls;
-- commit;
-- notify pgrst, 'reload schema';
-- ============================================================================
