-- ============================================================================
-- public.winnie_waitlist -- the Winnie Ride join list.
-- Project: knllznbdpejoaiexmdea (tassy-ops)
-- APPROVED BY PHIL 2026-12-06 ("Go" on the table proposal in the website
-- chat, the evening the first real Winnie lead arrived by text).
--
-- WHAT IT IS. A lead, nothing more. A pet owner who wants Winnie Ride when
-- it opens leaves their name, contact and pet on /winnie. The row is
-- reviewed by a person. It does NOT create a trip request, a booking, a
-- Stripe customer or any charge, and nothing is promised on it (no ride,
-- no price confirmation, no start date). Winnie Ride does not carry a pet
-- for hire until the Kennel Pro Animal Bailee policy is in force
-- (Jan 1, 2027) and a real Winnie driver exists.
--
-- WHY A NEW TABLE. Until this migration, POST /api/winnie-waitlist captured
-- a lead ONLY as an operator notification email -- the mailbox was the list
-- of record (see the former STORAGE GAP banner in lib/winnie-waitlist.ts).
-- No existing table can honestly hold a pet lead: scholar_household_requests
-- is child/school shaped, and trip_requests would surface in dispatch as a
-- booking. A separate table cannot be dispatched by accident.
--
-- ACCESS. RLS on, no anon/authenticated policies. Only the service role
-- (the /api/winnie-waitlist route, via supabaseAdmin) can read or write.
-- Same posture as scholar_household_requests.
--
-- ORDER OF OPERATIONS. Apply this BEFORE the code that writes to it is
-- merged and deployed. Until it exists, the endpoint answers with a
-- failure (never a success) and tells the owner to call, so nothing is
-- silently lost.
--
-- ROLLBACK: the single drop at the bottom, commented out. The table holds
-- only leads, so dropping it loses requests but cannot affect any booking.
-- Idempotent: safe to re-run.
-- ============================================================================

begin;

create table if not exists public.winnie_waitlist (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  -- Review state. Every row is born on_list; a person moves it on.
  status           text not null default 'on_list'
                   check (status in ('on_list', 'contacted', 'converted', 'declined', 'closed')),
  reviewed_at      timestamptz,
  reviewer_notes   text,

  -- The pet owner.
  owner_name       text not null,
  email            text not null,
  phone            text not null,

  -- The pet.
  pet_name         text not null,
  pet_type         text not null check (pet_type in ('dog', 'cat', 'other')),
  pet_basics       text not null,             -- breed / size, as the owner wrote it

  -- The rides they are waiting for (keys from lib/winnie-waitlist.ts).
  services         text[] not null default '{}',
  extra_notes      text,

  -- Consent to be contacted when Winnie Ride opens.
  consent_contact  boolean not null check (consent_contact is true),
  consent_at       timestamptz not null default now(),

  -- Same convention as trip_requests: plus-tagged / known test identities.
  is_test_data     boolean not null default false,
  source           text not null default 'winnie:waitlist'
);

create index if not exists winnie_waitlist_status_created_idx
  on public.winnie_waitlist (status, created_at desc);

alter table public.winnie_waitlist enable row level security;

drop policy if exists winnie_waitlist_service_role_all on public.winnie_waitlist;
create policy winnie_waitlist_service_role_all
  on public.winnie_waitlist
  for all
  to service_role
  using (true)
  with check (true);

-- No anon / authenticated policy and no grants: the browser cannot touch this.
revoke all on public.winnie_waitlist from anon, authenticated;

commit;

-- ROLLBACK (leads only; no booking depends on this table):
-- drop table if exists public.winnie_waitlist;
