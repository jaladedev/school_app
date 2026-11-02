import { redirect } from "next/navigation";
import { createClient, getCurrentProfile } from "@/lib/supabase/server";
import { BehaviourClassPage } from "@/components/BehaviourClassPage";
import { parseTermYear } from "@/lib/behaviour";

export default async function TeacherBehaviourPage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string; term?: string; year?: string }>;
}) {
  const params = await searchParams;
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const supabase = createClient();
  const [{ data: settings }, { data: classRows }] = await Promise.all([
    supabase
      .from("school_settings")
      .select("current_term, current_academic_year")
      .eq("id", 1)
      .single(),
    supabase
      .from("classes")
      .select("id, name, arm")
      .eq("class_teacher_id", profile.id)
      .order("level_number", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  const when = parseTermYear(
    params.term ? Number(params.term) : settings?.current_term,
    params.year ?? settings?.current_academic_year
  );
  const term = when.ok ? when.value.term : (settings?.current_term ?? 1);
  const academicYear = when.ok ? when.value.year : (settings?.current_academic_year ?? "");

  const classes = (classRows ?? []).map((c) => ({
    id: c.id,
    label: `${c.name} ${c.arm ?? ""}`.trim(),
  }));
  // Only a class this teacher is class teacher of can be chosen; anything else in the URL
  // falls back to their first class.
  const classId = classes.find((c) => c.id === params.class)?.id ?? classes[0]?.id ?? null;

  return (
    <div>
      <h1 className="mb-1 font-display text-2xl font-semibold text-ink">Behaviour</h1>
      <p className="mb-4 text-sm text-ink-soft">
        Rate your class&apos;s behaviour for the term. It goes on each report card once the head
        teacher approves it.
      </p>
      {classes.length === 0 ? (
        <p className="text-sm text-ink-soft">
          You are not the class teacher of any class, so there is nothing for you to rate. An admin
          sets the class teacher under Classes.
        </p>
      ) : (
        <BehaviourClassPage
          basePath="/dashboard/teacher/behaviour"
          classes={classes}
          classId={classId}
          term={term}
          academicYear={academicYear}
        />
      )}
    </div>
  );
}
