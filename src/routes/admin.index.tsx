import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouteContext } from "@tanstack/react-router";

import { BirthdayCard } from "@/components/admin/birthdays";
import { PushPrompt } from "@/components/PushNotifications";
import { AssignedToMeCard, DoneTasksCard } from "@/components/work-tasks";
import { categoryColors, DonutChart } from "@/components/admin/DonutChart";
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
import { canUse } from "@/lib/account";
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
      const [players, incomes, expenses, upcoming, incomeCats, expenseCats] = await Promise.all([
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
        // Category names fix each category's colour in the charts.
        supabase.from("income_categories").select("name"),
        supabase.from("expense_categories").select("name"),
      ]);
      if (players.error) throw new Error(players.error.message);
      return {
        playerCount: players.count ?? 0,
        incomes: unwrap(incomes) as Entry[],
        expenses: unwrap(expenses) as Entry[],
        upcoming: unwrap(upcoming),
        incomeCategories: (incomeCats.data ?? []).map((c) => c.name),
        expenseCategories: (expenseCats.data ?? []).map((c) => c.name),
      };
    },
  });
}

function DashboardPage() {
  const { data, isPending, error } = useDashboardData();
  const { account } = useRouteContext({ from: "/admin" });
  const month = monthRange();
  const year = new Date().getFullYear();
  const monthName = new Date().toLocaleString("en-GB", { month: "long" });

  return (
    <div className="max-w-5xl">
      <PageHeader title="Dashboard" description={`Club finances for ${year}.`} />

      <PushPrompt
        accountLink={
          <Link to="/admin/account" className="font-semibold underline underline-offset-4">
            Show me how
          </Link>
        }
      />

      <div className="mt-8">
        <BirthdayCard linkToPage={canUse(account, "birthdays")} />
        {canUse(account, "tasks") && <DoneTasksCard />}
        <AssignedToMeCard
          playerId={account.playerId}
          allLink={
            <Link
              to="/admin/tasks"
              search={{ view: "mine" }}
              className="text-sm text-muted-foreground underline-offset-4 hover:text-navy hover:underline"
            >
              All my work
            </Link>
          }
        />
      </div>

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

      <SectionTitle>Income and expenses by category, {year}</SectionTitle>
      <div className="grid gap-4 xl:grid-cols-2">
        <DonutChart
          title="Income"
          rows={byCategory(data.incomes)}
          colorOf={categoryColors(data.incomeCategories)}
          emptyText="No income recorded this year yet."
        />
        <DonutChart
          title="Expenses"
          rows={byCategory(data.expenses)}
          colorOf={categoryColors(data.expenseCategories)}
          emptyText="No expenses recorded this year yet."
        />
      </div>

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

/** Totals per category, for the ring charts. */
function byCategory(entries: Entry[]) {
  const totals = new Map<string, number>();
  for (const e of entries) {
    const key = e.category ?? "Uncategorised";
    totals.set(key, (totals.get(key) ?? 0) + Number(e.amount ?? 0));
  }
  return [...totals.entries()].map(([name, amount]) => ({ name, amount }));
}
