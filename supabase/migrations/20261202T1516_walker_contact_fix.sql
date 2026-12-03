-- ============================================================================
-- WALKER CONTACT FIX (Dec 2, 2026, applied live in the Scholar Standard ship
-- sitting; recorded here so the repo matches production).
--
-- BUG: the reconciled walker in 20261202T1200 tested the student record with
-- `s is not null`. In PostgreSQL a record/composite IS NOT NULL only when
-- EVERY field is non-null, so any student row with one empty optional field
-- failed the test and the walker fell back to the order's passenger fields:
-- contact_name became the student's name, contact_email came out NULL, and
-- is_test_data was computed from a NULL email (false) — every Scholar leg
-- trip was born with the parent's email missing and the test flag unset.
-- (Second layer, found in the same sitting: looks_like_test_identity does
-- not match the '+scholartest' tag — its pattern wants the test word at a
-- word boundary in the +tag, e.g. phil+test@. So even with the email
-- restored, this TEST family's trips stay unflagged by the function; the
-- sitting repaired that with a direct flag update on the TEST students'
-- trips. Real families are unaffected either way.)
-- Caught by the ship-sitting live proof (all 16 TEST leg trips affected; no
-- real Scholar trips existed yet). The live proof's already-created rows
-- were repaired in the same sitting by recomputing the four fields from the
-- student records.
--
-- FIX: track the fetch with FOUND (have_student) and test that instead, in
-- the contact expressions and in the one-way Scholar direction stamp. The
-- function below is otherwise identical to 20261202T1200 section 5.
-- ============================================================================

-- ── 5. the walker, with legs + exceptions ───────────────────────────────────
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
  ex         record;  -- the exception for (order, d), if any
  am_ts      timestamptz;
  pm_ts      timestamptz;
  ret_time   time;
  am_id      uuid;
  pm_id      uuid;
  new_id     uuid;
  created    integer := 0;
  is_test    boolean;
  is_scholar boolean;
  have_student boolean;
  v_name     text;
  v_phone    text;
  v_email    text;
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

    d := greatest(p_start, o.starts_on);
    while d <= least(p_end, coalesce(o.ends_on, p_end)) loop
      if extract(isodow from d)::int = any (o.days_of_week)
         and not exists (select 1 from public.standing_order_skips sk
                          where sk.standing_order_id = o.id and sk.skip_date = d) then
        -- Exception day? no_run skips the date entirely, for every channel.
        select * into ex from public.standing_order_exceptions
          where standing_order_id = o.id and exception_date = d;
        if not found or ex.kind <> 'no_run' then
          ret_time := case
            when found and ex.kind = 'early_return' and ex.alternate_return_time is not null
              then ex.alternate_return_time
            else o.return_time
          end;

          am_ts := (d + o.pickup_time) at time zone 'America/New_York';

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
                  service_line, status, contact_name, contact_phone, contact_email,
                  pickup_address, pickup_place_id, dropoff_address, dropoff_place_id,
                  requested_at, scheduled_for, return_trip, return_at,
                  passengers, mobility, facility_id, facility_ref, student_id, payer,
                  standing_order_id, source, is_test_data, leg,
                  trip_details
                ) values (
                  o.service_line, 'new', v_name, v_phone, v_email,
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
                  service_line, status, contact_name, contact_phone, contact_email,
                  pickup_address, pickup_place_id, dropoff_address, dropoff_place_id,
                  requested_at, scheduled_for, return_trip, return_at,
                  passengers, mobility, facility_id, facility_ref, student_id, payer,
                  standing_order_id, source, is_test_data, leg, paired_trip_id,
                  trip_details
                ) values (
                  o.service_line, 'new', v_name, v_phone, v_email,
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
                  service_line, status, contact_name, contact_phone, contact_email,
                  pickup_address, pickup_place_id, dropoff_address, dropoff_place_id,
                  requested_at, scheduled_for, return_trip, return_at,
                  passengers, mobility, facility_id, facility_ref, student_id, payer,
                  standing_order_id, source, is_test_data, leg,
                  trip_details
                ) values (
                  o.service_line, 'new', v_name, v_phone, v_email,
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
  'The recurring-trip engine (SCHOLAR_01, leg-split 2026-12-02). Walks every '
  'active sql_walker standing order over [p_start, p_end]; idempotent on '
  '(standing_order_id, requested_at); standing_order_skips honoured. Scholar '
  'round trips become two linked trips (am home->school, pm school->home); '
  'standing_order_exceptions are honoured (no_run skips, early_return moves '
  'the return). Returns the number of trips created.';

notify pgrst, 'reload schema';
