import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import {
  formatDate,
  formatMonth,
  formatMoney,
  formatReference,
  transactionKindLabels,
} from "@/lib/admin";
import { myPaymentsQuery, myPlayerQuery } from "@/lib/portal";
import { usePortalSubject } from "@/lib/portal-subject";
import { PaymentSummary, paymentTotals } from "@/components/PaymentSummary";
import { PreviousYearCard } from "@/components/PreviousYearCard";

export const Route = createFileRoute("/portal/payments")({
  component: PaymentsPage,
});

export function PaymentsPage() {
  const subject = usePortalSubject();
  const { data, isPending, error } = useQuery(myPaymentsQuery(subject.playerId));

  if (!subject.can("my_payments"))
    return <p className="text-muted-foreground">Payments are switched off for players.</p>;
  if (isPending) return <p className="text-muted-foreground">Loading your payments…</p>;
  if (error) return <p role="alert">Couldn't load your payments: {error.message}</p>;

  const totals = paymentTotals(data.charges, data.transactions, { active: data.active });

  return (
    <section aria-labelledby="payments-title">
      <h2 id="payments-title" className="text-3xl text-navy">
        Payments
      </h2>
      <p className="mt-1 mb-4 text-muted-foreground">
        What you've been charged and paid, and any loans to the club, including earlier plans.
      </p>
      <PaymentSummary totals={totals} audience="player">
        {data.carryovers.length > 0 && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {data.carryovers
              .filter((c, i) => i === 0 || Math.abs(c.remaining) >= 0.005)
              .map((c) => (
                <PreviousYearCard key={c.id} carryover={c} />
              ))}
          </div>
        )}
      </PaymentSummary>
      {totals.owes > 0 && <PayInstructions />}

      <h3 className="mt-8 text-xl text-navy">History</h3>
      {data.charges.length === 0 && data.transactions.length === 0 ? (
        <p className="mt-3 text-muted-foreground">Nothing yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-card shadow-card">
          {[
            ...data.charges.map((c) => ({
              id: c.id,
              date: c.created_at.slice(0, 10),
              label: c.description,
              sub: c.charge_month ? formatMonth(c.charge_month) : "Charge",
              amount: -Number(c.amount),
            })),
            ...data.transactions.map((t) => ({
              id: t.id,
              date: t.paid_on,
              label: transactionKindLabels[t.kind],
              sub: t.note ?? (t.for_month ? formatMonth(t.for_month) : ""),
              // Loan repayments are money the club paid back, so they take from the account.
              amount: t.kind === "loan_repayment" ? -Number(t.amount) : Number(t.amount),
            })),
          ]
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-semibold">{row.label}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(row.date)}
                    {row.sub && ` · ${row.sub}`}
                  </p>
                </div>
                <p
                  className={`font-semibold whitespace-nowrap tabular-nums ${row.amount < 0 ? "text-ball" : "text-emerald-700"}`}
                >
                  {row.amount < 0 ? `−${formatMoney(-row.amount)}` : `+${formatMoney(row.amount)}`}
                </p>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

/** Players can't read the club's bank details (admins only), so point to the reminder. */
function PayInstructions() {
  const subject = usePortalSubject();
  const { data: me } = useQuery(myPlayerQuery(subject.playerId));
  const reference = me?.reference_number ?? null;
  return (
    <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
      Pay by bank transfer to the club's account
      {reference && (
        <>
          {" "}
          and use your reference number{" "}
          <strong className="tabular-nums">{formatReference(reference)}</strong>
        </>
      )}
      . The club's bank details are in your payment reminder, or ask an admin.
    </p>
  );
}
