-- ============================================================================
-- SCHOLAR PAY RULE (Dec 2, 2026, Phil's ruling 9:42 PM): a Scholar driver is
-- paid WEEKLY, per route-week, the GREATER of
--   (a) the Scholar percentage of the route's subscription revenue, or
--   (b) $35 per completed leg (AM and PM legs each count once).
-- Project: knllznbdpejoaiexmdea (tassy). Additive + one guarded UPDATE.
-- Safe to re-run.
--
-- WHAT THIS DOES
--   1. standing_orders.monthly_price_cents — the family's monthly
--      subscription price, in cents. NULL until dispatch records it.
--
--      WHY A NEW COLUMN: the price is stored NOWHERE today. The website
--      deliberately keeps real prices off its pages and out of its tables
--      (lib/school-plans carries marketing strings only — "from $850 /
--      month", "Priced per route" — with the standing note that a
--      placeholder price is a quote to a parent), and the card-on-file flow
--      (20261013T2300) records only that a card exists. The billing design
--      already names the moment the price comes into being: "Phil then
--      confirms the price and the driver in TassyOps and ONLY THEN is the
--      monthly subscription created from the saved card"
--      (lib/school-billing.ts). This column is where that confirmation
--      lands. Until it is set, the settlement's percentage side for that
--      family is $0 and the $35/leg floor governs — the floor never
--      depends on a price nobody has recorded, and no price is invented.
--
--   2. pay_rates: the Scholar percentage moves 40 -> 50.
--
--      pay_rates.driver_pct for service_line 'scholar' is THE settings
--      source for the percentage — the same table every line's rate lives
--      in, read by the settlement exactly as the assign paths read it.
--      50% is Phil's STARTING rate (Dec 2, 2026): he intends to raise it
--      progressively as retention demands, so raising it later is a
--      one-row settings change, never a code change. The UPDATE below is
--      guarded to fire only while the row still carries the 40 placeholder,
--      so re-running this migration can never stomp a later raise back
--      down to 50.
--
-- The settlement itself lives in Ops (src/lib/finance/scholar-pay.ts): it
-- reads this column and pay_rates, computes per driver per route-week, and
-- materialises each leg's share into trip_requests.driver_pay_cents — the
-- one source of truth every money surface already reads. TEST trips settle
-- at $0 (PR #273's rule), stamped like any other leg.
-- ============================================================================

-- ── 1. the family's monthly price, recorded at confirmation ────────────────
alter table public.standing_orders
  add column if not exists monthly_price_cents integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'standing_orders_monthly_price_ck'
  ) then
    alter table public.standing_orders
      add constraint standing_orders_monthly_price_ck
      check (monthly_price_cents is null or monthly_price_cents >= 0);
  end if;
end $$;

comment on column public.standing_orders.monthly_price_cents is
  'Scholar: the family''s monthly subscription price in cents, recorded by '
  'dispatch when the price is confirmed (the school-billing confirmation '
  'step). NULL = not yet priced: the weekly Scholar settlement counts the '
  'family at $0 on its percentage side and the $35/leg floor governs. Never '
  'backfilled from the website''s marketing strings — those are not prices.';

-- ── 2. the Scholar percentage: placeholder 40 -> ruled 50 (guarded) ───────
update public.pay_rates
   set driver_pct = 50,
       notes = 'Scholar weekly settlement (Phil, Dec 2, 2026): the driver is '
               'paid the greater of this percentage of route subscription '
               'revenue or $35 per completed leg. 50% is the STARTING rate — '
               'raise it here as retention demands; the settlement reads '
               'this row, so a raise is a settings change, not a release.',
       updated_at = now()
 where service_line = 'scholar'
   and driver_pct = 40;

notify pgrst, 'reload schema';
