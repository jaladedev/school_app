// Behaviour (affective-domain) ratings on the report card. Pure data and checks, safe to
// import from server and client code. The rules live in
// supabase/migrations/20261105100000_behaviour_ratings.sql.

export const RATING_SCALE = [
  { value: 5, label: "Excellent" },
  { value: 4, label: "Very good" },
  { value: 3, label: "Good" },
  { value: 2, label: "Fair" },
  { value: 1, label: "Poor" },
] as const;

export const TRAIT_NAME_MAX = 60;
// One class, a few dozen traits at most; a generous cap so a malformed request is refused
// rather than turned into thousands of writes.
export const MAX_CHANGES_PER_SAVE = 4000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export function ratingLabel(value: number): string {
  return RATING_SCALE.find((r) => r.value === value)?.label ?? "";
}

export function parseTraitName(raw: unknown): Result<string> {
  const name = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
  if (!name) return { ok: false, error: "Give the trait a name." };
  if (name.length > TRAIT_NAME_MAX) {
    return { ok: false, error: `A trait name can be at most ${TRAIT_NAME_MAX} characters.` };
  }
  return { ok: true, value: name };
}

/** "2026/2027": two consecutive years. */
export function isAcademicYear(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = /^(\d{4})\/(\d{4})$/.exec(value);
  return !!m && Number(m[2]) === Number(m[1]) + 1;
}

export function parseTermYear(
  term: unknown,
  year: unknown
): Result<{ term: number; year: string }> {
  if (term !== 1 && term !== 2 && term !== 3) return { ok: false, error: "Choose term 1, 2 or 3." };
  if (!isAcademicYear(year)) return { ok: false, error: "Choose an academic year like 2026/2027." };
  return { ok: true, value: { term, year } };
}

export type RatingChange = {
  studentId: string;
  traitId: string;
  /** 1 to 5, or null to clear the rating. */
  rating: number | null;
};

/** Checks a list of changed cells from the class grid. */
export function parseRatingChanges(raw: unknown): Result<RatingChange[]> {
  if (!Array.isArray(raw) || raw.length === 0)
    return { ok: false, error: "There is nothing to save." };
  if (raw.length > MAX_CHANGES_PER_SAVE)
    return { ok: false, error: "That is too many changes at once." };
  const seen = new Set<string>();
  const out: RatingChange[] = [];
  for (const item of raw) {
    const c = item as Partial<RatingChange> | null;
    const rating = c?.rating;
    if (
      !c ||
      typeof c.studentId !== "string" ||
      !UUID.test(c.studentId) ||
      typeof c.traitId !== "string" ||
      !UUID.test(c.traitId) ||
      !(
        rating === null ||
        (Number.isInteger(rating) && (rating as number) >= 1 && (rating as number) <= 5)
      )
    ) {
      return { ok: false, error: "A rating must be a whole number from 1 to 5." };
    }
    const key = `${c.studentId}:${c.traitId}`;
    if (seen.has(key))
      return { ok: false, error: "A student and trait appear twice in the same save." };
    seen.add(key);
    out.push({
      studentId: c.studentId.toLowerCase(),
      traitId: c.traitId.toLowerCase(),
      rating: rating as number | null,
    });
  }
  return { ok: true, value: out };
}
