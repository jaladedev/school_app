import { createClient } from "@/lib/supabase/server";

export type BehaviourGridData = {
  students: { id: string; name: string; admissionNo: string | null }[];
  traits: { id: string; name: string }[];
  /** `${studentId}:${traitId}` to the saved rating. */
  ratings: Record<string, number>;
  /** Where each student's report card for the term stands. */
  cardStatus: Record<string, "approved" | "pending" | "none">;
};

type StudentRow = {
  id: string;
  admission_no: string | null;
  profiles: { full_name: string } | null;
};

/** Everything the class grid shows, read with the signed-in user's own access. */
export async function loadBehaviourGrid(
  classId: string,
  term: number,
  academicYear: string
): Promise<BehaviourGridData> {
  const supabase = createClient();

  const { data: studentRows } = await supabase
    .from("student_profiles")
    .select("id, admission_no, profiles(full_name)")
    .eq("class_id", classId)
    .returns<StudentRow[]>();
  const students = (studentRows ?? [])
    .map((s) => ({
      id: s.id,
      name: s.profiles?.full_name ?? "Unknown",
      admissionNo: s.admission_no,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const studentIds = students.map((s) => s.id);

  const { data: traitRows } = await supabase
    .from("behaviour_traits")
    .select("id, name, sort_order")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  const traits = (traitRows ?? []).map((t) => ({ id: t.id, name: t.name }));

  const ratings: Record<string, number> = {};
  const cardStatus: BehaviourGridData["cardStatus"] = {};
  for (const id of studentIds) cardStatus[id] = "none";

  if (studentIds.length > 0) {
    const [{ data: ratingRows }, { data: remarkRows }] = await Promise.all([
      supabase
        .from("behaviour_ratings")
        .select("student_id, trait_id, rating")
        .eq("term", term)
        .eq("academic_year", academicYear)
        .in("student_id", studentIds),
      supabase
        .from("report_card_remarks")
        .select("student_id, moderation_status")
        .eq("term", term)
        .eq("academic_year", academicYear)
        .in("student_id", studentIds),
    ]);
    for (const r of ratingRows ?? []) ratings[`${r.student_id}:${r.trait_id}`] = r.rating;
    for (const r of remarkRows ?? []) {
      cardStatus[r.student_id] = r.moderation_status === "approved" ? "approved" : "pending";
    }
  }

  return { students, traits, ratings, cardStatus };
}
