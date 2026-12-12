-- ============================================================================
-- WALKER FIX: EXCEPTION RESOLUTION IN SCALARS, NOT RECORDS (Dec 11, 2026).
-- Project: knllznbdpejoaiexmdea (tassy). One CREATE OR REPLACE. Safe to
-- re-run.
--
-- THE DEFECT (found by ship proof 3, Dec 11, 2026): with a per-order
-- exception present for a date, the school layer was never consulted, so
-- the `sex` record had only ever been assigned NULL — and PL/pgSQL raises
-- ERROR 55000 ("record \"sex\" is not assigned yet") on ANY field read of
-- such a record. SQL AND does not short-circuit, so the have_sex guard in
-- the ret_time / am_time / skip_day expressions did not protect the read.
-- materialise_standing_orders runs as one transaction, so a single
-- order's exception day rolled back trip generation for the whole
-- window. Any order that skipped the school lookup was exposed (an order
-- with its own exception; a non-Scholar order; a Scholar order whose
-- student has no resolved school).
--
-- THE FIX (Claude's correction spec, Dec 11, 2026, executed verbatim):
-- both exception layers resolve into scalar variables (ex_kind / ex_ret,
-- sx_kind / sx_ret / sx_start, typed with %TYPE). A scalar SELECT INTO
-- with zero rows leaves the targets NULL; no record structure exists, so
-- 55000 cannot occur. The scalars reset at the top of every (order,
-- date) iteration so nothing leaks between orders. skip_day gains a
-- coalesce(..., false) so a NULL kind can never turn the guard NULL.
--
-- SEMANTICS PRESERVED EXACTLY: the order's own exception wins and the
-- school layer is not consulted when the order has one; no_run from
-- either layer skips the day; early_return / half_day take the order
-- layer's alternate_return_time first, then the school's; late_start is
-- school-only and takes alternate_start_time; an order-level
-- early_return with a NULL time falls back to the order's return_time,
-- not the school's. Everything outside the declarations and the
-- exception-resolution block is byte-identical to the T0900 body.
-- ============================================================================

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
  ex_kind    public.standing_order_exceptions.kind%TYPE;
  ex_ret     public.standing_order_exceptions.alternate_return_time%TYPE;
  sx_kind    public.school_exceptions.kind%TYPE;
  sx_ret     public.school_exceptions.alternate_return_time%TYPE;
  sx_start   public.school_exceptions.alternate_start_time%TYPE;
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
        -- The two layers resolve into SCALARS, never records (Dec 11,
        -- 2026 fix): the record version read sex.kind on paths where sex
        -- had only ever been assigned NULL, and PL/pgSQL raises 55000
        -- ("record is not assigned yet") on field access to such a
        -- record — SQL AND does not short-circuit, so the have_sex guard
        -- did not protect it, and one order's exception day rolled back
        -- the whole materialisation window. A scalar SELECT INTO with
        -- zero rows simply leaves the targets NULL. The resets are
        -- required: declared variables persist across loop iterations.
        ex_kind := null; ex_ret := null;
        sx_kind := null; sx_ret := null; sx_start := null;
        have_ex := false; have_sex := false;

        select e.kind, e.alternate_return_time
          into ex_kind, ex_ret
          from public.standing_order_exceptions e
         where e.standing_order_id = o.id
           and e.exception_date = d;
        have_ex := found;

        if not have_ex and is_scholar and v_school_id is not null then
          select x.kind, x.alternate_return_time, x.alternate_start_time
            into sx_kind, sx_ret, sx_start
            from public.school_exceptions x
           where x.school_id = v_school_id
             and x.exception_date = d;
          have_sex := found;
        end if;

        skip_day := coalesce(
          (have_ex  and ex_kind = 'no_run')
          or (have_sex and sx_kind = 'no_run'), false);
        if not skip_day then
          ret_time := case
            when have_ex  and ex_kind = 'early_return' and ex_ret is not null
              then ex_ret
            when have_sex and sx_kind in ('early_return', 'half_day')
                 and sx_ret is not null
              then sx_ret
            else o.return_time
          end;
          am_time := case
            when have_sex and sx_kind = 'late_start' and sx_start is not null
              then sx_start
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
