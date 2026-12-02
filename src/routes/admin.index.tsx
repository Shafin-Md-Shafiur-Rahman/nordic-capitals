import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import {
  DataTable,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SectionTitle,
  Stat,
  td,
  tdNum,
  th,
} from "@/components/admin/ui";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, formatMoney, monthRange, today, unwrap, yearRange } from "@/lib/admin";

export const Route = createFileRoute("/admin/")({
  component: () => (
    <ModuleOnly module="dashboard">
      <DashboardPage />
    </ModuleOnly>
  ),
});

type Entry = { entry_date: string | null; amount: number | null; category: string | null };

function sum(rows: Entry[] | { amount: number | null }[]) {
  return rows.reduce((total, row) => total + Number(row.amount ?? 0), 0);
}

function inRange(date: string | null, range: { from: string; to: string }) {
  return !!date && date >= range.from && date <= range.to;
}

function useDashboardData() {
  const year = yearRange();
  const month = monthRange();

  return useQuery({
    queryKey: ["dashboard", year.from, month.from],
    queryFn: async () => {
      const [players, incomes, expenses, upcoming] = await Promise.all([
        supabase.from("players").select("id", { count: "exact", head: true }).eq("is_active", true),
        supabase
          .from("income_entries")
          .select("entry_date, amount, category")
          .gte("entry_date", year.from)
          .lte("entry_date", year.to),
        supabase
          .from("expense_entries")
          .select("entry_date, amount, category")
          .gte("entry_date", year.from)
          .lte("entry_date", year.to),
        // Unpaid instalments due by the end of this month, including overdue ones.
        supabase
          .from("instalments")
          .select(
            "id, amount, due_date, instalment_number, instalment_plans(description, instalment_count)",
          )
          .is("paid_on", null)
          .lte("due_date", month.to)
          .order("due_date"),
      ]);
      if (players.error) throw new Error(players.error.message);
      return {
        playerCount: players.count ?? 0,
        incomes: unwrap(incomes) as Entry[],
        expenses: unwrap(expenses) as Entry[],
        upcoming: unwrap(upcoming),
      };
    },
  });
}

function DashboardPage() {
  const { data, isPending, error } = useDashboardData();
  const month = monthRange();
  const year = new Date().getFullYear();
  const monthName = new Date().toLocaleString("en-GB", { month: "long" });

  return (
    <div className="max-w-5xl">
      <PageHeader title="Dashboard" description={`Club finances for ${year}.`} />

      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <DashboardContent data={data} month={month} monthName={monthName} year={year} />
      )}
    </div>
  );
}

function DashboardContent({
  data,
  month,
  monthName,
  year,
}: {
  data: NonNullable<ReturnType<typeof useDashboardData>["data"]>;
  month: { from: string; to: string };
  monthName: string;
  year: number;
}) {
  const yearIncome = sum(data.incomes);
  const yearExpense = sum(data.expenses);
  const monthIncome = sum(data.incomes.filter((e) => inRange(e.entry_date, month)));
  const monthExpense = sum(data.expenses.filter((e) => inRange(e.entry_date, month)));
  const dueThisMonth = data.upcoming.filter((i) => i.due_date >= month.from);
  const overdue = data.upcoming.filter((i) => i.due_date < month.from);
  const upcomingTotal = sum(dueThisMonth);
  const overdueTotal = sum(overdue);

  return (
    <>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Active players" value={data.playerCount} />
        <Stat label={`Income in ${year}`} value={formatMoney(yearIncome)} />
        <Stat label={`Expenses in ${year}`} value={formatMoney(yearExpense)} />
        <Stat label={`Income in ${monthName}`} value={formatMoney(monthIncome)} />
        <Stat label={`Expenses in ${monthName}`} value={formatMoney(monthExpense)} />
        <Stat
          label={`Still to pay in ${monthName}`}
          value={formatMoney(upcomingTotal)}
          tone={upcomingTotal > 0 ? "bad" : "default"}
          hint={
            overdue.length > 0
              ? `Plus ${formatMoney(overdueTotal)} overdue from earlier months.`
              : "Unpaid instalments due this month."
          }
        />
      </div>

      <SectionTitle>Expenses by category, {year}</SectionTitle>
      <CategoryBreakdown entries={data.expenses} total={yearExpense} />

      <SectionTitle
        actions={
          <Link
            to="/admin/finance"
            search={{ tab: "instalments" }}
            className="text-sm underline underline-offset-4"
          >
            Manage instalments
          </Link>
        }
      >
        Instalments to pay
      </SectionTitle>
      {data.upcoming.length === 0 ? (
        <p className="text-muted-foreground">Nothing left to pay this month.</p>
      ) : (
        <DataTable caption="Unpaid instalments due by the end of this month">
          <thead>
            <tr>
              <th scope="col" className={th}>
                Due
              </th>
              <th scope="col" className={th}>
                Expense
              </th>
              <th scope="col" className={`${th} text-right`}>
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {data.upcoming.map((i) => (
              <tr key={i.id} className="group">
                <td className={td}>
                  {formatDate(i.due_date)}
                  {i.due_date < today() && (
                    <span className="ml-2 text-xs font-semibold text-ball">Overdue</span>
                  )}
                </td>
                <td className={td}>
                  {i.instalment_plans?.description} ({i.instalment_number}/
                  {i.instalment_plans?.instalment_count})
                </td>
                <td className={tdNum}>{formatMoney(i.amount)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </>
  );
}

// A ranked bar list: one bar per category, length = share of the year's expenses.
function CategoryBreakdown({ entries, total }: { entries: Entry[]; total: number }) {
  if (total === 0)
    return <p className="text-muted-foreground">No expenses recorded this year yet.</p>;

  const byCategory = new Map<string, number>();
  for (const e of entries) {
    const key = e.category ?? "Uncategorised";
    byCategory.set(key, (byCategory.get(key) ?? 0) + Number(e.amount ?? 0));
  }
  const rows = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const largest = rows[0][1];

  return (
    <ul className="space-y-3" aria-label="Expenses by category">
      {rows.map(([category, amount]) => {
        const share = (amount / total) * 100;
        const label = `${category}: ${formatMoney(amount)}, ${share.toFixed(1)}% of expenses`;
        return (
          <li
            key={category}
            className="grid grid-cols-[minmax(6rem,10rem)_1fr_auto] items-center gap-3"
            title={label}
          >
            <span className="truncate text-sm">{category}</span>
            <span className="h-3 rounded-r-[4px] bg-secondary" aria-hidden>
              <span
                className="block h-full rounded-r-[4px] bg-primary"
                style={{ width: `${Math.max((amount / largest) * 100, 1)}%` }}
              />
            </span>
            <span className="text-right text-sm tabular-nums whitespace-nowrap">
              {formatMoney(amount)}{" "}
              <span className="ml-1 inline-block w-14 text-muted-foreground">
                {share.toFixed(1)}%
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
