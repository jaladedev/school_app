"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveBehaviourRatings } from "@/lib/actions/behaviour";
import { RATING_SCALE } from "@/lib/behaviour";
import type { BehaviourGridData } from "@/lib/behaviour-data";
import { emitToast } from "@/lib/toast";
import { unwrapAction } from "@/lib/actionResult";

const cell = (studentId: string, traitId: string) => `${studentId}:${traitId}`;

/**
 * One class, one term: a row per student, a column per trait, a 1-to-5 rating in each
 * cell. Only the cells that changed are sent. Saving a changed rating on an approved
 * report card sends that card back for approval, which the page says before you save.
 */
export function BehaviourGrid({
  classId,
  term,
  academicYear,
  students,
  traits,
  ratings: initial,
  cardStatus,
}: { classId: string; term: number; academicYear: string } & BehaviourGridData) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(() => {
    const base: Record<string, string> = {};
    for (const s of students)
      for (const t of traits) base[cell(s.id, t.id)] = String(initial[cell(s.id, t.id)] ?? "");
    return base;
  });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const changes = useMemo(() => {
    const out: { studentId: string; traitId: string; rating: number | null }[] = [];
    for (const s of students) {
      for (const t of traits) {
        const now = values[cell(s.id, t.id)] ?? "";
        const before = String(initial[cell(s.id, t.id)] ?? "");
        if (now !== before)
          out.push({ studentId: s.id, traitId: t.id, rating: now === "" ? null : Number(now) });
      }
    }
    return out;
  }, [values, initial, students, traits]);

  const approvedAffected = useMemo(
    () =>
      new Set(changes.map((c) => c.studentId).filter((id) => cardStatus[id] === "approved")).size,
    [changes, cardStatus]
  );

  function setAll(studentId: string, value: string) {
    setValues((prev) => {
      const next = { ...prev };
      for (const t of traits) next[cell(studentId, t.id)] = value;
      return next;
    });
  }

  function save() {
    setError(null);
    startTransition(async () => {
      try {
        await unwrapAction(saveBehaviourRatings({ classId, term, academicYear, changes }));
        emitToast("Behaviour ratings saved.");
        router.refresh();
      } catch (err: any) {
        const message = err.message ?? "Something went wrong.";
        setError(message);
        emitToast(message, "error");
      }
    });
  }

  if (students.length === 0) {
    return <p className="text-sm text-ink-soft">There are no students in this class yet.</p>;
  }
  if (traits.length === 0) {
    return (
      <p className="text-sm text-ink-soft">
        No behaviour traits are switched on. An admin can add them under Behaviour.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-ink-soft">
        Rate each student from 1 to 5:{" "}
        {RATING_SCALE.map((r) => `${r.value} ${r.label}`).join(" · ")}. Leave a cell empty to leave
        it off the report card.
      </p>

      <div className="overflow-x-auto rounded-lg border border-rule bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-rule bg-paper text-left text-xs uppercase tracking-wide text-ink-soft">
              <th className="sticky left-0 bg-paper px-3 py-2">Student</th>
              {traits.map((t) => (
                <th key={t.id} className="px-2 py-2 text-center font-medium">
                  {t.name}
                </th>
              ))}
              <th className="px-2 py-2 text-center font-medium">Set all</th>
              <th className="px-3 py-2 font-medium">Report card</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id} className="border-b border-rule last:border-0">
                <td className="sticky left-0 whitespace-nowrap bg-white px-3 py-1.5 text-ink">
                  {s.name}
                  {s.admissionNo && (
                    <span className="ml-2 text-xs text-ink-soft">{s.admissionNo}</span>
                  )}
                </td>
                {traits.map((t) => (
                  <td key={t.id} className="px-2 py-1.5 text-center">
                    <select
                      aria-label={`${s.name}: ${t.name}`}
                      value={values[cell(s.id, t.id)] ?? ""}
                      onChange={(e) =>
                        setValues((p) => ({ ...p, [cell(s.id, t.id)]: e.target.value }))
                      }
                      className="rounded border border-rule px-1 py-0.5"
                    >
                      <option value="">–</option>
                      {RATING_SCALE.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.value}
                        </option>
                      ))}
                    </select>
                  </td>
                ))}
                <td className="px-2 py-1.5 text-center">
                  <select
                    aria-label={`${s.name}: set every trait`}
                    value=""
                    onChange={(e) => e.target.value && setAll(s.id, e.target.value)}
                    className="rounded border border-rule px-1 py-0.5 text-ink-soft"
                  >
                    <option value="">…</option>
                    {RATING_SCALE.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.value}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="whitespace-nowrap px-3 py-1.5 text-xs text-ink-soft">
                  {cardStatus[s.id] === "approved"
                    ? "Approved"
                    : cardStatus[s.id] === "pending"
                      ? "Waiting for approval"
                      : "Not started"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {approvedAffected > 0 && (
        <p className="rounded-lg bg-marigold/10 px-3 py-2 text-xs text-ink">
          {approvedAffected} approved report {approvedAffected === 1 ? "card" : "cards"} will go
          back for approval, so parents stop seeing {approvedAffected === 1 ? "it" : "them"} until
          the head teacher approves again.
        </p>
      )}
      {error && <p className="rounded-lg bg-clay/10 px-3 py-2 text-xs text-clay">{error}</p>}

      <button
        type="button"
        onClick={save}
        disabled={isPending || changes.length === 0}
        className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {isPending
          ? "Saving…"
          : changes.length === 0
            ? "No changes"
            : `Save ${changes.length} ${changes.length === 1 ? "change" : "changes"}`}
      </button>
    </div>
  );
}
