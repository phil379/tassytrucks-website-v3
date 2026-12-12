-- ============================================================================
-- SCHOLAR PRICE PROVENANCE (Dec 3, 2026). Project: knllznbdpejoaiexmdea
-- (tassy). Additive only. Safe to re-run. NOT YET APPLIED — ships in the
-- live sitting, after 20261202T2200 (which adds monthly_price_cents).
--
-- 20261202T2200 gave the family's monthly price a home
-- (standing_orders.monthly_price_cents) but nothing recorded WHERE a
-- price came from, and the Scholar Orders screen had no way to write one
-- at all. Three sources can set the price (see
-- src/lib/finance/scholar-price.ts in TassyOps):
--   stripe — read from the family's Stripe subscription itself
--            (standing_orders.stripe_subscription_id); what Stripe bills
--            is the truth and is never retyped.
--   manual — typed by dispatch (ESA+ families pay through ClassWallet
--            and have no Stripe subscription; also plain corrections).
--   auto   — the step-down table (2 seats $795 / 3 seats $675 / 4+
--            $575 per family per month, Phil, Dec 1, 2026) applied to
--            the route's current active seat count, recomputed as seats
--            change. The /school page promises the price drops by
--            itself as the route fills; a hand-typed price would go
--            stale the day a fourth family joins, so the default sets
--            itself.
-- These columns record the provenance so the screen can show it and the
-- auto recompute can tell its own rows from a person's: auto rows are
-- refreshed when seats change; manual and stripe rows are never
-- auto-rewritten. A recompute can never rewrite a SETTLED week either —
-- settlement materialised each week's money into the trip rows, so a
-- new price only ever prices weeks that have not settled yet.
-- ============================================================================

alter table public.standing_orders
  add column if not exists monthly_price_source text,
  add column if not exists monthly_price_seats integer,
  add column if not exists monthly_price_updated_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'standing_orders_monthly_price_source_ck'
  ) then
    alter table public.standing_orders
      add constraint standing_orders_monthly_price_source_ck
      check (monthly_price_source is null or monthly_price_source in ('auto', 'stripe', 'manual'));
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'standing_orders_monthly_price_seats_ck'
  ) then
    alter table public.standing_orders
      add constraint standing_orders_monthly_price_seats_ck
      check (monthly_price_seats is null or monthly_price_seats >= 0);
  end if;
end $$;

comment on column public.standing_orders.monthly_price_source is
  'Scholar: where monthly_price_cents came from — ''stripe'' (read from '
  'the family''s Stripe subscription), ''manual'' (typed by dispatch; '
  'ESA+ families and corrections), ''auto'' (the step-down table at the '
  'route''s seat count). NULL = not yet priced. Auto rows are recomputed '
  'as seats change; manual and stripe rows are never auto-rewritten.';

comment on column public.standing_orders.monthly_price_seats is
  'Scholar: the route seat count an ''auto'' monthly price was computed '
  'at, so the screen can show the step it came from. NULL for stripe / '
  'manual prices and unpriced orders.';

comment on column public.standing_orders.monthly_price_updated_at is
  'Scholar: when monthly_price_cents was last written, by any source.';

notify pgrst, 'reload schema';
