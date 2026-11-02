import { afterEach, describe, expect, it, vi } from "vitest";
import { createQueueSupabaseMock, type MockResult } from "./helpers/supabaseMock";

const { getUserWithRetry } = vi.hoisted(() => ({ getUserWithRetry: vi.fn() }));
const state = vi.hoisted(() => ({
  adminQueue: [] as MockResult[],
  sessionQueue: [] as MockResult[],
  admin: null as ReturnType<typeof createQueueSupabaseMock> | null,
  session: null as ReturnType<typeof createQueueSupabaseMock> | null,
}));
const revalidatePath = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => {
    state.session ??= createQueueSupabaseMock(state.sessionQueue);
    return state.session;
  }),
  getUserWithRetry,
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(() => {
    state.admin ??= createQueueSupabaseMock(state.adminQueue);
    return state.admin;
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath }));

import {
  addBehaviourTrait,
  renameBehaviourTrait,
  saveBehaviourRatings,
  setBehaviourTraitActive,
} from "@/lib/actions/behaviour";

const CLASS = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const S1 = "11111111-1111-4111-8111-111111111111";
const S2 = "22222222-2222-4222-8222-222222222222";
const T1 = "33333333-3333-4333-8333-333333333333";
const T2 = "44444444-4444-4444-8444-444444444444";

function signInAs(userId: string, role: "teacher" | "admin" | "student") {
  getUserWithRetry.mockResolvedValue({ user: { id: userId }, error: null, isTransient: false });
  state.adminQueue = [{ data: { role, is_active: true }, error: null }]; // assertRole
  state.admin = null; // a new sign-in starts a fresh queue
}

/** Every call made on the session client for one table and method. */
function calls(table: string, method: string): unknown[][] {
  const client = state.session!;
  const out: unknown[][] = [];
  client.from.mock.calls.forEach((c, i) => {
    if (c[0] !== table) return;
    const fn = (
      client.from.mock.results[i].value as Record<string, { mock: { calls: unknown[][] } }>
    )[method];
    out.push(...fn.mock.calls);
  });
  return out;
}

const save = (changes: unknown, over: Record<string, unknown> = {}) =>
  saveBehaviourRatings({
    classId: CLASS,
    term: 1,
    academicYear: "2026/2027",
    changes,
    ...over,
  } as never);

afterEach(() => {
  vi.clearAllMocks();
  state.adminQueue = [];
  state.sessionQueue = [];
  state.admin = null;
  state.session = null;
});

describe("saveBehaviourRatings", () => {
  const ok = [{ studentId: S1, traitId: T1, rating: 4 }];

  it("lets the class teacher save, as one upsert for the term", async () => {
    signInAs("teacher-1", "teacher");
    state.sessionQueue = [
      { data: { id: CLASS, class_teacher_id: "teacher-1" }, error: null },
      { data: [{ id: S1 }], error: null },
      { data: [{ id: T1 }], error: null },
      { data: null, error: null }, // upsert
    ];
    expect(await save(ok)).toEqual({ ok: true, data: { saved: 1 } });
    const [rows, options] = calls("behaviour_ratings", "upsert")[0] as [
      Record<string, unknown>[],
      unknown,
    ];
    expect(rows).toEqual([
      expect.objectContaining({
        student_id: S1,
        trait_id: T1,
        term: 1,
        academic_year: "2026/2027",
        rating: 4,
        rated_by: "teacher-1",
      }),
    ]);
    expect(options).toEqual({ onConflict: "student_id,trait_id,term,academic_year" });
    expect(calls("behaviour_ratings", "delete")).toHaveLength(0);
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard/student/report-card");
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard/parent/report-card");
  });

  it("refuses a teacher who is not this class's teacher, before writing anything", async () => {
    signInAs("teacher-2", "teacher");
    state.sessionQueue = [{ data: { id: CLASS, class_teacher_id: "teacher-1" }, error: null }];
    expect(await save(ok)).toEqual({
      ok: false,
      error: "Only the class teacher can rate this class's behaviour.",
    });
    expect(calls("behaviour_ratings", "upsert")).toHaveLength(0);
  });

  it("lets an admin rate any class", async () => {
    signInAs("admin-1", "admin");
    state.sessionQueue = [
      { data: { id: CLASS, class_teacher_id: "someone-else" }, error: null },
      { data: [{ id: S1 }], error: null },
      { data: [{ id: T1 }], error: null },
      { data: null, error: null },
    ];
    expect(await save(ok)).toEqual({ ok: true, data: { saved: 1 } });
  });

  it("refuses a student in another class", async () => {
    signInAs("teacher-1", "teacher");
    state.sessionQueue = [
      { data: { id: CLASS, class_teacher_id: "teacher-1" }, error: null },
      { data: [], error: null }, // S1 is not in this class
      { data: [{ id: T1 }], error: null },
    ];
    expect(await save(ok)).toEqual({
      ok: false,
      error: "One of those students is not in this class.",
    });
    expect(calls("behaviour_ratings", "upsert")).toHaveLength(0);
  });

  it("refuses a trait that is switched off or unknown", async () => {
    signInAs("teacher-1", "teacher");
    state.sessionQueue = [
      { data: { id: CLASS, class_teacher_id: "teacher-1" }, error: null },
      { data: [{ id: S1 }], error: null },
      { data: [], error: null },
    ];
    expect(await save(ok)).toMatchObject({
      ok: false,
      error: expect.stringContaining("no longer in use"),
    });
  });

  it("clears a rating with a delete, and sends no upsert when nothing is set", async () => {
    signInAs("teacher-1", "teacher");
    state.sessionQueue = [
      { data: { id: CLASS, class_teacher_id: "teacher-1" }, error: null },
      { data: [{ id: S1 }], error: null },
      { data: [{ id: T1 }, { id: T2 }], error: null },
      { data: null, error: null }, // delete
    ];
    const result = await save([
      { studentId: S1, traitId: T1, rating: null },
      { studentId: S1, traitId: T2, rating: null },
    ]);
    expect(result).toEqual({ ok: true, data: { saved: 2 } });
    expect(calls("behaviour_ratings", "upsert")).toHaveLength(0);
    expect(calls("behaviour_ratings", "delete")).toHaveLength(1);
  });

  it("does both for a mixed save, one delete per student", async () => {
    signInAs("teacher-1", "teacher");
    state.sessionQueue = [
      { data: { id: CLASS, class_teacher_id: "teacher-1" }, error: null },
      { data: [{ id: S1 }, { id: S2 }], error: null },
      { data: [{ id: T1 }, { id: T2 }], error: null },
      { data: null, error: null }, // upsert
      { data: null, error: null }, // delete S1
      { data: null, error: null }, // delete S2
    ];
    const result = await save([
      { studentId: S1, traitId: T1, rating: 5 },
      { studentId: S1, traitId: T2, rating: null },
      { studentId: S2, traitId: T1, rating: null },
    ]);
    expect(result).toEqual({ ok: true, data: { saved: 3 } });
    expect(calls("behaviour_ratings", "upsert")).toHaveLength(1);
    expect(calls("behaviour_ratings", "delete")).toHaveLength(2);
  });

  it.each([
    ["a rating of 6", [{ studentId: S1, traitId: T1, rating: 6 }], {}, /whole number from 1 to 5/],
    ["no changes", [], {}, /nothing to save/],
    ["a bad term", [{ studentId: S1, traitId: T1, rating: 3 }], { term: 4 }, /term 1, 2 or 3/],
    [
      "a bad year",
      [{ studentId: S1, traitId: T1, rating: 3 }],
      { academicYear: "2026" },
      /academic year/,
    ],
    [
      "a bad class id",
      [{ studentId: S1, traitId: T1, rating: 3 }],
      { classId: "x" },
      /Choose a class/,
    ],
  ])("refuses %s before touching the database", async (_name, changes, over, message) => {
    signInAs("teacher-1", "teacher");
    const result = await save(changes, over);
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(message) });
    expect(state.session?.from.mock.calls ?? []).toHaveLength(0);
  });

  it("refuses a student or any non-staff user", async () => {
    signInAs("student-1", "student");
    expect(await save(ok)).toEqual({ ok: false, error: "Only staff can rate behaviour." });
    expect(state.session?.from.mock.calls ?? []).toHaveLength(0);
  });
});

describe("trait management", () => {
  it("is for admins only", async () => {
    signInAs("teacher-1", "teacher");
    expect(await addBehaviourTrait({ name: "Teamwork" })).toEqual({
      ok: false,
      error: "Only an admin can change the behaviour traits.",
    });
    signInAs("teacher-1", "teacher");
    expect((await renameBehaviourTrait({ traitId: T1, name: "x" })).ok).toBe(false);
    signInAs("teacher-1", "teacher");
    expect((await setBehaviourTraitActive({ traitId: T1, active: false })).ok).toBe(false);
    expect(state.session?.from.mock.calls ?? []).toHaveLength(0);
  });

  it("adds a trait at the end of the list", async () => {
    signInAs("admin-1", "admin");
    state.sessionQueue = [
      {
        data: [
          { name: "Punctuality", sort_order: 1 },
          { name: "Neatness", sort_order: 7 },
        ],
        error: null,
      },
      { data: null, error: null },
    ];
    expect(await addBehaviourTrait({ name: "  Teamwork " })).toEqual({ ok: true });
    expect(calls("behaviour_traits", "insert")[0]).toEqual([{ name: "Teamwork", sort_order: 8 }]);
  });

  it("starts the list at 1 when it is empty", async () => {
    signInAs("admin-1", "admin");
    state.sessionQueue = [
      { data: [], error: null },
      { data: null, error: null },
    ];
    await addBehaviourTrait({ name: "Teamwork" });
    expect(calls("behaviour_traits", "insert")[0]).toEqual([{ name: "Teamwork", sort_order: 1 }]);
  });

  it("refuses a name that already exists, whatever its case, and an empty one", async () => {
    signInAs("admin-1", "admin");
    state.sessionQueue = [{ data: [{ name: "Punctuality", sort_order: 1 }], error: null }];
    expect(await addBehaviourTrait({ name: "punctuality" })).toEqual({
      ok: false,
      error: "There is already a behaviour trait with that name.",
    });
    expect(calls("behaviour_traits", "insert")).toHaveLength(0);
    signInAs("admin-1", "admin");
    expect(await addBehaviourTrait({ name: "  " })).toEqual({
      ok: false,
      error: "Give the trait a name.",
    });
  });

  it("renames a trait, but not to another trait's name", async () => {
    signInAs("admin-1", "admin");
    state.sessionQueue = [
      { data: [{ id: T2, name: "Neatness" }], error: null },
      { data: null, error: null },
    ];
    expect(await renameBehaviourTrait({ traitId: T1, name: "Tidiness" })).toEqual({ ok: true });
    expect(calls("behaviour_traits", "update")[0]).toEqual([{ name: "Tidiness" }]);

    state.session = null;
    signInAs("admin-1", "admin");
    state.sessionQueue = [{ data: [{ id: T2, name: "Neatness" }], error: null }];
    expect(await renameBehaviourTrait({ traitId: T1, name: "NEATNESS" })).toEqual({
      ok: false,
      error: "There is already a behaviour trait with that name.",
    });
  });

  it("refuses a malformed trait id", async () => {
    signInAs("admin-1", "admin");
    expect(await renameBehaviourTrait({ traitId: "nope", name: "x" })).toEqual({
      ok: false,
      error: "That trait was not found.",
    });
    signInAs("admin-1", "admin");
    expect((await setBehaviourTraitActive({ traitId: "nope", active: true })).ok).toBe(false);
  });

  it("switches a trait off and on, never deleting it", async () => {
    signInAs("admin-1", "admin");
    state.sessionQueue = [{ data: null, error: null }];
    expect(await setBehaviourTraitActive({ traitId: T1, active: false })).toEqual({ ok: true });
    expect(calls("behaviour_traits", "update")[0]).toEqual([{ is_active: false }]);
    expect(calls("behaviour_traits", "delete")).toHaveLength(0);
  });
});
