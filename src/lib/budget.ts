// Budget projection: month by month income, expenses and running balance.
// Months that are over use what was actually recorded. This month and later
// use a projection: what active plans charge (subscriptions) plus other income
// entered for that month, minus expenses entered for that month and
// instalments falling due.

export type BudgetRow = {
  month: string;
  is_closed: boolean;
  actual_income: number;
  actual_expense: number;
  other_income: number;
  unpaid_instalments: number;
  expected_subscriptions: number;
  paying_players: number;
};

export type BudgetMonth = {
  month: string;
  kind: "actual" | "current" | "projected";
  opening: number;
  /** Actual months: everything received. Otherwise subscriptions + other. */
  income: number;
  subscriptions: number;
  otherIncome: number;
  payingPlayers: number;
  /** Expenses and instalments already recorded for the month. */
  recordedExpense: number;
  instalmentsDue: number;
  /** Unpaid instalments from months that are over, counted in this month. */
  overdue: number;
  expense: number;
  result: number;
  closing: number;
  /** For actual months: what the plans should have brought in. */
  expectedSubscriptions: number;
};

export type BudgetYear = {
  months: BudgetMonth[];
  opening: number;
  income: number;
  expense: number;
  result: number;
  closing: number;
  actualIncome: number;
  actualExpense: number;
  projectedIncome: number;
  projectedExpense: number;
  lowest: BudgetMonth | null;
};

const n = (value: unknown) => Number(value ?? 0);

export function computeBudget(rows: BudgetRow[], year: number, currentMonth: string): BudgetYear {
  let balance = 0;
  let overdue = 0;
  const months: BudgetMonth[] = [];

  for (const row of rows) {
    const opening = balance;
    const kind: BudgetMonth["kind"] =
      row.month < currentMonth ? "actual" : row.month === currentMonth ? "current" : "projected";
    const otherIncome = n(row.other_income);
    const expected = n(row.expected_subscriptions);
    let subscriptions: number;
    let income: number;
    let expense: number;
    let carried = 0;

    if (kind === "actual") {
      income = n(row.actual_income);
      expense = n(row.actual_expense);
      subscriptions = income - otherIncome;
      overdue += n(row.unpaid_instalments);
    } else {
      // This month: payments already in count if they beat the plan amount
      // (e.g. players paying off what they owe).
      const paidByPlayers = n(row.actual_income) - otherIncome;
      subscriptions = kind === "current" ? Math.max(expected, paidByPlayers) : expected;
      income = subscriptions + otherIncome;
      carried = kind === "current" ? overdue : 0;
      if (kind === "current") overdue = 0;
      expense = n(row.actual_expense) + n(row.unpaid_instalments) + carried;
    }

    balance = opening + income - expense;
    if (row.month.startsWith(`${year}-`)) {
      months.push({
        month: row.month,
        kind,
        opening,
        income,
        subscriptions,
        otherIncome,
        payingPlayers: row.paying_players,
        recordedExpense: n(row.actual_expense),
        instalmentsDue: kind === "actual" ? 0 : n(row.unpaid_instalments),
        overdue: carried,
        expense,
        result: income - expense,
        closing: balance,
        expectedSubscriptions: expected,
      });
    }
  }

  const sum = (list: BudgetMonth[], key: "income" | "expense") =>
    list.reduce((total, m) => total + m[key], 0);
  const actual = months.filter((m) => m.kind === "actual");
  const ahead = months.filter((m) => m.kind !== "actual");
  const income = sum(months, "income");
  const expense = sum(months, "expense");
  const opening = months[0]?.opening ?? 0;
  return {
    months,
    opening,
    income,
    expense,
    result: income - expense,
    closing: months.at(-1)?.closing ?? opening,
    actualIncome: sum(actual, "income"),
    actualExpense: sum(actual, "expense"),
    projectedIncome: sum(ahead, "income"),
    projectedExpense: sum(ahead, "expense"),
    lowest: ahead.length
      ? ahead.reduce((low, m) => (m.closing < low.closing ? m : low), ahead[0])
      : null,
  };
}

/** The current month in Helsinki, as "YYYY-MM-01". */
export function helsinkiMonth() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Helsinki",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-01`;
}
