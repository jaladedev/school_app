import { redirect } from "next/navigation";
import { createClient, getCurrentProfile } from "@/lib/supabase/server";
import { BehaviourClassPage } from "@/components/BehaviourClassPage";
import { BehaviourTraitManager } from "@/components/BehaviourTraitManager";
import { parseTermYear } from "@/lib/behaviour";

export default async function AdminBehaviourPage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string; term?: string; year?: string }>;
}) {
  const params = await searchParams;
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");

  const supabase = createClient();
  const [{ data: settings }, { data: classRows }, { data: traits }] = await Promise.all([
    supabase
      .from("school_settings")
      .select("current_term, current_academic_year")
      .eq("id", 1)
      .single(),
    supabase
      .from("classes")
      .select("id, name, arm")
      .order("level_number", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("behaviour_traits")
      .select("id, name, is_active")
      .order("sort_order", { ascending: true })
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
  const classId = classes.find((c) => c.id === params.class)?.id ?? classes[0]?.id ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="mb-1 font-display text-2xl font-semibold text-ink">Behaviour</h1>
        <p className="text-sm text-ink-soft">
          The behaviour ratings on report cards. Class teachers rate their own class; you can rate
          any class here. A changed rating sends that report card back for approval.
        </p>
      </div>

      <BehaviourTraitManager traits={traits ?? []} />

      <BehaviourClassPage
        basePath="/dashboard/admin/behaviour"
        classes={classes}
        classId={classId}
        term={term}
        academicYear={academicYear}
      />
    </div>
  );
}
