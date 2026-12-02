-- ============================================================================
-- students: the Scholar family code word for verified handoffs
-- Project: knllznbdpejoaiexmdea (tassy-ops)
-- Additive only. Safe to re-run. students is empty at time of writing.
--
-- WHY.
--
-- The published Scholar standard says a driver releases a child only to an
-- authorized adult on the family's pickup list. Until now that was policy
-- copy, not a flow: students.authorized_adults existed (jsonb) but nothing
-- verified anyone at the car door, and there was no family code word at all.
--
-- This adds the code word agreed with the parent when the standing order is
-- created (Feature 3 of the Scholar Ops build). The word itself is a shared
-- family secret, so the discipline around it matters more than the column:
--
--   * The server compares it (src/lib/handoff.ts in TassyOps); the word is
--     NEVER selected into a driver payload. A driver types what the adult
--     at the door says, and learns only matched / not matched.
--   * A wrong attempt is never written to the trip timeline — only a
--     successful verification is recorded, on trip_events.notes.
--   * handoff_code_set_at / _set_by say when dispatch last set or reset the
--     word and who did it, so the student record can show "set on {date}"
--     without showing the word.
--   * A student with NO code on file is not blocked at pickup in v1 (the
--     code is set per family at conversion); the trip page flags the gap
--     for dispatch instead.
--
-- authorized_adults gets its shape pinned by comment in the same pass: it
-- has been free-form jsonb since the table was created, and the handoff
-- check reads names from it — a drifting shape would silently stop
-- matching the adults it is meant to recognise.
--
-- RLS posture: students already has RLS enabled with the schema's usual
-- server-only posture; this migration adds columns only and changes no
-- policies.
--
-- ORDER: apply before the TassyOps Feature 3 code ships. The Ops code reads
-- the new columns best-effort (select *), so applying it after is safe too —
-- until it lands, every student simply reads as "no code on file".
-- ============================================================================

begin;

alter table public.students
  add column if not exists handoff_code text,
  add column if not exists handoff_code_set_at timestamptz,
  add column if not exists handoff_code_set_by text;

comment on column public.students.handoff_code is
  'The family code word for Scholar handoffs, agreed with the parent when the '
  'standing order is created. SERVER-ONLY: compared in TassyOps '
  '(src/lib/handoff.ts) and never selected into a driver payload. NULL means '
  'no code on file — the trip is not blocked at pickup in v1, and the trip '
  'page flags the gap for dispatch.';

comment on column public.students.handoff_code_set_at is
  'When dispatch last set or reset handoff_code. Shown on the student record '
  'as "set on {date}" in place of ever displaying the word itself.';

comment on column public.students.handoff_code_set_by is
  'Who set or reset handoff_code, as "{role}:{user id}" — the same actor '
  'shape trip_events uses.';

comment on column public.students.authorized_adults is
  'The adults a Scholar driver may release this child to, as a JSON array of '
  'objects: [{ "name": "…", "relation": "…", "phone": "…" }]. "phone" is '
  'optional; "name" and "relation" are required. Fixed 2026-12-02 when the '
  'handoff check started reading names from this column — writers must keep '
  'this shape or releases stop matching.';

commit;

notify pgrst, 'reload schema';

-- ============================================================================
-- ROLLBACK (commented — run by hand only if this must be undone):
--
-- begin;
-- alter table public.students
--   drop column if exists handoff_code,
--   drop column if exists handoff_code_set_at,
--   drop column if exists handoff_code_set_by;
-- comment on column public.students.authorized_adults is null;
-- commit;
-- notify pgrst, 'reload schema';
-- ============================================================================
