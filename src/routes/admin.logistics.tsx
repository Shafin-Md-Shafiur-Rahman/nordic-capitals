import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  FolderPlus,
  HandHelping,
  Pencil,
  Plus,
  Trash2,
  Undo2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PlayerPicker } from "@/components/admin/PlayerPicker";
import {
  Badge,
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
  Stat,
  TextAreaField,
  td,
  tdNum,
  th,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { isSuperAdmin } from "@/lib/account";
import { describeError, emptyToNull, formatDate, today, unwrap } from "@/lib/admin";

export const Route = createFileRoute("/admin/logistics")({
  component: () => (
    <ModuleOnly module="logistics">
      <LogisticsPage />
    </ModuleOnly>
  ),
});

type Category = Tables<"logistics_categories">;
type Item = Tables<"logistics_items"> & {
  damaged: number;
  lost: number;
  on_loan: number;
  available: number;
};
type Report = Tables<"logistics_reports">;
type Loan = Tables<"logistics_loans">;
type PlayerLite = { id: string; first_name: string; last_name: string; email: string | null };

const kindLabels = { damaged: "Damaged", lost: "Lost" } as const;

function useLogistics() {
  return useQuery({
    queryKey: ["logistics"],
    queryFn: async () => {
      const [categories, items, summary, reports, loans, players] = await Promise.all([
        supabase.from("logistics_categories").select("*").order("name"),
        supabase.from("logistics_items").select("*").order("name"),
        supabase.from("logistics_item_summary").select("*"),
        supabase
          .from("logistics_reports")
          .select("*")
          .order("happened_on", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("logistics_loans")
          .select("*")
          .order("given_on", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("players")
          .select("id, first_name, last_name, email")
          .eq("status", "approved")
          .order("first_name"),
      ]);
      const counts = new Map(unwrap(summary).map((s) => [s.item_id, s]));
      return {
        categories: unwrap(categories),
        items: unwrap(items).map((i): Item => ({
          ...i,
          damaged: counts.get(i.id)?.damaged ?? 0,
          lost: counts.get(i.id)?.lost ?? 0,
          on_loan: counts.get(i.id)?.on_loan ?? 0,
          available: counts.get(i.id)?.available ?? i.quantity,
        })),
        reports: unwrap(reports),
        loans: unwrap(loans),
        players: unwrap(players) as PlayerLite[],
      };
    },
  });
}

const tabs = [
  { key: "summary", label: "Summary", icon: Boxes },
  { key: "reports", label: "Damage and loss", icon: AlertTriangle },
  { key: "lending", label: "Lending", icon: ArrowLeftRight },
] as const;

function LogisticsPage() {
  const { account } = Route.useRouteContext();
  const superAdmin = isSuperAdmin(account);
  const { data, isPending, error } = useLogistics();
  const [tab, setTab] = useState<(typeof tabs)[number]["key"]>("summary");

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Logistics"
        description="The club's equipment by category: how many there are, what's damaged or lost, and what's lent to players."
        actions={
          data && (
            <div className="flex flex-wrap gap-2">
              {superAdmin && <CategoryDialog />}
              {data.categories.length > 0 && <ItemDialog categories={data.categories} />}
            </div>
          )
        }
      />

      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <>
          <Totals items={data.items} />
          <div
            role="tablist"
            aria-label="Logistics"
            className="mt-6 inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1 ring-1 ring-border"
          >
            {tabs.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${tab === key ? "bg-card text-navy shadow-card" : "text-muted-foreground hover:text-navy"}`}
              >
                <Icon className="size-4" aria-hidden /> {label}
              </button>
            ))}
          </div>

          {tab === "summary" && <SummaryTab {...data} superAdmin={superAdmin} />}
          {tab === "reports" && <ReportsTab items={data.items} reports={data.reports} />}
          {tab === "lending" && (
            <LendingTab items={data.items} loans={data.loans} players={data.players} />
          )}
        </>
      )}
    </div>
  );
}

function Totals({ items }: { items: Item[] }) {
  const sum = (key: "quantity" | "available" | "damaged" | "lost" | "on_loan") =>
    items.reduce((total, i) => total + i[key], 0);
  return (
    <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <Stat label="Total items" value={sum("quantity")} hint={`${items.length} item types`} />
      <Stat label="Available" value={sum("available")} tone="good" hint="Usable and in store" />
      <Stat label="On loan" value={sum("on_loan")} hint="With players now" />
      <Stat label="Damaged" value={sum("damaged")} tone={sum("damaged") > 0 ? "bad" : "default"} />
      <Stat label="Lost" value={sum("lost")} tone={sum("lost") > 0 ? "bad" : "default"} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Summary: category by category
// ---------------------------------------------------------------------------

function SummaryTab({
  categories,
  items,
  players,
  superAdmin,
}: {
  categories: Category[];
  items: Item[];
  players: PlayerLite[];
  superAdmin: boolean;
}) {
  if (categories.length === 0)
    return (
      <div className="mt-6">
        <Empty>
          {superAdmin
            ? "No categories yet. Add the first one with “Add category”, e.g. Bats, Balls or Kits."
            : "No categories yet. A super admin adds them."}
        </Empty>
      </div>
    );
  return (
    <div className="mt-6 space-y-8">
      {categories.map((category) => {
        const list = items.filter((i) => i.category_id === category.id);
        const total = list.reduce((s, i) => s + i.quantity, 0);
        const available = list.reduce((s, i) => s + i.available, 0);
        return (
          <section key={category.id}>
            <SectionTitle
              actions={superAdmin && <CategoryActions category={category} used={list.length} />}
            >
              <span className="flex flex-wrap items-baseline gap-3">
                {category.name}
                <span className="text-base font-normal text-muted-foreground">
                  {available} of {total} available
                </span>
              </span>
            </SectionTitle>
            {list.length === 0 ? (
              <Empty>No items in this category yet.</Empty>
            ) : (
              <DataTable caption={`${category.name} items`}>
                <thead>
                  <tr>
                    <th scope="col" className={th}>
                      Item
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Total
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Available
                    </th>
                    <th scope="col" className={`${th} hidden text-right sm:table-cell`}>
                      On loan
                    </th>
                    <th scope="col" className={`${th} hidden text-right md:table-cell`}>
                      Damaged
                    </th>
                    <th scope="col" className={`${th} hidden text-right md:table-cell`}>
                      Lost
                    </th>
                    <th scope="col" className={th}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((item) => (
                    <tr key={item.id} className="group">
                      <th scope="row" className={`${td} font-semibold`}>
                        {item.name}
                        {item.lendable && (
                          <span className="ml-2">
                            <Badge tone="good">Lendable</Badge>
                          </span>
                        )}
                        {item.notes && (
                          <span className="block text-xs font-normal text-muted-foreground">
                            {item.notes}
                          </span>
                        )}
                      </th>
                      <td className={tdNum}>{item.quantity}</td>
                      <td className={`${tdNum} font-bold text-emerald-700`}>{item.available}</td>
                      <td className={`${tdNum} hidden sm:table-cell`}>{item.on_loan}</td>
                      <td
                        className={`${tdNum} hidden md:table-cell ${item.damaged ? "text-ball" : ""}`}
                      >
                        {item.damaged}
                      </td>
                      <td
                        className={`${tdNum} hidden md:table-cell ${item.lost ? "text-ball" : ""}`}
                      >
                        {item.lost}
                      </td>
                      <td className={`${td} text-right whitespace-nowrap`}>
                        <ReportDialog item={item} />
                        {item.lendable && <LendDialog item={item} players={players} />}
                        <ItemDialog categories={categories} item={item} />
                        <DeleteItemButton item={item} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            )}
          </section>
        );
      })}
    </div>
  );
}

function CategoryDialog({ category }: { category?: Category }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title={category ? "Rename category" : "Add category"}
      description="Categories group the club's items, e.g. Bats, Balls, Kits, Pads. Only super admins can change them."
      submitLabel={category ? "Save" : "Add category"}
      trigger={
        category ? (
          <Button size="icon" variant="ghost" aria-label={`Rename ${category.name}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button variant="secondary">
            <FolderPlus aria-hidden /> Add category
          </Button>
        )
      }
      onSubmit={async (form) => {
        const name = String(form.get("name") ?? "").trim();
        if (!name) return "Give the category a name.";
        const { error } = category
          ? await supabase.from("logistics_categories").update({ name }).eq("id", category.id)
          : await supabase.from("logistics_categories").insert({ name });
        if (error)
          return error.code === "23505"
            ? "A category with that name already exists."
            : describeError(error);
        await queryClient.invalidateQueries({ queryKey: ["logistics"] });
        toast.success(category ? "Category renamed" : `${name} added`);
        return null;
      }}
    >
      <Field
        label="Category name"
        name="name"
        required
        maxLength={60}
        placeholder="e.g. Bats"
        defaultValue={category?.name}
      />
    </FormDialog>
  );
}

function CategoryActions({ category, used }: { category: Category; used: number }) {
  const queryClient = useQueryClient();
  return (
    <div className="flex gap-1">
      <CategoryDialog category={category} />
      <Button
        size="icon"
        variant="ghost"
        className="text-destructive"
        aria-label={`Delete ${category.name}`}
        disabled={used > 0}
        title={used > 0 ? "Remove its items first" : undefined}
        onClick={async () => {
          if (!window.confirm(`Delete the category ${category.name}?`)) return;
          const { error } = await supabase
            .from("logistics_categories")
            .delete()
            .eq("id", category.id);
          if (error) return toast.error(describeError(error));
          await queryClient.invalidateQueries({ queryKey: ["logistics"] });
          toast.success("Category deleted");
        }}
      >
        <Trash2 aria-hidden />
      </Button>
    </div>
  );
}

function ItemDialog({ categories, item }: { categories: Category[]; item?: Item }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title={item ? `Edit ${item.name}` : "Add item"}
      description="An item the club owns, e.g. “SS Ton bat”, and how many of it there are in total (including any damaged, lost or lent out)."
      submitLabel={item ? "Save" : "Add item"}
      trigger={
        item ? (
          <Button size="icon" variant="ghost" aria-label={`Edit ${item.name}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Add item
          </Button>
        )
      }
      onSubmit={async (form) => {
        const name = String(form.get("name") ?? "").trim();
        const quantity = Number(form.get("quantity"));
        if (!name) return "Give the item a name.";
        if (!Number.isInteger(quantity) || quantity < 0) return "Enter how many there are.";
        const values = {
          category_id: String(form.get("category_id")),
          name,
          quantity,
          lendable: form.get("lendable") === "on",
          notes: emptyToNull(form.get("notes")),
        };
        const { error } = item
          ? await supabase.from("logistics_items").update(values).eq("id", item.id)
          : await supabase.from("logistics_items").insert(values);
        if (error)
          return error.code === "23505"
            ? "That category already has an item with this name."
            : describeError(error);
        await queryClient.invalidateQueries({ queryKey: ["logistics"] });
        toast.success(item ? "Item saved" : `${name} added`);
        return null;
      }}
    >
      <SelectField
        label="Category"
        name="category_id"
        defaultValue={item?.category_id ?? categories[0]?.id}
      >
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>
      <Field
        label="Item name"
        name="name"
        required
        maxLength={100}
        placeholder="e.g. SS Ton bat"
        defaultValue={item?.name}
      />
      <Field
        label="Total quantity"
        name="quantity"
        type="number"
        min={0}
        step={1}
        required
        defaultValue={item?.quantity ?? 1}
      />
      <label className="flex items-start gap-2.5 text-sm">
        <input
          type="checkbox"
          name="lendable"
          defaultChecked={item?.lendable ?? false}
          className="mt-0.5 size-4"
        />
        <span>
          <span className="font-semibold">Can be lent to players</span>
          <span className="block text-muted-foreground">
            Like a library: give it to a player and take it back.
          </span>
        </span>
      </label>
      <TextAreaField
        label="Notes (optional)"
        name="notes"
        rows={2}
        maxLength={1000}
        defaultValue={item?.notes ?? ""}
      />
    </FormDialog>
  );
}

function DeleteItemButton({ item }: { item: Item }) {
  const queryClient = useQueryClient();
  return (
    <Button
      size="icon"
      variant="ghost"
      className="text-destructive"
      aria-label={`Delete ${item.name}`}
      disabled={item.on_loan > 0}
      title={item.on_loan > 0 ? "Take back the items on loan first" : undefined}
      onClick={async () => {
        if (
          !window.confirm(
            `Delete ${item.name}? Its damage, loss and lending history is deleted too.`,
          )
        )
          return;
        const { error } = await supabase.from("logistics_items").delete().eq("id", item.id);
        if (error) return toast.error(describeError(error));
        await queryClient.invalidateQueries({ queryKey: ["logistics"] });
        toast.success("Item deleted");
      }}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Damage and loss
// ---------------------------------------------------------------------------

function ReportDialog({ item }: { item: Item }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title={`Report ${item.name}`}
      description={`Mark items as damaged or lost. They're taken out of what's available (${item.available} now).`}
      submitLabel="Save report"
      trigger={
        <Button size="sm" variant="ghost">
          <AlertTriangle aria-hidden /> Report
        </Button>
      }
      onSubmit={async (form) => {
        const quantity = Number(form.get("quantity"));
        const happenedOn = String(form.get("happened_on") ?? "");
        const notes = emptyToNull(form.get("notes"));
        if (!Number.isInteger(quantity) || quantity < 1) return "Enter how many.";
        if (quantity > item.available)
          return `Only ${item.available} available. Take back lent items first if needed.`;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(happenedOn)) return "Pick the date.";
        if (!notes) return "Add a note on what happened.";
        const { error } = await supabase.from("logistics_reports").insert({
          item_id: item.id,
          kind: String(form.get("kind")) as Report["kind"],
          quantity,
          happened_on: happenedOn,
          notes,
        });
        if (error) return describeError(error);
        await queryClient.invalidateQueries({ queryKey: ["logistics"] });
        toast.success("Report saved");
        return null;
      }}
    >
      <SelectField label="What happened" name="kind" defaultValue="damaged">
        <option value="damaged">Damaged</option>
        <option value="lost">Lost</option>
      </SelectField>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="How many"
          name="quantity"
          type="number"
          min={1}
          max={Math.max(item.available, 1)}
          required
          defaultValue={1}
        />
        <Field label="Date" name="happened_on" type="date" required defaultValue={today()} />
      </div>
      <TextAreaField
        label="Notes"
        name="notes"
        rows={3}
        required
        maxLength={1000}
        placeholder="e.g. Handle cracked at Sunday practice"
      />
    </FormDialog>
  );
}

function ReportsTab({ items, reports }: { items: Item[]; reports: Report[] }) {
  const queryClient = useQueryClient();
  const itemName = new Map(items.map((i) => [i.id, i.name]));
  if (reports.length === 0)
    return (
      <div className="mt-6">
        <Empty>Nothing reported damaged or lost. Use “Report” next to an item in Summary.</Empty>
      </div>
    );
  return (
    <div className="mt-6">
      <DataTable caption="Damage and loss reports">
        <thead>
          <tr>
            <th scope="col" className={th}>
              Date
            </th>
            <th scope="col" className={th}>
              Item
            </th>
            <th scope="col" className={th}>
              Type
            </th>
            <th scope="col" className={`${th} text-right`}>
              Qty
            </th>
            <th scope="col" className={`${th} hidden md:table-cell`}>
              Notes
            </th>
            <th scope="col" className={th}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {reports.map((r) => (
            <tr key={r.id} className="group">
              <td className={`${td} whitespace-nowrap`}>{formatDate(r.happened_on)}</td>
              <th scope="row" className={`${td} font-semibold`}>
                {itemName.get(r.item_id) ?? "—"}
                {r.notes && (
                  <span className="block text-xs font-normal text-muted-foreground md:hidden">
                    {r.notes}
                  </span>
                )}
              </th>
              <td className={td}>
                <Badge tone={r.kind === "lost" ? "bad" : "warn"}>{kindLabels[r.kind]}</Badge>
              </td>
              <td className={tdNum}>{r.quantity}</td>
              <td className={`${td} hidden text-muted-foreground md:table-cell`}>{r.notes}</td>
              <td className={`${td} text-right`}>
                <Button
                  size="sm"
                  variant="ghost"
                  title="Repaired or found: makes them available again"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        "Remove this report? Use this when the item was repaired or found: it becomes available again.",
                      )
                    )
                      return;
                    const { error } = await supabase
                      .from("logistics_reports")
                      .delete()
                      .eq("id", r.id);
                    if (error) return toast.error(describeError(error));
                    await queryClient.invalidateQueries({ queryKey: ["logistics"] });
                    toast.success("Report removed");
                  }}
                >
                  <Undo2 aria-hidden /> Repaired / found
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Lending
// ---------------------------------------------------------------------------

function LendDialog({ item, players }: { item: Item; players: PlayerLite[] }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title={`Lend ${item.name}`}
      description={`Give it to a player. ${item.available} available now.`}
      submitLabel="Lend"
      trigger={
        <Button size="sm" variant="ghost" disabled={item.available < 1}>
          <HandHelping aria-hidden /> Lend
        </Button>
      }
      onSubmit={async (form) => {
        const playerId = String(form.get("player_id") ?? "");
        const quantity = Number(form.get("quantity"));
        const givenOn = String(form.get("given_on") ?? "");
        const dueOn = String(form.get("due_on") ?? "");
        if (!playerId) return "Search for the player and pick them.";
        if (!Number.isInteger(quantity) || quantity < 1) return "Enter how many.";
        if (!/^\d{4}-\d{2}-\d{2}$/.test(givenOn)) return "The date given is required.";
        if (dueOn && dueOn < givenOn) return "The return-by date can't be before the date given.";
        const { error } = await supabase.from("logistics_loans").insert({
          item_id: item.id,
          player_id: playerId,
          quantity,
          given_on: givenOn,
          due_on: dueOn || null,
          notes: emptyToNull(form.get("notes")),
        });
        if (error) return describeError(error);
        await queryClient.invalidateQueries({ queryKey: ["logistics"] });
        toast.success(`${item.name} lent`);
        return null;
      }}
    >
      <PlayerPicker label="Player" name="player_id" players={players} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label="How many"
          name="quantity"
          type="number"
          min={1}
          max={Math.max(item.available, 1)}
          required
          defaultValue={1}
        />
        <Field label="Date given" name="given_on" type="date" required defaultValue={today()} />
        <Field label="Return by (optional)" name="due_on" type="date" />
      </div>
      <TextAreaField label="Notes (optional)" name="notes" rows={2} maxLength={1000} />
    </FormDialog>
  );
}

function ReturnDialog({ loan, label }: { loan: Loan; label: string }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="Take back"
      description={label}
      submitLabel="Mark as returned"
      trigger={
        <Button size="sm" variant="secondary">
          <Undo2 aria-hidden /> Take back
        </Button>
      }
      onSubmit={async (form) => {
        const returnedOn = String(form.get("returned_on") ?? "");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(returnedOn)) return "The return date is required.";
        if (returnedOn < loan.given_on) return "It can't be returned before it was given.";
        const note = emptyToNull(form.get("notes"));
        const { error } = await supabase
          .from("logistics_loans")
          .update({
            returned_on: returnedOn,
            notes: note ? [loan.notes, `Returned: ${note}`].filter(Boolean).join("\n") : loan.notes,
          })
          .eq("id", loan.id);
        if (error) return describeError(error);
        await queryClient.invalidateQueries({ queryKey: ["logistics"] });
        toast.success("Marked as returned");
        return null;
      }}
    >
      <Field label="Date returned" name="returned_on" type="date" required defaultValue={today()} />
      <TextAreaField
        label="Notes (optional)"
        name="notes"
        rows={2}
        maxLength={500}
        placeholder="e.g. Returned in good condition"
      />
    </FormDialog>
  );
}

function LendingTab({
  items,
  loans,
  players,
}: {
  items: Item[];
  loans: Loan[];
  players: PlayerLite[];
}) {
  const [show, setShow] = useState<"out" | "returned">("out");
  const itemName = new Map(items.map((i) => [i.id, i.name]));
  const playerName = new Map(players.map((p) => [p.id, `${p.first_name} ${p.last_name}`]));
  const now = today();
  const list = loans.filter((l) => (show === "out" ? !l.returned_on : !!l.returned_on));

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1 rounded-lg bg-muted p-1">
          {(
            [
              ["out", `With players (${loans.filter((l) => !l.returned_on).length})`],
              ["returned", "Returned"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={show === key}
              onClick={() => setShow(key)}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold ${show === key ? "bg-card text-navy shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-navy"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Lend items with “Lend” next to a lendable item in Summary.
        </p>
      </div>
      <div className="mt-4">
        {list.length === 0 ? (
          <Empty>{show === "out" ? "Nothing is lent out right now." : "No returns yet."}</Empty>
        ) : (
          <DataTable caption={show === "out" ? "Items with players" : "Returned items"}>
            <thead>
              <tr>
                <th scope="col" className={th}>
                  Player
                </th>
                <th scope="col" className={th}>
                  Item
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Qty
                </th>
                <th scope="col" className={th}>
                  Given
                </th>
                <th scope="col" className={th}>
                  {show === "out" ? "Return by" : "Returned"}
                </th>
                <th scope="col" className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((l) => {
                const overdue = !l.returned_on && l.due_on && l.due_on < now;
                const who = playerName.get(l.player_id) ?? "Player";
                const what = itemName.get(l.item_id) ?? "Item";
                return (
                  <tr key={l.id} className="group">
                    <th scope="row" className={`${td} font-semibold`}>
                      {who}
                      {l.notes && (
                        <span className="block text-xs font-normal whitespace-pre-line text-muted-foreground">
                          {l.notes}
                        </span>
                      )}
                    </th>
                    <td className={td}>{what}</td>
                    <td className={tdNum}>{l.quantity}</td>
                    <td className={`${td} whitespace-nowrap`}>{formatDate(l.given_on)}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      {show === "out" ? (
                        l.due_on ? (
                          <span className={overdue ? "font-semibold text-ball" : undefined}>
                            {formatDate(l.due_on)}
                            {overdue && " (overdue)"}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )
                      ) : (
                        formatDate(l.returned_on)
                      )}
                    </td>
                    <td className={`${td} text-right`}>
                      {!l.returned_on && (
                        <ReturnDialog
                          loan={l}
                          label={`${who} returns ${l.quantity} × ${what}, given ${formatDate(l.given_on)}.`}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
      </div>
    </div>
  );
}
