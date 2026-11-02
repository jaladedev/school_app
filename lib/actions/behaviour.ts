"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertRole } from "@/lib/actions/authGuards";
import { throwDbError } from "@/lib/errors/db";
import { runAction } from "@/lib/actionResult";
import { parseRatingChanges, parseTermYear, parseTraitName } from "@/lib/behaviour";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function revalidateReportCards() {
  revalidatePath("/dashboard/teacher/behaviour");
  revalidatePath("/dashboard/admin/behaviour");
  revalidatePath("/dashboard/admin/students", "layout");
  revalidatePath("/dashboard/student/report-card");
  revalidatePath("/dashboard/parent/report-card");
}

/**
 * Saves the changed cells of one class's behaviour grid for one term. The class teacher
 * (or an admin) may do it. Changing a rating takes an approved report card back to
 * pending, which the database does itself (behaviour_rating_withdraw_approval), so the
 * head teacher approves it again before parents see the change.
 */
export async function saveBehaviourRatings(input: {
  classId: string;
  term: number;
  academicYear: string;
  changes: { studentId: string; traitId: string; rating: number | null }[];
}) {
  return runAction(async () => {
    const { id, role } = await assertRole(["admin", "teacher"], "Only staff can rate behaviour.");

    if (typeof input.classId !== "string" || !UUID.test(input.classId)) {
      throw new Error("Choose a class.");
    }
    const when = parseTermYear(input.term, input.academicYear);
    if (!when.ok) throw new Error(when.error);
    const changes = parseRatingChanges(input.changes);
    if (!changes.ok) throw new Error(changes.error);

    const supabase = createClient();

    const { data: cls, error: classError } = await supabase
      .from("classes")
      .select("id, class_teacher_id")
      .eq("id", input.classId)
      .maybeSingle();
    if (classError) throwDbError(classError);
    if (!cls) throw new Error("That class was not found.");
    // The database refuses the write too; this says why in plain words.
    if (role === "teacher" && cls.class_teacher_id !== id) {
      throw new Error("Only the class teacher can rate this class's behaviour.");
    }

    // Every student must be in this class, and every trait must exist and be switched on.
    const studentIds = [...new Set(changes.value.map((c) => c.studentId))];
    const traitIds = [...new Set(changes.value.map((c) => c.traitId))];
    const [students, traits] = await Promise.all([
      supabase
        .from("student_profiles")
        .select("id")
        .eq("class_id", input.classId)
        .in("id", studentIds),
      supabase.from("behaviour_traits").select("id").eq("is_active", true).in("id", traitIds),
    ]);
    if (students.error) throwDbError(students.error);
    if (traits.error) throwDbError(traits.error);
    if ((students.data ?? []).length !== studentIds.length) {
      throw new Error("One of those students is not in this class.");
    }
    if ((traits.data ?? []).length !== traitIds.length) {
      throw new Error("One of those traits is no longer in use. Reload the page.");
    }

    const now = new Date().toISOString();
    const upserts = changes.value
      .filter((c) => c.rating !== null)
      .map((c) => ({
        student_id: c.studentId,
        trait_id: c.traitId,
        term: when.value.term,
        academic_year: when.value.year,
        rating: c.rating as number,
        rated_by: id,
        updated_at: now,
      }));
    if (upserts.length > 0) {
      const { error } = await supabase
        .from("behaviour_ratings")
        .upsert(upserts, { onConflict: "student_id,trait_id,term,academic_year" });
      if (error) throwDbError(error);
    }

    // A cleared cell removes the rating, one student at a time.
    const clears = new Map<string, string[]>();
    for (const c of changes.value) {
      if (c.rating === null)
        clears.set(c.studentId, [...(clears.get(c.studentId) ?? []), c.traitId]);
    }
    for (const [studentId, ids] of clears) {
      const { error } = await supabase
        .from("behaviour_ratings")
        .delete()
        .eq("student_id", studentId)
        .eq("term", when.value.term)
        .eq("academic_year", when.value.year)
        .in("trait_id", ids);
      if (error) throwDbError(error);
    }

    revalidateReportCards();
    return { saved: changes.value.length };
  });
}

export async function addBehaviourTrait(input: { name: string }) {
  return runAction(async () => {
    await assertRole(["admin"], "Only an admin can change the behaviour traits.");
    const name = parseTraitName(input.name);
    if (!name.ok) throw new Error(name.error);

    const supabase = createClient();
    const { data: existing, error: listError } = await supabase
      .from("behaviour_traits")
      .select("name, sort_order");
    if (listError) throwDbError(listError);
    if ((existing ?? []).some((t) => t.name.toLowerCase() === name.value.toLowerCase())) {
      throw new Error("There is already a behaviour trait with that name.");
    }
    const next = Math.max(0, ...(existing ?? []).map((t) => t.sort_order)) + 1;

    const { error } = await supabase
      .from("behaviour_traits")
      .insert({ name: name.value, sort_order: next });
    if (error) throwDbError(error);

    revalidateReportCards();
  });
}

export async function renameBehaviourTrait(input: { traitId: string; name: string }) {
  return runAction(async () => {
    await assertRole(["admin"], "Only an admin can change the behaviour traits.");
    if (typeof input.traitId !== "string" || !UUID.test(input.traitId)) {
      throw new Error("That trait was not found.");
    }
    const name = parseTraitName(input.name);
    if (!name.ok) throw new Error(name.error);

    const supabase = createClient();
    const { data: others, error: listError } = await supabase
      .from("behaviour_traits")
      .select("id, name")
      .neq("id", input.traitId);
    if (listError) throwDbError(listError);
    if ((others ?? []).some((t) => t.name.toLowerCase() === name.value.toLowerCase())) {
      throw new Error("There is already a behaviour trait with that name.");
    }

    const { error } = await supabase
      .from("behaviour_traits")
      .update({ name: name.value })
      .eq("id", input.traitId);
    if (error) throwDbError(error);

    revalidateReportCards();
  });
}

/**
 * Switches a trait on or off. A trait is never deleted: its past ratings stay on old
 * report cards. Off means it is no longer offered in the grid for new ratings.
 */
export async function setBehaviourTraitActive(input: { traitId: string; active: boolean }) {
  return runAction(async () => {
    await assertRole(["admin"], "Only an admin can change the behaviour traits.");
    if (typeof input.traitId !== "string" || !UUID.test(input.traitId)) {
      throw new Error("That trait was not found.");
    }
    const supabase = createClient();
    const { error } = await supabase
      .from("behaviour_traits")
      .update({ is_active: input.active === true })
      .eq("id", input.traitId);
    if (error) throwDbError(error);

    revalidateReportCards();
  });
}
