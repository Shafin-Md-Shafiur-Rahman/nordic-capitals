import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Copy, Landmark } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { toast } from "sonner";

import {
  formatDate,
  formatIban,
  formatMonth,
  formatMoney,
  formatReference,
  transactionKindLabels,
  unwrap,
} from "@/lib/admin";
import { supabase } from "@/integrations/supabase/client";
import { cn, copyText } from "@/lib/utils";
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
      <PayInstructions owes={totals.owes > 0} />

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
/**
 * A card that tilts gently towards the pointer, like a 3D bank card, with a
 * soft light following it. Stays flat for people who prefer reduced motion.
 */
function TiltCard({ owes, children }: { owes: boolean; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  function move(e: React.PointerEvent<HTMLElement>) {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--rx", `${(-y * 6).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * 8).toFixed(2)}deg`);
    el.style.setProperty("--gx", `${((x + 0.5) * 100).toFixed(0)}%`);
    el.style.setProperty("--gy", `${((y + 0.5) * 100).toFixed(0)}%`);
  }
  function leave() {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  }
  return (
    <section
      ref={ref}
      aria-labelledby="pay-title"
      onPointerMove={move}
      onPointerLeave={leave}
      style={{ transform: "perspective(1000px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))" }}
      className={cn(
        "relative mt-4 overflow-hidden rounded-2xl border p-4 transition-transform duration-200 ease-out will-change-transform motion-safe:animate-[pay-in_0.6s_ease-out] sm:p-6",
        "bg-[linear-gradient(135deg,oklch(0.96_0.03_262)_0%,oklch(0.99_0.01_90)_55%,oklch(0.95_0.05_85)_100%)]",
        "shadow-[0_18px_40px_-18px_rgb(1_21_85/0.45),0_2px_6px_rgb(1_21_85/0.08)]",
        owes ? "border-gold" : "border-navy/15",
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          background:
            "radial-gradient(500px circle at var(--gx, 80%) var(--gy, 0%), rgb(212 175 55 / 0.18), transparent 45%)",
        }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -top-16 -right-16 size-48 rounded-full bg-navy/5"
      />
      <div className="relative">{children}</div>
    </section>
  );
}

type PaymentDetails = { account_name: string | null; iban: string | null; bic: string | null };

/**
 * How to pay: the club's account (from the admin Payment account settings) and
 * the player's own reference number, each with a copy button.
 */
function PayInstructions({ owes }: { owes: boolean }) {
  const subject = usePortalSubject();
  const { data: me } = useQuery(myPlayerQuery(subject.playerId));
  const { data: bank } = useQuery({
    queryKey: ["portal", "club-payment-details"],
    queryFn: async () =>
      unwrap(await supabase.rpc("club_payment_details")) as unknown as PaymentDetails | null,
  });
  const reference = me?.reference_number ?? null;
  const rows = [
    { label: "Account name", value: bank?.account_name, shown: bank?.account_name },
    {
      label: "Account number (IBAN)",
      value: bank?.iban?.replace(/\s/g, ""),
      shown: formatIban(bank?.iban),
    },
    { label: "BIC", value: bank?.bic, shown: bank?.bic },
    {
      label: "Your reference number",
      value: reference,
      shown: reference ? formatReference(reference) : null,
    },
  ].filter((r): r is PayRow => !!r.value && !!r.shown);

  return <PayDetailsCard owes={owes} rows={rows} />;
}

type PayRow = { label: string; value: string; shown: string };

/** The "How to pay" card itself: bank details with copy buttons. */
export function PayDetailsCard({ owes, rows }: { owes: boolean; rows: PayRow[] }) {
  return (
    <TiltCard owes={owes}>
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-navy text-gold shadow-md shadow-navy/30">
          <Landmark className="size-5" aria-hidden />
        </span>
        <div>
          <h3 id="pay-title" className="font-display text-xl font-semibold text-navy">
            How to pay
          </h3>
          <p className="mt-0.5 text-sm text-navy/70">
            Pay by bank transfer to the club's account. Always use your own reference number, so the
            payment is matched to you.
          </p>
        </div>
        {owes && (
          <span className="ml-auto shrink-0 rounded-full bg-gold px-2.5 py-0.5 text-xs font-bold text-navy">
            Payment due
          </span>
        )}
      </div>
      {rows.length > 0 ? (
        <dl className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {rows.map((r) => (
            <div
              key={r.label}
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl border bg-white/80 px-3.5 py-3 shadow-sm backdrop-blur",
                r.label === "Your reference number"
                  ? "border-gold/60 ring-1 ring-gold/30"
                  : "border-navy/10",
              )}
            >
              <div className="min-w-0">
                <dt className="text-[0.7rem] font-semibold tracking-wider text-navy/60 uppercase">
                  {r.label}
                </dt>
                <dd className="mt-0.5 font-semibold break-all text-navy tabular-nums">{r.shown}</dd>
              </div>
              <button
                type="button"
                aria-label={`Copy ${r.label}`}
                onClick={async () => {
                  if (await copyText(r.value)) toast.success(`${r.label} copied`);
                  else toast.error("Couldn't copy. Select the text and copy it instead.");
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-navy px-3 py-1.5 text-sm font-semibold text-white shadow-md shadow-navy/25 transition hover:-translate-y-0.5 hover:bg-navy/90 hover:text-gold active:translate-y-0 focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none"
              >
                <Copy className="size-3.5" aria-hidden /> Copy
              </button>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-3 text-sm">The club's bank details aren't set yet. Ask an admin.</p>
      )}
    </TiltCard>
  );
}
