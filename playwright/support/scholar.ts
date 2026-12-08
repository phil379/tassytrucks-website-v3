/**
 * Tassy Scholar enrollment is CLOSED (Phil, 2026-11-17): /school/book/<plan>
 * is a bare redirect to /school and ?service=scholar lands there too, so the
 * setup wizard and the Scholar section of /request cannot be reached at all.
 *
 * The wizard specs are NOT deleted — they are the launch checklist. They skip
 * under this one constant; when enrollment opens, flip it to true and every
 * one of them runs again exactly as written.
 */
export const SCHOLAR_ENROLLMENT_OPEN = false;

export const SCHOLAR_CLOSED_REASON =
  'Scholar enrollment closed — wizard parked at /school redirect; SCHOLAR_ENROLLMENT_OPEN=false';
