"use client";

import { useState, useTransition } from "react";
import { startRenewalCardPayment } from "@/lib/actions/renewal";
import { unwrapAction } from "@/lib/actionResult";
import { formatKobo } from "@/types/database";

export type RenewalTopup = {
  reference: string;
  invoiceReference: string;
  session: string;
  extraStudents: number;
  amountKobo: number;
};

/**
 * Extra students added to a paid licence, waiting for payment. They are paid by card
 * (the allowance goes up as soon as the payment arrives) or by bank transfer, which
 * the operator confirms by hand.
 */
export function RenewalTopups({
  topups,
  payTo,
  cardEnabled,
}: {
  topups: RenewalTopup[];
  payTo: { name: string; lines: string[] };
  cardEnabled: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [paying, setPaying] = useState<string | null>(null);

  function payByCard(reference: string) {
    setError(null);
    setPaying(reference);
    startTransition(async () => {
      try {
        const { url } = await unwrapAction(startRenewalCardPayment({ reference }));
        window.location.href = url;
      } catch (err: any) {
        setError(err.message ?? "Something went wrong.");
        setPaying(null);
      }
    });
  }

  return (
    <section className="space-y-3 rounded-lg border border-rule bg-white p-4 text-sm text-ink">
      <h2 className="font-display text-lg font-semibold">Extra students to pay for</h2>
      <ul className="divide-y divide-rule">
        {topups.map((t) => (
          <li key={t.reference} className="space-y-2 py-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span>
                {t.extraStudents} extra {t.extraStudents === 1 ? "student" : "students"} for{" "}
                {t.session}
              </span>
              <span className="font-semibold">{formatKobo(t.amountKobo)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-ink-soft">{t.reference}</span>
              {cardEnabled && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => payByCard(t.reference)}
                  className="rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                >
                  {isPending && paying === t.reference
                    ? "Opening…"
                    : `Pay ${formatKobo(t.amountKobo)} by card`}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {!cardEnabled && (
        <div className="rounded-lg bg-paper px-3 py-2 text-xs">
          <p>
            Pay by bank transfer to <span className="font-medium">{payTo.name}</span>, with the
            reference above as the narration. We will raise your allowance once we see it.
          </p>
          {payTo.lines.map((l, i) => (
            <p key={i} className="text-ink-soft">
              {l}
            </p>
          ))}
        </div>
      )}
      {error && <p className="rounded-lg bg-clay/10 px-3 py-2 text-xs text-clay">{error}</p>}
    </section>
  );
}
