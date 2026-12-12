/**
 * Matching a parent-typed school name to the schools table (Dec 3, 2026).
 *
 * The booking wizard supplies school_id when the parent picks a school
 * from the list. When they type the name instead — the picker's search
 * was down, or they never opened it — the booking used to store
 * school_id NULL even when the typed name IS a school we have, and the
 * student silently lost every school-level behaviour keyed on the id
 * (school-wide exception days in TassyOps). /api/school-booking now
 * resolves the id server-side with this matcher before the student is
 * written.
 *
 * The match is deliberately conservative — an EXACT match after
 * normalisation (case, surrounding and repeated whitespace), against
 * the school's name or any of its `aka` entries. No fuzzy matching: a
 * near-miss is a guess, and a wrong school id is worse than none (the
 * child would inherit another school's calendar). Zero matches, or
 * more than one distinct school matching, both resolve to null: the
 * booking still succeeds, the student is written with school_id NULL,
 * and the record is flagged for review (school_needs_review on the
 * booking's trips; the Scholar Orders screen warns on the student) —
 * a missing school never blocks a booking, but it never sits silent
 * either.
 */

export function normalizeSchoolName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export type SchoolMatchRow = {
  id: string;
  name: string;
  aka?: string[] | null;
};

/** The one schools-table id whose name (or an aka) exactly matches, else null. */
export function matchSchoolId(
  schools: SchoolMatchRow[],
  schoolName: string,
): string | null {
  const wanted = normalizeSchoolName(schoolName ?? '');
  if (!wanted) return null;
  const hits = new Set<string>();
  for (const s of schools) {
    if (normalizeSchoolName(s.name) === wanted) hits.add(s.id);
    for (const a of s.aka ?? []) {
      if (normalizeSchoolName(a) === wanted) hits.add(s.id);
    }
  }
  return hits.size === 1 ? [...hits][0] : null;
}
