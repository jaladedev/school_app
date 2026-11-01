"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startRenewalCardPayment, submitRenewalClaim } from "@/lib/actions/renewal";
import { unwrapAction } from "@/lib/actionResult";
import { emitToast } from "@/lib/toast";
import { koboToNairaInput, lagosToday } from "@/lib/paymentClaims";
import { PROOF_MAX_BYTES, PROOF_TYPES, newClaimRef, proofFileProblem } from "@/lib/renewal";
import { formatKobo } from "@/types/database";

export type RenewalTopup = {
  reference: string;
  invoiceReference: string;
  session: string;
  extraStudents: number;
  amountKobo: number;
  /** A transfer claim for it is already waiting to be checked. */
  claimPending: boolean;
};

/**
 * Extra students added to a paid licence, waiting for payment. They are paid by card
 * (the allowance goes up as soon as the payment arrives) or by bank transfer: the school
 * sends the money, says so here, and the operator confirms it against their bank.
 * Sending the claim credits nothing.
 */
export function RenewalTopups({
  topups,
  payTo,
  cardEnabled,
  proofEnabled,
}: {
  topups: RenewalTopup[];
  payTo: { name: string; lines: string[] };
  cardEnabled: boolean;
  proofEnabled: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [paying, setPaying] = useState<string | null>(null);
  // Which top-up's transfer form is open. One id per opening, so pressing Send twice
  // sends one claim.
  const [open, setOpen] = useState<string | null>(null);
  const [clientRef, setClientRef] = useState(() => newClaimRef());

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

  function openForm(reference: string) {
    setError(null);
    setClientRef(newClaimRef());
    setOpen(reference);
  }

  function send(form: HTMLFormElement) {
    setError(null);
    const data = new FormData(form);
    const file = data.get("proof");
    if (file instanceof File && file.size > 0) {
      const problem = proofFileProblem({ type: file.type, size: file.size });
      if (problem) {
        setError(problem);
        return;
      }
    } else {
      data.delete("proof");
    }
    startTransition(async () => {
      try {
        await unwrapAction(submitRenewalClaim(data));
        emitToast("Thank you. We will raise your allowance once we see the payment in our bank.");
        setOpen(null);
        router.refresh();
      } catch (err: any) {
        setError(err.message ?? "Something went wrong.");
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
              {!t.claimPending && open !== t.reference && (
                <button
                  type="button"
                  onClick={() => openForm(t.reference)}
                  className="rounded-lg border border-rule px-3 py-1.5 text-xs font-medium hover:bg-paper"
                >
                  Pay by bank transfer
                </button>
              )}
            </div>

            {t.claimPending && (
              <p className="rounded-lg bg-marigold/10 px-3 py-2 text-xs">
                A payment for this top-up has been sent to us and is being checked. Your allowance
                goes up as soon as it is confirmed.
              </p>
            )}

            {open === t.reference && !t.claimPending && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send(e.currentTarget);
                }}
                className="space-y-3 rounded-lg border border-rule bg-paper p-3 text-xs"
              >
                <div>
                  <p className="font-medium">Send {formatKobo(t.amountKobo)} to:</p>
                  <p className="mt-1 whitespace-pre-line">
                    {[payTo.name, ...payTo.lines].filter(Boolean).join("\n") ||
                      "Ask us for our bank details."}
                  </p>
                  <p className="mt-1">
                    Narration: <span className="font-mono">{t.reference}</span>
                  </p>
                  <p className="mt-1 text-ink-soft">
                    Put the narration in the transfer so we can find it. Then tell us below.
                  </p>
                </div>
                <input type="hidden" name="reference" value={t.reference} />
                <input type="hidden" name="clientRef" value={clientRef} />
                <div className="grid gap-2 sm:grid-cols-3">
                  <label className="block">
                    <span className="text-ink-soft">Amount sent (₦)</span>
                    <input
                      name="amount"
                      inputMode="decimal"
                      defaultValue={koboToNairaInput(t.amountKobo)}
                      className="mt-0.5 w-full rounded-lg border border-rule px-2 py-1"
                    />
                  </label>
                  <label className="block">
                    <span className="text-ink-soft">Date sent</span>
                    <input
                      name="sentOn"
                      type="date"
                      defaultValue={lagosToday()}
                      max={lagosToday()}
                      className="mt-0.5 w-full rounded-lg border border-rule px-2 py-1"
                    />
                  </label>
                  <label className="block">
                    <span className="text-ink-soft">Name on your account</span>
                    <input
                      name="senderName"
                      maxLength={120}
                      className="mt-0.5 w-full rounded-lg border border-rule px-2 py-1"
                    />
                  </label>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-ink-soft">Bank reference (optional)</span>
                    <input
                      name="payerReference"
                      maxLength={120}
                      className="mt-0.5 w-full rounded-lg border border-rule px-2 py-1"
                    />
                  </label>
                  {proofEnabled && (
                    <label className="block">
                      <span className="text-ink-soft">
                        Photo or PDF of the receipt (optional, up to {PROOF_MAX_BYTES / 1024 / 1024}{" "}
                        MB)
                      </span>
                      <input
                        name="proof"
                        type="file"
                        accept={PROOF_TYPES.join(",")}
                        className="mt-0.5 w-full text-xs"
                      />
                    </label>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={isPending}
                    className="rounded-lg bg-ink px-3 py-1.5 font-medium text-white disabled:opacity-60"
                  >
                    {isPending ? "Sending…" : "I have sent it"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(null)}
                    className="rounded-lg border border-rule px-3 py-1.5 hover:bg-white"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </li>
        ))}
      </ul>
      {error && <p className="rounded-lg bg-clay/10 px-3 py-2 text-xs text-clay">{error}</p>}
    </section>
  );
}
