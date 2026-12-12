-- ============================================================================
-- WALKER: SMS CONSENT COPY + SCHOOL-LEVEL EXCEPTIONS (Dec 2, 2026).
-- Project: knllznbdpejoaiexmdea (tassy). One new table + one CREATE OR
-- REPLACE. Safe to re-run. NOT YET APPLIED — ships in a live sitting.
--
-- TWO CHANGES, both layered onto the current walker body (the
-- 20261202T1516 text, which is production's: the FOUND-tracked student
-- fetch, the SCHOLAR_01 contact rules, skips honoured, legs + per-order
-- exceptions). Everything not named below is byte-identical to T1516.
--
-- CHANGE 1 — THE CONSENT COPY (the Dec 2 Claude-audit defect).
-- The walker never wrote trip_requests.contact_sms_consent, so every
-- walker-born Scholar trip was born with it false and the notify engine's
-- consent read (consentOf on the trip row) skipped the family's texts and
-- tracking link as "no_consent" — 23 parent texts skipped and the family
-- tracking link attempted 49 times / sent 0 on Dec 2 alone, even though
-- all three TEST students carry parent_sms_consent = true on their student
-- records (recorded at conversion). The website's day-one insert writes
-- the consent fields at booking; only walker-born trips lacked them.
-- FIX: the walker now computes the consent exactly like the other contact
-- fields — from the student row when the order has one
-- (coalesce(s.parent_sms_consent, false)) — and writes contact_sms_consent
-- on every insert. Non-Scholar orders write false, which is the state
-- their trips are born into today (the column was never written for them;
-- every consent read treats only true as consent), so no other channel's
-- behaviour moves.
--
-- CHANGE 2 — SCHOOL-LEVEL EXCEPTION DAYS (new table school_exceptions).
-- Exception days were per standing order only (standing_order_exceptions),
-- so a school holiday had to be typed once per family. A school-level
-- entry now applies to EVERY Scholar order at that school:
--   no_run       — nothing is generated that date.
--   early_return — the PM leg runs at alternate_return_time.
--   half_day     — same mechanic as early_return (midday dismissal), kept
--                  as its own kind so the calendar reads the way the
--                  school publishes it.
--   late_start   — the AM leg runs at alternate_start_time.
-- A per-order exception for the same date still wins over the school
-- entry for that order — a family's own calendar beats the school's.
--
-- SCHOOL IDENTITY (conservative, from data the orders already carry): the
-- key is the student's school_name, normalised (lower, trimmed, internal
-- whitespace collapsed) — the same field the Scholar Orders screen shows.
-- students.school_name is free text (the schools-table id lives only in
-- trip_details of the day-one trip, not on the order or the student), so
-- two spellings of one school are two keys until someone unifies the
-- student records; an order whose student has no school_name simply has
-- no school-level exceptions. The TS mirror (scholar-legs.ts schoolKeyFor)
-- normalises identically.
-- ============================================================================

-- ── 1. school-level exception days ────────────────────────────────────────
create table if not exists public.school_exceptions (
  id                    uuid primary key default gen_random_uuid(),
  created_at            timestamptz not null default now(),
  school_key            text not null,
  school_name           text not null,
  exception_date        date not null,
  kind                  text not null check (kind in ('no_run', 'early_return', 'late_start', 'half_day')),
  alternate_return_time time,
  alternate_start_time  time,
  note                  text,
  created_by            text,
  unique (school_key, exception_date)
);

create index if not exists school_exceptions_key_idx
  on public.school_exceptions (school_key, exception_date);

alter table public.school_exceptions enable row level security;

comment on table public.school_exceptions is
  'School-calendar exception days for a whole school (Tassy Scholar). '
  'school_key is the normalised students.school_name (lower / trim / '
  'collapsed spaces). no_run: the walker generates nothing that date for '
  'any Scholar order at the school. early_return / half_day: the PM leg '
  'uses alternate_return_time. late_start: the AM leg uses '
  'alternate_start_time. A standing_order_exceptions row for the same '
  'order + date takes precedence over the school entry.';

-- ── 2. the walker, with legs + exceptions + consent + school days ────────
-- RECONCILED Dec 2, 2026 against the live SCHOLAR_01 body before applying
-- (pg_get_functiondef pulled in the ship sitting; the old body is on record
-- in the ship file). The original walker: filtered generator = 'sql_walker',
-- honoured standing_order_skips, took contact name/phone from the student
-- row (passenger fields as fallback) and contact email from the student
-- only, stamped is_test_data from that email, carried facility_ref, had
-- parameter defaults and window guards, and advanced last_materialised_on
-- by its own expression. ALL of that is preserved below — the first draft
-- of this replacement diverged on every one of those points and was caught
-- by the diff. The Scholar leg split and the exceptions table are layered
-- on top of the original skeleton, nothing underneath it was moved.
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
  v_school_key text;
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

    -- The school key for school-level exceptions: the student's school
    -- name, normalised. NULL when the order has no student or the student
    -- names no school — such an order simply has no school-level days.
    v_school_key := case
      when have_student and s.school_name is not null
        then lower(regexp_replace(trim(s.school_name), '\s+', ' ', 'g'))
      else null end;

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
        if not have_ex and is_scholar and v_school_key is not null then
          select * into sex from public.school_exceptions
            where school_key = v_school_key and exception_date = d;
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
  '+ school exceptions 2026-12-02). Walks every active sql_walker standing '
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
