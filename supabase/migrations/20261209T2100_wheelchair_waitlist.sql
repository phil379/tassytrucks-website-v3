-- ============================================================================
-- public.wheelchair_waitlist -- the wheelchair transportation join list.
-- Project: knllznbdpejoaiexmdea (tassy-ops)
-- APPROVED BY PHIL 2026-12-09 (the waitlist ruling in the website chat:
-- wheelchair opens a join list instead of listing as a bookable service;
-- the first 10 people who join get 5% off when the service opens).
-- Spec: Claude (Fable 5.2), 2026-12-09, mirroring public.winnie_waitlist.
--
-- WHAT IT IS. A lead, nothing more. A rider who travels in a wheelchair (or
-- a family member or caregiver for them) leaves their name, contact and
-- ride needs on /charlotte/wheelchair-transport. Joining is NOT a booking:
-- it reserves no ride, no price and no date, and Tassy has no opening date
-- to give. Tassy owns no wheelchair van; when the service opens, every
-- wheelchair ride is run by a partner in the partner network.
--
-- THE FOUNDING OFFER. Phil, 2026-12-09: the first 10 real joiners get 5%
-- off their first wheelchair ride when the service opens (one booking, no
-- stacking, no expiry). The flag is decided HERE, in the database, by the
-- trigger below -- the API never sends it, test rows never take a spot,
-- and withdrawn spots are not refilled. The offer deliberately lives
-- OUTSIDE lib/discounts.ts (wheelchair trips are never discount-eligible
-- there, final 2026-10-15); Phil's ruling governs this list only.
--
-- ACCESS. RLS on, service-role only -- identical posture to
-- public.winnie_waitlist. This table holds disability-adjacent data:
-- fields are minimal and operator push alerts carry the reference only.
--
-- ORDER OF OPERATIONS. Apply this BEFORE the code that writes to it is
-- merged and deployed.
-- ============================================================================

begin;

create table if not exists public.wheelchair_waitlist (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  status           text not null default 'on_list'
                   check (status in ('on_list','contacted','converted','declined','closed')),
  reviewed_at      timestamptz,
  reviewer_notes   text,
  contact_name     text not null,
  rider_relation   text not null check (rider_relation in ('self','family','caregiver')),
  email            text not null,
  phone            text,
  pickup_zip       text not null check (pickup_zip ~ '^[0-9]{5}$'),
  chair_type       text not null check (chair_type in ('manual','power','not_sure')),
  ride_needs       text[] not null default '{}',
  frequency        text not null check (frequency in ('one_time','few_per_month','weekly','several_per_week')),
  extra_notes      text,
  consent_contact  boolean not null check (consent_contact is true),
  consent_at       timestamptz not null default now(),
  -- Phil, 2026-12-09: the first 10 people who join get 5% off when the service opens.
  founding_offer        boolean not null default false,
  founding_pct          integer not null default 0 check (founding_pct in (0, 5)),
  founding_redeemed_at  timestamptz,
  is_test_data     boolean not null default false,
  source           text not null default 'wheelchair:waitlist'
);

create index if not exists wheelchair_waitlist_status_created_idx
  on public.wheelchair_waitlist (status, created_at desc);
create unique index if not exists wheelchair_waitlist_email_once
  on public.wheelchair_waitlist (lower(email)) where is_test_data = false;

-- The first 10 real joiners, decided in the database so two joins at once cannot both be tenth.
create or replace function public.wheelchair_waitlist_set_founding()
returns trigger language plpgsql set search_path = public as $$
begin
  new.founding_offer := false;
  new.founding_pct := 0;
  if new.is_test_data then return new; end if;
  perform pg_advisory_xact_lock(hashtext('wheelchair_waitlist_founding'));
  if (select count(*) from public.wheelchair_waitlist where founding_offer) < 10 then
    new.founding_offer := true;
    new.founding_pct := 5;
  end if;
  return new;
end $$;

drop trigger if exists wheelchair_waitlist_founding on public.wheelchair_waitlist;
create trigger wheelchair_waitlist_founding
  before insert on public.wheelchair_waitlist
  for each row execute function public.wheelchair_waitlist_set_founding();

alter table public.wheelchair_waitlist enable row level security;
drop policy if exists wheelchair_waitlist_service_role_all on public.wheelchair_waitlist;
create policy wheelchair_waitlist_service_role_all on public.wheelchair_waitlist
  for all to service_role using (true) with check (true);
revoke all on public.wheelchair_waitlist from anon, authenticated;
revoke all on function public.wheelchair_waitlist_set_founding() from public, anon, authenticated;

commit;
-- ROLLBACK (leads only): drop table if exists public.wheelchair_waitlist; drop function if exists public.wheelchair_waitlist_set_founding();
