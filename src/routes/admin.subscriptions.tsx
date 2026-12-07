import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Pencil, Plus, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SelectField,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { Enums, Tables } from "@/integrations/supabase/types";
import {
  describeError,
  emptyToNull,
  formatMonth,
  formatMoney,
  monthToDate,
  parseAmount,
  subscriptionStatusLabels,
  thisMonth,
  unwrap,
} from "@/lib/admin";

export const Route = createFileRoute("/admin/subscriptions")({
  component: () => (
    <ModuleOnly module="subscriptions">
      <SubscriptionsPage />
    </ModuleOnly>
  ),
});

function useSubscriptions() {
  return useQuery({
    queryKey: ["subscriptions"],
    queryFn: async () => {
      const [subs, players] = await Promise.all([
        supabase
          .from("subscriptions")
          .select("*, subscription_members(player_id, start_month, end_month)")
          .order("created_at"),
        supabase
          .from("players")
          .select("id, first_name, last_name, reference_number, is_active")
          .eq("status", "approved")
          .order("last_name")
          .order("first_name"),
      ]);
      return { subscriptions: unwrap(subs), players: unwrap(players) };
    },
  });
}

type Data = NonNullable<ReturnType<typeof useSubscriptions>["data"]>;

/** Each player's current plan. A player can only be on one plan. */
function planOf(data: Data) {
  const map = new Map<string, { id: string; name: string }>();
  for (const s of data.subscriptions)
    for (const m of s.subscription_members) map.set(m.player_id, { id: s.id, name: s.name });
  return map;
}

function SubscriptionsPage() {
  const { data, isPending, error } = useSubscriptions();

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Subscriptions"
        description="Monthly fees. Each player is on one plan at most and is charged its amount every month from their start month. Moving a player to another plan keeps everything they were charged and paid before."
        actions={<SubscriptionDialog />}
      />
      <div className="mt-8 space-y-4">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : data.subscriptions.length === 0 ? (
          <Empty>No subscriptions yet. Add one, e.g. “Senior membership, €40 a month”.</Empty>
        ) : (
          data.subscriptions.map((s) => (
            <SubscriptionCard
              key={s.id}
              subscription={s}
              players={data.players}
              planOf={planOf(data)}
            />
          ))
        )}
      </div>
    </div>
  );
}

function statusClass(status: Enums<"subscription_status">) {
  return status === "active"
    ? "bg-emerald-100 text-emerald-800"
    : status === "paused"
      ? "bg-gold/30 text-navy"
      : "bg-secondary text-muted-foreground";
}

function SubscriptionCard({
  subscription: s,
  players,
  planOf,
}: {
  subscription: Data["subscriptions"][number];
  players: Data["players"];
  planOf: Map<string, { id: string; name: string }>;
}) {
  const queryClient = useQueryClient();
  const startMonths = new Map(s.subscription_members.map((m) => [m.player_id, m.start_month]));
  const endMonths = new Map(s.subscription_members.map((m) => [m.player_id, m.end_month]));
  const memberIds = new Set(startMonths.keys());
  const members = players.filter((p) => memberIds.has(p.id));

  async function remove() {
    if (!window.confirm(`Delete “${s.name}”? Charges already added stay on the players' accounts.`))
      return;
    const { error } = await supabase.from("subscriptions").delete().eq("id", s.id);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries();
    toast.success("Subscription deleted");
  }

  return (
    <section
      className="rounded-xl border border-border bg-card shadow-card p-4"
      aria-labelledby={`sub-${s.id}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`sub-${s.id}`} className="flex flex-wrap items-center gap-3 text-2xl">
            {s.name}
            <span
              className={`rounded px-2 py-0.5 font-sans text-xs tracking-normal ${statusClass(s.status)}`}
            >
              {subscriptionStatusLabels[s.status]}
            </span>
          </h2>
          <p className="text-sm text-muted-foreground">
            {formatMoney(s.amount)} a month · charged from {formatMonth(s.start_month)}
            {s.end_month ? ` to ${formatMonth(s.end_month)}` : ""} · {members.length}{" "}
            {members.length === 1 ? "player" : "players"}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          <MembersDialog subscription={s} players={players} memberIds={memberIds} planOf={planOf} />
          <SubscriptionDialog subscription={s} />
          <Button variant="ghost" size="sm" className="text-destructive" onClick={remove}>
            <Trash2 aria-hidden /> Delete
          </Button>
        </div>
      </div>
      {members.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {members.map((p) => (
            <li key={p.id}>
              <Link
                to="/admin/players/$playerId"
                params={{ playerId: p.id }}
                className="inline-block rounded-full bg-secondary px-3 py-1 text-sm hover:bg-secondary/70"
              >
                {p.first_name} {p.last_name}
                <span className="text-muted-foreground">
                  {" "}
                  from {formatMonth(startMonths.get(p.id) ?? s.start_month)}
                  {endMonths.get(p.id) ? ` to ${formatMonth(endMonths.get(p.id))}` : ""}
                  {!p.is_active && ", inactive"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SubscriptionDialog({ subscription }: { subscription?: Tables<"subscriptions"> }) {
  const queryClient = useQueryClient();
  const editing = !!subscription;

  return (
    <FormDialog
      title={editing ? "Edit subscription" : "Add subscription"}
      description={
        editing ? "Amount changes apply to months that haven't been charged yet." : undefined
      }
      submitLabel={editing ? "Save" : "Add subscription"}
      trigger={
        editing ? (
          <Button variant="ghost" size="sm">
            <Pencil aria-hidden /> Edit
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Add subscription
          </Button>
        )
      }
      onSubmit={async (form) => {
        const name = emptyToNull(form.get("name"));
        const amount = parseAmount(String(form.get("amount") ?? ""));
        const status = String(form.get("status")) as Enums<"subscription_status">;
        const startMonth = String(form.get("start_month") ?? "");
        const endMonth = String(form.get("end_month") ?? "");
        if (!name) return "Enter a name.";
        if (!amount) return "Enter a monthly amount above zero.";
        if (!/^\d{4}-\d{2}$/.test(startMonth)) return "Pick the first month to charge.";
        if (endMonth && endMonth < startMonth)
          return "The last month can't be before the first month.";
        if (
          editing &&
          endMonth &&
          (!subscription.end_month || endMonth < subscription.end_month.slice(0, 7)) &&
          !window.confirm(
            `Charges for months after ${formatMonth(monthToDate(endMonth))} will be removed from the players' accounts. Continue?`,
          )
        )
          return "Not saved.";
        const values = {
          name,
          amount,
          status,
          start_month: monthToDate(startMonth),
          end_month: endMonth ? monthToDate(endMonth) : null,
        };
        const { error } = editing
          ? await supabase.from("subscriptions").update(values).eq("id", subscription.id)
          : await supabase.from("subscriptions").insert(values);
        if (error) return describeError(error);
        // Charge this month straight away if the subscription is active.
        await supabase.rpc("generate_subscription_charges");
        await queryClient.invalidateQueries();
        toast.success(editing ? "Subscription saved" : "Subscription added");
        return null;
      }}
    >
      <Field
        label="Name"
        name="name"
        required
        autoComplete="off"
        placeholder="e.g. Senior membership"
        defaultValue={subscription?.name}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Monthly amount (€)"
          name="amount"
          inputMode="decimal"
          required
          autoComplete="off"
          defaultValue={subscription?.amount}
        />
        <SelectField label="Status" name="status" defaultValue={subscription?.status ?? "active"}>
          {Object.entries(subscriptionStatusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="First month to charge"
          name="start_month"
          type="month"
          required
          defaultValue={subscription?.start_month.slice(0, 7) ?? thisMonth()}
          help="Only active subscriptions are charged."
        />
        <Field
          label="Last month to charge"
          name="end_month"
          type="month"
          defaultValue={subscription?.end_month?.slice(0, 7) ?? ""}
          help="Optional. Leave empty to keep charging."
        />
      </div>
    </FormDialog>
  );
}

function MembersDialog({
  subscription,
  players,
  memberIds,
  planOf,
}: {
  subscription: Tables<"subscriptions">;
  players: Data["players"];
  memberIds: Set<string>;
  planOf: Map<string, { id: string; name: string }>;
}) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState("");
  const q = filter.trim().toLowerCase();
  const visible = players.filter(
    (p) => !q || `${p.first_name} ${p.last_name}`.toLowerCase().includes(q),
  );

  return (
    <FormDialog
      title={`Players on ${subscription.name}`}
      description="Tick the players who pay this plan. A player on another plan is moved here; their earlier charges and payments stay on their account."
      submitLabel="Save players"
      trigger={
        <Button variant="secondary" size="sm">
          <Users aria-hidden /> Players
        </Button>
      }
      onSubmit={async (form) => {
        const selected = new Set(form.getAll("player").map(String));
        const toAdd = [...selected].filter((id) => !memberIds.has(id));
        const toRemove = [...memberIds].filter((id) => !selected.has(id));
        const startMonth = String(form.get("start_month") ?? "");
        const endMonth = String(form.get("end_month") ?? "");
        if (toAdd.length && !/^\d{4}-\d{2}$/.test(startMonth))
          return "Pick the first month to charge the new players.";
        if (endMonth && endMonth < startMonth)
          return "The last month can't be before the first month.";
        for (const id of toAdd) {
          const { error } = await supabase.rpc("set_player_subscription", {
            p_player_id: id,
            p_subscription_id: subscription.id,
            p_start_month: monthToDate(startMonth),
            ...(endMonth ? { p_end_month: monthToDate(endMonth) } : {}),
          });
          if (error) return describeError(error);
        }
        for (const id of toRemove) {
          const { error } = await supabase.rpc("set_player_subscription", {
            p_player_id: id,
            p_subscription_id: null as unknown as string,
          });
          if (error) return describeError(error);
        }
        await queryClient.invalidateQueries();
        toast.success("Players saved");
        return null;
      }}
    >
      {players.length === 0 ? (
        <p className="text-muted-foreground">
          No players yet.{" "}
          <Link to="/admin/players" className="underline">
            Add players
          </Link>{" "}
          first.
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="First month to charge new players"
              name="start_month"
              type="month"
              defaultValue={thisMonth()}
              help="Only for players you tick now. An earlier month charges the months since then."
            />
            <Field
              label="Last month for new players"
              name="end_month"
              type="month"
              help="Optional. A player's own last month can be changed on their page."
            />
          </div>
          <Input
            type="search"
            aria-label="Filter players"
            placeholder="Filter by name"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <fieldset className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-border p-2">
            <legend className="sr-only">Players</legend>
            {players.map((p) => {
              const other = planOf.get(p.id);
              const onOtherPlan = other && other.id !== subscription.id;
              return (
                // Hidden rows stay in the form so filtering doesn't untick them.
                <label
                  key={p.id}
                  className={`flex items-center gap-2 rounded px-2 py-1.5 hover:bg-secondary ${visible.includes(p) ? "" : "hidden"}`}
                >
                  <input
                    type="checkbox"
                    name="player"
                    value={p.id}
                    defaultChecked={memberIds.has(p.id)}
                  />
                  <span>
                    {p.first_name} {p.last_name}
                    {!p.is_active && <span className="text-muted-foreground"> (inactive)</span>}
                    {onOtherPlan && (
                      <span className="text-muted-foreground"> (on {other.name}, moves here)</span>
                    )}
                  </span>
                </label>
              );
            })}
          </fieldset>
        </>
      )}
    </FormDialog>
  );
}
