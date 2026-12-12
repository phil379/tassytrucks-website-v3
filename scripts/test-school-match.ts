import assert from 'node:assert/strict';
import { matchSchoolId, normalizeSchoolName } from '../lib/school-match';

// Server-side school resolution for /api/school-booking (Dec 3, 2026):
// a parent who typed the school's name gets the same school_id the
// picker would have supplied — but only on an EXACT normalised match.
// Anything less is a guess, and a wrong school id (another school's
// calendar applied to this child) is worse than none.

const CATHOLIC = { id: 'sch-catholic', name: 'Charlotte Catholic High School', aka: ['CCHS'] };
const HOLY_TRINITY = { id: 'sch-ht', name: 'Holy Trinity Catholic Middle School', aka: [] };
const schools = [CATHOLIC, HOLY_TRINITY];

assert.equal(normalizeSchoolName('  Charlotte   Catholic  High School '), 'charlotte catholic high school');

// Exact name, as the parent would type it from the school's own letterhead.
assert.equal(matchSchoolId(schools, 'Charlotte Catholic High School'), 'sch-catholic');
// Case and stray whitespace never block a true match.
assert.equal(matchSchoolId(schools, 'charlotte catholic high school'), 'sch-catholic');
assert.equal(matchSchoolId(schools, '  Holy Trinity Catholic Middle School '), 'sch-ht');
// An aka the school itself answers to.
assert.equal(matchSchoolId(schools, 'CCHS'), 'sch-catholic');
assert.equal(matchSchoolId(schools, 'cchs'), 'sch-catholic');

// A near-miss is NOT a match: no fuzzy rescue, the record stays
// unmatched and flagged for review instead of inheriting a wrong
// school's exception days.
assert.equal(matchSchoolId(schools, 'Charlotte Catholic'), null);
assert.equal(matchSchoolId(schools, 'Charlotte Catholic HS'), null);
assert.equal(matchSchoolId(schools, 'Holy Trinity'), null);
assert.equal(matchSchoolId(schools, 'Some Other School'), null);
assert.equal(matchSchoolId(schools, ''), null);
assert.equal(matchSchoolId([], 'Charlotte Catholic High School'), null);

// Two distinct schools with the same normalised name: ambiguous, so
// no match — a person resolves it, not a coin flip.
const dupes = [
  { id: 'sch-a', name: 'St. Mary School', aka: [] },
  { id: 'sch-b', name: 'St. Mary  School', aka: [] },
];
assert.equal(matchSchoolId(dupes, 'St. Mary School'), null);
// ...but the same school listed twice is still one school.
assert.equal(matchSchoolId([CATHOLIC, CATHOLIC], 'Charlotte Catholic High School'), 'sch-catholic');

console.log('school-match: ok');
