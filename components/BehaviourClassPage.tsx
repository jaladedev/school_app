import Link from "next/link";
import { TermYearSelector } from "@/components/TermYearSelector";
import { BehaviourGrid } from "@/components/BehaviourGrid";
import { loadBehaviourGrid } from "@/lib/behaviour-data";

export type ClassOption = { id: string; label: string };

/** The class picker, term selector and grid shared by the teacher's and the admin's page. */
export async function BehaviourClassPage({
  basePath,
  classes,
  classId,
  term,
  academicYear,
}: {
  basePath: string;
  classes: ClassOption[];
  classId: string | null;
  term: number;
  academicYear: string;
}) {
  const grid = classId ? await loadBehaviourGrid(classId, term, academicYear) : null;

  return (
    <div className="space-y-4">
      <TermYearSelector currentTerm={term} currentYear={academicYear} />

      {classes.length > 1 && (
        <nav aria-label="Classes" className="flex flex-wrap gap-2">
          {classes.map((c) => (
            <Link
              key={c.id}
              href={`${basePath}?class=${c.id}&term=${term}&year=${encodeURIComponent(academicYear)}`}
              className={`rounded-lg border px-3 py-1.5 text-sm ${
                c.id === classId ? "border-ink bg-ink text-white" : "border-rule hover:bg-paper"
              }`}
            >
              {c.label}
            </Link>
          ))}
        </nav>
      )}

      {grid && classId ? (
        // Keyed so choosing another class or term starts the grid fresh.
        <BehaviourGrid
          key={`${classId}-${term}-${academicYear}`}
          classId={classId}
          term={term}
          academicYear={academicYear}
          {...grid}
        />
      ) : (
        <p className="text-sm text-ink-soft">Choose a class to rate.</p>
      )}
    </div>
  );
}
