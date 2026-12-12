-- ============================================================================
-- SCHOLAR ROUTES, PRICE HISTORY, PENDING RISES + TRIP RUN NUMBERS
-- (Dec 3, 2026 — the route round). Project: knllznbdpejoaiexmdea (tassy).
-- Additive only. Safe to re-run. NOT YET APPLIED — ships in the live
-- sitting, AFTER 20261203T0910.
--
-- Phil ruled all four open Scholar questions YES on Dec 3, 2026. This
-- migration carries the schema those rulings need:
--
--   1. A ROUTE is now a real thing. Until today a "route" existed only
--      as a settlement reading: orders grouped by their route driver,
--      else by school, and loads were recognised by chaining scheduled
--      pickups — which paid WRONG on both Route 1 afternoon shapes
--      (Claude's catch, Dec 3): Catholic 2:35 -> Country Day 3:15 is
--      one drive but chained as two floors (~$665/mo overpay), and
--      Holy Trinity 2:40 -> home -> Catholic 3:10 is two drives but
--      chained as one. Phil's ruling: a route identifier on each
--      Scholar order, set once at family approval, plus a run number
--      for the second load. So: scholar_routes (the named routes),
--      standing_orders.route_id (set at confirmation on the Scholar
--      Orders screen; NULL = not yet routed), and trip_requests.run_no
--      (the run a completed trip belonged to, derived and written by
--      the weekly settlement — within (route, service date, half-day,
--      driver), a trip joins the run in progress while its ACTUAL
--      pickup precedes that run's latest actual dropoff: the vehicle
--      was still loaded. Unrouted trips each count as their own run
--      and are flagged in the settlement output.)
--
--      The settlement resolves a trip's route from its ORDER at settle
--      time — deliberately NOT copied onto trips by the walker. A
--      route is assigned at approval, which can postdate generation;
--      a walker copy would bake the pre-approval NULL (or a stale
--      route) onto trips already generated. Settlement and seat
--      counting both read standing_orders, so the current assignment
--      is always the one that prices and pays.
--
--   2. price_changes — the price history. Every write of a family's
--      recorded monthly price leaves a row: where it came from
--      (auto_sync | reset | manual | approval | stripe), the old and
--      new amounts, who did it, and why. A family asking why its rate
--      moved gets an answer from this table, and so does an ESA+
--      invoice.
--
--   3. scholar_pending_price_rises — the December 1 protocol (Phil,
--      Dec 3, 2026). A price RISE never lands silently: seats are
--      counted (December 1 for the January reset), each family whose
--      rate would rise is recorded here as a PENDING rise with the
--      notice date, dispatch sends the written notices, and the rise
--      applies only at the apply step — which recounts first, and
--      cancels the rise if the seat was refilled. At most one pending
--      rise per order (partial unique index).
-- ============================================================================

-- ── 1. the routes table ────────────────────────────────────────────────────
create table if not exists public.scholar_routes (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name       text not null unique,
  active     boolean not null default true
);

alter table public.scholar_routes enable row level security;

comment on table public.scholar_routes is
  'Tassy Scholar routes (Dec 3, 2026): the named runs families are '
  'grouped into — e.g. ''Route 1 — Park Road''. A Scholar standing '
  'order joins a route at confirmation (standing_orders.route_id); '
  'seat counts for the step-down table and the weekly settlement''s '
  'run counting key off it. Inactive routes keep their orders but are '
  'not offered for new assignments.';

-- ── 2. the order's route + the trip's run number ───────────────────────────
alter table public.standing_orders
  add column if not exists route_id uuid references public.scholar_routes(id);

comment on column public.standing_orders.route_id is
  'Scholar: the route this family rides (scholar_routes), set once at '
  'confirmation on the Scholar Orders screen. NULL = not yet routed: '
  'seat counting falls back to the route-driver / school grouping, and '
  'the settlement counts the order''s trips as one run each and flags '
  'them unrouted.';

create index if not exists standing_orders_route_idx
  on public.standing_orders (route_id);

alter table public.trip_requests
  add column if not exists run_no integer;

comment on column public.trip_requests.run_no is
  'Scholar settlement: the run number this completed trip belonged to '
  'within (route, service date, half-day, driver), derived from actual '
  'pickup/dropoff times by the weekly settlement and written when the '
  'week settles. The $35 leg floor pays per run. NULL = not a settled '
  'Scholar subscription trip (or settled before this column landed).';

-- ── 3. the price history ───────────────────────────────────────────────────
create table if not exists public.price_changes (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  standing_order_id uuid not null references public.standing_orders(id) on delete cascade,
  old_cents         integer,
  new_cents         integer,
  source            text not null check (source in ('auto_sync', 'reset', 'manual', 'approval', 'stripe')),
  actor             text,
  reason            text
);

create index if not exists price_changes_order_idx
  on public.price_changes (standing_order_id, created_at desc);

alter table public.price_changes enable row level security;

comment on table public.price_changes is
  'Scholar price history (Dec 3, 2026): one row per write of a '
  'family''s recorded monthly price (standing_orders.'
  'monthly_price_cents). source: auto_sync (the step-down table '
  'maintaining itself), reset (a term-reset apply), manual (typed or '
  'pinned by dispatch — an upward pin carries the typed reason the '
  'fence requires), approval (recorded when billing was approved), '
  'stripe (read from, or propagated to, the family''s Stripe '
  'subscription). actor is the Ops user id, or null for system writes.';

-- ── 4. pending price rises (the December 1 protocol) ──────────────────────
create table if not exists public.scholar_pending_price_rises (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  standing_order_id uuid not null references public.standing_orders(id) on delete cascade,
  old_cents         integer not null,
  new_cents         integer not null,
  counted_on        date not null,
  notice_on         date not null,
  status            text not null default 'pending' check (status in ('pending', 'applied', 'cancelled')),
  resolved_at       timestamptz
);

create unique index if not exists scholar_pending_price_rises_one_pending_idx
  on public.scholar_pending_price_rises (standing_order_id)
  where status = 'pending';

create index if not exists scholar_pending_price_rises_status_idx
  on public.scholar_pending_price_rises (status, counted_on);

alter table public.scholar_pending_price_rises enable row level security;

comment on table public.scholar_pending_price_rises is
  'Scholar pending price rises (Dec 3, 2026 — the December 1 '
  'protocol): when the term count finds a family whose step price '
  'would RISE, the rise is recorded here as pending with the count '
  'date as the notice date; dispatch sends the written notice, and '
  'the rise lands only at the apply step, which recounts seats first '
  'and cancels the rise when the seat was refilled. Drops never '
  'appear here — the step-down sync applies those on its own, any '
  'month.';

notify pgrst, 'reload schema';
