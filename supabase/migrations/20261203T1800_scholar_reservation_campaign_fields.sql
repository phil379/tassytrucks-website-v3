-- ============================================================================
-- DO NOT APPLY UNATTENDED. PROPOSED 2026-12-03 FOR PHIL TO REVIEW AND APPLY.
-- public.scholar_household_requests -- waitlist campaign fields for Scholar
-- route reservations: grade band, the 6:40 AM first-pickup answer, and the
-- campaign source tag.
-- Project: knllznbdpejoaiexmdea (tassy-ops)
--
-- WHAT IT ADDS. Three NULLABLE columns, nothing else. No existing column,
-- row or behaviour changes; the Custom Household Request inbox is untouched
-- (its rows simply leave the new columns null).
--
--   grade_band       text  -- 'k_2' | '3_5' | '6_8' | '9_12' (lib/school-routes.ts GRADE_BANDS)
--   early_pickup_ok  boolean -- could a 6:40 AM first pickup work? Asked only
--                            -- of families who need mornings; null otherwise.
--   campaign_source  text  -- cleaned utm_source slug ('website' when untagged)
--
-- WHY COLUMNS AND NOT ONLY schedule_notes. The campaign decision rule counts
-- QUALIFIED families over 30 days — by school, grade band, area, direction,
-- the 6:40 answer and source. The route still writes every answer into
-- schedule_notes as text (its established pattern), but counting from text
-- is error-prone; these columns make the count a query instead of a parse.
-- The table's `source` column is NOT reused: it is the inbox discriminator
-- ('school:route-reservation' vs 'school:household-request').
--
-- ORDER OF OPERATIONS. Forgiving either way, by design. The reservation
-- route tries the full row first and, if these columns are not there yet,
-- retries with the pre-migration columns only — the answers survive in
-- schedule_notes, so a lagging migration loses no lead and causes no 500.
-- Apply this WITH the merge anyway: reservations submitted before it is
-- applied carry the campaign answers only in their notes, not in the
-- columns the count runs on.
--
-- ROLLBACK: the three drops at the bottom, commented out.
-- Idempotent: safe to re-run (ADD COLUMN IF NOT EXISTS is a no-op once the
-- column exists, check constraint included).
-- ============================================================================

begin;

alter table public.scholar_household_requests
  add column if not exists grade_band text
    check (grade_band in ('k_2', '3_5', '6_8', '9_12')),
  add column if not exists early_pickup_ok boolean,
  add column if not exists campaign_source text;

commit;

-- ROLLBACK (campaign fields only; the leads themselves are untouched):
-- alter table public.scholar_household_requests
--   drop column if exists grade_band,
--   drop column if exists early_pickup_ok,
--   drop column if exists campaign_source;
