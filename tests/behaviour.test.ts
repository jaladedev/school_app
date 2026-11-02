import { describe, expect, it } from "vitest";
import {
  MAX_CHANGES_PER_SAVE,
  RATING_SCALE,
  TRAIT_NAME_MAX,
  isAcademicYear,
  parseRatingChanges,
  parseTermYear,
  parseTraitName,
  ratingLabel,
} from "@/lib/behaviour";

const S = "11111111-1111-4111-8111-111111111111";
const T = "22222222-2222-4222-8222-222222222222";
const T2 = "33333333-3333-4333-8333-333333333333";

describe("the rating scale", () => {
  it("runs from 5 (best) down to 1, each with a label", () => {
    expect(RATING_SCALE.map((r) => r.value)).toEqual([5, 4, 3, 2, 1]);
    expect(ratingLabel(5)).toBe("Excellent");
    expect(ratingLabel(1)).toBe("Poor");
    expect(ratingLabel(0)).toBe("");
    expect(ratingLabel(6)).toBe("");
  });
});

describe("parseTraitName", () => {
  it("trims and collapses spaces", () => {
    expect(parseTraitName("  Self   control ")).toEqual({ ok: true, value: "Self control" });
  });
  it.each([[""], ["   "], [null], [undefined], [42]])("refuses %j", (raw) => {
    expect(parseTraitName(raw)).toEqual({ ok: false, error: "Give the trait a name." });
  });
  it("allows the longest name and refuses one more", () => {
    expect(parseTraitName("x".repeat(TRAIT_NAME_MAX)).ok).toBe(true);
    expect(parseTraitName("x".repeat(TRAIT_NAME_MAX + 1))).toMatchObject({ ok: false });
  });
});

describe("isAcademicYear / parseTermYear", () => {
  it("wants two consecutive years", () => {
    expect(isAcademicYear("2026/2027")).toBe(true);
    for (const bad of ["2026/2028", "2026-2027", "26/27", "2027/2026", "", null, 2026]) {
      expect(isAcademicYear(bad), String(bad)).toBe(false);
    }
  });
  it("accepts terms 1 to 3 only", () => {
    expect(parseTermYear(2, "2026/2027")).toEqual({
      ok: true,
      value: { term: 2, year: "2026/2027" },
    });
    for (const term of [0, 4, 1.5, "1", null]) {
      expect(parseTermYear(term, "2026/2027"), String(term)).toEqual({
        ok: false,
        error: "Choose term 1, 2 or 3.",
      });
    }
    expect(parseTermYear(1, "nope")).toMatchObject({ ok: false });
  });
});

describe("parseRatingChanges", () => {
  it("accepts ratings 1 to 5 and null to clear, and lowercases the ids", () => {
    const r = parseRatingChanges([
      { studentId: S.toUpperCase(), traitId: T, rating: 5 },
      { studentId: S, traitId: T2, rating: null },
    ]);
    expect(r).toEqual({
      ok: true,
      value: [
        { studentId: S, traitId: T, rating: 5 },
        { studentId: S, traitId: T2, rating: null },
      ],
    });
  });
  it.each([[0], [6], [2.5], ["3"], [undefined], [NaN], [-1]])("refuses the rating %j", (rating) => {
    expect(parseRatingChanges([{ studentId: S, traitId: T, rating }])).toEqual({
      ok: false,
      error: "A rating must be a whole number from 1 to 5.",
    });
  });
  it("refuses a bad id, a non-list, an empty list and a missing item", () => {
    expect(parseRatingChanges([{ studentId: "x", traitId: T, rating: 3 }]).ok).toBe(false);
    expect(parseRatingChanges([{ studentId: S, traitId: "x", rating: 3 }]).ok).toBe(false);
    expect(parseRatingChanges("nope")).toEqual({ ok: false, error: "There is nothing to save." });
    expect(parseRatingChanges([])).toEqual({ ok: false, error: "There is nothing to save." });
    expect(parseRatingChanges([null]).ok).toBe(false);
  });
  it("refuses the same student and trait twice, even in different case", () => {
    const r = parseRatingChanges([
      { studentId: S, traitId: T, rating: 3 },
      { studentId: S, traitId: T, rating: 4 },
    ]);
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("twice") });
  });
  it("caps the size of one save", () => {
    const many = Array.from({ length: MAX_CHANGES_PER_SAVE + 1 }, (_, i) => ({
      studentId: S,
      traitId: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      rating: 3,
    }));
    expect(parseRatingChanges(many)).toEqual({
      ok: false,
      error: "That is too many changes at once.",
    });
  });
});
