-- ============================================================================
-- SCHOOL EXCEPTIONS KEYED BY SCHOOL ID (Dec 3, 2026 revision).
-- Project: knllznbdpejoaiexmdea (tassy). One ALTER + one CREATE OR REPLACE.
-- Safe to re-run. NOT YET APPLIED — ships in the live sitting, AFTER
-- 20261202T2210 (which creates school_exceptions and the consent walker).
--
-- WHY A NEW FILE INSTEAD OF AMENDING T2210: T2210 is the consent-fix
-- vehicle, and its walker body was verified by a full-text diff against
-- production's T1516 body before this package was built. Keeping it
-- intact preserves that verification chain; this file layers the school-
-- identity change on top as its own reviewable step, and its walker body
-- diffs against T2210's (the diff is exactly the hunks named below).
-- Applying the two back-to-back in the sitting reaches the same end
-- state as a single amended file.
--
-- THE CHANGE. The first build keyed school_exceptions by the student's
-- school_name, normalised (lower / trim / collapsed spaces) — free text
-- the parent typed. Two spellings of one school were two keys, and a
-- school-level day silently missed every order whose family spelled it
-- the other way (Claude's review, Dec 3, 2026). The database already has
-- the cure: a schools table (299 rows, migration 20260929T0200) and a
-- resolved students.school_id on every student whose parent picked from
-- the list. This migration re-keys school_exceptions to that id:
--
--   1. school_exceptions gains school_id (uuid -> schools.id). Rows
--      already present are backfilled by an exact normalised-name match
--      against schools.name; a row that matches nothing is DELETED with
--      a notice rather than carried under a key nothing can resolve
--      (in practice the table is empty when this runs: T2210 ships in
--      the same sitting, moments earlier). school_key is dropped and
--      the unique key becomes (school_id, exception_date). school_name
--      stays as the display snapshot written with the entry.
--   2. The walker resolves the school layer by s.school_id. A student
--      with school_id NULL — typed free-hand, not yet resolved — has
--      NO school-level days (conservative, by design); their per-order
--      exceptions are untouched. No name fallback anywhere.
--
-- Everything else in the walker is byte-identical to T2210: the consent
-- copy, both window guards, the generator filter, standing_order_skips,
-- the SCHOLAR_01 contact rules, facility_ref, the leg split, the
-- per-order exception precedence and the last_materialised_on advance.
-- ============================================================================

-- ── 1. school_exceptions: key by the schools-table id ────────────────────
alter table public.school_exceptions
  add column if not exists school_id uuid references public.schools(id) on delete cascade;

do $$
declare
  unmapped integer;
begin
  -- Backfill what can be matched exactly (normalised name equality —
  -- the old key's own rule), then refuse to carry the rest silently.
  update public.school_exceptions se
     set school_id = sc.id
    from public.schools sc
   where se.school_id is null
     and lower(regexp_replace(trim(sc.name), '\s+', ' ', 'g')) = se.school_key;

  select count(*) into unmapped from public.school_exceptions where school_id is null;
  if unmapped > 0 then
    raise notice 'school_exceptions: deleting % row(s) whose school_key matches no schools row', unmapped;
    delete from public.school_exceptions where school_id is null;
  end if;
end $$;

alter table public.school_exceptions
  alter column school_id set not null;

drop index if exists public.school_exceptions_key_idx;

alter table public.school_exceptions
  drop constraint if exists school_exceptions_school_key_exception_date_key;

alter table public.school_exceptions
  drop column if exists school_key;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'school_exceptions_school_date_uq'
  ) then
    alter table public.school_exceptions
      add constraint school_exceptions_school_date_uq unique (school_id, exception_date);
  end if;
end $$;

create index if not exists school_exceptions_school_idx
  on public.school_exceptions (school_id, exception_date);

comment on table public.school_exceptions is
  'School-calendar exception days for a whole school (Tassy Scholar), '
  'keyed by schools.id (school_id) since 2026-12-03 — matched from the '
  'student''s students.school_id, never by name. no_run: the walker '
  'generates nothing that date for any Scholar order at the school. '
  'early_return / half_day: the PM leg uses alternate_return_time. '
  'late_start: the AM leg uses alternate_start_time. A '
  'standing_order_exceptions row for the same order + date takes '
  'precedence over the school entry. school_name is the display '
  'snapshot written with the entry.';

-- ── 2. the walker: the school layer resolves by school_id ────────────────
-- T2210's body with exactly three hunks changed: the v_school_id
-- declaration, its assignment from the student row, and the lookup
-- predicate. Nothing else moved.
create or replace function public.materialise_standing_orders(
  p_start date default current_date,
  p_end date default (current_date + 21)
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  o          record;
  s          record;  -- the student, for scholar orders
  d          date;
  ex         record;  -- the per-order exception for (order, d), if any
  sex        record;  -- the school-level exception for (school, d), if any
  am_ts      timestamptz;
  pm_ts      timestamptz;
  ret_time   time;
  am_time    time;
  skip_day   boolean;
  am_id      uuid;
  pm_id      uuid;
  new_id     uuid;
  created    integer := 0;
  is_test    boolean;
  is_scholar boolean;
  have_student boolean;
  have_ex    boolean;
  have_sex   boolean;
  v_name     text;
  v_phone    text;
  v_email    text;
  v_consent  boolean;
  v_school_id uuid;
begin
  if p_end < p_start then
    raise exception 'materialise_standing_orders: p_end (%) is before p_start (%)', p_end, p_start;
  end if;
  if p_end - p_start > 200 then
    raise exception 'materialise_standing_orders: window of % days exceeds the 200-day cap', p_end - p_start;
  end if;

  for o in
    select * from public.standing_orders
    where active
      and generator = 'sql_walker'
      and starts_on <= p_end
      and (ends_on is null or ends_on >= p_start)
  loop
    -- The student behind a parent-direct order (NULL for facility orders).
    s := null;
    have_student := false;
    if o.student_id is not null then
      select * into s from public.students where id = o.student_id;
      have_student := found;
    end if;

    is_scholar := o.service_line = 'scholar' and o.student_id is not null;

    -- Contact fields exactly as SCHOLAR_01 took them: the student's parent
    -- record wins, the order's passenger fields are the fallback, and the
    -- email comes from the student row only.
    v_name  := case when have_student then coalesce(s.parent_name, o.passenger_name)
                    else o.passenger_name end;
    v_phone := case when have_student then coalesce(s.parent_phone, o.passenger_phone)
                    else o.passenger_phone end;
    v_email := case when have_student then s.parent_email else null end;
    is_test := coalesce(public.looks_like_test_identity(v_email), false);

    -- SMS consent, copied from the student row exactly like the other
    -- contact fields (Dec 2, 2026): without it a walker-born trip reads as
    -- no_consent to the notify engine and the family's texts and tracking
    -- link silently skip. Orders with no student write false — the state
    -- their trips have always been born into.
    v_consent := case when have_student then coalesce(s.parent_sms_consent, false)
                      else false end;

    -- The school for school-level exceptions: the student's resolved
    -- schools-table id (students.school_id, set when the parent picked
    -- the school from the list). NULL when the order has no student or
    -- the student's school was typed free-hand and never resolved —
    -- such an order simply has no school-level days. No name fallback:
    -- matching on free text is the defect this revision removes.
    v_school_id := case when have_student then s.school_id else null end;

    d := greatest(p_start, o.starts_on);
    while d <= least(p_end, coalesce(o.ends_on, p_end)) loop
      if extract(isodow from d)::int = any (o.days_of_week)
         and not exists (select 1 from public.standing_order_skips sk
                          where sk.standing_order_id = o.id and sk.skip_date = d) then
        -- Exception day? The order's own exception wins; a school-level
        -- entry (Scholar orders only) applies when the order has none of
        -- its own for the date. no_run skips the date entirely, for every
        -- channel. (FOUND is tracked in variables, never tested on the
        -- records themselves — the T1516 lesson.)
        select * into ex from public.standing_order_exceptions
          where standing_order_id = o.id and exception_date = d;
        have_ex := found;
        sex := null;
        have_sex := false;
        if not have_ex and is_scholar and v_school_id is not null then
          select * into sex from public.school_exceptions
            where school_id = v_school_id and exception_date = d;
          have_sex := found;
        end if;

        skip_day := (have_ex and ex.kind = 'no_run')
                 or (have_sex and sex.kind = 'no_run');
        if not skip_day then
          ret_time := case
            when have_ex and ex.kind = 'early_return' and ex.alternate_return_time is not null
              then ex.alternate_return_time
            when have_sex and sex.kind in ('early_return', 'half_day')
                 and sex.alternate_return_time is not null
              then sex.alternate_return_time
            else o.return_time
          end;
          am_time := case
            when have_sex and sex.kind = 'late_start' and sex.alternate_start_time is not null
              then sex.alternate_start_time
            else o.pickup_time
          end;

          am_ts := (d + am_time) at time zone 'America/New_York';

          if is_scholar and o.return_trip and ret_time is not null then
            -- ── Scholar round trip: TWO linked trips ──────────────────────
            -- Idempotency is the (standing_order_id, requested_at) slot: the
            -- partial unique index trip_requests_standing_order_slot_uk. The
            -- inserts below select-then-insert with a unique_violation guard
            -- instead of ON CONFLICT inference, because the index is partial
            -- and its predicate is not visible from here.
            select id into am_id from public.trip_requests
              where standing_order_id = o.id and requested_at = am_ts;
            if am_id is null then
              begin
                insert into public.trip_requests (
                  service_line, status, contact_name, contact_phone, contact_email, contact_sms_consent,
                  pickup_address, pickup_place_id, dropoff_address, dropoff_place_id,
                  requested_at, scheduled_for, return_trip, return_at,
                  passengers, mobility, facility_id, facility_ref, student_id, payer,
                  standing_order_id, source, is_test_data, leg,
                  trip_details
                ) values (
                  o.service_line, 'new', v_name, v_phone, v_email, v_consent,
                  o.pickup_address, o.pickup_place_id, o.dropoff_address, o.dropoff_place_id,
                  am_ts, am_ts, false, null,
                  1, o.mobility, o.facility_id, o.facility_ref, o.student_id, o.payer,
                  o.id, 'standing_order', is_test, 'am',
                  jsonb_build_object('standing_order', jsonb_build_object(
                    'id', o.id, 'service_date', d, 'direction', 'am'))
                ) returning id into am_id;
                created := created + 1;
              exception when unique_violation then
                select id into am_id from public.trip_requests
                  where standing_order_id = o.id and requested_at = am_ts;
              end;
            end if;

            pm_ts := (d + ret_time) at time zone 'America/New_York';
            select id into pm_id from public.trip_requests
              where standing_order_id = o.id and requested_at = pm_ts;
            if pm_id is null then
              begin
                insert into public.trip_requests (
                  service_line, status, contact_name, contact_phone, contact_email, contact_sms_consent,
                  pickup_address, pickup_place_id, dropoff_address, dropoff_place_id,
                  requested_at, scheduled_for, return_trip, return_at,
                  passengers, mobility, facility_id, facility_ref, student_id, payer,
                  standing_order_id, source, is_test_data, leg, paired_trip_id,
                  trip_details
                ) values (
                  o.service_line, 'new', v_name, v_phone, v_email, v_consent,
                  o.dropoff_address, o.dropoff_place_id, o.pickup_address, o.pickup_place_id,
                  pm_ts, pm_ts, false, null,
                  1, o.mobility, o.facility_id, o.facility_ref, o.student_id, o.payer,
                  o.id, 'standing_order', is_test, 'pm', am_id,
                  jsonb_build_object('standing_order', jsonb_build_object(
                    'id', o.id, 'service_date', d, 'direction', 'pm'))
                ) returning id into pm_id;
                created := created + 1;
              exception when unique_violation then
                select id into pm_id from public.trip_requests
                  where standing_order_id = o.id and requested_at = pm_ts;
              end;
            end if;

            if am_id is not null and pm_id is not null then
              update public.trip_requests
                set paired_trip_id = pm_id
                where id = am_id and paired_trip_id is distinct from pm_id;
              update public.trip_requests
                set paired_trip_id = am_id
                where id = pm_id and paired_trip_id is distinct from am_id;
            end if;
          else
            -- ── Every other order (and one-way Scholar): the legacy row ───
            -- A one-way Scholar trip still gets a direction stamp when the
            -- addresses settle it: a pickup that is NOT the student's home is
            -- an afternoon-style run (school -> home), so the handoff belongs
            -- at the drop, not the pickup. Non-Scholar rows keep the original
            -- shape exactly — no trip_details, as SCHOLAR_01 wrote them.
            select id into new_id from public.trip_requests
              where standing_order_id = o.id and requested_at = am_ts;
            if new_id is null then
              begin
                insert into public.trip_requests (
                  service_line, status, contact_name, contact_phone, contact_email, contact_sms_consent,
                  pickup_address, pickup_place_id, dropoff_address, dropoff_place_id,
                  requested_at, scheduled_for, return_trip, return_at,
                  passengers, mobility, facility_id, facility_ref, student_id, payer,
                  standing_order_id, source, is_test_data, leg,
                  trip_details
                ) values (
                  o.service_line, 'new', v_name, v_phone, v_email, v_consent,
                  o.pickup_address, o.pickup_place_id, o.dropoff_address, o.dropoff_place_id,
                  am_ts, am_ts,
                  o.return_trip,
                  case when o.return_trip and ret_time is not null
                    then (d + ret_time) at time zone 'America/New_York' end,
                  1, o.mobility, o.facility_id, o.facility_ref, o.student_id, o.payer,
                  o.id, 'standing_order', is_test,
                  case when is_scholar then
                    case when have_student and s.home_address is not null
                              and lower(trim(o.pickup_address)) <> lower(trim(s.home_address))
                      then 'pm' else 'am' end
                  end,
                  case when is_scholar then
                    jsonb_build_object('standing_order', jsonb_build_object(
                      'id', o.id, 'service_date', d, 'direction',
                      case when have_student and s.home_address is not null
                                and lower(trim(o.pickup_address)) <> lower(trim(s.home_address))
                        then 'pm' else 'am' end))
                  end
                ) returning id into new_id;
                created := created + 1;
              exception when unique_violation then
                null; -- a concurrent run filled the slot; that is the design
              end;
            end if;
          end if;
        end if;
      end if;
      d := d + 1;
    end loop;

    update public.standing_orders
      set last_materialised_on = greatest(coalesce(last_materialised_on, '-infinity'::date),
                                          least(p_end, coalesce(o.ends_on, p_end))),
          updated_at = now()
      where id = o.id;
  end loop;

  return created;
end;
$$;

comment on function public.materialise_standing_orders(date, date) is
  'The recurring-trip engine (SCHOLAR_01, leg-split 2026-12-02; consent copy '
  '+ school exceptions 2026-12-02; school layer keyed by students.school_id '
  '2026-12-03). Walks every active sql_walker standing '
  'order over [p_start, p_end]; idempotent on (standing_order_id, '
  'requested_at); standing_order_skips honoured. Scholar round trips become '
  'two linked trips (am home->school, pm school->home); contact fields and '
  'contact_sms_consent are copied from the student row. '
  'standing_order_exceptions are honoured (no_run skips, early_return moves '
  'the return); school_exceptions apply to every Scholar order at the '
  'school when the order has no exception of its own (no_run skips, '
  'early_return / half_day move the return, late_start moves the morning '
  'pickup). Returns the number of trips created.';

notify pgrst, 'reload schema';
