import { formatMoney } from "@/lib/admin";
import type { Carryover } from "@/lib/carryovers";

/** Balance brought in from an earlier year, what's been paid towards it and what's open. */
export function PreviousYearCard({ carryover: c }: { carryover: Carryover }) {
  const settled = Math.abs(c.remaining) < 0.005;
  const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "");
  const tone = (v: number) => (v > 0 ? "text-emerald-700" : v < 0 ? "text-ball" : "text-navy");
  return (
    <div
      className={`rounded-md border p-5 ${settled ? "border-border bg-card" : c.remaining > 0 ? "border-emerald-600/30 bg-emerald-50" : "border-ball/40 bg-ball/5"}`}
    >
      <p className="text-sm font-semibold text-muted-foreground">
        Previous year balance, from {c.from_year}
      </p>
      <p
        className={`mt-1 font-display text-4xl leading-none font-bold tabular-nums ${tone(c.remaining)}`}
      >
        {settled ? "Settled" : `${sign(c.remaining)}${formatMoney(Math.abs(c.remaining))}`}
      </p>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 text-sm tabular-nums">
        <dt className="text-muted-foreground">Brought forward</dt>
        <dd className={`text-right ${tone(c.amount)}`}>
          {sign(c.amount)}
          {formatMoney(Math.abs(c.amount))}
        </dd>
        <dt className="text-muted-foreground">Paid towards it</dt>
        <dd className="text-right">
          {sign(c.paid)}
          {formatMoney(Math.abs(c.paid))}
        </dd>
      </dl>
    </div>
  );
}
