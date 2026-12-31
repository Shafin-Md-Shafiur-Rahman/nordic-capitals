import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Check, Landmark, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import {
  DataTable,
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SectionTitle,
  SelectField,
  td,
  tdNum,
  th,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import {
  describeError,
  emptyToNull,
  formatDate,
  formatMonth,
  formatMoney,
  monthToDate,
  parseAmount,
  thisMonth,
  today,
  unwrap,
} from "@/lib/admin";

const tabs = ["bank", "income", "expenses", "instalments", "categories"] as const;
type Tab = (typeof tabs)[number];

export const Route = createFileRoute("/admin/finance")({
  validateSearch: z.object({ tab: z.enum(tabs).optional().catch(undefined) }),
  component: () => (
    <ModuleOnly module="finance">
      <FinancePage />
    </ModuleOnly>
  ),
});

function FinancePage() {
  const { tab = "bank" } = Route.useSearch();
  const navigate = useNavigate({ from: "/admin/finance" });

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Financial"
        description="Club income and expenses. Player payments are recorded on each player's profile."
      />
      <Tabs
        value={tab}
        onValueChange={(value) => void navigate({ search: { tab: value as Tab }, replace: true })}
        className="mt-8"
      >
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="bank">Bank transactions</TabsTrigger>
          <TabsTrigger value="income">Income</TabsTrigger>
          <TabsTrigger value="expenses">Expenses</TabsTrigger>
          <TabsTrigger value="instalments">Instalments</TabsTrigger>
          <TabsTrigger value="categories">Categories</TabsTrigger>
        </TabsList>
        <TabsContent value="bank">
          <BankBalanceCard />
          <BankTransactions />
        </TabsContent>
        <TabsContent value="income">
          <EntriesTab kind="income" />
        </TabsContent>
        <TabsContent value="expenses">
          <EntriesTab kind="expense" />
        </TabsContent>
        <TabsContent value="instalments">
          <InstalmentsTab />
        </TabsContent>
        <TabsContent value="categories">
          <div className="grid gap-8 md:grid-cols-2">
            <CategoryList kind="income" />
            <CategoryList kind="expense" />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bank balance
// ---------------------------------------------------------------------------

/**
 * The club's Holvi balance. A scheduled task reads it from Holvi once a day at
 * midnight (Helsinki time) and saves it to bank_balance; this card only shows it.
 */
function BankBalanceCard() {
  const { data, isPending, error } = useQuery({
    queryKey: ["admin", "bank-balance"],
    queryFn: async () =>
      unwrap(await supabase.from("bank_balance").select("*").eq("id", 1).maybeSingle()),
  });
  if (isPending || error || !data) return null;
  const fetched = new Date(data.fetched_at);
  // Over a day and a half old means a daily update was missed.
  const stale = Date.now() - fetched.getTime() > 36 * 60 * 60 * 1000;
  return (
    <section
      aria-labelledby="bank-balance-title"
      className="mt-6 flex flex-wrap items-center gap-4 rounded-2xl border border-navy/15 bg-[linear-gradient(135deg,oklch(0.96_0.03_262)_0%,oklch(0.99_0.01_90)_55%,oklch(0.95_0.05_85)_100%)] p-5 shadow-card"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-navy text-gold shadow-md shadow-navy/30">
        <Landmark className="size-6" aria-hidden />
      </span>
      <div className="min-w-0">
        <h2 id="bank-balance-title" className="text-sm font-semibold text-navy/70">
          Current bank balance
        </h2>
        <p className="font-display text-3xl font-semibold text-navy tabular-nums">
          {formatMoney(Number(data.amount))}
        </p>
        <p className={stale ? "text-sm font-semibold text-destructive" : "text-sm text-navy/60"}>
          {data.account_name} · Holvi · updated{" "}
          {fetched.toLocaleString("en-GB", {
            timeZone: "Europe/Helsinki",
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
          {stale && " · the daily update didn't run, so this may be out of date"}
        </p>
      </div>
    </section>
  );
}

/** Holvi transactions saved by the nightly task, newest first. */
function BankTransactions() {
  const { data, isPending, error } = useQuery({
    queryKey: ["admin", "bank-transactions"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("bank_transactions")
          .select("*")
          .order("booked_on", { ascending: false })
          .order("imported_at", { ascending: false })
          .limit(500),
      ),
  });
  if (isPending) return <Loading />;
  if (error) return <LoadError error={error} />;
  return (
    <div>
      <SectionTitle>Transactions</SectionTitle>
      {data.length === 0 ? (
        <Empty>No bank transactions yet. New ones come in every night at midnight.</Empty>
      ) : (
        <DataTable caption="Bank transactions">
          <thead>
            <tr>
              <th className={th}>Date</th>
              <th className={th}>From / to</th>
              <th className={th}>Description</th>
              <th className={th}>Reference</th>
              <th className={`${th} text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {data.map((t) => {
              const amount = Number(t.amount);
              return (
                <tr key={t.id}>
                  <td className={`${td} whitespace-nowrap`}>{formatDate(t.booked_on)}</td>
                  <td className={td}>{t.counterparty ?? "—"}</td>
                  <td className={`${td} text-muted-foreground`}>{t.description ?? ""}</td>
                  <td className={`${td} tabular-nums`}>{t.reference ?? ""}</td>
                  <td
                    className={`${tdNum} font-semibold ${amount < 0 ? "text-destructive" : "text-emerald-700"}`}
                  >
                    {amount < 0 ? "−" : "+"}
                    {formatMoney(Math.abs(amount))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

type EntryKind = "income" | "expense";

const categoryTable = { income: "income_categories", expense: "expense_categories" } as const;

function useCategories(kind: EntryKind) {
  return useQuery({
    queryKey: ["categories", kind],
    queryFn: async () =>
      unwrap(await supabase.from(categoryTable[kind]).select("id, name").order("name")),
  });
}

function CategoryList({ kind }: { kind: EntryKind }) {
  const { data, isPending, error } = useCategories(kind);
  const queryClient = useQueryClient();
  const table = categoryTable[kind];
  const title = kind === "income" ? "Income categories" : "Expense categories";

  async function save(form: FormData, id?: string) {
    const name = emptyToNull(form.get("name"));
    if (!name) return "Enter a name.";
    const { error } = id
      ? await supabase.from(table).update({ name }).eq("id", id)
      : await supabase.from(table).insert({ name });
    if (error)
      return error.code === "23505"
        ? "A category with that name already exists."
        : describeError(error);
    await queryClient.invalidateQueries();
    toast.success(id ? "Category renamed" : "Category added");
    return null;
  }

  async function remove(id: string, name: string) {
    if (!window.confirm(`Delete the category “${name}”?`)) return;
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) {
      toast.error(
        error.code === "23503"
          ? `“${name}” is used by existing entries, so it can't be deleted. Rename it instead.`
          : describeError(error),
      );
      return;
    }
    await queryClient.invalidateQueries();
    toast.success("Category deleted");
  }

  return (
    <section>
      <SectionTitle
        actions={
          <FormDialog
            title={`Add ${kind} category`}
            submitLabel="Add"
            trigger={
              <Button size="sm" variant="secondary">
                <Plus aria-hidden /> Add
              </Button>
            }
            onSubmit={(form) => save(form)}
          >
            <Field label="Name" name="name" required autoComplete="off" maxLength={60} />
          </FormDialog>
        }
      >
        {title}
      </SectionTitle>
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : data.length === 0 ? (
        <Empty>No categories yet.</Empty>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {data.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
              <span>{c.name}</span>
              <span className="flex">
                <FormDialog
                  title="Rename category"
                  submitLabel="Save"
                  trigger={
                    <Button variant="ghost" size="icon" aria-label={`Rename ${c.name}`}>
                      <Pencil aria-hidden />
                    </Button>
                  }
                  onSubmit={(form) => save(form, c.id)}
                >
                  <Field
                    label="Name"
                    name="name"
                    required
                    autoComplete="off"
                    maxLength={60}
                    defaultValue={c.name}
                  />
                </FormDialog>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${c.name}`}
                  onClick={() => remove(c.id, c.name)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Income and expense entries
// ---------------------------------------------------------------------------

type EntryRow = {
  id: string;
  amount: number;
  date: string;
  description: string | null;
  category: string;
};

function useEntries(kind: EntryKind, year: number) {
  return useQuery({
    queryKey: ["entries", kind, year],
    queryFn: async (): Promise<EntryRow[]> => {
      const from = `${year}-01-01`;
      const to = `${year}-12-31`;
      if (kind === "income") {
        const rows = unwrap(
          await supabase
            .from("incomes")
            .select("id, amount, received_on, description, income_categories(name)")
            .gte("received_on", from)
            .lte("received_on", to)
            .order("received_on", { ascending: false }),
        );
        return rows.map((r) => ({
          id: r.id,
          amount: r.amount,
          date: r.received_on,
          description: r.description,
          category: r.income_categories?.name ?? "",
        }));
      }
      const rows = unwrap(
        await supabase
          .from("expenses")
          .select("id, amount, spent_on, description, expense_categories(name)")
          .gte("spent_on", from)
          .lte("spent_on", to)
          .order("spent_on", { ascending: false }),
      );
      return rows.map((r) => ({
        id: r.id,
        amount: r.amount,
        date: r.spent_on,
        description: r.description,
        category: r.expense_categories?.name ?? "",
      }));
    },
  });
}

function EntriesTab({ kind }: { kind: EntryKind }) {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const { data, isPending, error } = useEntries(kind, year);
  const categories = useCategories(kind);
  const queryClient = useQueryClient();
  const label = kind === "income" ? "income" : "expense";
  const total = (data ?? []).reduce((s, r) => s + Number(r.amount), 0);

  async function remove(id: string) {
    if (!window.confirm(`Delete this ${label}? This can't be undone.`)) return;
    const { error } = await supabase
      .from(kind === "income" ? "incomes" : "expenses")
      .delete()
      .eq("id", id);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries();
    toast.success("Deleted");
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SelectField
          label="Year"
          name="year"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="w-32"
        >
          {[currentYear + 1, currentYear, currentYear - 1, currentYear - 2].map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </SelectField>
        <FormDialog
          title={kind === "income" ? "Add income" : "Add expense"}
          submitLabel="Save"
          trigger={
            <Button>
              <Plus aria-hidden /> {kind === "income" ? "Add income" : "Add expense"}
            </Button>
          }
          onSubmit={async (form) => {
            const amount = parseAmount(String(form.get("amount") ?? ""));
            if (!amount) return "Enter an amount above zero, e.g. 120 or 49,90.";
            const category_id = String(form.get("category_id") ?? "");
            if (!category_id) return "Pick a category.";
            const date = String(form.get("date") || today());
            const description = emptyToNull(form.get("description"));
            const { error } =
              kind === "income"
                ? await supabase
                    .from("incomes")
                    .insert({ amount, category_id, received_on: date, description })
                : await supabase
                    .from("expenses")
                    .insert({ amount, category_id, spent_on: date, description });
            if (error) return describeError(error);
            await queryClient.invalidateQueries();
            toast.success(kind === "income" ? "Income added" : "Expense added");
            return null;
          }}
        >
          <SelectField label="Category" name="category_id" required defaultValue="">
            <option value="" disabled>
              Choose…
            </option>
            {(categories.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Amount (€)"
              name="amount"
              inputMode="decimal"
              required
              autoComplete="off"
            />
            <Field
              label={kind === "income" ? "Received on" : "Paid on"}
              name="date"
              type="date"
              required
              defaultValue={today()}
            />
          </div>
          <Field label="Description" name="description" autoComplete="off" />
        </FormDialog>
      </div>

      <div className="mt-4">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : data.length === 0 ? (
          <Empty>
            No {label} entries in {year}.
          </Empty>
        ) : (
          <DataTable caption={`${label} entries in ${year}`}>
            <thead>
              <tr>
                <th scope="col" className={th}>
                  Date
                </th>
                <th scope="col" className={th}>
                  Category
                </th>
                <th scope="col" className={`${th} hidden sm:table-cell`}>
                  Description
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Amount
                </th>
                <th scope="col" className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id} className="group">
                  <td className={`${td} whitespace-nowrap`}>{formatDate(r.date)}</td>
                  <td className={td}>{r.category}</td>
                  <td className={`${td} hidden text-muted-foreground sm:table-cell`}>
                    {r.description}
                  </td>
                  <td className={tdNum}>{formatMoney(r.amount)}</td>
                  <td className={`${td} w-10`}>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${label}`}
                      onClick={() => remove(r.id)}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={3} className="px-3 py-2.5 text-right font-medium">
                  Total
                </th>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                  {formatMoney(total)}
                </td>
                <td />
              </tr>
            </tfoot>
          </DataTable>
        )}
        {kind === "expense" && (
          <p className="mt-3 text-sm text-muted-foreground">
            Paid instalments are counted on the dashboard too; they're listed under Instalments.
          </p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Instalment expenses
// ---------------------------------------------------------------------------

function useInstalmentPlans() {
  return useQuery({
    queryKey: ["instalment-plans"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("instalment_plans")
          .select(
            "*, expense_categories(name), instalments(id, instalment_number, due_date, amount, paid_on)",
          )
          .order("created_at", { ascending: false })
          .order("instalment_number", { referencedTable: "instalments" }),
      ),
  });
}

/** Same split as the database: equal parts, leftover cents on the last one. */
function splitAmount(total: number, count: number) {
  const cents = Math.round(total * 100);
  const each = Math.floor(cents / count);
  return { each: each / 100, last: (cents - each * (count - 1)) / 100 };
}

function InstalmentsTab() {
  const { data, isPending, error } = useInstalmentPlans();
  const [showFinished, setShowFinished] = useState(false);
  const plans = (data ?? []).filter((p) => showFinished || p.instalments.some((i) => !i.paid_on));
  const finishedCount =
    (data ?? []).length - (data ?? []).filter((p) => p.instalments.some((i) => !i.paid_on)).length;

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showFinished}
            onChange={(e) => setShowFinished(e.target.checked)}
          />
          Show fully paid ({finishedCount})
        </label>
        <AddInstalmentPlanButton />
      </div>
      <div className="mt-4 space-y-6">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : plans.length === 0 ? (
          <Empty>
            No instalment expenses to pay. Use “Add instalment expense” to split a bigger cost into
            monthly payments.
          </Empty>
        ) : (
          plans.map((plan) => <InstalmentPlanCard key={plan.id} plan={plan} />)
        )}
      </div>
    </div>
  );
}

function InstalmentPlanCard({
  plan,
}: {
  plan: NonNullable<ReturnType<typeof useInstalmentPlans>["data"]>[number];
}) {
  const queryClient = useQueryClient();
  const paid = plan.instalments.filter((i) => i.paid_on);
  const paidTotal = paid.reduce((s, i) => s + Number(i.amount), 0);
  const now = today();

  async function setPaid(id: string, paidOn: string | null) {
    const { error } = await supabase.from("instalments").update({ paid_on: paidOn }).eq("id", id);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries();
    toast.success(paidOn ? "Marked paid" : "Marked unpaid");
  }

  async function remove() {
    if (
      !window.confirm(
        `Delete “${plan.description}” and all its instalments? Paid instalments will disappear from the expense totals.`,
      )
    )
      return;
    const { error } = await supabase.from("instalment_plans").delete().eq("id", plan.id);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries();
    toast.success("Instalment expense deleted");
  }

  return (
    <section
      className="rounded-xl border border-border bg-card shadow-card p-4"
      aria-labelledby={`plan-${plan.id}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id={`plan-${plan.id}`} className="text-xl">
            {plan.description}
          </h3>
          <p className="text-sm text-muted-foreground">
            {plan.expense_categories?.name} · {formatMoney(plan.total_amount)} in{" "}
            {plan.instalment_count} instalments, due on day {plan.due_day} from{" "}
            {formatMonth(plan.start_month)}
          </p>
          <p className="mt-1 text-sm">
            Paid {paid.length} of {plan.instalment_count} · {formatMoney(paidTotal)} paid,{" "}
            {formatMoney(Number(plan.total_amount) - paidTotal)} left
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          <FormDialog
            title="Rename instalment expense"
            submitLabel="Save"
            trigger={
              <Button variant="ghost" size="sm">
                <Pencil aria-hidden /> Rename
              </Button>
            }
            onSubmit={async (form) => {
              const description = String(form.get("description") ?? "").trim();
              if (!description) return "Enter a name.";
              const { error } = await supabase
                .from("instalment_plans")
                .update({ description })
                .eq("id", plan.id);
              if (error) return describeError(error);
              await queryClient.invalidateQueries();
              toast.success("Renamed");
              return null;
            }}
          >
            <Field
              label="Name"
              name="description"
              required
              maxLength={200}
              defaultValue={plan.description}
            />
          </FormDialog>
          <Button variant="ghost" size="sm" className="text-destructive" onClick={remove}>
            <Trash2 aria-hidden /> Delete
          </Button>
        </div>
      </div>
      <div className="mt-3">
        <DataTable caption={`Instalments for ${plan.description}`}>
          <thead>
            <tr>
              <th scope="col" className={th}>
                #
              </th>
              <th scope="col" className={th}>
                Due
              </th>
              <th scope="col" className={`${th} text-right`}>
                Amount
              </th>
              <th scope="col" className={th}>
                Status
              </th>
              <th scope="col" className={th}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {plan.instalments.map((i) => (
              <tr key={i.id} className="group">
                <td className={`${td} tabular-nums`}>{i.instalment_number}</td>
                <td className={`${td} whitespace-nowrap`}>{formatDate(i.due_date)}</td>
                <td className={tdNum}>{formatMoney(i.amount)}</td>
                <td className={td}>
                  {i.paid_on ? (
                    <span className="text-emerald-700">Paid {formatDate(i.paid_on)}</span>
                  ) : i.due_date < now ? (
                    <span className="font-semibold text-ball">Overdue</span>
                  ) : (
                    <span className="text-muted-foreground">Unpaid</span>
                  )}
                </td>
                <td className={`${td} text-right`}>
                  {i.paid_on ? (
                    <Button variant="ghost" size="sm" onClick={() => setPaid(i.id, null)}>
                      <Undo2 aria-hidden /> Undo
                    </Button>
                  ) : (
                    <Button variant="secondary" size="sm" onClick={() => setPaid(i.id, today())}>
                      <Check aria-hidden /> Mark paid
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
    </section>
  );
}

function AddInstalmentPlanButton() {
  const queryClient = useQueryClient();
  const categories = useCategories("expense");
  const [total, setTotal] = useState("");
  const [count, setCount] = useState("3");

  const amount = parseAmount(total);
  const n = Number(count);
  const split = amount && Number.isInteger(n) && n >= 1 && n <= 120 ? splitAmount(amount, n) : null;

  return (
    <FormDialog
      title="Add instalment expense"
      description="Split a total into monthly instalments. Mark each one paid when you pay it."
      submitLabel="Create instalments"
      trigger={
        <Button>
          <Plus aria-hidden /> Add instalment expense
        </Button>
      }
      onSubmit={async (form) => {
        const description = emptyToNull(form.get("description"));
        const category_id = String(form.get("category_id") ?? "");
        const dueDay = Number(form.get("due_day"));
        const startMonth = String(form.get("start_month") ?? "");
        if (!description) return "Add a description.";
        if (!category_id) return "Pick a category.";
        if (!amount) return "Enter a total above zero.";
        if (!Number.isInteger(n) || n < 1 || n > 120)
          return "Number of instalments must be between 1 and 120.";
        if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31)
          return "Due day must be between 1 and 31.";
        if (!/^\d{4}-\d{2}$/.test(startMonth)) return "Pick a start month.";
        const { error } = await supabase.from("instalment_plans").insert({
          description,
          category_id,
          total_amount: amount,
          instalment_count: n,
          due_day: dueDay,
          start_month: monthToDate(startMonth),
        });
        if (error) return describeError(error);
        await queryClient.invalidateQueries();
        toast.success(`${n} instalments created`);
        setTotal("");
        return null;
      }}
    >
      <Field
        label="Description"
        name="description"
        required
        autoComplete="off"
        placeholder="e.g. New bowling machine"
      />
      <SelectField label="Category" name="category_id" required defaultValue="">
        <option value="" disabled>
          Choose…
        </option>
        {(categories.data ?? []).map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Total amount (€)"
          name="total"
          inputMode="decimal"
          required
          autoComplete="off"
          value={total}
          onChange={(e) => setTotal(e.target.value)}
        />
        <Field
          label="Number of instalments"
          name="count"
          type="number"
          min={1}
          max={120}
          required
          value={count}
          onChange={(e) => setCount(e.target.value)}
        />
        <Field
          label="Due day of the month"
          name="due_day"
          type="number"
          min={1}
          max={31}
          required
          defaultValue={15}
          help="29–31 move to the last day in shorter months."
        />
        <Field
          label="First instalment month"
          name="start_month"
          type="month"
          required
          defaultValue={thisMonth()}
        />
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {split
          ? split.each === split.last
            ? `${n} × ${formatMoney(split.each)}`
            : `${n - 1} × ${formatMoney(split.each)} + last ${formatMoney(split.last)}`
          : "Enter a total and a number of instalments to see the split."}
      </p>
    </FormDialog>
  );
}
