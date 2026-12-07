import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from "lucide-react";
import { useState } from "react";

import { LoadError, Loading, ModuleOnly, PageHeader } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { formatMoney, unwrap } from "@/lib/admin";
import {
  computeBudget,
  helsinkiMonth,
  type BudgetMonth,
  type BudgetRow,
  type BudgetYear,
} from "@/lib/budget";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/budget")({
  component: () => (
    <ModuleOnly module="budget">
      <BudgetPage />
    </ModuleOnly>
  ),
});

const monthName = (month: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(
    new Date(`${month}T00:00:00Z`),
  );

/** + green for a surplus, − red when negative. */
function Signed({ value, className }: { value: number; className?: string }) {
  const zero = Math.abs(value) < 0.005;
  return (
    <span
      className={cn(
        "tabular-nums",
        zero ? "" : value > 0 ? "text-emerald-700" : "text-ball",
        className,
      )}
    >
      {zero ? "" : value > 0 ? "+" : "−"}
      {formatMoney(Math.abs(value))}
    </span>
  );
}

function BudgetPage() {
  const currentMonth = helsinkiMonth();
  const thisYear = Number(currentMonth.slice(0, 4));
  const [year, setYear] = useState(thisYear);

  const { data, isPending, error } = useQuery({
    queryKey: ["budget", year],
    queryFn: async () =>
      unwrap(await supabase.rpc("budget_months", { p_year: year })) as unknown as BudgetRow[],
  });
  const firstYear = data?.[0] ? Number(data[0].month.slice(0, 4)) : year;

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Budget projection"
        description="Month by month: what comes in from subscriptions and other income, what goes out, and the club's balance. Finished months show what was actually recorded."
        actions={
          <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous year"
              disabled={year <= Math.min(firstYear, thisYear)}
              onClick={() => setYear(year - 1)}
            >
              <ChevronLeft />
            </Button>
            <span className="w-14 text-center font-display text-xl font-bold text-navy">
              {year}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next year"
              disabled={year >= thisYear + 2}
              onClick={() => setYear(year + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        }
      />

      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <BudgetView budget={computeBudget(data, year, currentMonth)} year={year} />
      )}
    </div>
  );
}

function BudgetView({ budget, year }: { budget: BudgetYear; year: number }) {
  const hasActual = budget.months.some((m) => m.kind === "actual");
  const hasAhead = budget.months.some((m) => m.kind !== "actual");

  return (
    <>
      <section
        aria-labelledby="year-total"
        className="mt-8 overflow-hidden rounded-xl border border-t-4 border-border border-t-gold bg-card p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2
              id="year-total"
              className="text-xs font-semibold tracking-wider text-muted-foreground uppercase"
            >
              {hasAhead ? `Full year ${year}, projected` : `Full year ${year}`}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Balance on 31 December</p>
            <p
              className={cn(
                "font-display text-5xl font-bold tabular-nums",
                budget.closing < 0 ? "text-ball" : "text-navy",
              )}
            >
              {budget.closing < 0 ? "−" : ""}
              {formatMoney(Math.abs(budget.closing))}
            </p>
          </div>
          <div
            className={cn(
              "flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold",
              budget.result >= 0
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                : "bg-red-50 text-ball ring-1 ring-red-200",
            )}
          >
            {budget.result >= 0 ? (
              <TrendingUp className="size-4" aria-hidden />
            ) : (
              <TrendingDown className="size-4" aria-hidden />
            )}
            {budget.result >= 0 ? "Surplus" : "Deficit"} for the year{" "}
            {budget.result >= 0 ? "+" : "−"}
            {formatMoney(Math.abs(budget.result))}
          </div>
        </div>

        <dl className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Balance on 1 January", budget.opening],
            ["Income", budget.income],
            ["Expenses", -budget.expense],
            ["Result", budget.result],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-border bg-secondary/50 px-4 py-3">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd
                className={cn(
                  "mt-0.5 text-xl font-semibold tabular-nums",
                  label === "Balance on 1 January"
                    ? Number(value) < 0
                      ? "text-ball"
                      : "text-navy"
                    : Number(value) < 0
                      ? "text-ball"
                      : "text-emerald-700",
                )}
              >
                {Number(value) < 0 ? "−" : label === "Income" || label === "Result" ? "+" : ""}
                {formatMoney(Math.abs(Number(value)))}
              </dd>
            </div>
          ))}
        </dl>

        {hasActual && hasAhead && (
          <p className="mt-4 text-sm text-muted-foreground">
            Recorded so far: {formatMoney(budget.actualIncome)} in,{" "}
            {formatMoney(budget.actualExpense)} out. Projected for the rest of the year:{" "}
            {formatMoney(budget.projectedIncome)} in, {formatMoney(budget.projectedExpense)} out.
          </p>
        )}
        {budget.lowest && budget.lowest.closing < 0 && (
          <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-ball">
            The balance goes below zero: lowest in {monthName(budget.lowest.month)} at −
            {formatMoney(Math.abs(budget.lowest.closing))}.
          </p>
        )}
      </section>

      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {budget.months.map((m) => (
          <MonthCard key={m.month} month={m} />
        ))}
      </ul>

      <p className="mt-6 text-sm text-muted-foreground">
        Projected income is what active subscription plans charge each month (players' start and
        last months included) plus other income entered under Financial for that month. Projected
        expenses are expenses entered for that month and instalments falling due. Money players
        already owe isn't counted until it's paid. Finished months show the payments, income and
        expenses actually recorded.
      </p>
    </>
  );
}

const kindLabels: Record<BudgetMonth["kind"], string> = {
  actual: "Actual",
  current: "This month",
  projected: "Projected",
};

function MonthCard({ month: m }: { month: BudgetMonth }) {
  const lines: [string, number, string?][] =
    m.kind === "actual"
      ? [
          ["Player payments", m.subscriptions],
          ["Other income", m.otherIncome],
          ["Expenses", -m.recordedExpense],
        ]
      : [
          [
            "Subscriptions",
            m.subscriptions,
            m.payingPlayers
              ? `${m.payingPlayers} ${m.payingPlayers === 1 ? "player" : "players"}`
              : undefined,
          ],
          ["Other income", m.otherIncome],
          ["Expenses", -m.recordedExpense],
          ["Instalments due", -m.instalmentsDue],
          ["Overdue instalments", -m.overdue],
        ];

  return (
    <li
      className={cn(
        "flex flex-col rounded-xl border border-border bg-card shadow-sm",
        m.kind === "current" && "ring-2 ring-gold",
        m.kind === "actual" && "bg-secondary/40",
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h3 className="font-display text-lg font-bold text-navy">{monthName(m.month)}</h3>
        <span
          className={cn(
            "rounded-full px-2.5 py-0.5 text-xs font-semibold",
            m.kind === "actual" && "bg-slate-200 text-slate-700",
            m.kind === "current" && "bg-gold/30 text-amber-900",
            m.kind === "projected" && "bg-sky-100 text-sky-800",
          )}
        >
          {kindLabels[m.kind]}
        </span>
      </div>

      <dl className="flex-1 space-y-1.5 px-4 py-3 text-sm">
        <div className="flex justify-between gap-2 text-muted-foreground">
          <dt>Balance at start</dt>
          <dd className="tabular-nums">
            {m.opening < 0 ? "−" : ""}
            {formatMoney(Math.abs(m.opening))}
          </dd>
        </div>
        {lines
          .filter(([, value], i) => i === 0 || Math.abs(value) >= 0.005)
          .map(([label, value, note]) => (
            <div key={label} className="flex justify-between gap-2">
              <dt>
                {label}
                {note && <span className="text-xs text-muted-foreground"> · {note}</span>}
              </dt>
              <dd>
                <Signed value={value} />
              </dd>
            </div>
          ))}
        <div className="flex justify-between gap-2 border-t border-border pt-1.5 font-semibold">
          <dt>Result for the month</dt>
          <dd>
            <Signed value={m.result} />
          </dd>
        </div>
        {m.kind === "actual" && m.expectedSubscriptions > 0 && (
          <p className="text-xs text-muted-foreground">
            Plans expected {formatMoney(m.expectedSubscriptions)} from players.
          </p>
        )}
      </dl>

      <div
        className={cn(
          "flex items-center justify-between gap-2 rounded-b-xl px-4 py-3",
          m.closing < 0 ? "bg-red-50" : "bg-emerald-50",
        )}
      >
        <span className="text-sm font-semibold text-navy">Balance at end</span>
        <span
          className={cn(
            "font-display text-xl font-bold tabular-nums",
            m.closing < 0 ? "text-ball" : "text-emerald-700",
          )}
        >
          {m.closing < 0 ? "−" : ""}
          {formatMoney(Math.abs(m.closing))}
        </span>
      </div>
    </li>
  );
}
