"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  addBehaviourTrait,
  renameBehaviourTrait,
  setBehaviourTraitActive,
} from "@/lib/actions/behaviour";
import { TRAIT_NAME_MAX } from "@/lib/behaviour";
import { emitToast } from "@/lib/toast";
import { unwrapAction } from "@/lib/actionResult";

type Trait = { id: string; name: string; is_active: boolean };

/** The school's list of behaviour traits. Admin only. Traits are switched off, never deleted. */
export function BehaviourTraitManager({ traits }: { traits: Trait[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [names, setNames] = useState<Record<string, string>>(() =>
    Object.fromEntries(traits.map((t) => [t.id, t.name]))
  );

  function run(work: () => Promise<unknown>, done: string, after?: () => void) {
    setError(null);
    startTransition(async () => {
      try {
        await unwrapAction(work() as Promise<any>);
        emitToast(done);
        after?.();
        router.refresh();
      } catch (err: any) {
        const message = err.message ?? "Something went wrong.";
        setError(message);
        emitToast(message, "error");
      }
    });
  }

  return (
    <section className="space-y-3 rounded-lg border border-rule bg-white p-4 text-sm text-ink">
      <h2 className="font-display text-lg font-semibold">Behaviour traits</h2>
      <p className="text-xs text-ink-soft">
        The qualities class teachers rate on the report card. Switching a trait off keeps it on
        report cards that already have it; it just stops being offered for new ratings.
      </p>

      <ul className="divide-y divide-rule">
        {traits.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
            <input
              aria-label={`Name of ${t.name}`}
              value={names[t.id] ?? t.name}
              maxLength={TRAIT_NAME_MAX}
              onChange={(e) => setNames((p) => ({ ...p, [t.id]: e.target.value }))}
              className={`min-w-0 flex-1 rounded border border-rule px-2 py-1 ${t.is_active ? "" : "text-ink-soft line-through"}`}
            />
            {(names[t.id] ?? t.name).trim() !== t.name && (
              <button
                type="button"
                disabled={isPending}
                onClick={() =>
                  run(
                    () => renameBehaviourTrait({ traitId: t.id, name: names[t.id] }),
                    "Trait renamed."
                  )
                }
                className="rounded-lg bg-ink px-3 py-1 text-xs font-medium text-white disabled:opacity-60"
              >
                Save name
              </button>
            )}
            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                run(
                  () => setBehaviourTraitActive({ traitId: t.id, active: !t.is_active }),
                  t.is_active ? "Trait switched off." : "Trait switched on."
                )
              }
              className="rounded-lg border border-rule px-3 py-1 text-xs hover:bg-paper disabled:opacity-60"
            >
              {t.is_active ? "Switch off" : "Switch on"}
            </button>
          </li>
        ))}
      </ul>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => addBehaviourTrait({ name: newName }),
            "Trait added.",
            () => setNewName("")
          );
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <input
          aria-label="New trait"
          placeholder="New trait, for example Teamwork"
          value={newName}
          maxLength={TRAIT_NAME_MAX}
          onChange={(e) => setNewName(e.target.value)}
          className="min-w-0 flex-1 rounded border border-rule px-2 py-1"
        />
        <button
          type="submit"
          disabled={isPending || newName.trim() === ""}
          className="rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
        >
          Add trait
        </button>
      </form>
      {error && <p className="rounded-lg bg-clay/10 px-3 py-2 text-xs text-clay">{error}</p>}
    </section>
  );
}
